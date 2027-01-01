import test from 'node:test'
import assert from 'node:assert/strict'
import { build, choose, createGame, ENEMIES, ignite, startWave, STAGES, step, upgrade, validGame } from '../src/engine'
import type { Game } from '../src/model'
import { finish, newProfile, ProfileStore, type Profile } from '../src/profile'
import { ARENAS, GIFTS, nextLeg, recordLeg, stageFor, totalCs, validRelay } from '../src/relay'
import { orders, emptyTraining, type Strategy } from './strategies'

const day = '2027-01-01'
let serial = 0
const fresh = (id: number, gift?: string) =>
  createGame(id, 'relay', emptyTraining, 'relay-' + ++serial, day, id, gift)

function memory() {
  const data = new Map<string, string>()
  return new ProfileStore({
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v) },
  })
}

// Resume from the real profile format, including a saved terminal frame before settlement.
function checkpoint(store: ProfileStore, p: Profile) {
  assert.ok(store.save(p))
  const restored = store.load()
  assert.equal(store.status, 'ok')
  assert.deepEqual(restored, p)
  return restored
}

function fight(store: ProfileStore, p: Profile, strategy: Strategy, gift?: string) {
  const i = nextLeg(p.relay), arena = ARENAS[i]
  p.game = fresh(arena.id, gift)
  const plan = orders(arena.id, strategy, true)
  for (let wave = 1; wave <= 2; wave++) {
    const g: Game = p.game!
    while (plan.length) {
      const { pad, kind, level } = plan[0]
      if (!(level === 1 ? build(g, pad, kind) : upgrade(g, pad))) break
      plan.shift()
    }
    assert.ok(startWave(g))
    step(g, wave === 1 ? 3 : 8)
    if (wave === 2) {
      const boss = g.enemies.find(e => e.kind === arena.boss)!
      assert.ok(boss)
      assert.equal(boss.path, arena.boss === 'eclipse' ? 2 : 0)
      if (arena.boss === 'eclipse') assert.equal(boss.maxHp, 2184)
    }
    const uninterrupted = structuredClone(g)
    step(uninterrupted, 120)
    p = checkpoint(store, p)
    step(p.game!, 120)
    assert.deepEqual(p.game, uninterrupted)
    p = checkpoint(store, p)
    if (wave === 1) {
      assert.ok(choose(p.game!, 'power'))
      assert.ok(!choose(p.game!, 'power'))
      assert.deepEqual(p.game!.perks, gift ? [gift, 'power'] : ['power'])
    }
  }
  const won = p.game!
  assert.equal(won.phase, 'won')
  assert.equal(won.bosses, 1)
  assert.equal(won.stars, 3)
  assert.deepEqual(finish(p, won), { coins: 20, gems: 0, stars: 3, first: false })
  const settled = structuredClone(p)
  assert.equal(finish(p, won), null)
  p = checkpoint(store, p)
  assert.equal(finish(p, won), null)
  assert.deepEqual({ ...p, revision: settled.revision }, settled)
  return p
}

for (const strategy of ['star', 'volt'] as const) {
  for (const gift of GIFTS) {
    test('보스 연전 · ' + strategy + ' · ' + gift + ' · 성장 없이 6웨이브, 저장 복원, 중복 정산 방지', () => {
      const store = memory()
      let p = store.load()
      p.dailyDay = p.adDay = day
      p.stats.daily = 1
      for (let i = 0; i < ARENAS.length; i++) {
        assert.equal(nextLeg(p.relay), i)
        p = fight(store, p, strategy, i ? gift : undefined)
        assert.equal(p.relay!.legs.length, i + 1)
        assert.equal(p.relay!.clears, i === 2 ? 1 : 0)
        assert.equal(p.coins, (i + 1) * 20)
      }
      assert.equal(nextLeg(p.relay), 0)
      assert.equal(p.relay!.bestStars, 9)
      assert.equal(p.relay!.bestCs, totalCs(p.relay!))
      assert.equal(p.stats.bosses, 3)
      assert.equal(p.stats.wins, 3)
      assert.deepEqual(p.stars, Array(12).fill(0))
      assert.equal(p.dailyDay, day)
      assert.equal(p.adDay, day)
      assert.equal(p.stats.daily, 1)
      assert.deepEqual([p.claimed, p.receipts, p.gems], [[], [], 0])
    })
  }
}

test('가시 행렬의 출현 간격, 거품 갑옷의 방패, 그믐바람의 양옆 경로 가속은 연전에만 적용', () => {
  const [forest, sea, mountain] = [fresh(4), fresh(8, 'power'), fresh(12, 'haste')]
  for (const g of [forest, sea, mountain]) {
    assert.equal(stageFor(g).waves.length, 2)
    assert.deepEqual(stageFor(g).waves.flat().filter(k => ENEMIES[k].boss), [ARENAS[g.stage / 4 - 1].boss])
    assert.ok(startWave(g))
    step(g, 0.5)
    const normal = createGame(g.stage, 'campaign', emptyTraining, 'old', day, 0)
    assert.equal(stageFor(normal), STAGES[g.stage - 1])
    assert.ok(startWave(normal))
    step(normal, 0.5)
    assert.equal(normal.spawned, 1)
    assert.equal(normal.enemies[0].barrier, 0)
    assert.equal(normal.enemies[0].distance, ENEMIES[normal.enemies[0].kind].speed / 2)
  }
  assert.equal(forest.spawned, 2)
  assert.equal(sea.enemies[0].barrier, Math.ceil(sea.enemies[0].maxHp / 4))
  assert.equal(mountain.enemies[0].distance, ENEMIES.dash.speed * 1.25 / 2)
  step(mountain, 0.5)
  const central = mountain.enemies[1]
  assert.equal(central.path, 2)
  assert.ok(Math.abs(central.distance - central.elapsed * ENEMIES.dash.speed) < 1e-6)
})

