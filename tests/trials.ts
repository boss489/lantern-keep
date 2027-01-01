// Real-time mobile Chromium. No seeded saves, private commands or clock overrides.
import { enter } from './entry'
import assert from 'node:assert/strict'
import { chromium, type Browser } from 'playwright'
import { SAVE_KEY, type Profile } from '../src/profile'
import { fogClock } from '../src/engine'
import { TRIALS, trialFor } from '../src/trials'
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
    const response=await page.reload()
    if(process.env.OFFLINE==='1')assert.ok(response?.fromServiceWorker())
    await button(id).waitFor()
    assert.deepEqual({...await read(),revision:0},{...before,revision:0})
  }
  try {
    await enter(page,base)
    assert.ok(await page.evaluate(k=>navigator.maxTouchPoints>0&&!localStorage.getItem(k),SAVE_KEY))
    await tap('challenge'); await capture('entry'); await tap('trials')
    const plans=trialPlans[index].filter(p=>!process.env.TRIAL_STAGE||p.stage===Number(process.env.TRIAL_STAGE))
    assert.ok(plans.length)
    for(const [i,plan] of plans.entries()) {
      const t=trialFor(plan.stage)!
      await tap('trials:'+t.id)
      const start='trial-start:'+t.id
      // During the sheet's entrance translation Chromium can report a
      // 44px button as 43.99997px. Measure the settled hit area at full precision.
      await page.locator('.sheet').evaluate(async sheet=>{
        await Promise.all(sheet.getAnimations().map(animation=>animation.finished))
      })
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
      if(t.escort){
        assert.match(await page.locator('.route').nth(1).innerText(),/파수꾼 2마리/)
        await capture('escort-routes')
      }
      assert.ok((await page.locator('.sheet').innerText()).includes(t.tip))
      await tap('close')
      if(!i&&(!index||t.id===3)){
        if(t.id===3){
          // This star can only reach route 1. Route 2 loses more life,
          // although the final shell arrives on route 1.
          await tap('pad:0');await tap('tower:star');await tap('build')
        }
        if(t.fog){
          // Try the lower road alone before defending the shared stairs.
          await tap('pad:0');await tap('tower:bell');await tap('build')
        }
        if(t.escort){
          // One frost tower downstream lets both guards cast before it can fire.
          await tap('pad:6');await tap('tower:frost');await tap('build')
        }
        if(t.blind) {
          // All the same costs, but placing flower wrongly leaves a blind gap.
          for(const [pad,kind] of [[0,'star'],[1,'star'],[2,'bloom']] as const){
            await tap('pad:'+pad);await tap('tower:'+kind);await tap('build')
          }
          await fast();await tap('wave')
          await button('perk:haste').waitFor()
          await tap('perk:haste')
          await tap('pad:0');await tap('upgrade')
        } else if(t.hunt) {
          for(const order of plan.waves[0]){
            assert.ok(Array.isArray(order))
            await tap('pad:'+order[0]);await tap('tower:'+order[1]);await tap('build')
          }
          await fast();await tap('wave')
          await button('perk:'+plan.perks[0]).waitFor()
          await tap('perk:'+plan.perks[0])
          await tap('pad:'+plan.waves[1][0]);await tap('upgrade')
        } else await fast()
        await tap('wave')
        if(t.escort){await page.waitForTimeout(1530);await capture('escort-cast')}
        if(t.id===3){
          await page.locator('#life').filter({hasText:'8/9'}).waitFor()
          await tap('pause')
          const checkpoint=(await read()).game!
          assert.ok(checkpoint.waveLoss?.hits.length)
          await reload('restart')
          assert.deepEqual((await read()).game,checkpoint)
          await tap('close');await fast()
        }
        await button('retry').waitFor()
        const review=page.locator('.review')
        await review.waitFor()
        const suggested=await review.locator('canvas').getAttribute('data-art')
        assert.ok(t.towers.some(k=>k===suggested))
        if(t.id===3){
          assert.deepEqual(await review.locator('.loss-lanes span').allInnerTexts(),['1번 길 −4','2번 길 −5'])
          const text=await review.innerText()
          assert.match(text,/2번 길 · 4마리 통과/)
          assert.match(text,/깡총이 ×2 · 등딱지 ×1 · 몽실이 ×1/)
          assert.match(text,/이 길에 닿는 별빛탑 0\/1기/)
          assert.doesNotMatch(text,/이어하기 후/)
          log(text.replaceAll('\n',' '))
          const height=index?568:844
          await page.setViewportSize({width:height,height:width})
          await capture('loss-landscape')
          assert.ok(await button('retry').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
          await page.setViewportSize({width,height})
        }
        await capture('loss')
        assert.ok(await button('retry').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
        const loss=await read()
        assert.deepEqual([loss.stats.losses,loss.coins,loss.gems,loss.trials],[1,0,0,undefined])
        await tap('retry')
        const retry=(await read()).game!
        assert.notEqual(retry.id,initial.id)
        assert.deepEqual({...retry,id:initial.id},initial)
        log('loss and free retry restored starting budget and cleared the field')
      }
      if(t.fog){
        assert.match(await page.locator('#fog-clock').innerText(),/맑음 · 4.0초 뒤 안개/)
        await tap('pad:3');await tap('tower:star')
        assert.match(await page.locator('#details').innerText(),/안개 시 −45/)
        await capture('exposed');await tap('deselect')
      }
      if(!t.escort&&!t.fog)await fast()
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
          else{
            await tap('pad:'+order[0]);await tap('tower:'+order[1])
            if(t.fog&&order[1]==='bell')await capture('bell-preview')
            if(t.blind&&order[1]==='star'){
              const details=await page.locator('#details').innerText()
              assert.match(details,/74칸 안 공격 불가/)
              assert.match(details,/사거리 74~103/)
              assert.match(details,/직접 사거리/)
              await capture('blind-preview-'+order[0])
            }
            await tap('build')
          }
        }
        for(const target of plan.focus?.[w]??[]){
          await tap('pad:'+target)
          assert.match(await button('focus').innerText(),/앞선 적/)
          await tap('focus')
          assert.match(await button('focus').innerText(),/술사 우선/)
          assert.equal((await read()).game!.towers.find(t=>t.pad===target)?.focus,'sage')
          await capture('hunt-focus');await tap('deselect')
        }
        if(t.fog&&!w){
          const covered=await page.locator('.pad[aria-label*="별빛탑"][aria-label*="종루 보호"]').count()
          assert.equal(covered,2)
          await capture('covered')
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
        if(t.escort&&w){
          await tap('intel')
          const warnings=await page.locator('.route').allInnerTexts()
          assert.deepEqual(warnings.map(line=>line.includes('파수꾼')),[true,w===2])
          await capture('escort-routes-'+w);await tap('close')
        }
        await tap('wave')
        if(t.fog&&!w){
          await tap('pad:'+(index?3:5))
          const details=page.locator('#details')
          assert.match(await details.innerText(),/사거리 103/)
          await details.filter({hasText:'사거리 58'}).waitFor()
          await capture('fog-range')
          await tap('pad:'+(index?2:3))
          assert.match(await details.innerText(),/사거리 103/)
          await tap('deselect');await fast()
        }
        if(t.escort&&!w){
          await page.waitForTimeout(index?1250:450)
          await capture(index?'escort-warning':'escort-block')
          await fast()
        }
        if(w===1){
          if(t.fog){
            await page.waitForFunction(()=>/^안개 · [34]/.test(document.querySelector('#fog-clock')?.textContent??''))
          }else await page.waitForTimeout(1500)
          await capture('battle-'+t.id)
          if(t.id===5||t.id===6||t.escort||t.fog||t.hunt||t.blind){
            await tap('pause');await reload('restart')
            if(t.fog){
              const run=(await read()).game!,clock=fogClock(run)!
              assert.ok(clock.active)
              assert.ok((await page.locator('.sheet').innerText()).includes('안개 · '+clock.seconds.toFixed(1)+'초 뒤 맑음'))
              log('fog resumed at '+run.time.toFixed(2)+'s with '+clock.seconds+'s left')
            }
            if(t.hunt){
              assert.equal((await read()).game!.towers.filter(t=>t.focus==='sage').length,1)
              log('target priority survived mid-wave reload')
            }
            await capture('resume-'+t.id)
            if(index){
              const snapshot=await read()
              if(t.escort){
                const guards=snapshot.game!.enemies.filter(e=>e.kind==='guard'&&e.ability>0)
                const wards=snapshot.game!.enemies.filter(e=>e.barrier>0)
                assert.ok(guards.length&&wards.length)
                log('backup at '+snapshot.game!.time.toFixed(2)+'s, '+guards.length+' charging, '+wards.length+' shielded')
              }
              await tap('settings')
              const file=page.waitForEvent('download')
              await tap('export')
              const backup=await file
              await tap('pause');await tap('leave');await tap('home')
              await tap('settings')
              await page.locator('#file').setInputFiles(await backup.path())
              await tap('import-ok');await button('restart').waitFor()
              assert.deepEqual({...await read(),revision:0},{...snapshot,revision:0})
              log(t.name+' mid-wave backup imported with '+Object.keys(snapshot.trials??{}).length+' previous medals')
            }
            await tap('close');await fast()
          }
        }
        if(w<2){
          const perk='perk:'+plan.perks[w]
          await button(perk).waitFor()
          if((t.id===9||t.fog)&&!w){await reload(perk);await tap(perk);await fast()}
          else await tap(perk)
        }
      }
      await button('retry').waitFor()
      assert.equal(await page.locator('.review').count(),0)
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
      if(t.blind)assert.equal(r.bestSpent,index?421:396)
      if(t.hunt)assert.equal(r.bestSpent,396)
      if(t.fog)assert.equal(r.bestSpent,index?421:456)
      if(t.escort){
        assert.ok(p.seen.includes('guard'))
        assert.equal(r.bestSpent,index?445:420)
      }
      if(t.id===3&&plans.length===1){
        await tap('retry');await fast();await tap('wave')
        await button('retry').waitFor()
        assert.match(await page.locator('.review').innerText(),/별빛탑 미배치/)
        assert.match(await page.locator('.result').innerText(),/최고 금메달/)
        await capture('retained')
        await reload('play')
        const after=await read()
        assert.deepEqual([after.trials,after.coins,after.gems,after.stats.losses],[p.trials,p.coins,p.gems,p.stats.losses+1])
        log('another defeat and reload kept gold, best spend, wins and balances')
      }
      if(i+1<plans.length) await tap('trials:'+t.id)
    }
    await reload('play');await tap('challenge')
    assert.ok((await button('trials').innerText()).includes(plans.length+'/'+TRIALS.length))
    await tap('trials');await tap('trials:'+plans.at(-1)!.stage);await capture('records')
    if(index) {
      const includesFog=plans.some(p=>trialFor(p.stage)?.fog)
      await page.setViewportSize({width:568,height:320})
      if(includesFog){
        await tap('trials:10');await capture('fog-landscape')
        await tap('trial-start:10');await tap('pad:7');await tap('tower:bell');await tap('build')
        await tap('wave');await page.locator('#fog-clock').filter({hasText:/^안개/}).waitFor()
        await capture('fog-landscape-battle')
        await tap('pause');await tap('leave');await tap('home')
        await tap('challenge');await tap('trials')
      }
      await tap('trials:9');await capture('landscape')
      await tap('trial-start:9');await tap('pad:0');await tap('tower:volt');await tap('build')
      await tap('wave');await page.waitForTimeout(1900);await capture('landscape-battle')
      await tap('pause');await tap('restart');await tap('retry')
      assert.equal((await read()).game!.spent,0)
      await tap('pause');await tap('leave');await tap('home')
      await reload('play')
      assert.equal((await read()).gems,plans.length*3)
      if(includesFog){
        await tap('book');await tap('enemies');await tap('enemies:eclipse');await tap('practice:12')
        await tap('tower:bell')
        assert.match(await page.locator('#details').innerText(),/캠페인 1-1/)
        await capture('bell-locked')
        await tap('pause');await tap('leave');await tap('home')
      }
    }
    assert.deepEqual(errors,[])
    log('PASS native speed controls, '+plans.length*3+' waves, '+taps+' taps, 0 errors')
  } catch(error) {
    log('FAIL '+taps+' taps '+JSON.stringify(errors)+' '+await page.locator('body').innerText())
    await capture('failure').catch(()=>{})
    throw error
  } finally {await page.close()}
}
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})
try {
  console.log('Chromium '+browser.version())
  const results=await Promise.allSettled(trialPlans.map((_,i)=>play(browser,i)))
  for(const r of results)if(r.status==='rejected')throw r.reason
} finally {await browser.close()}
