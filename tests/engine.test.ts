import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STAGES, TOWERS, ENEMIES, createGame, build, upgrade, sell, choose, startWave,
  damage, range, interval, refund, upgradeCost, step, validGame, ignite, roarForecast,
} from '../src/engine'
import { standardTowers as kinds } from '../src/model'
import { combatEffects, crowdLayers } from '../src/combat-effects'
import type { Enemy, EnemyKind, Game, Point, TowerKind } from '../src/model'
import { emptyTraining, run } from './strategies'

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const fresh = (stage = 1) => createGame(stage, 'campaign', emptyTraining, 'new', '2026-12-30', 0)

test('세 장에 서로 다른 12개 지도, 성까지 이어지는 길과 탑 자리, 적 편성', () => {
  assert.equal(STAGES.length, 12)
  assert.equal(new Set(STAGES.map(s => JSON.stringify(s.paths))).size, 12)
  assert.equal(new Set(STAGES.map(s => JSON.stringify(s.waves))).size, 12)
  assert.equal(new Set(STAGES.map(s => s.name)).size, 12)
  assert.deepEqual(new Set(STAGES.flatMap(s => s.waves.flat())), new Set(Object.keys(ENEMIES).filter(k => k !== 'guard')))
  assert.ok(STAGES.some(s => s.paths.length === 3))
  for (const [i, s] of STAGES.entries()) {
    assert.equal(s.id, i + 1)
    assert.equal(s.chapter, Math.floor(i / 4) + 1)
    assert.ok(s.pads.length >= 8 && s.waves.length >= 4)
    assert.ok(s.waves.every(wave => wave.length >= 10))
    assert.equal(s.waves.flat().filter(k => ENEMIES[k].boss).length, s.id % 4 ? 0 : 1)
    for (const path of s.paths) {
      const start = path[0]
      assert.ok(!start.x || !start.y || start.x === 360 || start.y === 450)
      assert.deepEqual(path.at(-1), s.paths[0].at(-1))
      let length = 0
      for (const [i, p] of path.entries()) {
        assert.ok(p.x >= 0 && p.x <= 360 && p.y >= 0 && p.y <= 450)
        if (!i) continue
        const d = distance(p, path[i - 1])
        assert.ok(d > 0 && d < 10)
        length += d
      }
      assert.ok(length > 350)
    }
    for (const p of s.pads) {
      assert.ok(p.x >= 26 && p.x <= 334 && p.y >= 26 && p.y <= 424)
      assert.ok(s.pads.every(q => p === q || distance(p, q) > 46))
      const closest = Math.min(...s.paths.flat().map(q => distance(p, q)))
      assert.ok(closest > 35 && closest < 91)
    }
  }
})

for (const stage of STAGES) {
  for (const strategy of ['star', 'volt'] as const) {
    const pair: TowerKind[] = strategy === 'star' ? ['star','frost'] : ['volt','bloom']
    test(stage.name + ' · 성장 0 · ' + pair.map(k => TOWERS[k].name).join(' + ') + ' · 별 3개', () => {
      const states: string[] = []
      const g = run(stage.id, strategy, 'campaign', 0, game => {
        assert.ok(validGame(JSON.parse(JSON.stringify(game))))
        assert.ok(Number.isInteger(game.gold) && game.gold >= 0)
        states.push(game.phase)
      })
      assert.equal(g.phase, 'won')
      assert.equal(g.stars, 3)
      assert.equal(g.wave, stage.waves.length)
      assert.equal(g.bosses, stage.id % 4 === 0 ? 1 : 0)
      assert.equal(g.life, 9)
      assert.ok(g.kills >= stage.waves.flat().length)
      assert.deepEqual(g.training, { life: 0, power: 0, gold: 0 })
      assert.deepEqual(g.built, pair)
      assert.ok(pair.every(k => g.towers.some(t => t.kind === k && t.shots > 0)))
      assert.deepEqual(states, stage.waves.flatMap((_, i) => ['ready', i === g.wave - 1 ? 'won' : 'choice']))
    })
  }
}

