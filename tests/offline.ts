// Two real service workers on one origin. The server can switch release, return
// stale bytes during a deploy, or refuse all traffic including worker requests.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative } from 'node:path'
import { chromium, type Page } from 'playwright'
import { SAVE_KEY, MIRROR_KEY, type Profile } from '../src/profile'

const path = '/lantern-keep/'
const sha = (data:Buffer|string) => createHash('sha256').update(data).digest('hex')
function files(dir:string) {
  const pack = new Map<string,Buffer>()
  for (const f of readdirSync(dir,{recursive:true,withFileTypes:true})) {
    if (!f.isFile()) continue
    const file = join(f.parentPath,f.name)
    pack.set(relative(dir,file).replaceAll('\\','/'),readFileSync(file))
  }
  return pack
}
const current = files('dist')
// The standard run needs just one build. Vary the HTML and recalculate its
// digest and release ID to simulate the previous version. QA can use a real one.
function variant() {
  const previous = new Map(current)
  const html = current.get('index.html')!
  const changed = Buffer.concat([html,Buffer.from('<!-- previous -->')])
  const worker = current.get('sw.js')!.toString().replace(sha(html),sha(changed))
  previous.set('index.html',changed)
  previous.set('sw.js',Buffer.from(worker.replace(/version = "[0-9a-f]+"/,'version = "'+sha(worker)+'"')))
  return previous
}
const first = process.env.PREVIOUS_DIST ? files(process.env.PREVIOUS_DIST) : variant()
const version = (release: typeof current) => release.get('sw.js')!.toString().match(/version = "([0-9a-f]+)"/)![1]
assert.notEqual(version(first),version(current))
let release = process.env.LEGACY_DIST ? files(process.env.LEGACY_DIST) : first
let offline = false, mixed = false
const mime:Record<string,string> = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg'}
const server = createServer((req,res)=>{
  if (offline) return res.destroy()
  const url = new URL(req.url!,'http://localhost')
  if (['/other-app/',path+'api',path+'sound/watch.mp3?probe'].includes(req.url!)) return res.end('uncached')
  const key = url.pathname.slice(path.length) || 'index.html'
  const data = release.get(key)
  if (!url.pathname.startsWith(path) || !data) {res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':mime[extname(key)],'Cache-Control':'no-store'})
  res.end(mixed && key==='sound/watch.mp3'?'wrong bytes':data)
})
await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
const address = server.address()
assert.ok(address && typeof address!=='string')
const base = 'http://127.0.0.1:'+address.port+path
const prefix = 'lantern-keep:'+base+':'
const errors:string[]=[]
const browser = await chromium.launch()
const context = await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844},
  locale:'ko-KR',timezoneId:'Asia/Seoul',reducedMotion:'reduce',deviceScaleFactor:1})
