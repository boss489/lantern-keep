// Single, deliberately isolated tower permits observing a live target between
// shots at normal browser speed, without other towers clearing it first.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { enter } from './entry'
import { SAVE_KEY, type Profile } from '../src/profile'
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
  assert.deepEqual(errors,[])
  console.log('PASS direct reach, actual next target, normal-clock touch, saved checkpoint and reload, '+taps+' taps, zero errors')
}finally{await browser.close()}
