import assert from 'node:assert/strict'
import test from 'node:test'
import { build, choose, createGame, damage, fogClock, interval, minimumRange, nextTarget, range, sell, sheltered, startWave, step, toggleFocus, upgrade, validGame } from '../src/engine'
import { STAGES } from '../src/maps'
import { canUseBell, finish, newProfile, ProfileStore } from '../src/profile'
import { stageFor } from '../src/relay'
import { TRIALS, trialFor } from '../src/trials'
import { emptyTraining, trialPlans, type TrialPlan } from './strategies'

let serial = 0
const fresh = (id: number) => createGame(id, 'trial', { gold: 5, life: 5, power: 5 },
  'trial-' + ++serial, '2027-01-01', id)
const memory = () => {
  const data = new Map<string, string>()
  return new ProfileStore({ getItem: k => data.get(k) ?? null, setItem: (k,v) => { data.set(k,v) } })
}

function play(plan: TrialPlan) {
  const store = memory()
  const p = store.load()
  let g = fresh(plan.stage)
  assert.deepEqual(g.training, emptyTraining)
  for (const [i, orders] of plan.waves.entries()) {
    for (const order of orders) assert.ok(typeof order === 'number' ? upgrade(g, order) : build(g, ...order))
    for(const pad of plan.focus?.[i]??[])assert.ok(toggleFocus(g,pad))
    assert.ok(startWave(g))
    step(g, 2.3)
    const copy = structuredClone(g)
    step(copy, 90)
    p.game = g
    assert.ok(store.save(p))
    g = store.load().game!
    step(g, 90)
    assert.deepEqual(g, copy)
    assert.ok(validGame(g))
    if (i < plan.perks.length) {
      assert.ok(!choose(g, 'mend'))
      assert.ok(choose(g, plan.perks[i]))
    }
  }
  assert.equal(g.phase, 'won')
  return g
}

for (const t of TRIALS) {
  test(t.name + ' · 두 가지 무피해 금메달 배치와 웨이브별 복원, 빈 전장 패배', () => {
    assert.equal(stageFor(fresh(t.id)), t)
    assert.notDeepEqual(t.waves, STAGES[t.id-1].waves)
    assert.ok(t.waves.every(w => w.length && !(w.length % t.group) && w.every(Boolean)))
    for (const plans of trialPlans) {
      const g = play(plans.find(a => a.stage === t.id)!)
      assert.equal(g.life, 9)
      assert.equal(g.stars, 3)
      assert.ok(g.spent! <= t.par)
      assert.ok(t.towers.every(k => g.towers.some(tw => tw.kind === k && tw.shots)))
    }
    const p = newProfile()
    const lost = p.game = fresh(t.id)
    startWave(lost)
    step(lost, 90)
    assert.equal(lost.phase, 'lost')
    assert.equal(finish(p,lost)?.coins, 0)
    assert.equal(p.trials, undefined)
  })
}

test('탑 종류와 수, 강화 제한은 전투 중에도 적용되고 판매해도 지출은 유지', () => {
  const g = fresh(3)
  assert.ok(!build(g, 0, 'frost'))
  for (const i of [2,3,4]) assert.ok(build(g,i,'star'))
  startWave(g)
  step(g,90)
  choose(g,'power')
  assert.ok(g.gold >= 70 && !build(g,0,'star'))
  assert.ok(sell(g,2) && build(g,2,'star'))
  assert.equal(g.spent,280)
  const sea = fresh(5)
  build(sea,0,'bloom')
  startWave(sea)
  assert.ok(!upgrade(sea,0))
  assert.equal(sea.spent,95)
  assert.ok(!build(sea,1,'volt'))
})

test('번개 표식은 웨이브마다 이동하고 두 적이 동시에 등장하며 서리 없는 별빛은 발사하지 않음', () => {
  const g = fresh(9)
  build(g,1,'volt')
  build(g,2,'volt')
  assert.deepEqual(g.towers.map(t => damage(g,t)),[46,23])
  startWave(g)
  step(g,.02)
  assert.equal(g.spawned,2)
  assert.deepEqual(g.enemies.map(e=>e.path),[1,0])
  step(g,90)
  choose(g,'reach')
  assert.deepEqual(g.towers.map(t => damage(g,t)),[23,46])
  const ice = fresh(11)
  build(ice,7,'star')
  startWave(ice)
  step(ice,.02)
  assert.equal(ice.spawned,3)
  step(ice,90)
  assert.equal(ice.towers[0].shots,0)
  assert.equal(ice.phase,'lost')
})

