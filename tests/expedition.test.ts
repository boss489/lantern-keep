import test from 'node:test'
import assert from 'node:assert/strict'
import { build, choose, createGame, damage, sell, startWave, step, upgrade, validGame } from '../src/engine'
import { BONUS, GATES, HARBOR, START, STORMS, SUPPLY, WATCHES, cleared, formation, turnBeam } from '../src/expedition'
import { activeGame, checkpointExpedition, finish, newProfile, ProfileStore, SAVE_KEY, type Profile } from '../src/profile'
import { stageFor } from '../src/relay'
import { emptyTraining } from './strategies'
import { calm, chain, storm, type Plan, type Purchases } from './voyages'
import type { Game } from '../src/model'

let serial = 0
function embark(p: Profile) {
  const game = createGame(HARBOR.id,'expedition',{power:5,life:5,gold:5},'sea-'+ ++serial,'2027-01-02',8)
  p.voyage = { game, docked:false }
  return game
}
function memory() {
  const data = new Map<string,string>()
  const storage = { getItem:(k:string)=>data.get(k)??null, setItem:(k:string,v:string)=>data.set(k,v) }
  return { data, store:new ProfileStore(storage), other:new ProfileStore(storage) }
}
function buy(g: Game, orders: Purchases) {
  for (const order of orders) assert.ok(typeof order==='number' ? upgrade(g,order) : build(g,...order))
}
function sail(p: Profile, plan: Plan, limit=9) {
  const g=embark(p)
  if (plan.lower) assert.ok(turnBeam(g))
  for (const orders of plan.orders.slice(0,limit)) {
    buy(g,orders)
    assert.ok(startWave(g))
    step(g,120)
    assert.ok(validGame(g))
    if (g.phase!=='choice' || g.wave===limit) break
    checkpointExpedition(p,g)
    assert.ok(choose(g,g.choices.includes('power')?'power':plan.path))
  }
  return g
}

test('nine watches, five independent forks, three gated bosses and unchanged palace',()=>{
  assert.equal(WATCHES.length,9)
  assert.equal(STORMS,5)
  const original=structuredClone(HARBOR)
  for (const [i,w] of WATCHES.entries()) {
    assert.equal(!!w.bossHealth,GATES.includes(i+1))
    assert.equal(!!w.storm,i!==0&&!w.bossHealth)
    for(const f of [w.calm,w.storm]){
      if(!f) continue
      assert.ok(f.wave.every(Boolean) && f.wave.length<=32 && f.gap>0)
      assert.equal(f.wave.length%f.group,0)
      assert.equal(f.wave.filter(k=>['crown','tide','eclipse'].includes(k)).length,Number(!!w.bossHealth))
    }
  }
  const p=newProfile(),g=sail(p,storm)
  assert.ok(!startWave(g)&&!turnBeam(g)&&!choose(g,'storm'))
  assert.deepEqual(stageFor(g).waves,WATCHES.map(w=>(w.storm??w.calm).wave))
  assert.deepEqual(HARBOR,original)
  assert.throws(()=>createGame(1,'expedition',emptyTraining,'x','2027-01-02',0))
})

for (const [label,plan] of [['calm star/frost',calm],['storm volt/bloom',chain],['storm mixed',storm]] as const) {
  test(label+' · fixed economy, all checkpoints, backup replay and single settlement',()=>{
    const {store}=memory()
    let p=store.load()
    let g=embark(p)
    assert.deepEqual(g.training,emptyTraining)
    assert.deepEqual([g.life,g.gold,g.light],[9,START,undefined])
    assert.equal(build(g,0,'bell'),false)
    if(plan.lower) assert.ok(turnBeam(g))
    for(const [i,orders] of plan.orders.entries()){
      buy(g,orders)
      const budget=g.gold
      assert.ok(startWave(g))
      step(g,3.141)
      assert.equal(g.gold,budget)
      assert.ok(store.save(p))
      const direct=structuredClone(g)
      step(direct,90)
      p=store.import(p,store.export(p))!
      g=activeGame(p)!
      step(g,90)
      assert.deepEqual(g,direct)
      assert.ok(validGame(g))
      assert.equal(cleared(g),i+1)
      if(i===8) break
      const extra=g.beacon!.storms.includes(i+1)?BONUS:0
      assert.equal(g.gold,budget+SUPPLY+extra)
      assert.equal(checkpointExpedition(p,g),Number(GATES.includes(i+1)))
      assert.equal(checkpointExpedition(p,g),0)
      assert.ok(store.save(p))
      p=store.load()
      g=activeGame(p)!
      assert.equal(p.expedition?.bestWave,i+1)
      assert.equal(p.gems,Math.floor((i+1)/3))
      assert.equal(checkpointExpedition(p,g),0)
      const option=WATCHES[i+1].storm?plan.path:'power'
      assert.ok(!choose(g,option==='power'?'storm':'power'))
      assert.ok(choose(g,option))
      assert.ok(!choose(g,option)&&validGame(g))
    }
    assert.equal(g.phase,'won')
    assert.equal(g.bosses,3)
    assert.equal(g.life,plan.life)
    assert.ok(g.time<180)
    assert.ok(store.save(p))
    p=store.load()
    assert.equal(finish(p,activeGame(p)!)?.gems,1)
    assert.ok(store.save(p))
    p=store.load()
    assert.equal(finish(p,g),null)
    assert.deepEqual([p.coins,p.gems,p.stats.bosses,p.stats.wins,p.voyage],[20,3,3,1,undefined])
    assert.deepEqual(p.expedition,{bestWave:9,clears:1,bestStorms:plan===calm?0:5,bestLife:plan.life,bestCs:Math.round(g.time*100)})
    assert.deepEqual([p.training,p.receipts,p.claimed,p.stars,p.adDay,p.dailyDay,p.trials,p.relay],
      [emptyTraining,[],[],Array(12).fill(0),'','',undefined,undefined])
  })
}