function monitor(p:Page) {
  p.setDefaultTimeout(16000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
}
context.on('page',monitor)
const page=await context.newPage()
const button=(id:string)=>page.locator('[data-do="'+id+'"]:not([inert] *)').first()
const tap=async(...ids:string[])=>{for (const id of ids) await button(id).tap()}
const read=():Promise<Profile>=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).profile,SAVE_KEY)
const packs=()=>page.evaluate(async name=>(await caches.keys()).filter(k=>k.startsWith(name)),prefix)
const shot=(name:string)=>page.screenshot({path:(process.env.SCREENSHOT_DIR??'.local')+'/offline-'+name+'.png'})
const ready=()=>page.locator('#offline-status').filter({hasText:'오프라인 플레이 가능'}).waitFor()
async function network(disabled:boolean) {
  offline=disabled
  await context.setOffline(disabled)
}
async function reload(expected:Profile,action:string) {
  const response=await page.reload()
  assert.ok(response?.fromServiceWorker())
  await button(action).waitFor()
  assert.deepEqual(await read(),expected)
}
async function verify(release:typeof current) {
  const key=prefix+version(release)
  const entries=await page.evaluate(async name=>{
    const cache=await caches.open(name)
    return Promise.all((await cache.keys()).map(async request=>{
      const data=await (await cache.match(request))!.arrayBuffer()
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
      return [request.url,Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')]
    }))
  },key)
  assert.deepEqual(entries.sort(),[...release].filter(([k])=>k!=='sw.js').map(([k,v])=>[base+k,sha(v)]).sort())
  console.log(key,entries.length,'verified cached responses')
}
try {
  console.log('Chromium '+browser.version(),base)
  await page.goto(base)
  assert.ok(await page.evaluate(async k=>!localStorage.getItem(k)&&!await navigator.serviceWorker.getRegistration(),SAVE_KEY))
  await tap('challenge','trials','trial-start:3','pad:3','tower:star','build','pad:2','tower:star','build','pad:4','tower:star','build','wave')
  await page.waitForTimeout(1400)
  await tap('pause')
  let saved=await read()
  assert.ok(saved.game!.time>1&&saved.game!.enemies.length)
  if (release!==first) {
    release=first
    await page.reload()
    await button('restart').waitFor()
    const loaded=await read()
    assert.deepEqual({...loaded,revision:saved.revision},saved)
    saved=loaded
    console.log('Legacy mid-wave save equivalent in first PWA build',saved.game!.id,saved.game!.time)
  }
  const session=await context.newCDPSession(page)
  const manifest=await session.send('Page.getAppManifest')
  assert.deepEqual(manifest.errors,[])
  assert.deepEqual([manifest.manifest?.id,manifest.manifest?.scope,manifest.manifest?.startUrl],[base,base,base])
  assert.deepEqual((await session.send('Page.getInstallabilityErrors')).installabilityErrors,[])
  assert.ok(await page.evaluate(()=>document.body.classList.contains('still')))
  await page.evaluate(async()=>{await caches.open('other-app:sentinel')})
  await tap('settings','offline','pack-save')
  await ready()
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await verify(first)
  await shot('installed')
  assert.deepEqual(await read(),saved)
  for(const url of ['/other-app/','api','sound/watch.mp3?probe']) {
    assert.equal(await page.evaluate(async url=>(await fetch(url)).text(),url),'uncached')
  }
  // A partially published update must not replace the last working pack.
  release=current
  mixed=true
  await tap('pack-save')
  await page.locator('#offline-note').filter({hasText:'저장하지 못했어요'}).waitFor()
  await shot('failed-update')
  assert.deepEqual(await packs(),[prefix+version(first)])
  mixed=false
  await network(true)
  await reload(saved,'restart')
  await tap('close','speed','speed')
  await page.waitForTimeout(550)
  await tap('pause')
  const advanced=await read()
  assert.ok(advanced.game!.time>saved.game!.time+1)
  await reload(advanced,'restart')
  console.log('Mixed deploy rejected, old pack resumed offline',saved.game!.time,'->',advanced.game!.time)
  // Go online while fighting. Wait for installation without triggering any navigation.
  await tap('close')
  let navigations=0
  page.on('framenavigated',()=>navigations++)
  await network(false)
  await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update()})
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.ready).waiting)
  await tap('pause','settings','offline')
  assert.equal(navigations,0)
  assert.equal(await button('pack-apply').count(),0)
  await verify(first)
  await verify(current)
  await shot('deferred')
  await network(true)
  const pending=await read()
  await reload(pending,'restart')
  await page.setViewportSize({width:568,height:320})
  await tap('close','speed','speed','perk:power','pad:3','upgrade','wave','perk:power','pad:3','upgrade','wave')
  await button('retry').waitFor()
  const won=await read()
  assert.deepEqual([won.lastRun,won.game,won.coins,won.gems,won.stats.wins,won.trials?.[3]?.medal],
    [saved.game!.id,null,20,3,1,3])
  await shot('won')
  await tap('home','offline')
  const second=await context.newPage()
  assert.ok((await second.goto(base+'index.html?source=second'))?.fromServiceWorker())
  await second.locator('.home').waitFor()
  await tap('pack-apply')
  await page.locator('#offline-note').filter({hasText:'다른 등불 왕국 탭'}).waitFor()
  await shot('other-tab')
  await second.close()
  await tap('pack-apply')
  await button('play').waitFor()
  await verify(current)
  assert.deepEqual(await packs(),[prefix+version(current)])
  await reload(won,'play')
  console.log('Confirmed update offline after combat, second tab protected, single reward',won.trials)
  await page.setViewportSize({width:320,height:568})
  await button('offline').focus()
  await page.keyboard.press('Enter')
  await ready()
  await shot('small')
  await page.keyboard.press('Escape')
  assert.ok(await button('offline').evaluate(el=>el===document.activeElement))
  await tap('challenge','relay','relay-start','pad:5','tower:star','build','wave')
  await page.waitForTimeout(1300)
  await page.evaluate(()=>document.dispatchEvent(new Event('freeze')))
  await button('restart').waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  const boss=await read()
  assert.ok(boss.game!.time>1&&boss.game!.mode==='relay')
  await reload(boss,'restart')
  await tap('leave','home')
  const last=await read()
  await network(false)
  await tap('offline','pack-remove','pack-delete')
  await page.locator('#offline-note').filter({hasText:'삭제했어요'}).waitFor()
  assert.deepEqual(await packs(),[])
  assert.ok(await page.evaluate(async()=>await caches.has('other-app:sentinel')&&!await navigator.serviceWorker.getRegistration()))
  assert.deepEqual(await read(),last)
  assert.ok(await page.evaluate(([a,b])=>localStorage.getItem(a)===localStorage.getItem(b),[SAVE_KEY,MIRROR_KEY]))
  console.log('PASS new build offline relay checkpoint, keyboard and focus, clear preserved both saves and unrelated cache, no errors')
  await tap('pack-save')
  await ready()
  await verify(current)
  await tap('pack-remove','pack-delete')
  await page.locator('#offline-note').filter({hasText:'삭제했어요'}).waitFor()
  assert.deepEqual(await read(),last)
  console.log('PASS same-tab reinstall without navigating away')
  // A failed first installation must leave ordinary online play usable.
  await page.reload()
  const origin=new URL(base).origin
  await session.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:50000})
  await tap('offline','pack-save')
  await page.locator('#offline-note').filter({hasText:'저장하지 못했어요'}).waitFor()
  assert.deepEqual(await packs(),[])
  await tap('close','challenge','free:4','wave')
  await page.waitForTimeout(1300)
  await tap('pause','settings','offline')
  const fallback=await read()
  assert.ok(fallback.game!.time>1)
  await session.send('Storage.overrideQuotaForOrigin',{origin})
  await tap('pack-save')
  await ready()
  await page.evaluate(async name=>{
    const cache=await caches.open(name)
    const chunk=(await cache.keys()).find(r=>r.url.endsWith('.js'))!
    await cache.delete(chunk)
  },prefix+version(current))
  await page.reload()
  await tap('settings','offline')
  await page.locator('#offline-status').filter({hasText:'파일이 필요해요'}).waitFor()
  await tap('pack-save')
  await ready()
  await network(true)
  await reload(fallback,'restart')
  await verify(current)
  assert.deepEqual(errors,[])
  console.log('PASS quota failure, online play, retry, eviction and repair, offline reload, no errors')
} catch(error) {
  console.error(errors,await page.locator('body').innerText(),await packs())
  await shot('failure')
  throw error
} finally {
  await browser.close()
  server.close()
}