test('동→은→금, 같은 등급의 최소 지출, 낮은 등급 재도전, 중복 정산과 연전 기록 보존', () => {
  const store=memory()
  let p=store.load()
  p.relay={legs:[{stars:3,cs:3456}],clears:0,bestStars:0,bestCs:0}
  p.stars.fill(3)
  p.training={life:5,power:5,gold:5}
  p.dailyDay='2027-01-01'
  const before=structuredClone(p)
  const gold=trialPlans[0][0]
  const silver:TrialPlan={...gold,waves:[...gold.waves.slice(0,2),[3,2]]}
  const cheap:TrialPlan={...gold,waves:[[[2,'star'],[3,'star'],[4,'star']],[3],[4]]}
  const bronze={...cheap,perks:['reach','reach']}
  for(const [i,plan] of [bronze,silver,gold,cheap,silver,bronze].entries()){
    const g=p.game=play(plan)
    assert.ok(store.save(p))
    p=store.load()
    assert.equal(g.stars,[1,2,3,3,2,1][i])
    assert.equal(finish(p,p.game!)?.gems,i<3?1:0)
    assert.ok(store.save(p))
    p=store.load()
    assert.equal(finish(p,g),null)
    assert.deepEqual(p.trials?.[3],{medal:Math.min(3,i+1),bestSpent:[336,434,371,336,336,336][i],wins:i+1})
    assert.equal(p.coins,20*(i+1))
  }
  assert.equal(p.gems,3)
  assert.deepEqual([p.stars,p.relay,p.training,p.dailyDay],[before.stars,before.relay,before.training,before.dailyDay])
})

test('버전 1 복원과 시련 규칙·기록 검증', () => {
  const store=memory()
  const p=store.load()
  assert.deepEqual(store.import(p,store.export(p)),{...p,revision:1})
  assert.throws(()=>fresh(4))
  const g=fresh(5)
  assert.ok(!validGame({...g,stage:4}))
  assert.ok(!validGame({...g,built:['star']}))
  assert.ok(!validGame({...g,light:{used:false,left:0}}))
  assert.ok(!validGame({...g,training:{...emptyTraining,power:1}}))
  build(g,1,'bloom')
  assert.ok(!validGame({...g,spent:0}))
  assert.ok(!validGame({...g,upgrades:1}))
  const won=play(trialPlans[0][0])
  assert.ok(!validGame({...won,spent:trialFor(3)!.par+1}))
  const entry={wins:1,medal:3,bestSpent:371}
  for(const trials of [{4:entry},{3:{...entry,wins:0}},{3:{...entry,medal:4}},{3:{...entry,bestSpent:500}},[]]){
    assert.equal(store.import(p,store.export({...p,trials})),null)
  }
})

test('파수꾼은 4초에 한 번만 같은 길의 90칸 안 동료와 자신을 보호한다', () => {
  const g = fresh(8)
  startWave(g)
  step(g, 3.98)
  assert.ok(g.enemies.every(e => !e.barrier))
  const guard = g.enemies[0]
  assert.ok(guard.kind === 'guard' && guard.ability > 0)
  const restored = JSON.parse(JSON.stringify(g))
  assert.ok(validGame(restored))
  step(restored, .02)
  step(g, .02)
  assert.deepEqual(restored, g)
  assert.equal(guard.ability, 0)
  // Enemy 2 is on the other road at the crossing. Enemy 7 has just entered range.
  assert.ok(Math.abs(g.enemies[1].x - guard.x) < 32 && g.enemies[1].y === guard.y)
  assert.deepEqual(g.enemies.filter(e => e.barrier).map(e => e.id), [1,3,5,7])
  assert.ok(g.enemies.every(e => !e.barrier || e.barrier === e.maxHp))
  assert.ok(validGame(g))
  g.enemies = [guard] // Isolate the first strike from chain damage.
  assert.ok(build(g, 3, 'volt'))
  step(g, .02)
  assert.equal(guard.barrier, guard.maxHp - 23 * 3)
  assert.equal(guard.hp, guard.maxHp)
  step(g, .4)
  assert.equal(guard.barrier, guard.maxHp - 23 * 3)
})

test('서리로 끊은 방패는 둔화가 풀리고 저장을 복원해도 다시 생기지 않는다', () => {
  const g = fresh(8)
  assert.ok(build(g, 1, 'frost'))
  startWave(g)
  step(g, .4)
  const first = g.enemies[0]
  assert.ok(first.kind === 'guard' && first.slow > 0 && first.ability === 0)
  assert.equal(g.effects.filter(f => f.text === '차단').length, 1)
  assert.ok(sell(g, 1))
  const store = memory(), p = store.load()
  p.game = g
  assert.ok(store.save(p))
  const resumed = store.load().game!
  step(resumed, 4)
  assert.equal(resumed.enemies[0].slow, 0)
  assert.ok(resumed.enemies.every(e => !e.barrier))
  assert.ok(resumed.enemies.some(e => e.kind === 'guard' && e.ability > 0))
  step(resumed, 2.1)
  assert.equal(resumed.effects.filter(f => f.kind === 'ward').length, 1)
  assert.ok(validGame(resumed))
})