test('lit pads, cooldown is 150 ticks, no speed or save advantage, beam direction affects survival',()=>{
  const p=newProfile(),g=embark(p)
  buy(g,[[2,'star'],[4,'star']])
  const power=()=>g.towers.map(t=>damage(g,t))
  assert.deepEqual(power(),[30,20])
  assert.ok(turnBeam(g))
  assert.deepEqual(power(),[20,30])
  assert.ok(turnBeam(g)&&startWave(g)&&turnBeam(g))
  step(g,2.98)
  assert.ok(!turnBeam(g)&&validGame(g))
  assert.equal(g.beacon!.cooldown,1)
  const copy=structuredClone(g)
  step(g,.02)
  step(copy,.01);step(copy,.01)
  assert.deepEqual(copy,g)
  assert.ok(turnBeam(g))
  const failure=sail(newProfile(),{...storm,lower:false})
  assert.equal(failure.phase,'lost')
  assert.equal(cleared(failure),7)
})

test('paired arrivals, barriers, rush and the frost counter depend on the selected route',()=>{
  const g=sail(newProfile(),storm,1)
  assert.ok(choose(g,'storm')&&startWave(g))
  step(g,.02)
  assert.deepEqual(g.enemies.map(e=>e.path),[0,1])
  assert.equal(g.spawned,2)
  const barrier=sail(newProfile(),storm,3)
  assert.ok(choose(barrier,'storm')&&startWave(barrier))
  step(barrier,.02)
  assert.ok(barrier.enemies[0].barrier===Math.ceil(barrier.enemies[0].maxHp/2))
  const rush=sail(newProfile(),storm,4)
  assert.ok(choose(rush,'storm')&&startWave(rush))
  step(rush,.02)
  const dash=rush.enemies[0]
  assert.equal(dash.distance,85*1.5*.02)
  const before=dash.distance
  dash.slow=1
  step(rush,.02)
  assert.ok(Math.abs(dash.distance-before-85*.55*.02)<1e-8)
  assert.equal(formation(rush,4),WATCHES[4].storm)
})

test('loss and restart preserve gates, a failed storm is not a clear, record ranks storms then life',()=>{
  const p=newProfile()
  p.stars.fill(3)
  p.relay={legs:[{stars:3,cs:5000}],bestStars:0,bestCs:0,clears:0}
  p.trials={3:{medal:3,wins:1,bestSpent:371}}
  p.dailyDay='2027-01-01'
  const before=structuredClone(p)
  let g=embark(p)
  assert.ok(startWave(g));step(g,90)
  assert.equal(g.phase,'lost')
  assert.equal(finish(p,g)?.coins,0)
  assert.ok(!Object.hasOwn(p,'expedition'))
  g=sail(p,calm,3)
  assert.equal(checkpointExpedition(p,g),1)
  assert.ok(choose(g,'storm'))
  for(const t of g.towers.slice()) assert.ok(sell(g,t.pad))
  assert.ok(startWave(g));step(g,90)
  assert.equal(g.phase,'lost')
  assert.equal(finish(p,g)?.gems,0)
  assert.equal(p.gems,1)
  assert.equal(p.expedition?.bestWave,3)
  let bestCs=0
  for(const [i,plan] of [calm,chain,storm,chain,calm].entries()){
    const run=sail(p,plan)
    assert.equal(finish(p,run)?.gems,i===0?1:0)
    assert.equal(finish(p,run),null)
    assert.equal(p.gems,3)
    assert.equal(p.coins,20*(i+1))
    if(i<3)bestCs=Math.round(run.time*100)
    assert.deepEqual(p.expedition,{bestWave:9,bestCs,clears:i+1,bestStorms:i?5:0,bestLife:i===1?5:9})
  }
  assert.deepEqual([p.stars,p.relay,p.trials,p.dailyDay],[before.stars,before.relay,before.trials,before.dailyDay])
})