test('연전 패배 후 같은 상대에게 다시 도전하고 일일 도전을 끼워도 이전 승리 유지', () => {
  const store = memory()
  let p = fight(store, store.load(), 'star')
  const previous = structuredClone(p.relay)
  const lost = p.game = fresh(8, 'reach')
  assert.ok(startWave(lost))
  step(lost, 120)
  assert.equal(lost.phase, 'lost')
  assert.equal(finish(p, lost)?.coins, 0)
  assert.equal(finish(p, lost), null)
  assert.equal(p.stats.losses, 1)
  p.game = createGame(12, 'daily', p.training, 'daily', day, 20270101)
  startWave(p.game)
  step(p.game, 2)
  p = checkpoint(store, p)
  assert.deepEqual(p.relay, previous)
  p.game = null
  p = fight(store, p, 'volt', 'power')
  assert.equal(p.coins, 40)
  assert.equal(nextLeg(p.relay), 2)
  assert.deepEqual(p.relay!.legs[0], previous!.legs[0])
})

test('완주 후 재시작과 최고 별·최단 시간 갱신은 서로 독립적', () => {
  const leg = (stars: number, time: number): Game => ({ ...fresh(4), stars, time })
  let r = recordLeg(undefined, leg(3, 40))
  for (const g of [leg(3, 35), leg(3, 39)]) r = recordLeg(r, g)
  assert.deepEqual([r.clears, r.bestStars, r.bestCs], [1, 9, 11400])
  for (const g of [leg(2, 34), leg(2, 35), leg(1, 37)]) r = recordLeg(r, g)
  assert.deepEqual([r.clears, r.bestStars, r.bestCs], [2, 9, 10600])
  assert.ok(validRelay({ ...r, legs: [] }))
  assert.ok(validRelay(r))
  assert.ok(!validRelay({ ...r, bestCs: 11500 }))
  assert.ok(!validRelay({ ...r, bestStars: 1 }))
  assert.ok(!validRelay({ ...r, legs: [...r.legs, r.legs[0]] }))
})

test('구버전 전투는 그대로 복원하고 잘못된 연전 순서·축복·기록은 가져오지 않음', () => {
  const store = memory()
  const old = newProfile()
  old.coins = 317
  old.stars[0] = 3
  old.game = createGame(8, 'free', old.training, 'legacy', day, 8)
  build(old.game, 2, 'bell')
  startWave(old.game)
  step(old.game, 4)
  assert.equal('relay' in old, false)
  const p = store.import(store.load(), store.export(old))!
  assert.deepEqual(p.game, old.game)
  assert.throws(() => fresh(1))
  assert.throws(() => fresh(4, 'power'))
  assert.throws(() => fresh(8))
  assert.throws(() => fresh(12, 'gold'))
  assert.ok(!validGame({ ...fresh(4), stage: 5 }))
  assert.ok(!validGame({ ...fresh(8, 'reach'), perks: ['gold'] }))
  assert.ok(!validGame({ ...fresh(4), perks: ['power'] }))
  const wrong = { ...p, game: fresh(12, 'haste') }
  assert.equal(store.import(p, store.export(wrong)), null)
  const invalid = { ...p, relay: { legs: [{ stars: 4, cs: 60 }], clears: 0, bestCs: 0, bestStars: 0 } }
  assert.equal(store.import(p, store.export(invalid)), null)
  assert.deepEqual(store.load(), p)
})

test('캠페인에서 해금한 종루와 시간등, 성장 수치가 연전 저장·복원 뒤에도 유지됨', () => {
  const store = memory()
  const p = store.load()
  p.stars.fill(3)
  p.training = { life: 5, gold: 5, power: 5 }
  const g = p.game = createGame(4, 'relay', p.training, 'veteran', day, 4)
  assert.equal(g.gold, 400)
  assert.equal(g.life, 14)
  g.light = { used: false, left: 0 }
  assert.ok(build(g, 5, 'star') && build(g, 6, 'bell'))
  assert.ok(startWave(g))
  step(g, 4)
  assert.ok(ignite(g))
  step(g, 0.4)
  const restored = checkpoint(store, p)
  assert.ok(restored.game!.light!.left > 0)
  assert.ok(!ignite(restored.game!))
  step(g, 3)
  step(restored.game!, 3)
  assert.deepEqual(restored.game, g)
  assert.deepEqual(restored.stars, Array(12).fill(3))
})
