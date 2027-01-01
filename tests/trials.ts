// Real-time mobile Chromium. No seeded saves, private commands or clock overrides.
import { enter } from './entry'
import assert from 'node:assert/strict'
import { chromium, type Browser } from 'playwright'
import { SAVE_KEY, type Profile } from '../src/profile'
import { trialFor } from '../src/trials'
import { emptyTraining, trialPlans } from './strategies'

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5223/'
const dir = process.env.SCREENSHOT_DIR ?? '.local'
async function play(browser:Browser, index:number) {
  const width = index ? 320 : 390
  const page = await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:1,
    viewport:{width,height:index?568:844},locale:'ko-KR',timezoneId:'Asia/Seoul'})
  page.setDefaultTimeout(20000)
  const errors:string[]=[]
  page.on('pageerror', e=>errors.push(e.message))
  page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()) })
  page.on('response', r=>{ if(r.status()>=400) errors.push(r.status()+' '+r.url()) })
  const read=():Promise<Profile>=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).profile,SAVE_KEY)
  const button=(id:string)=>page.locator('[data-do="'+id+'"]:not([inert] *)').first()
  let taps=0
  const tap=async(id:string)=>{await button(id).tap();taps++}
  const fast=async()=>{await tap('speed');await tap('speed');assert.equal(await button('speed').innerText(),'3×')}
  const log=(message:string)=>console.log('[trial/'+width+'] '+message)
  const capture=async(name:string)=>{
    await page.screenshot({path:dir+'/trial-'+width+'-'+name+'.png',animations:'disabled'})
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll<HTMLElement>('.sheet,main,.towers')]
      .every(el=>el.scrollWidth<=el.clientWidth+1)),name+' overflow')
  }
  const reload=async(id:string)=>{
    const before=await read()
    await page.reload()
    await button(id).waitFor()
    assert.deepEqual({...await read(),revision:0},{...before,revision:0})
  }
  try {
    await enter(page,base)
    assert.ok(await page.evaluate(k=>navigator.maxTouchPoints>0&&!localStorage.getItem(k),SAVE_KEY))
    await tap('challenge'); await capture('entry'); await tap('trials')
    for(const [i,plan] of trialPlans[index].entries()) {
      const t=trialFor(plan.stage)!
      await tap('trials:'+t.id)
      const start='trial-start:'+t.id
      assert.ok(await button(start).evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.height>=44&&r.bottom<=innerHeight-12&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }))
      await capture('preview-'+t.id)
      await tap(start)
      const initial=(await read()).game!
      assert.deepEqual([initial.mode,initial.stage,initial.gold,initial.spent,initial.light],['trial',t.id,t.gold,0,undefined])
      assert.deepEqual(await page.locator('[data-do^="tower:"]').evaluateAll(els=>els.map(el=>el.getAttribute('data-do'))),
        t.towers.map(k=>'tower:'+k))
      await tap('intel')
      assert.ok((await page.locator('.sheet').innerText()).includes(t.tip))
      await tap('close')
      if(!i&&!index){
        await fast();await tap('wave');await button('retry').waitFor()
        await capture('loss')
        const loss=await read()
        assert.deepEqual([loss.stats.losses,loss.coins,loss.trials],[1,0,undefined])
        await tap('retry')
        const retry=(await read()).game!
        assert.notEqual(retry.id,initial.id)
        assert.deepEqual({...retry,id:initial.id},initial)
        log('loss and free retry restored starting budget and cleared the field')
      }
      await fast()
      for(const [w,orders] of plan.waves.entries()) {
        assert.equal(await page.locator('#wave').innerText(),'웨이브 '+(w+1)+'/3')
        if(t.charged) {
          const actual=await page.locator('.pad[aria-label*="번개 표식"]').evaluateAll(els=>
            els.map(el=>Number(el.getAttribute('data-do')!.split(':')[1])))
          assert.deepEqual(actual,t.charged[w])
          await capture('charge-'+w)
        }
        for(const order of orders){
          if(typeof order==='number'){await tap('pad:'+order);await tap('upgrade')}
          else{await tap('pad:'+order[0]);await tap('tower:'+order[1]);await tap('build')}
        }
        if(!index&&t.id===3&&w===2){
          await tap('pad:2')
          assert.match(await page.locator('#trial-meter').innerText(),/강화 시 은메달/)
          await capture('warning');await tap('deselect')
          await tap('pad:1');await tap('tower:star')
          assert.ok(await button('build').isDisabled())
          await tap('deselect')
        }
        if(t.id===6){
          const prism=(await read()).game!.towers.find(t=>t.kind==='prism')!
          assert.equal(prism.level,Math.min(w+1,index?2:3))
          // Upgrade confirmations briefly occupy the same line.
          await page.locator('#details [role="status"]').waitFor({state:'hidden'})
          assert.ok((await page.locator('#details').innerText()).includes(index&&!w?'광선 1줄':'광선 2줄'))
          if(!w){
            await tap('pad:8');await tap('tower:prism')
            assert.equal(await button('build').innerText(),'탑 수 제한')
            assert.ok(await button('build').isDisabled())
            await tap('deselect')
            await tap('pad:'+prism.pad)
            assert.match(await page.locator('#details').innerText(),/폭 28→36/)
            await capture('prism-upgrade')
            await tap('deselect')
          }
          await capture('links-'+w)
        }
        if(t.noUpgrade&&!w){
          await tap('pad:1')
          assert.ok(await button('upgrade').isDisabled())
          await capture('no-upgrade');await tap('deselect')
        }
        await tap('wave')
        if(w===1){
          await page.waitForTimeout(1500)
          await capture('battle-'+t.id)
          if(t.id===5||t.id===6){
            await tap('pause');await reload('restart')
            await capture('resume-'+t.id)
            if(index){
              const snapshot=await read()
              await tap('settings')
              const file=page.waitForEvent('download')
              await tap('export')
              const backup=await file
              await tap('pause');await tap('leave');await tap('home')
              await tap('settings')
              await page.locator('#file').setInputFiles(await backup.path())
              await tap('import-ok');await button('restart').waitFor()
              assert.deepEqual({...await read(),revision:0},{...snapshot,revision:0})
              log(t.name+' mid-wave backup imported with previous medals')
            }
            await tap('close');await fast()
          }
        }
        if(w<2){
          const perk='perk:'+plan.perks[w]
          await button(perk).waitFor()
          if(t.id===9&&!w){await reload(perk);await tap(perk);await fast()}
          else await tap(perk)
        }
      }
      await button('retry').waitFor()
      await capture('result-'+t.id)
      const p=await read()
      assert.equal(p.game,null)
      assert.equal(p.stats.wins,i+1)
      assert.equal(p.coins,20*(i+1))
      assert.equal(p.gems,3*(i+1))
      const r=p.trials![t.id]!
      assert.ok(r.medal===3&&r.bestSpent<=t.par&&r.wins===1)
      assert.deepEqual([p.stars,p.training,p.receipts,p.claimed,p.adDay,p.dailyDay,p.relay],
        [Array(12).fill(0),emptyTraining,[],[],'','',undefined])
      log(t.name+' '+JSON.stringify(r)+' coins='+p.coins+' gems='+p.gems+' kills='+p.stats.kills)
      if(i+1<trialPlans[index].length) await tap('trials:'+t.id)
    }
    await reload('play');await tap('challenge')
    assert.match(await button('trials').innerText(),/5\/5/)
    await tap('trials');await capture('records')
    if(index) {
      await page.setViewportSize({width:568,height:320})
      await tap('trials:9');await capture('landscape')
      await tap('trial-start:9');await tap('pad:0');await tap('tower:volt');await tap('build')
      await tap('wave');await page.waitForTimeout(1900);await capture('landscape-battle')
      await tap('pause');await tap('restart');await tap('retry')
      assert.equal((await read()).game!.spent,0)
      await tap('pause');await tap('leave');await tap('home')
      await reload('play')
      assert.equal((await read()).gems,15)
    }
    assert.deepEqual(errors,[])
    log('PASS native 3×, 15 waves, '+taps+' taps, 0 errors')
  } catch(error) {
    log('FAIL '+taps+' taps '+JSON.stringify(errors)+' '+await page.locator('body').innerText())
    await capture('failure').catch(()=>{})
    throw error
  } finally {await page.close()}
}
const browser=await chromium.launch()
try {
  console.log('Chromium '+browser.version())
  const results=await Promise.allSettled(trialPlans.map((_,i)=>play(browser,i)))
  for(const r of results)if(r.status==='rejected')throw r.reason
} finally {await browser.close()}