test('v1 without optional fields, parking alongside a trial, stale write and mirror recovery',()=>{
  const {data,store,other}=memory()
  const old=store.load()
  delete old.settings.music
  const p=store.import(old,store.export(old))!
  assert.deepEqual(p,{...old,revision:1})
  const g=sail(p,storm,3)
  checkpointExpedition(p,g)
  p.voyage!.docked=true
  assert.equal(activeGame(p),null)
  assert.ok(store.save(p))
  const stale=other.load()
  assert.equal(stale.game,null)
  p.game=createGame(3,'trial',emptyTraining,'legacy','2027-01-02',3)
  startWave(p.game);step(p.game,100)
  assert.ok(store.save(p))
  assert.equal(activeGame(p),p.game)
  assert.ok(!other.save(stale))
  assert.equal(other.status,'stale')
  data.set(SAVE_KEY,'bad')
  const loaded=store.load()
  assert.equal(store.status,'recovered')
  assert.deepEqual(loaded,p)
  assert.ok(finish(loaded,loaded.game!))
  loaded.voyage!.docked=false
  assert.deepEqual(activeGame(loaded),g)
  assert.equal(checkpointExpedition(loaded,g),0)
  assert.equal(loaded.gems,1)
})

test('invalid forks, gates, economy, cooldown and record backups never overwrite a valid v1 save',()=>{
  const {store}=memory(), p=store.load()
  const g=sail(p,storm,3)
  checkpointExpedition(p,g)
  assert.ok(store.save(p))
  for(const patch of [
    {stage:4},{beacon:undefined},{light:{used:false,left:0}},{training:{...emptyTraining,gold:1}},
    {choices:['storm','calm']},{perks:['haste']},{bosses:0},{gold:9999},{spawned:1},
    ...[{storms:[3]},{storms:[2,2]},{storms:[2,4]},{cooldown:1},{lower:3},{storms:null}]
      .map(update=>({beacon:{...g.beacon,...update}})),
  ]){
    const invalid={...p,voyage:{game:{...g,...patch},docked:false}} as Profile
    assert.equal(store.import(p,store.export(invalid)),null)
  }
  for(const patch of [{bestWave:10},{bestWave:9},{clears:1},{bestLife:2},{bestStorms:6},{bestCs:55}]){
    const invalid={...p,expedition:{...p.expedition!,...patch}}
    assert.equal(store.import(p,store.export(invalid)),null)
  }
  assert.deepEqual(store.load(),p)
})

test('all 32 itineraries can finish with free towers, even without timed beam changes',()=>{
  for(let mask=0;mask<2**STORMS;mask++){
    const g=embark(newProfile())
    const queue=storm.orders.flat()
    turnBeam(g)
    let fork=0
    for(let i=0;i<WATCHES.length;i++){
      while(queue.length){
        const order=queue[0]
        if(!(typeof order==='number'?upgrade(g,order):build(g,...order)))break
        queue.shift()
      }
      assert.ok(startWave(g))
      step(g,90)
      assert.ok(validGame(g))
      if(g.phase!=='choice')break
      const choice=WATCHES[i+1].storm ? (mask & (1<<fork++))?'storm':'calm' : 'power'
      assert.ok(choose(g,choice))
    }
    assert.equal(g.phase,'won','itinerary '+mask)
    assert.equal(fork,5)
    assert.ok(g.time<180)
  }
})

test('on equal storm count and life the shortest active simulation wins, without extra gems',()=>{
  const p=newProfile()
  const first=sail(p,calm)
  assert.ok(finish(p,first))
  const second=sail(p,{...calm,lower:true})
  assert.ok(first.time!==second.time)
  assert.equal(finish(p,second)?.gems,0)
  assert.equal(p.expedition?.bestCs,Math.round(Math.min(first.time,second.time)*100))
  assert.equal(p.gems,3)
})

test('boss resupply and repairs are mutually exclusive, capped and consumed once',()=>{
  const full=sail(newProfile(),calm,2)
  const budget=full.gold
  assert.deepEqual(full.choices,['power','reach','gold'])
  assert.ok(!choose(full,'mend')&&choose(full,'gold')&&!choose(full,'gold'))
  assert.equal(full.gold,budget+70)
  assert.ok(validGame(full))
  const damaged=sail(newProfile(),chain,5)
  assert.equal(damaged.life,7)
  assert.deepEqual(damaged.choices,['power','reach','mend'])
  assert.ok(!choose(damaged,'gold')&&choose(damaged,'mend')&&!choose(damaged,'mend'))
  assert.equal(damaged.life,9)
  assert.ok(validGame(damaged))
})