test('자유 도전 전 맵과 일일 도전의 모든 출발 경로 순서에서 무료 조합 완주', () => {
  for (const s of STAGES) {
    for (let offset = 0; offset < s.paths.length; offset++) {
      assert.equal(run(s.id, 'star', 'daily', offset).phase, 'won')
    }
    assert.equal(run(s.id, 'star', 'free').phase, 'won')
  }
  const daily = run(12, 'star', 'daily', 41)
  assert.deepEqual(daily, run(12, 'star', 'daily', 41))
  assert.notEqual(daily.time, run(12, 'star', 'daily', 42).time)
  assert.ok(run(1, 'star', 'free').time < run(1, 'star').time)
})

test('탑 종류와 구매 순서를 고정하고 자리만 바꾼 218회 비교에서 후반부는 배치에 더 민감함', () => {
  const outcomes = STAGES.map(stage => (['star','volt'] as const).map(k =>
    stage.pads.map((_, shift) => run(stage.id, k, 'campaign', stage.id, undefined, shift).stars)))
  assert.equal(outcomes.flat(2).length, 218)
  assert.deepEqual(outcomes.map(pairs => pairs.map(attempts => attempts.filter(Boolean).length)), [
    [9,9],[9,9],[9,9],[9,9], [9,9],[8,7],[9,9],[9,7], [9,9],[6,6],[2,1],[6,2],
  ])
  assert.deepEqual(new Set(outcomes.flat(2)), new Set([0,1,2,3]))
})

test('첫 보스 맵에서 한쪽 길만 막으면 패배하고 두 길이 겹치는 곳으로 옮겨 재도전하면 승리', () => {
  const g = fresh(4)
  assert.ok(build(g, 0, 'star') && upgrade(g, 0) && build(g, 2, 'frost'))
  while (g.phase === 'ready') {
    startWave(g)
    step(g, 120)
    choose(g, 'power')
  }
  assert.equal(g.phase, 'lost')
  assert.equal(g.stars, 0)
  assert.equal(g.life, 0)
  assert.equal(g.kills > 0, true)
  const ended = structuredClone(g)
  step(g, 10)
  assert.equal(startWave(g) || sell(g, 0) || upgrade(g, 0) || build(g, 4, 'star'), false)
  assert.deepEqual(g, ended)
  assert.equal(run(4, 'star').phase, 'won')
})

// Controlled fixtures for measuring individual effects on the straight first
// section of stage 1. The campaign cases above use actual waves and budgets.
function arena(kind?: TowerKind) {
  const g = fresh()
  if (kind) assert.ok(build(g, 0, kind))
  startWave(g)
  g.spawned = STAGES[0].waves[0].length
  return g
}
function target(g: Game, kind: EnemyKind, x = 110): Enemy {
  if (!g.seen.includes(kind)) g.seen.push(kind)
  const e: Enemy = {
    x, y: 70, id: g.nextId++, path: 0, distance: x, kind, hp: 1000, maxHp: 1000, slow: 0,
    elapsed: 0, ability: 2, barrier: 0,
  }
  g.enemies.push(e)
  return e
}

