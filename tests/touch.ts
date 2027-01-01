// A second suite uses ordinary browser clocks, with no acceleration or game hooks.
import { enter } from './entry'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { orders } from './strategies'
import { SAVE_KEY, type Profile } from '../src/profile'
import { placementReach } from '../src/coverage'
import { TOWERS } from '../src/engine'
import { standardTowers } from '../src/model'

const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})})
const context=await browser.newContext({isMobile:true,hasTouch:true,deviceScaleFactor:1,viewport:{width:390,height:844},locale:'ko-KR',timezoneId:'Asia/Seoul'})
const page=await context.newPage()
const base=process.env.BASE_URL||'http://127.0.0.1:5223/'
const errors:string[]=[]
page.setDefaultTimeout(15000)
page.on('pageerror',e=>errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
const el=(id:string)=>page.locator('[data-do="'+id+'"]').first()
let taps=0
const tap=async(id:string)=>{await el(id).tap();taps++}
const load=async():Promise<Profile>=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).profile,SAVE_KEY)
const current=async()=>(await load()).game!
const shot=async(name:string)=>page.screenshot({path:(process.env.SCREENSHOT_DIR??'docs/screenshots')+'/'+name+'.png',animations:'disabled'})
const size=async(width:number,height:number)=>{
  await page.setViewportSize({width,height})
  await page.waitForFunction(([w,h])=>Math.abs(innerWidth-w)<2&&Math.abs(innerHeight-h)<2,[width,height])
  await page.waitForTimeout(150)
}
const layouts=async(battle:boolean)=>{
  for(const [w,h] of [[320,568],[568,320],[390,844],[844,390],[430,932],[932,430]]){
    await size(w,h)
    const report=await page.evaluate(()=>{
      const clipped=[]
      for(const e of document.querySelectorAll<HTMLElement>('main button')){
        const r=e.getBoundingClientRect()
        if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||
           !e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))clipped.push(e.dataset.do)
      }
      const board=document.querySelector('#board')?.getBoundingClientRect()
      return {clipped,overflow:document.documentElement.scrollWidth>innerWidth,board:board?[board.width,board.height]:[]}
    })
    console.log(battle?'board':'home',w+'x'+h,JSON.stringify(report))
    await shot((battle?'play-':'map-')+w)
    assert.deepEqual(report.clipped,[])
    assert.ok(!report.overflow)
    if(battle){
      assert.ok(report.board[0]>220&&Math.abs(report.board[0]/report.board[1]-.8)<.01)
      await tap('pad:1');await tap('tower:star');assert.ok(await el('build').isEnabled())
      const layout=await page.locator('.range-info').evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight
      })
      assert.ok(layout)
      assert.match(await page.locator('.range-info').innerText(),/직접 사거리 \d+% · 신규 \+\d+%p/)
      await shot('coverage-'+w);await tap('deselect')
    }else{
      await tap('chapter:1');await tap('chapter:-1')
    }
  }
  await size(390,844)
}
async function playRound() {
  const plan=orders(1,'star')
  for(let wave=1;wave<=4;wave++){
    while(plan.length){
      const o=plan[0]
      await tap('pad:'+o.pad)
      if(o.level===1)await tap('tower:'+o.kind)
      const cmd=o.level===1?'build':'upgrade'
      if(await el(cmd).isDisabled()){await tap('deselect');break}
      await tap(cmd);plan.shift()
    }
    await tap('wave')
    if(wave===1){
      await page.waitForTimeout(1200)
      await shot('retry-attack')
    }
    if(wave<4)await tap('perk:power')
  }
  await el('next').waitFor()
  await shot('first-victory')
  const p=await load()
  assert.equal(p.stars[0],3);assert.equal(p.coins,85);assert.equal(p.gems,3)
  assert.equal(p.stats.losses,1);assert.equal(p.stats.wins,1)
}

