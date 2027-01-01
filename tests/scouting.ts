// Touch real UI at browser speed. Read saves to verify that scouting never grants progress.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { enter } from './entry'
import { SAVE_KEY, type Profile } from '../src/profile'
import { ENEMIES, STAGES, TOWERS } from '../src/engine'
import { storm } from './voyages'

const base=process.env.BASE_URL??'http://127.0.0.1:5223/'
const dir=process.env.SCREENSHOT_DIR??'.local'
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})
const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'ko-KR',
  timezoneId:'Asia/Seoul',viewport:{width:320,height:568},reducedMotion:'reduce'})
page.setDefaultTimeout(18000)
const errors:string[]=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const button=(id:string)=>page.locator('[data-do="'+id+'"]:not([inert] *)').first()
let taps=0,layouts=0
const tap=async(...ids:string[])=>{for(const id of ids){await button(id).tap();taps++}}
const read=():Promise<Profile|null>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null')?.profile??null,SAVE_KEY)
const shot=(key:string)=>page.screenshot({path:dir+'/scout-'+key+'.png'})
const size=async(width:number,height:number)=>{
  await page.setViewportSize({width,height})
  await page.waitForFunction(w=>innerWidth===w,width)
  await page.waitForTimeout(140)
}
async function check(label:string) {
  const problems=await page.evaluate(()=>{
    const issues:string[]=[]
    const root=document.querySelector<HTMLElement>('.sheet')??document.querySelector<HTMLElement>('main')!
    const screen=root.matches('main')
    for(const el of [root,...root.querySelectorAll<HTMLElement>('button,.deck,.library,.lanes,.route,#command,#details')]){
      if(el.scrollWidth>el.clientWidth+1)issues.push('overflow '+(el.id||el.className))
      if(!el.matches('button'))continue
      const r=el.getBoundingClientRect(),id=el.dataset.do
      if(r.width<43.99||r.height<43.99)issues.push('small '+id+' '+r.width+'×'+r.height)
      if(screen||root.querySelector('.library,.modes')){
        const bounds=root.getBoundingClientRect()
        if(r.top<bounds.top-.5||r.bottom>bounds.bottom+.5)issues.push('cut off '+id+' by '+(r.bottom-bounds.bottom))
        if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||
          !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push('hidden '+id)
      }
    }
    const board=root.querySelector('#board')?.getBoundingClientRect()
    if(board){
      const deck=root.querySelector('.deck')!.getBoundingClientRect()
      const head=root.querySelector('header')!.getBoundingClientRect()
      if(board.width<220||[deck,head].some(r=>board.right>r.left+.5&&board.top<r.bottom-.5&&board.bottom>r.top+.5))
        issues.push('board clipped')
    }
    if(screen&&document.querySelector('#toast.shown'))issues.push('toast over game')
    return issues
  })
  assert.deepEqual(problems,[],label+' '+JSON.stringify(problems))
  layouts++
}
try{
  console.log('Chromium',browser.version(),process.env.OFFLINE==='1'?'offline':'online')
  await enter(page,base)
  assert.ok(await page.evaluate(()=>navigator.maxTouchPoints>0&&document.body.classList.contains('still')))
  const fresh=await read()
  for(const [width,height] of [[320,568],[568,320],[390,844],[844,390]]){
    await size(width,height)
    await check('map');await shot('map-'+width)
    await tap('chapter:1','chapter:1','stage:12')
    assert.match(await page.locator('.depart').innerText(),/3-3 승리 후 개방/)
    await check('locked');await shot('locked-'+width)
    await tap('frontier','challenge');await check('challenges');await shot('modes-'+width)
    await tap('close','book','enemies','enemies:tide')
    await check('tide');await shot('tide-'+width)
    assert.match(await page.locator('.folio').innerText(),/2-4 웨이브 5/)
    await page.locator('.matchup').tap();taps++
    assert.match(await page.locator('.folio').innerText(),/번개탑/)
    await check('volt');await shot('volt-'+width)
    await tap('trials:9','book:volt')
    assert.match(await page.locator('.folio').innerText(),/번개탑/)
    await tap('book:bell','trials:10')
    await check('fog');await shot('fog-'+width)
    await tap('book:bell')
    assert.match(await page.locator('.folio').innerText(),/종루 시련/)
    if(width===320||width===568){
      for(const k of Object.keys(TOWERS)){
        await page.locator('.gallery [data-do="book:'+k+'"]').tap();taps++
        await check('tower '+k)
      }
      await tap('enemies')
      for(const k of Object.keys(ENEMIES)){
        await page.locator('.gallery [data-do="enemies:'+k+'"]').tap();taps++
        await check('enemy '+k)
      }
    }
    await tap('enemies','enemies:guard')
    await check('guard');await shot('guard-'+width)
    assert.match(await page.locator('.folio').innerText(),/물결 호위대 웨이브 1/)
    await tap('trials:8');await check('escort');await shot('escort-'+width)
    await tap('enemies:guard','close')
  }
  await tap('quick:relay','close','quick:trials','close','quick:expedition','close')
  assert.deepEqual(await read(),fresh)
  console.log('PASS no progress from browsing, all 17 entries, trial link and three shortcuts')
  await size(320,568)
  await tap('book','enemies','enemies:eclipse','practice:12')
  assert.equal((await read())!.game!.mode,'free')
  for(const [width,height] of [[320,568],[568,320],[390,844],[844,390]]){
    await size(width,height)
    await check('field');await shot('paths-'+width)
    await page.locator('.preview').tap();taps++
    assert.equal(await page.locator('.route').count(),3)
    assert.match(await page.locator('.routes').innerText(),/2번 길부터/)
    await check('charts');await shot('chart-'+width)
    await tap('close','pad:5','tower:bloom')
    assert.match(await page.locator('#details').innerText(),/달나방 ×0.5/)
    await tap('tower:volt')
    assert.match(await page.locator('#details').innerText(),/달나방 ×1.5/)
    assert.match(await page.locator('.range-info').innerText(),/1길 \d+% · 2길 \d+% · 3길 \d+% · 신규 \+\d+%p/)
    await check('selected');await shot('reach-'+width);await tap('deselect')
  }
  await tap('pad:5','tower:volt','build','pad:5')
  assert.match(await page.locator('#details').innerText(),/23→43/)
  await check('upgrade');await shot('upgrade')
  await tap('upgrade','wave')
  await page.waitForTimeout(1300)
  await check('battle');await shot('battle')
  await tap('pause')
  const saved=await read()
  assert.ok(saved!.game!.enemies.length)
  const response=await page.reload()
  if(process.env.OFFLINE==='1')assert.ok(response?.fromServiceWorker())
  await button('restart').waitFor()
  assert.deepEqual(await read(),saved)
  await tap('intel','close','leave','home')
  await size(320,568)
  for(const s of STAGES){
    await tap('challenge','free:'+s.id)
    await check('map '+s.id);await shot('stage-'+s.id)
    await tap('intel')
    assert.equal(await page.locator('.route').count(),s.paths.length)
    await check('chart '+s.id);await tap('close','pause','leave','home')
  }
  console.log('PASS all 12 map previews, rotated field, counters, upgrades, pause and reload')
  await tap('quick:expedition','expedition-start','pause','dock')
  await page.reload()
  await button('quick:expedition').waitFor()
  assert.match(await button('quick:expedition').innerText(),/1\/9 계속/)
  await shot('docked');await check('docked')
  await tap('quick:expedition','expedition-start','close','speed','speed')
  for(let i=0;i<3;i++){
    for(const order of storm.orders[i]){
      if(typeof order==='number')await tap('pad:'+order,'upgrade')
      else await tap('pad:'+order[0],'tower:'+order[1],'build')
    }
    await tap('wave','perk:'+(i===1?'power':'storm'))
  }
  await tap('intel');await shot('shield-chart')
  assert.match(await page.locator('.routes').innerText(),/50% · 번개 피해 3배/)
  await tap('close','tower:volt')
  assert.match(await page.locator('#details').innerText(),/방패 ×3/)
  await tap('deselect','wave')
  await page.waitForTimeout(1200)
  await check('shield');await shot('shield')
  await tap('pause','dock')
  const docked=await read()
  assert.equal(docked?.gems,1)
  assert.ok(docked.voyage!.game.enemies.some(e=>e.barrier>0))
  await page.reload();await button('quick:expedition').waitFor()
  assert.deepEqual(await read(),docked)
  await shot('checkpoint')
  await tap('quick:expedition','expedition-start')
  assert.deepEqual((await read())!.voyage!.game,docked.voyage!.game)
  assert.deepEqual(errors,[])
  console.log('PASS real storm shield, checkpoint and resume, '+layouts+' layouts, '+taps+' taps, 0 browser errors')
}catch(e){
  await shot('failure')
  console.error(taps,errors,await page.locator('body').innerText())
  throw e
}finally{await browser.close()}