for (const kind of kinds) {
  test(TOWERS[kind].name + ' · 사거리 경계 안팎과 피격 수', () => {
    for (const gap of [-0.1, 0.1]) {
      const g = arena(kind)
      const t = g.towers[0], p = STAGES[0].pads[t.pad]
      const x = p.x + Math.sqrt(range(g, t) ** 2 - (p.y - 70) ** 2)
      target(g, 'puff', x + gap - ENEMIES.puff.speed * 0.02)
      step(g, 0.02)
      assert.equal(t.shots, gap < 0 ? 1 : 0)
    }
    const g = arena(kind)
    for (const x of [48,68,88,108,128]) target(g, 'puff', x)
    step(g, 0.02)
    const affected = g.enemies.filter(e => e.hp < e.maxHp)
    const { hits } = combatEffects(g.effects, true)
    assert.equal(hits.size, affected.length)
    for (const e of affected) assert.deepEqual(hits.get(e.id), {tower:kind,hpLost:e.maxHp-e.hp,shieldLost:0})
    assert.equal(affected.length, { star: 1, frost: 3, volt: 4, bloom: 3, bell: 5 }[kind])
    assert.equal(g.enemies.at(-1)!.hp < 1000, true)
    assert.equal(g.effects.filter(f => f.kind === kind).length, kind === 'volt' ? 4 : 1)
    assert.equal(g.enemies.filter(e => e.slow > 0).length, kind === 'frost' ? 3 : 0)
  })

  test(TOWERS[kind].name + ' · 3단계 강화 한도, 중복 건설 및 매각, 총비용의 70% 환불', () => {
    const g = fresh()
    g.gold = 500
    assert.ok(build(g, 0, kind))
    assert.equal(build(g, 0, kind), false)
    assert.equal(build(g, -1, kind), false)
    const t = g.towers[0]
    for (let level = 1; level < 3; level++) {
      const before = [damage(g, t), range(g, t), upgradeCost(t), g.gold]
      assert.ok(upgrade(g, 0))
      assert.ok(damage(g, t) > before[0] && range(g, t) > before[1])
      assert.equal(g.gold, before[3] - before[2])
      assert.equal(g.gold + t.spent, 500)
    }
    assert.equal(upgrade(g, 0), false)
    const payout = Math.floor(t.spent * 0.7)
    assert.equal(refund(t), payout)
    assert.equal(sell(g, 0), true)
    assert.equal(sell(g, 0), false)
    assert.equal(g.gold, 500 - t.spent + payout)
    g.gold = TOWERS[kind].cost - 1
    assert.equal(build(g, 0, kind), false)
    g.gold++
    assert.ok(build(g, 0, kind))
    assert.equal(upgrade(g, 0), false)
    assert.equal(g.gold, 0)
  })
}

test('Shield-only and overflow hits track the moving recipient and survive v1 reloads', () => {
  for (const barrier of [80, 69, 30]) {
    const g = arena('volt'), e = target(g, 'tide')
    e.barrier = barrier
    step(g, .12)
    const fx = g.effects.find(f => f.kind === 'hit')!
    assert.notEqual(fx.x, e.x)
    const saved = JSON.parse(JSON.stringify(g))
    assert.ok(validGame(saved))
    assert.deepEqual(combatEffects(saved.effects, false).hits.get(e.id), {
      tower:'volt', hpLost:barrier === 30 ? 13 : 0, shieldLost:Math.min(barrier,69),
    })
    for(const change of [{targetId:g.nextId},{impact:null},{impact:{...fx.impact,hpLost:-1}},
      {impact:{...fx.impact,tower:'unknown'}}]) {
      assert.equal(validGame({...g,effects:[{...fx,...change}]}),false)
    }
    delete fx.impact
    delete fx.targetId
    fx.duration = .14
    assert.ok(validGame(g))
    step(g,.4)
    step(saved,.4)
    assert.deepEqual(saved,g)
  }
})

test('Crowded markers prefer the live target without reordering enemies or merging their health', () => {
  const g=arena(),a=target(g,'puff'),b=target(g,'sage'),far=target(g,'puff',180)
  assert.deepEqual(crowdLayers(g.enemies).markers,[far,b])
  const {sprites,markers}=crowdLayers(g.enemies,a)
  assert.equal(sprites.at(-1),a)
  assert.deepEqual(markers,[far,a])
  assert.deepEqual(g.enemies,[a,b,far])
})

test('Overlapping heals collapse per recipient, with a separate budget for decoration', () => {
  const g=arena()
  for(let i=0;i<2;i++)target(g,'sage').ability=0
  const ally=target(g,'dash')
  ally.hp=10
  step(g,.02)
  assert.equal(ally.hp,80)
  assert.equal(g.effects.length,2)
  const point={x:110,y:70,age:0,duration:.5}
  for(let i=0;i<20;i++)g.effects.push({...point,kind:i%2?'death':'spawn'})
  g.effects.push({...point,kind:'leak',text:'−1'},{...point,kind:'ward',text:'방패'},
    {...point,kind:'frost',text:'차단'},{...point,kind:'heal',text:'+',from:{x:100,y:70}},
    {...point,kind:'volt',from:{x:90,y:80}})
  const before=structuredClone(g.effects)
  for(const motion of [true,false]){
    const {healed,spells,notices}=combatEffects(g.effects,motion)
    assert.deepEqual([...healed],[ally.id])
    assert.equal(spells.length,motion?5:1)
    assert.equal(spells.at(-1)?.kind,'volt')
    assert.deepEqual(notices.map(f=>f.text),['−1','방패','차단','+'])
  }
  assert.deepEqual(g.effects,before)
})

