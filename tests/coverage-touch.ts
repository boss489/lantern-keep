// Single, deliberately isolated tower permits observing a live target between
// shots at normal browser speed, without other towers clearing it first.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { enter } from './entry'
import { SAVE_KEY, type Profile } from '../src/profile'
import { ENEMIES, nextTarget } from '../src/engine'
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})
const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:568},locale:'ko-KR',timezoneId:'Asia/Seoul',reducedMotion:'reduce'})
page.setDefaultTimeout(20000)
const errors:string[]=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const button=(id:string)=>page.locator('[data-do="'+id+'"]:not([inert] *)').first()
const load=():Promise<Profile>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).profile,SAVE_KEY)
let taps=0
const tap=async(...ids:string[])=>{for(const id of ids){await button(id).tap();taps++}}
const dir=process.env.SCREENSHOT_DIR??'.local'
try{
  await enter(page,process.env.BASE_URL??'http://127.0.0.1:5223/')
  await tap('play','guide-ok','pad:1','tower:star')
  assert.match(await page.locator('.range-info').innerText(),/직접 사거리 \d+% · 신규 \+\d+%p/)
  await tap('build','wave','pad:1')
  assert.equal(await button('speed').innerText(),'1×')
  await page.locator('.range-info').filter({hasText:'다음 표적 · 사거리 내 없음'}).waitFor()
  await page.locator('.range-info').filter({hasText:'다음 표적 · 몽실이'}).waitFor({timeout:15000})
  await page.screenshot({path:dir+'/live-target.png'})
  await tap('pause')
  const profile=await load()
  assert.ok(profile.game?.time&&profile.game.enemies.length)
  const response=await page.reload()
  if(process.env.OFFLINE==='1')assert.ok(response?.fromServiceWorker())
  await button('restart').waitFor()
  assert.deepEqual(await load(),profile)
  await tap('close','pause','leave','home')
  assert.equal((await load()).game,null)

  // Let kills fund an upgrade while the tower stays selected. The target
  // changes before the price is reached, without replacing the stats line.
  await tap('quick:trials','trials:7','trial-start:7')
  for(const [pad,kind] of [[3,'star'],[4,'star'],[2,'bloom']]){
    await tap('pad:'+pad,'tower:'+kind,'build')
  }
  await tap('pad:3','focus','deselect','speed','wave','pad:3')
  assert.equal(await button('speed').innerText(),'2×')
  assert.ok(await button('upgrade').isDisabled())
  const stats=await page.locator('#details b').elementHandle()
  await page.locator('[data-do="upgrade"]:enabled').waitFor()
  await tap('pause')
  const live=(await load()).game!
  assert.ok(live.gold>=63 && live.enemies.length>0)
  assert.equal(await page.locator('#gold').innerText(),String(live.gold))
  assert.ok(await stats.evaluate(el=>el.isConnected))
  const target=nextTarget(live,live.towers[0])
  assert.ok(target)
  assert.equal(await page.locator('.range-info').innerText(),'다음 표적 · '+ENEMIES[target.kind].name)
  await tap('close','upgrade')
  const upgraded=(await load()).game!
  assert.equal(upgraded.towers[0].level,2)
  await page.waitForFunction(balance=>Number(document.getElementById('gold')!.textContent)>balance,upgraded.gold)
  const status=page.locator('#details [role="status"]')
  assert.equal(await status.innerText(),'강화 완료 · 2단계')
  await page.screenshot({path:dir+'/upgrade-after-kill.png'})
  await status.waitFor({state:'hidden',timeout:4000})
  await tap('pad:0','tower:star')
  assert.ok(await button('build').isDisabled())
  await page.locator('[data-do="build"]:enabled').waitFor()
  assert.ok(Number(await page.locator('#gold').innerText())>=70)
  assert.ok(!await button('tower:star').evaluate(el=>el.classList.contains('expensive')))
  assert.equal((await load()).game!.spent,298)
  assert.deepEqual(errors,[])
  console.log('PASS direct reach, live target, checkpoint reload, upgrade status across kills and build affordability, '+taps+' taps, zero errors')
}finally{await browser.close()}
