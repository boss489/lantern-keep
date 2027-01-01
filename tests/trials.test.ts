import assert from 'node:assert/strict'
import test from 'node:test'
import { build, choose, createGame, damage, sell, startWave, step, upgrade, validGame } from '../src/engine'
import { STAGES } from '../src/maps'
import { finish, newProfile, ProfileStore } from '../src/profile'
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