test('종루 가속은 사거리 안에서 가장 높은 단계 한 번만 적용', () => {
  const g = fresh()
  g.gold = 1000
  build(g, 0, 'star')
  const t = g.towers[0]
  build(g, 1, 'bell')
  assert.equal(interval(g, t), TOWERS.star.interval)
  build(g, 2, 'bell')
  build(g, 5, 'bell')
  assert.equal(interval(g, t), TOWERS.star.interval / 1.25)
  upgrade(g, 2)
  upgrade(g, 2)
  assert.equal(interval(g, t), TOWERS.star.interval / 1.45)
})

test('등딱지의 피해 감소, 달나방의 꽃불 내성과 번개 약점', () => {
  function dealt(k: TowerKind, enemy: EnemyKind) {
    const g = arena(k), e = target(g, enemy)
    step(g, 0.02)
    return e.maxHp - e.hp
  }
  assert.equal(dealt('star', 'shell'), TOWERS.star.damage)
  assert.equal(dealt('bloom', 'shell'), TOWERS.bloom.damage * 0.7)
  assert.equal(dealt('bloom', 'moth'), TOWERS.bloom.damage / 2)
  assert.equal(dealt('volt', 'moth'), Math.round(TOWERS.volt.damage * 1.5))
})

test('새싹이 분열과 사슴왕 소환, 버섯술사의 범위 회복', () => {
  const g = arena('star')
  target(g, 'bud').hp = 1
  step(g, 0.02)
  assert.equal(g.kills, 1)
  assert.deepEqual(g.enemies.map(e => e.kind), ['puff','puff'])
  const h = arena()
  target(h, 'crown').ability = 0
  target(h, 'sage').ability = 0
  const near = target(h, 'dash'), far = target(h, 'dash', 210)
  near.hp = far.hp = 20
  step(h, 0.02)
  assert.equal(h.enemies.filter(e => e.kind === 'puff').length, 2)
  assert.equal(near.hp, 55)
  assert.equal(far.hp, 20)
  assert.ok(h.effects.some(f => f.kind === 'heal'))
  step(h, 4)
  assert.equal(h.enemies.filter(e => e.kind === 'puff').length, 4)
})

test('파도령의 방패 재생, 번개 3배, 그믐용의 사거리 안 공격 중단', () => {
  for (const kind of ['star','volt'] as const) {
    const g = arena(kind), boss = target(g, 'tide')
    boss.ability = 0
    step(g, 0.02)
    assert.equal(boss.hp, boss.maxHp)
    assert.equal(boss.barrier, 80 - TOWERS[kind].damage * (kind === 'volt' ? 3 : 1))
    sell(g, 0)
    step(g, 5.02)
    assert.equal(boss.barrier, 80)
  }
  const g = arena('star')
  build(g, 1, 'star')
  target(g, 'eclipse').ability = 0
  step(g, 0.98)
  assert.equal(g.towers[0].shots, 0)
  assert.equal(g.towers[1].cd, 0)
  step(g, 0.04)
  assert.equal(g.towers[0].shots, 1)
})

test('포효 예고는 현재 위치가 아닌 발동 지점을 기준으로 하고 서리와 매각을 반영한다', () => {
  const g = arena('star')
  assert.equal(roarForecast(g), undefined)
  const dragon = target(g, 'eclipse', 114)
  const before = structuredClone(g)
  const warning = roarForecast(g)!
  assert.deepEqual(g, before)
  assert.ok(distance(dragon, STAGES[0].pads[0]) < 96)
  assert.deepEqual(warning.pads.slice(0, 2), [false, true])
  assert.equal(warning.towers.length, 0)
  assert.ok(build(g, 1, 'star'))
  assert.deepEqual(roarForecast(g)!.towers.map(t => t.pad), [1])
  dragon.slow = 1.6
  assert.deepEqual(roarForecast(g)!.towers.map(t => t.pad), [0, 1])
  assert.ok(sell(g, 1))
  const forecast = roarForecast(g)!
  assert.deepEqual(forecast.towers.map(t => t.pad), [0])
  step(g, 1.98)
  assert.equal(roarForecast(g)!.seconds, .1)
  step(g, .02)
  assert.deepEqual([dragon.x, dragon.y], [forecast.origin.x, forecast.origin.y])
  assert.equal(g.towers[0].cd, .98)
  assert.equal(roarForecast(g), undefined)
  step(g, 1)
  assert.equal(roarForecast(g)!.seconds, 3)
})

