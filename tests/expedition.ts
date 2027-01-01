// Native timers and touch input. Inspect saves, never inject progress or resources.
import assert from 'node:assert/strict'
import { chromium, type Browser } from 'playwright'
import { SAVE_KEY, MIRROR_KEY, type Profile } from '../src/profile'
import { CREW, GATES, START, WATCHES } from '../src/expedition'
import { enter } from './entry'
import { calm, storm, type Plan } from './voyages'

const base=process.env.BASE_URL??'http://127.0.0.1:5223/'
const dir=process.env.SCREENSHOT_DIR??'.local'
async function play(browser:Browser, plan:Plan) {
  const compact=plan===storm
  const width=compact?320:390, height=compact?568:844
  const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:1,
    viewport:{width,height},locale:'ko-KR',timezoneId:'Asia/Seoul'})
  page.setDefaultTimeout(18000)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  const read=():Promise<Profile>=>page.evaluate(([main,mirror])=>{
    const text=localStorage.getItem(main)
    if(!text || text!==localStorage.getItem(mirror))throw Error('save mismatch')
    return JSON.parse(text).profile
  },[SAVE_KEY,MIRROR_KEY])
  const game=async()=>(await read()).voyage!.game
  const button=(id:string)=>page.locator('[data-do="'+id+'"]:not([inert] *)').first()
  let taps=0
  const tap=async(...ids:string[])=>{for(const id of ids){await button(id).tap();taps++}}
  const fast=async()=>{await tap('speed','speed');assert.equal(await button('speed').innerText(),'3×')}
  const log=(s:string)=>console.log('[expedition/'+width+'] '+s)
  const capture=async(name:string)=>{
    await page.screenshot({path:dir+'/expedition-'+width+'-'+name+'.png',animations:'disabled'})
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll<HTMLElement>('main,.sheet,.deck,.beam,.perk')]
      .every(e=>e.scrollWidth<=e.clientWidth+1)),name+' overflow')
  }
  const visible=async(id:string)=>{
    assert.ok(await button(id).evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.height>=39&&r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }),id+' touch target')
  }
  const reload=async(id:string)=>{
    const saved=await read()
    const res=await page.reload()
    if(process.env.OFFLINE==='1')assert.ok(res?.fromServiceWorker())
    await button(id).waitFor()
    assert.deepEqual(await read(),saved)
  }
  try{
    await enter(page,base)
    assert.ok(await page.evaluate(key=>navigator.maxTouchPoints>0&&!localStorage.getItem(key),SAVE_KEY))
    await tap('challenge')
    await capture('entry')
    await visible('expedition')
    await tap('expedition')
    await capture('brief')
    await visible('expedition-start')
    await tap('expedition-start')
    const initial=await game()
    assert.deepEqual([initial.mode,initial.life,initial.gold,initial.light],['expedition',9,START,undefined])
    assert.deepEqual(await page.locator('[data-do^="tower:"]').evaluateAll(els=>els.map(el=>el.getAttribute('data-do'))),
      CREW.map(k=>'tower:'+k))
    await tap('intel')
    assert.match(await page.locator('.sheet').innerText(),/3·6·9/)
    await tap('close')
    if(!compact){
      await fast();await tap('wave')
      await button('retry').waitFor()
      await capture('loss')
      const p=await read()
      assert.deepEqual([p.voyage,p.expedition,p.stats.losses,p.gems,p.coins],[undefined,undefined,1,0,0])
      await tap('retry')
      const fresh=await game()
      assert.notEqual(fresh.id,initial.id)
      assert.deepEqual({...fresh,id:initial.id},initial)
      log('empty field loss and clean retry')
    }
    const id=(await game()).id
    for(const [i,orders] of plan.orders.entries()){
      const wave=i+1
      assert.equal(await page.locator('#wave').innerText(),'웨이브 '+wave+'/9')
      for(const order of orders){
        if(typeof order==='number')await tap('pad:'+order,'upgrade')
        else await tap('pad:'+order[0],'tower:'+order[1],'build')
      }
      if(i===0){
        await capture('ready')
        await tap('pad:2')
        const stats=await page.locator('#details').innerText()
        await tap('beam')
        assert.notEqual(await page.locator('#details').innerText(),stats)
        await tap('beam','deselect')
        await tap('wave','beam','pause')
        const mid=await game()
        assert.ok(mid.beacon!.lower&&mid.beacon!.cooldown>0)
        await reload('restart')
        await capture('resume')
        await tap('close')
        assert.ok(await button('beam').isDisabled())
        await fast()
        if(!plan.lower)await tap('beam')
      }else await tap('wave')
      if(wave===4&&compact){
        await page.waitForTimeout(1250)
        await capture('shield')
        await tap('pause')
        const saved=await read()
        assert.ok(saved.voyage!.game.enemies.some(e=>e.barrier>0))
        await tap('settings')
        const download=page.waitForEvent('download')
        await tap('export')
        const file=await download
        await tap('pause','restart','retry')
        assert.notEqual((await game()).id,id)
        assert.equal((await read()).gems,1)
        await tap('pause','settings')
        await page.locator('#file').setInputFiles(await file.path())
        await tap('import-ok')
        await button('restart').waitFor()
        assert.deepEqual({...await read(),revision:saved.revision},saved)
        await tap('close');await fast()
        log('backup restored a live shield wave, towers, first gate and beam')
      }
      if(GATES.includes(wave)){
        await page.locator('#boss').waitFor()
        await page.waitForTimeout(850)
        await capture('boss-'+wave)
        assert.match(await page.locator('#countdown').innerText(),/초/)
      }
      if(wave===9)break
      const choice=WATCHES[wave].storm?plan.path:'power'
      const action='perk:'+choice
      await button(action).waitFor()
      assert.equal((await read()).expedition?.bestWave,wave)
      assert.equal((await read()).gems,Math.floor(wave/3))
      assert.equal((await game()).beacon!.lower,plan.lower)
      if(wave===1||wave===2||wave===6||wave===7)await capture('choice-'+wave)
      if(wave===1&&compact){
        await page.setViewportSize({width:height,height:width})
        await capture('landscape-choice')
        await visible(action)
        await page.setViewportSize({width,height})
      }
      if(wave===3){
        await reload(action)
        await tap('dock')
        const parked=await read()
        assert.ok(parked.voyage?.docked)
        await reload('play')
        await tap('challenge','trials','trial-start:3','pad:3','tower:star','build')
        assert.equal((await read()).game?.mode,'trial')
        assert.deepEqual((await read()).voyage,parked.voyage)
        await tap('pause')
        await reload('restart')
        await tap('leave','home','challenge','expedition')
        await capture('parked')
        await tap('expedition-start')
        assert.deepEqual(await game(),parked.voyage.game)
        log('gate checkpoint survived reload and a separate trial save')
      }
      await visible(action)
      await tap(action)
      if(wave===3)await fast()
      if(wave===7&&compact){
        await page.setViewportSize({width:height,height:width})
        await capture('landscape-field')
        await visible('beam');await visible('wave')
        await page.setViewportSize({width,height})
      }
    }
    await button('retry').waitFor()
    await capture('result')
    const final=await read()
    assert.equal(final.lastRun,id)
    assert.deepEqual([final.voyage,final.game,final.stats.wins,final.stats.bosses,final.coins,final.gems],[undefined,null,1,3,20,3])
    const bestCs=final.expedition!.bestCs
    assert.ok(bestCs>0&&bestCs<18000)
    assert.deepEqual(final.expedition,{bestWave:9,clears:1,bestStorms:compact?5:0,bestLife:9,bestCs})
    assert.deepEqual([final.stars,final.trials,final.relay,final.receipts,final.adDay,final.dailyDay,final.claimed],
      [Array(12).fill(0),undefined,undefined,[],'','',[]])
    await reload('play')
    await tap('challenge','expedition')
    await capture('records')
    assert.match(await page.locator('.logbook').innerText(),/완주 1회/)
    assert.deepEqual(errors,[])
    log('PASS '+plan.path+' '+JSON.stringify(final.expedition)+' kills='+final.stats.kills+
      ' coins=20 gems=3, '+taps+' taps, no browser errors')
  }catch(error){
    log('FAIL '+taps+' taps '+JSON.stringify(errors)+' '+await page.locator('body').innerText())
    await capture('failure').catch(()=>{})
    throw error
  }finally{await page.close()}
}
const browser=await chromium.launch()
try{
  console.log('Chromium '+browser.version())
  const results=await Promise.allSettled([calm,storm].map(plan=>play(browser,plan)))
  for(const result of results)if(result.status==='rejected')throw result.reason
}finally{await browser.close()}