test('파수꾼은 물결 호위대에서만 등장하고 잘못된 발동 시각과 방패는 복원하지 않는다', () => {
  for (const g of [fresh(6), createGame(8,'campaign',emptyTraining,'old','2027-01-02',0)]) {
    assert.ok(!validGame({...g, seen:['guard']}))
  }
  const g = fresh(8)
  startWave(g)
  step(g, 2)
  assert.ok(validGame(g))
  const guard = g.enemies[0]
  guard.ability = 4
  assert.ok(!validGame(g))
  guard.ability = 0
  guard.barrier = guard.maxHp + 1
  assert.ok(!validGame(g))
})

test('마지막 한 틱 전에는 서리로 차단하고 발동한 순간부터는 방패에 피해를 준다', () => {
  for (const early of [true, false]) {
    const g = fresh(8)
    startWave(g)
    step(g, early ? 3.96 : 3.98)
    assert.ok(build(g, 3, 'frost'))
    step(g, early ? .04 : .02)
    const guard = g.enemies[0]
    assert.ok(guard.slow > 0)
    assert.equal(guard.barrier, early ? 0 : guard.maxHp - 14)
    assert.equal(guard.hp, early ? guard.maxHp - 14 : guard.maxHp)
    assert.deepEqual(g.effects.filter(f => f.text).map(f => f.text), [early ? '차단' : '방패'])
    assert.ok(validGame(g))
  }
})

test('4초에 안개가 끼는 순간 종루가 지키는 별빛탑만 먼 적을 쏘고 8초에 사거리가 돌아온다', () => {
  const g = fresh(10)
  assert.deepEqual(fogClock(g), { active: false, seconds: 4 })
  startWave(g)
  step(g, 3.98)
  assert.ok(build(g, 2, 'star'))
  assert.deepEqual(fogClock(g), { active: false, seconds: .1 })
  const guarded = structuredClone(g)
  assert.ok(build(guarded, 3, 'bell'))
  // At 4s the leading runner on the short route is about 92 units from pad 2.
  step(g, .02)
  step(guarded, .02)
  assert.deepEqual(fogClock(g), { active: true, seconds: 4 })
  assert.deepEqual([range(g,g.towers[0]),g.towers[0].shots], [58,0])
  assert.deepEqual([range(guarded,guarded.towers[0]),guarded.towers[0].shots], [103,1])
  assert.equal(guarded.enemies[0].hp, g.enemies[0].hp - 20)
  step(g, 3.98)
  assert.deepEqual(fogClock(g), { active: true, seconds: .1 })
  const copy = JSON.parse(JSON.stringify(g))
  step(copy, .02)
  step(g, .02)
  assert.deepEqual(copy, g)
  assert.deepEqual(fogClock(g), { active: false, seconds: 4 })
  assert.equal(range(g,g.towers[0]), 103)
})

test('종루의 보호와 공속 지원은 강화·판매·복원 직후 같은 범위에 적용되고 캠페인 해금은 그대로다', () => {
  const store=memory(), p=store.load()
  const g=p.game=fresh(10)
  assert.ok(canUseBell(p,g))
  assert.ok(build(g,3,'bell') && build(g,5,'star'))
  startWave(g)
  step(g,4)
  const star=g.towers[1]
  // These pads are 115 units apart. Bell range grows from 112 to 119.
  assert.deepEqual([sheltered(g,5),range(g,star),interval(g,star)], [false,58,.44])
  assert.ok(upgrade(g,3))
  assert.deepEqual([sheltered(g,5),range(g,star),interval(g,star)], [true,103,.44/1.35])
  assert.ok(store.save(p))
  const resumed=store.load().game!
  assert.deepEqual(resumed,g)
  assert.ok(sell(resumed,3))
  assert.deepEqual([sheltered(resumed,5),range(resumed,star),interval(resumed,star)], [false,58,.44])
  for(const mode of ['campaign','daily','free'] as const){
    const regular=createGame(10,mode,emptyTraining,'regular','2027-01-02',0)
    assert.ok(!canUseBell(p,regular))
    assert.ok(build(regular,5,'star'))
    startWave(regular)
    step(regular,4)
    assert.equal(fogClock(regular),undefined)
    assert.equal(range(regular,regular.towers[0]),103)
  }
})


test('버섯술사 사냥은 우선 표적을 바꾸지 않으면 두 전술 모두 패배한다', () => {
  for(const plans of trialPlans){
    const plan=plans.find(p=>p.stage===7)!
    const g=fresh(7)
    for(const [i,orders] of plan.waves.entries()){
      for(const order of orders)assert.ok(typeof order==='number'?upgrade(g,order):build(g,...order))
      startWave(g);step(g,90)
      if(g.phase==='lost')break
      choose(g,plan.perks[i])
    }
    assert.equal(g.phase,'lost')
    assert.equal(g.wave,2)
  }
})