test('포효 반경 96칸 경계 양쪽에서 예고와 실제 공격 중단이 일치한다', () => {
  const pad = STAGES[0].pads[0]
  const edge = pad.x + Math.sqrt(96 ** 2 - (pad.y - 70) ** 2)
  for (const gap of [-.01, .01]) {
    const g = arena('star')
    const dragon = target(g, 'eclipse', edge + gap - ENEMIES.eclipse.speed * .02)
    dragon.ability = .02
    assert.equal(roarForecast(g)!.pads[0], gap < 0)
    step(g, .02)
    assert.equal(g.towers[0].shots, gap < 0 ? 0 : 1)
  }
})

test('모퉁이를 도는 그믐용의 일일 도전 속도와 시간등 정지, 복원 후 발동 지점', () => {
  const g = arena()
  g.mode = 'daily'
  g.light = { used:false, left:0 }
  const dragon = target(g, 'eclipse', 230)
  dragon.slow = .6
  const forecast = roarForecast(g)!
  assert.ok(forecast.origin.y > 70)
  assert.ok(ignite(g))
  step(g, .86)
  const resumed = JSON.parse(JSON.stringify(g))
  assert.ok(validGame(resumed))
  step(resumed, 1.14)
  assert.deepEqual(roarForecast(resumed), forecast)
  step(resumed, 2)
  const cast = resumed.effects.find(f => f.text === '포효')!
  assert.deepEqual([cast.x, cast.y, cast.radius], [forecast.origin.x, forecast.origin.y, 96])
  dragon.distance = 900
  assert.equal(roarForecast(g), undefined)
  dragon.distance = 230
  dragon.hp = 1
  assert.ok(build(g, 1, 'star'))
  step(g, .02)
  assert.equal(g.bosses, 1)
  assert.equal(roarForecast(g), undefined)
})

test('깡총이 후반 가속과 도깨비불 질주, 서리의 감속과 보스 저항', () => {
  const g = arena()
  const dash = target(g, 'dash', 510), wisp = target(g, 'wisp', 0)
  const slowed = target(g, 'wisp', 0), boss = target(g, 'crown', 0)
  slowed.slow = boss.slow = 1
  step(g, 0.5)
  assert.ok(Math.abs(dash.distance - 510 - ENEMIES.dash.speed * 1.3 / 2) < 1e-6)
  assert.ok(Math.abs(wisp.distance - ENEMIES.wisp.speed) < 1e-6)
  assert.ok(Math.abs(slowed.distance - ENEMIES.wisp.speed * 0.55 / 2) < 1e-6)
  assert.ok(Math.abs(boss.distance - ENEMIES.crown.speed * 0.8 / 2) < 1e-6)
})

test('성에 닿으면 일반 적은 생명 하나, 등딱지는 둘, 보스는 모두 소모', () => {
  for (const kind of ['puff','shell','crown','tide','eclipse'] as const) {
    const g = arena()
    target(g, kind)
    step(g, 100)
    assert.equal(g.life, kind === 'puff' ? 8 : kind === 'shell' ? 7 : 0)
    assert.equal(g.phase, g.life ? 'choice' : 'lost')
    assert.equal(g.kills, 0)
  }
})

test('무료 선택은 한 번만 적용하고, 선택과 대기 중에는 시간이 흐르지 않음', () => {
  const g = fresh()
  build(g, 1, 'star')
  upgrade(g, 1)
  step(g, 120)
  assert.equal(g.time, 0)
  assert.ok(startWave(g))
  assert.equal(startWave(g), false)
  step(g, 120)
  const paused = structuredClone(g)
  assert.equal(g.phase, 'choice')
  step(g, 3)
  assert.equal(choose(g, 'missing'), false)
  assert.equal(upgrade(g, 1) || sell(g, 1) || build(g, 0, 'frost'), false)
  assert.deepEqual(g, paused)
  assert.ok(choose(g, 'gold'))
  assert.equal(choose(g, 'gold'), false)
  assert.equal(g.gold, paused.gold + 70)
  assert.ok(startWave(g))
})

