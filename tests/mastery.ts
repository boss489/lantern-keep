// A v1 legacy-shaped backup is imported through the normal player UI.
// All battles, loss/retry, navigation and claim actions use real touch.
import assert from 'node:assert/strict'
import { chromium, type Browser } from 'playwright'
import { enter } from './entry'
import { newProfile, ProfileStore, SAVE_KEY, type Profile } from '../src/profile'
import { orders } from './strategies'

async function run(browser:Browser,width:number){
  const small=width===320
  const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:1,
    viewport:{width,height:small?568:844},locale:'ko-KR',timezoneId:'Asia/Seoul'})
  page.setDefaultTimeout(45000)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status())})
  const button=(id:string)=>page.locator('[data-do="'+id+'"]:not([inert] *)').first()
  const read=():Promise<Profile>=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).profile,SAVE_KEY)
  let taps=0
  const tap=async(id:string)=>{await button(id).tap();taps++}
  const shot=async(name:string)=>page.screenshot({path:(process.env.SCREENSHOT_DIR??'.local')+'/mastery-'+width+'-'+name+'.png',animations:'disabled'})
  const fast=async()=>{await tap('speed');await tap('speed');assert.equal(await button('speed').innerText(),'3×')}
  const reload=async(id:string)=>{const response=await page.reload();if(process.env.OFFLINE==='1')assert.ok(response?.fromServiceWorker());await button(id).waitFor()}
  const log=(line:string)=>console.log('[mastery/'+width+'] '+line)
  try{
    await enter(page,process.env.BASE_URL??'http://127.0.0.1:5223/')
    assert.ok(await page.evaluate(()=>navigator.maxTouchPoints>0))
    const legacy=newProfile()
    legacy.stars=[2,3,3,3,3,small?3:1,3,3,3,3,3,3]
    legacy.tutorial=true;legacy.coins=500;legacy.gems=45
    legacy.stats.wins=12;legacy.claimed=['welcome','chapter1','chapter2','guardian']
    delete legacy.settings.music
    const store=new ProfileStore({getItem:()=>null,setItem:()=>{}})
    const save=store.export(legacy)
    await tap('settings')
    await page.locator('#file').setInputFiles({name:'legacy-v1.json',mimeType:'application/json',buffer:Buffer.from(save)})
    await tap('import-ok')
    assert.deepEqual({...await read(),revision:0},legacy)
    assert.match(await page.locator('.depart').innerText(),/1-1 이슬 오솔길/)
    assert.match(await page.locator('.frontier').innerText(),small?/완벽 방어 11\/12/:/완벽 방어 10\/12/)
    assert.match(await page.locator('.depart').innerText(),/최대 \+10코인/)
    await shot('legacy-goal')
    // A different chapter has a short action back to the actual goal.
    await tap('chapter:1');assert.match(await button('frontier').innerText(),/별 3개 목표/)
    assert.ok(await button('frontier').evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}))
    await shot('goal-shortcut');await tap('frontier')
    await tap('missions')
    assert.ok(await button('claim:perfect1').isDisabled())
    assert.ok(await button('claim:perfect3').isEnabled())
    if(!small)assert.ok(await button('claim:perfect2').isDisabled())
    await tap('frontier');await button('play').waitFor()
    await tap('play');assert.equal((await read()).game!.stage,1)
    if(!small) {
      await fast();await tap('wave');await button('retry').waitFor()
      assert.match(await page.locator('.result').innerText(),/최고 별 2개 유지/)
      const failed=await read()
      assert.deepEqual([failed.coins,failed.gems,failed.stars[0],failed.stats.losses],[500,45,2,1])
      await shot('loss-keeps-best');await tap('retry')
    }
    await fast()
    const plan=orders(1,'star')
    for(let w=1;w<=4;w++){
      while(plan.length){
        const order=plan[0]
        await tap('pad:'+order.pad)
        if(order.level===1)await tap('tower:'+order.kind)
        const action=order.level===1?'build':'upgrade'
        if(await button(action).isDisabled()){await tap('deselect');break}
        await tap(action);plan.shift()
      }
      await tap('wave')
      if(w===1) {
        await page.waitForTimeout(1200);await tap('pause')
        const checkpoint=(await read()).game!
        assert.ok(checkpoint.time>0)
        await reload('restart');assert.deepEqual((await read()).game,checkpoint)
        await tap('close');await fast()
      }
      if(w<4)await tap('perk:power')
    }
    await button('retry').waitFor()
    const won=await read()
    assert.deepEqual([won.coins,won.gems,won.stars[0],won.stats.wins],[530,45,3,13])
    assert.match(await page.locator('.result').innerText(),/최고 기록 2→3 · 추가 코인 \+10/)
    await shot('replay-win')
    if(small){
      assert.match(await page.locator('.mastery-result').innerText(),/완벽 방어 12\/12 · 별 36\/36/)
      await tap('campaign-awards')
    }else{
      assert.match(await button('next').innerText(),/별 3개 목표 2-2/)
      await tap('next');assert.equal((await read()).game!.stage,6)
      await tap('pause');await tap('leave');await tap('home')
      assert.match(await page.locator('.depart').innerText(),/2-2 산호 고리/)
      await tap('missions')
    }
    await tap('claim:perfect1')
    const claimed=await read()
    assert.deepEqual([claimed.coins,claimed.gems,claimed.masteryClaimed],[570,47,[1]])
    assert.deepEqual(claimed.claimed,legacy.claimed)
    assert.ok(await button('claim:perfect1').isDisabled())
    await shot('claimed')
    await tap('close');await reload('play')
    await tap('missions');assert.ok(await button('claim:perfect1').isDisabled())
    assert.deepEqual({...await read(),revision:0},{...claimed,revision:0})
    await tap('close');await tap('settings')
    const download=page.waitForEvent('download');await tap('export');const backup=await download
    await page.locator('#file').setInputFiles(await backup.path());await tap('import-ok')
    assert.deepEqual({...await read(),revision:0},{...claimed,revision:0})
    assert.deepEqual(errors,[])
    log('PASS actual four-wave replay, 3 stars, '+(small?'all 36 stars and rewards':'next imperfect stage and loss preserved')+', one-time regional reward and file restore, '+taps+' touches, 0 errors')
  }catch(e){log('FAIL '+taps+' touches '+JSON.stringify(errors));await shot('failure').catch(()=>{});throw e}
  finally{await page.close()}
}
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})
try{
  console.log('Chromium '+browser.version())
  const results=await Promise.allSettled([320,390].map(w=>run(browser,w)))
  for(const r of results)if(r.status==='rejected')throw r.reason
}finally{await browser.close()}