test('술사 우선은 시련 전용이고 실제 표적 및 저장 상태에 반영된다', () => {
  const g=fresh(7)
  assert.ok(build(g,0,'star') && build(g,1,'bloom'))
  assert.ok(!toggleFocus(g,1))
  startWave(g)
  step(g,2.4)
  const star=g.towers[0]
  const front=g.enemies.find(e=>e.kind==='shell')!
  const sage=g.enemies.find(e=>e.kind==='sage')!
  assert.ok(front&&sage)
  const old=structuredClone(g)
  for(const game of [g,old]){
    game.towers=game.towers.slice(0,1)
    game.towers[0].cd=0
    game.enemies=game.enemies.filter(e=>e.id===front.id||e.id===sage.id)
    game.nextSpawn=1.5
  }
  assert.ok(toggleFocus(g,0));assert.equal(star.focus,'sage')
  step(g,.02);step(old,.02)
  const shot=(game:typeof g)=>game.effects.filter(e=>e.kind==='star').at(-1)!
  assert.ok(Math.hypot(shot(g).x-g.enemies.find(e=>e.id===sage.id)!.x,shot(g).y-g.enemies.find(e=>e.id===sage.id)!.y)<.01)
  assert.ok(Math.hypot(shot(old).x-old.enemies.find(e=>e.id===front.id)!.x,shot(old).y-old.enemies.find(e=>e.id===front.id)!.y)<.01)
  assert.ok(validGame(g))
  const store=memory(), p=store.load();p.game=g
  assert.ok(store.save(p))
  const restored=store.load().game!
  assert.deepEqual(restored,g)
  assert.ok(toggleFocus(restored,0)&&restored.towers[0].focus===undefined)
  assert.ok(!validGame({...g,towers:g.towers.map(t=>({...t,focus:'bad'}))}))
  const campaign=createGame(7,'campaign',emptyTraining,'legacy','2027-01-02',0)
  assert.ok(build(campaign,0,'star')&&!toggleFocus(campaign,0)&&validGame(campaign))
  assert.ok(!validGame({...campaign,towers:[{...campaign.towers[0],focus:'sage'}]}))
})

test('메아리 초소의 별빛은 붉은 원 안에서 발사하지 않고 다른 모드와 꽃불은 제한하지 않는다',()=>{
  const g=fresh(2)
  assert.ok(build(g,0,'star')&&build(g,1,'bloom'))
  const star=g.towers[0],flower=g.towers[1]
  assert.equal(minimumRange(g,star),74)
  assert.equal(minimumRange(g,flower),0)
  startWave(g);step(g,.02)
  const enemy=g.enemies[0]
  const center=STAGES[1].pads[0]
  for(const [distance,hit] of [[73.99,false],[74,true],[103,true],[103.01,false]] as const){
    enemy.x=center.x+distance;enemy.y=center.y
    assert.equal(!!nextTarget(g,star),hit)
  }
  // Start again and keep the first real moving shell only. Its approach and
  // departure pass through the same firing annulus, with a pause in between.
  const run=fresh(2);assert.ok(build(run,0,'star'));startWave(run);step(run,.02)
  let outside=0,inside=0,after=0,entered=false
  for(let tick=0;tick<210;tick++){
    run.nextSpawn=2
    const before=run.towers[0].shots
    step(run,.02)
    const e=run.enemies[0]
    if(!e)break
    const d=Math.hypot(e.x-center.x,e.y-center.y)
    const fired=run.towers[0].shots-before
    if(d<74){ entered=true;inside+=fired;assert.equal(nextTarget(run,run.towers[0]),undefined) }
    else if(entered)after+=fired
    else outside+=fired
  }
  assert.ok(entered&&outside>0&&after>0)
  assert.equal(inside,0)
  for(const mode of ['campaign','daily','free'] as const){
    const normal=createGame(2,mode,emptyTraining,'legacy','2027-01-02',0)
    assert.ok(build(normal,0,'star'));assert.equal(minimumRange(normal,normal.towers[0]),0)
  }
})

test('같은 불씨 예산으로 사각지대를 방치하면 패배한다',()=>{
  const g=fresh(2)
  assert.ok(build(g,0,'star')&&build(g,1,'star')&&build(g,2,'bloom'))
  startWave(g);step(g,90)
  assert.equal(g.phase,'choice')
  assert.ok(choose(g,'haste')&&upgrade(g,0))
  startWave(g);step(g,90)
  assert.equal(g.phase,'lost')
  assert.equal(g.wave,2)
  assert.equal(g.spent,298)
})