test('훈련 3종, 사거리·가속·공격력 중첩과 최대 생명을 넘지 않는 회복', () => {
  const g = createGame(1, 'campaign', { power: 2, life: 2, gold: 2 }, 'practice', '2026-12-30', 0)
  assert.equal(g.life, 11)
  assert.equal(g.maxLife, 11)
  assert.equal(g.gold, 220)
  build(g, 1, 'star')
  upgrade(g, 1)
  const t = g.towers[0]
  assert.equal(damage(g, t), Math.round(20 * 1.85 * 1.1))
  const initialRange = range(g, t)
  startWave(g)
  step(g, 120)
  assert.ok(choose(g, 'haste'))
  assert.equal(interval(g, t), TOWERS.star.interval / 1.12)
  startWave(g)
  step(g, 120)
  assert.ok(choose(g, 'reach'))
  assert.equal(range(g, t), initialRange + 10)
  startWave(g)
  step(g, 120)
  assert.ok(choose(g, 'power'))
  assert.equal(damage(g, t), Math.round(20 * 1.85 * 1.25))
  const leak = arena()
  leak.seed = 1
  target(leak, 'puff')
  step(leak, 120)
  assert.equal(leak.life, leak.maxLife - 1)
  assert.ok(choose(leak, 'mend'))
  assert.equal(leak.life, leak.maxLife)
})

test('원래 속도와 세 배속, 도중 저장 후 복원이 같은 결과와 이펙트를 냄', () => {
  const original = fresh(12)
  build(original, 4, 'star')
  build(original, 5, 'frost')
  upgrade(original, 4)
  startWave(original)
  const triple = structuredClone(original)
  for (let i = 0; i < 450; i++) step(original, 1 / 60)
  for (let i = 0; i < 150; i++) step(triple, 3 / 60)
  assert.deepEqual(original, triple)
  const fromSave = JSON.parse(JSON.stringify(original))
  assert.ok(validGame(fromSave))
  step(fromSave, 120)
  step(original, 120)
  assert.deepEqual(fromSave, original)
})

test('전투 저장 손상 시 잘못된 경로, 타워 비용, 중복 자리, 재화, 효과, 진행 상태 거부', () => {
  const g = fresh()
  build(g, 0, 'star')
  startWave(g)
  step(g, 0.1)
  assert.ok(validGame(g))
  for (const value of [
    null, {}, false, { ...g, stage: 13 }, { ...g, phase: 'won' }, { ...g, gold: -1 },
    { ...g, wave: 6 }, { ...g, towers: [...g.towers, ...g.towers] }, { ...g, seen: ['__proto__'] },
    { ...g, towers: [{ ...g.towers[0], spent: 999 }] }, { ...g, effects: [null] },
    { ...g, enemies: [{ ...g.enemies[0], path: 1 }] }, { ...g, training: { ...g.training, life: 99 } },
  ]) assert.equal(validGame(value), false)
})

test('시간등 잠금, 시작 전과 적이 없는 때의 사용 제한, 무료 발동과 웨이브별 충전', () => {
  const locked = fresh()
  startWave(locked)
  step(locked, 0.02)
  assert.equal(ignite(locked), false)
  assert.equal(locked.light, undefined)
  const g = fresh()
  g.light = { used: false, left: 0 }
  assert.ok(validGame(g))
  assert.equal(ignite(g), false)
  build(g, 1, 'star')
  upgrade(g, 1)
  startWave(g)
  assert.equal(ignite(g), false)
  step(g, 0.02)
  const gold = g.gold
  assert.ok(ignite(g))
  assert.equal(g.gold, gold)
  assert.equal(ignite(g), false)
  step(g, 120)
  assert.equal(g.phase, 'choice')
  assert.equal(ignite(g), false)
  assert.ok(choose(g, 'power'))
  assert.ok(startWave(g))
  assert.deepEqual(g.light, { used: false, left: 0 })
  step(g, 0.02)
  assert.ok(ignite(g))
})