try{
  await enter(page,base);await el('play').waitFor()
  assert.ok(await page.evaluate(()=>navigator.maxTouchPoints>0))
  assert.ok(await page.locator('.brand img').evaluate(el=>(el as HTMLImageElement).naturalWidth>0))
  await layouts(false)
  await tap('play');await shot('tutorial');await tap('guide-ok')
  assert.equal(await el('tower:prism').count(),0)
  await layouts(true)
  for(const [w,h] of [[390,844],[844,390]]){
    await size(w,h)
    const style=await page.addStyleTag({content:':root{--top:33px;--left:19px;--right:19px;--bottom:24px}'})
    const inside=await page.evaluate(()=>[...document.querySelectorAll('main button')].every(el=>{
      const r=el.getBoundingClientRect()
      return r.left>=19&&r.right<=innerWidth-19&&r.top>=33&&r.bottom<=innerHeight-24
    }))
    assert.ok(inside,'safe area '+w+'x'+h)
    await tap('pad:2');await tap('deselect')
    await style.evaluate(el=>el.parentNode?.removeChild(el))
  }
  await size(390,844)
  console.log('PASS simulated safe area, portrait and landscape touch')
  await tap('tower:bell');assert.equal((await current()).built.length,0)
  await tap('pad:1');await tap('tower:star');await shot('range')
  const direct=placementReach(await current(),{pad:1,kind:'star',level:1,cd:0,shots:0,spent:70})![0]
  const first=Math.round(100*direct.direct/direct.length)
  assert.equal(await page.locator('.range-info').innerText(),'직접 사거리 '+first+'% · 신규 +'+first+'%p')
  await tap('build');await tap('pad:2');await tap('tower:star')
  const overlap=placementReach(await current(),{pad:2,kind:'star',level:1,cd:0,shots:0,spent:70})![0]
  assert.ok(overlap.additional<overlap.direct)
  const pct=(n:number)=>Math.round(100*n/overlap.length)
  assert.equal(await page.locator('.range-info').innerText(),'직접 사거리 '+pct(overlap.direct)+'% · 신규 +'+pct(overlap.additional)+'%p')
  await shot('overlap');await tap('deselect')
  await tap('pad:1');await tap('upgrade')
  const t=(await current()).towers[0]
  assert.equal(t.level,2);assert.equal(t.spent,133);assert.equal((await current()).gold,67)
  await tap('pad:1');await tap('ask-sell');await tap('cancel-sell')
  assert.equal((await current()).gold,67)
  await tap('ask-sell');await tap('sell')
  assert.equal((await current()).gold,160)
  await tap('pad:8');await tap('tower:frost');await tap('build')
  assert.equal((await current()).gold,95)
  await tap('wave');await page.waitForTimeout(1250)
  await tap('pause')
  const saved=await current()
  assert.ok(saved.time>0&&saved.enemies.length)
  await page.waitForTimeout(450)
  await shot('pause')
  assert.deepEqual(await current(),saved)
  await page.reload();await el('restart').waitFor()
  assert.deepEqual(await current(),saved)
  await page.locator('#overlay [data-do="intel"]').tap();taps++
  await tap('close')
  await el('restart').waitFor()
  assert.deepEqual(await current(),saved)
  await tap('settings');await page.keyboard.press('Escape')
  await el('restart').waitFor()
  assert.deepEqual(await current(),saved)
  await tap('close');await tap('speed');await tap('speed');await size(568,320)
  assert.equal(await el('speed').innerText(),'3×')
  await el('perk:power').waitFor({timeout:24000})
  await size(390,844);await shot('blessing')
  assert.equal((await current()).life,3)
  await page.reload();await tap('perk:power')
  await tap('wave');await tap('speed');await tap('speed')
  await el('retry').waitFor({timeout:20000});await shot('failure')
  const advice=await page.locator('.review').innerText()
  assert.match(advice,/이 길에 닿는 서리탑 1\/1기/)
  assert.match(advice,/서리탑과 별빛탑의 사거리를 겹쳐/)
  assert.equal((await load()).stats.losses,1)
  console.log('PASS pause/reload/rotation, sale +93, isolated frost loses wave 2')
  await tap('retry');await tap('speed');await tap('speed')
  await playRound()
  console.log('PASS retry star/frost, 3 stars, first rewards, tower unlock')
  await tap('home')
  await tap('missions');await tap('claim:welcome')
  assert.ok(await el('claim:welcome').isDisabled());assert.equal((await load()).coins,125)
  await tap('close');await tap('train');await tap('level:gold')
  assert.equal((await load()).training.gold,1);assert.equal((await load()).coins,85)
  await tap('close');await tap('book');await tap('enemies');await shot('codex');await tap('close')
  await tap('shop');await shot('shop')
  for(const outcome of ['failure','cancel','success']){
    await tap('billing:keep.rose');await tap('outcome:'+outcome)
    assert.equal((await load()).receipts.length,Number(outcome==='success'))
  }
  await tap('equip:rose');await tap('restore')
  assert.equal(await el('billing:keep.rose').count(),0)
  for(const outcome of ['failure','cancel','success']){
    await tap('ads');await tap('outcome:'+outcome)
    assert.equal((await load()).coins,outcome==='success'?100:85)
  }
  assert.ok(await el('ads').isDisabled())
  await tap('close');await page.reload();await el('play').waitFor()
  const purchased=await load()
  assert.equal(purchased.skin,'rose');assert.equal(purchased.receipts.length,1)
  assert.deepEqual(purchased.claimed,['welcome'])
  await tap('settings')
  const waiting=page.waitForEvent('download')
  await tap('export')
  const backup=await waiting
  const path=await backup.path()
  await tap('toggle:sound');assert.ok(!(await load()).settings.sound)
  await page.locator('#file').setInputFiles(path)
  await tap('import-ok')
  assert.equal((await load()).settings.sound,purchased.settings.sound)
  console.log('PASS mission once, training, purchases/ads all outcomes, equip, download and restore')
  for(const k of standardTowers){
    await tap('challenge');await tap('free:12')
    assert.equal(await el('tower:prism').count(),0)
    await tap('tower:'+k);await tap('pad:4');await tap('build')
    const {cost}=TOWERS[k],price=Math.round(cost*.9)
    assert.equal((await current()).gold,285-cost)
    await tap('pad:4');await tap('upgrade')
    assert.equal((await current()).gold,285-cost-price)
    await tap('pad:4');await tap('ask-sell');await tap('sell')
    assert.equal((await current()).gold,285-cost-price+Math.floor((cost+price)*.7))
    await tap('pause');await tap('leave');await tap('home')
  }
  await tap('challenge');await tap('daily')
  assert.equal((await current()).mode,'daily')
  await tap('pause');await tap('leave');await tap('home')
  console.log('PASS five tower costs/upgrades/refunds, free and daily entry')
  const before=await load()
  await page.evaluate(key=>localStorage.setItem(key,'{'),SAVE_KEY)
  await page.reload();await el('play').waitFor()
  await tap('settings');await tap('toggle:motion')
  const recovered=await load()
  assert.equal(recovered.coins,before.coins)
  assert.deepEqual(recovered.claimed,before.claimed)
  assert.equal(recovered.settings.motion,!before.settings.motion)
  assert.deepEqual(errors,[])
  console.log('PASS storage recovery, native-time mobile Chromium, '+taps+' touchscreen taps, no uncaught errors')
}catch(err){
  console.error('After '+taps+' taps, errors:',errors,await page.locator('body').innerText())
  await page.screenshot({path:'.local/touch-failure.png'})
  throw err
}finally{await browser.close()}
