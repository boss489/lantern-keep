// Chromium sends real touch input, including moves between the two closest pads.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { SAVE_KEY, type Profile } from '../src/profile'
import { enter } from './entry'

const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})
const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:568},
  locale:'ko-KR',timezoneId:'Asia/Seoul',reducedMotion:'reduce'})
const session=await page.context().newCDPSession(page)
const errors:string[]=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
page.setDefaultTimeout(10000)
const el=(id:string)=>page.locator('[data-do="'+id+'"]:not([inert] *)').first()
const tap=async(...ids:string[])=>{for(const id of ids)await el(id).tap()}
const read=():Promise<Profile>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).profile,SAVE_KEY)
const point=(id:string)=>el(id).evaluate(b=>{
  const r=b.getBoundingClientRect()
  return {x:r.x+r.width/2,y:r.y+r.height/2}
})
const touch=async(type:'touchStart'|'touchMove'|'touchEnd'|'touchCancel',id?:string)=>{
  await session.send('Input.dispatchTouchEvent',{type,touchPoints:id?[await point(id)]:[]})
}
async function selected(n:number){
  await page.locator('[data-do="pad:'+n+'"][aria-pressed="true"]').waitFor()
  assert.equal(await page.locator('.pad[aria-pressed="true"]').count(),1)
  assert.equal(await page.locator('.pad-number').innerText(),(n+1)+'번')
}
async function shot(name:string){
  const issues=await page.evaluate(()=>{
    const issues:string[]=[]
    const rects:DOMRect[]=[]
    for(const b of document.querySelectorAll<HTMLElement>('.battle button,#details,.deck,#command')){
      const r=b.getBoundingClientRect(),id=b.dataset.do||b.id
      if(r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight||b.scrollWidth>b.clientWidth+1)issues.push('overflow '+id)
      if(!b.matches('button'))continue
      if(r.width<44||r.height<44||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push('blocked '+id)
      if(b.matches('.pad'))continue // shared edges tested by native touch below
      if(rects.some(a=>a.left<r.right&&a.right>r.left&&a.top<r.bottom&&a.bottom>r.top))issues.push('overlap '+id)
      rects.push(r)
    }
    return issues
  })
  await page.screenshot({path:(process.env.SCREENSHOT_DIR??'.local')+'/'+name+'.png'})
  assert.deepEqual(issues,[],name+' '+issues)
}

try{
  await enter(page,process.env.BASE_URL??'http://127.0.0.1:5223/')
  await tap('quick:trials','trials:7','trial-start:7')
  const initial=await read(), board=await page.locator('#board').boundingBox()
  for(const id of ['tower:star','tower:bloom']){
    const r=(await el(id).boundingBox())!
    await page.touchscreen.tap(id==='tower:star'?r.x+r.width-2:r.x+2,r.y+r.height/2)
    assert.equal(await el(id).getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('.towers .chosen').count(),1)
  }
  await tap('deselect')
  await touch('touchStart','tower:star')
  await touch('touchMove','pad:6')
  await selected(6)
  const range=await page.locator('.range-info').innerText()
  await shot('drag-star')
  await touch('touchMove','pad:8')
  await selected(8)
  assert.notEqual(await page.locator('.range-info').innerText(),range)
  await touch('touchEnd')
  await selected(8)
  assert.deepEqual(await read(),initial)
  assert.deepEqual(await page.locator('#board').boundingBox(),board)
  await tap('build','pad:6','tower:star','build')
  const a=await point('pad:6'),b=await point('pad:8')
  const x=Math.round((a.x+b.x)/2),y=Math.round((a.y+b.y)/2)
  assert.ok(b.x-a.x<38)
  for(const [offset,pad] of [[3,8],[-3,6]]){
    await page.touchscreen.tap(x+offset,y)
    await selected(pad)
  }
  await tap('focus')
  const focused=await read()
  assert.deepEqual(focused.game!.towers.map(t=>[t.pad,t.focus]),[[8,undefined],[6,'sage']])
  await shot('focused')
  const sale=await point('ask-sell')
  const ask=(await el('ask-sell').boundingBox())!
  await tap('ask-sell')
  assert.ok(ask.x+ask.width<(await el('sell').boundingBox())!.x)
  await page.touchscreen.tap(sale.x,sale.y)
  assert.deepEqual(await read(),focused)
  await tap('ask-sell','pause','close')
  await selected(6)
  assert.equal(await el('sell').count(),0)
  await tap('ask-sell')
  await touch('touchStart','sell')
  await page.setViewportSize({width:568,height:320})
  await el('upgrade').waitFor()
  await touch('touchEnd')
  await selected(6)
  await shot('rotated')
  await touch('touchStart','upgrade')
  await page.setViewportSize({width:320,height:568})
  await page.waitForFunction(()=>innerWidth===320)
  await touch('touchEnd')
  await selected(6)
  assert.match(await el('focus').innerText(),/술사 우선/)
  assert.deepEqual((await read()).game,focused.game)
  await touch('touchStart','pad:6')
  await touch('touchMove','pad:8')
  await selected(8)
  await touch('touchCancel')
  await selected(6)
  await touch('touchStart','tower:bloom')
  await touch('touchMove','pad:1')
  await selected(1)
  await touch('touchMove','build')
  await touch('touchEnd')
  await selected(6)
  assert.deepEqual((await read()).game,focused.game)
  await tap('upgrade','wave')
  await page.waitForTimeout(3200)
  await touch('touchStart','pad:8')
  await touch('touchMove','pad:6')
  await touch('touchEnd')
  await selected(6)
  await shot('wave-range')
  await tap('pause')
  const saved=await read()
  assert.ok(saved.game!.enemies.length>1)
  assert.deepEqual(saved.game!.towers.map(t=>[t.pad,t.focus,t.level]),[[8,undefined,1],[6,'sage',2]])
  const response=await page.reload()
  if(process.env.OFFLINE==='1')assert.ok(response?.fromServiceWorker())
  await el('restart').waitFor()
  assert.deepEqual(await read(),saved)
  await tap('close','pad:6')
  assert.match(await el('focus').innerText(),/술사 우선/)
  assert.deepEqual(errors,[])
  console.log('PASS',browser.version(),{a,b,x,y},'drag, overlap taps, cancel, pause, rotation, upgrade, live preview and priority reload')
}finally{await browser.close()}