test('시간등이 2초간 이동·보스 기술·다음 등장을 멈추며 탑 공격과 저장 복원은 계속됨', () => {
  const g = arena('star')
  g.light = { used: false, left: 0 }
  g.spawned = 1
  g.nextSpawn = 0.02
  const boss = target(g, 'crown')
  boss.ability = 0.02
  assert.ok(ignite(g))
  step(g, 0.7)
  const saved: Game = JSON.parse(JSON.stringify(g))
  assert.ok(validGame(saved))
  assert.equal(saved.light!.left, 1.3)
  assert.equal(ignite(saved), false)
  step(saved, 1.3)
  step(g, 1.3)
  assert.deepEqual(saved, g)
  assert.deepEqual(g.light, { used: true, left: 0 })
  assert.equal(g.spawned, 1)
  assert.equal(g.nextSpawn, 0.02)
  assert.equal(g.enemies.length, 1)
  assert.equal(boss.distance, 110)
  assert.equal(boss.elapsed, 0)
  assert.equal(boss.ability, 0.02)
  assert.ok(g.towers[0].shots > 1 && boss.hp < boss.maxHp)
  assert.equal(ignite(g), false)
  step(g, 0.02)
  assert.equal(g.spawned, 2)
  assert.equal(g.enemies.length, 4)
  assert.ok(boss.distance > 110 && boss.ability > 0.02)
})

test('시간등 도중 마지막 적을 처치하면 즉시 다음 단계로 이동하고 새싹이 분열은 보류', () => {
  const g = arena('star')
  g.light = { used: false, left: 0 }
  target(g, 'puff').hp = 1
  assert.ok(ignite(g))
  step(g, 0.02)
  assert.equal(g.phase, 'choice')
  assert.equal(g.light.left, 0)
  assert.ok(validGame(g))
  const split = fresh(5)
  split.light = { used: false, left: 0 }
  build(split, 8, 'star')
  split.wave = 1
  split.perks = ['power']
  startWave(split)
  split.spawned = STAGES[4].waves[1].length
  const bud = target(split, 'bud', 0)
  Object.assign(bud, STAGES[4].paths[0][0], { hp: 1 })
  assert.ok(ignite(split))
  step(split, 1)
  assert.equal(split.phase, 'wave')
  assert.equal(split.enemies.length, 0)
  const restored: Game = JSON.parse(JSON.stringify(split))
  assert.ok(validGame(restored))
  step(restored, 1)
  assert.deepEqual(restored.enemies.map(e => e.kind), ['puff', 'puff'])
  assert.equal(restored.light!.buds, undefined)
  assert.ok(validGame(restored))
})

test('시간등 저장 검증에서 잘못된 횟수와 남은 시간, 분열 좌표를 거부', () => {
  const g = fresh()
  assert.equal(validGame({ ...g, light: { used: true, left: 1 } }), false)
  startWave(g)
  step(g, 0.1)
  for (const light of [
    null, { used: 0, left: 2 }, { used: false, left: 1 }, { used: true, left: 2.1 },
    { used: true, left: -1 }, { used: true, left: 0, buds: [] },
    { used: true, left: 1, buds: [{ path: 10, distance: -1 }] },
  ]) assert.equal(validGame({ ...g, light }), false)
})

test('등딱지의 마지막 피해는 남은 생명까지만 세고 같은 틱에 도착한 적은 중복 집계하지 않는다',()=>{
  const g=arena()
  g.life=1
  target(g,'shell').distance=2000
  target(g,'puff').distance=2000
  step(g,.02)
  assert.deepEqual(g.waveLoss?.hits,[{path:0,kind:'shell',life:1}])
  assert.ok(validGame(g))
})

test('보스가 빼앗은 생명과 이전 웨이브의 피해를 구분한다',()=>{
  const g=arena()
  target(g,'puff').distance=2000
  step(g,.02)
  assert.equal(g.life,8)
  assert.equal(Object.hasOwn(g,'waveLoss'),false)
  assert.ok(choose(g,'power')&&startWave(g))
  target(g,'crown').distance=2000
  step(g,.02)
  assert.deepEqual(g.waveLoss?.hits,[{path:0,kind:'crown',life:8}])
  assert.ok(validGame(g))
})
