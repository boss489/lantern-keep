import { CREW, HARBOR, START, STORM_HEALTH, WATCHES, expeditionChoices, formation, lit, supplies, validBeacon, validExpedition } from './expedition'
import { BLIND_RADIUS, FOG_PENALTY, FOG_SECONDS, trialFor, trialOf, medalRank } from './trials'
import type { Effect, Enemy, EnemyKind, Game, Mode, Point, Tower, TowerKind, Training } from './model'
import { ENEMIES, GUARD_DELAY, GUARD_RADIUS, PERKS, TOWERS } from './balance'
import { STAGES } from './maps'
import { arenaFor, GIFTS, stageFor, takesGift } from './relay'
export { ENEMIES, PERKS, STAGES, TOWERS }

const TICK = 1 / 50
export const ROAR_RADIUS = 96
export const ROAR_WARNING = 3
const separation = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const inRoar = (p: Point, origin: Point) => separation(p, origin) <= ROAR_RADIUS
const center = (g: Game, t: Tower) => STAGES[g.stage - 1].pads[t.pad]
const routes = STAGES.map(stage => stage.paths.map(points => {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + separation(points[i], points[i - 1]))
  }
  return { lengths, points, total: lengths[lengths.length - 1] }
}))
function locate(g: Game, e: Enemy) {
  const { lengths, points } = routes[g.stage - 1][e.path]
  let a = 0, b = lengths.length - 1
  while (b > a + 1) {
    const mid = (a + b) >> 1
    if (lengths[mid] <= e.distance) a = mid
    else b = mid
  }
  const t = (e.distance - lengths[a]) / (lengths[b] - lengths[a])
  e.x = points[a].x + t * (points[b].x - points[a].x)
  e.y = points[a].y + t * (points[b].y - points[a].y)
}

export function startingGold(stage: number, mode: Mode, training: Training) {
  if (mode === 'expedition') return START
  if (mode === 'trial') return trialFor(stage)!.gold
  const budget = mode === 'relay' ? arenaFor(stage)!.gold : mode === 'free' ? 275 : 200
  return budget + 10 * training.gold
}

export function createGame(stage: number, mode: Mode, training: Training, id: string, day: string, seed: number, gift?: string): Game {
  if (!Number.isInteger(stage) || !STAGES[stage - 1]) throw new RangeError('Unknown stage')
  if (mode === 'relay' && !arenaFor(stage)) throw new RangeError('Unknown relay arena')
  if (takesGift(mode, stage) ? !gift || !GIFTS.includes(gift) : gift !== undefined) {
    throw new RangeError('Invalid relay blessing')
  }
  if (mode === 'expedition' && stage !== HARBOR.id) throw new RangeError('Unknown expedition')
  if (mode === 'trial' && !trialFor(stage)) throw new RangeError('Unknown mastery trial')
  if (mode === 'trial' || mode === 'expedition') {
    training = { power: 0, life: 0, gold: 0 }
  }
  const life = 9 + training.life
  return {
    ...(mode === 'expedition' ? { beacon: { lower: false, cooldown: 0, storms: [] } } : {}),
    ...(mode === 'trial' ? { spent: 0 } : {}),
    stage, mode, id, day, seed, training: { ...training }, phase: 'ready',
    wave: 0, time: 0, life, maxLife: life, stars: 0, gold: startingGold(stage, mode, training),
    towers: [], enemies: [], effects: [], perks: gift ? [gift] : [], choices: [], seen: [], built: [],
    upgrades: 0, kills: 0, bosses: 0, spawned: 0, nextSpawn: 0, nextId: 1, remainder: 0,
  }
}
const controllable = (g: Game) => g.phase === 'ready' || g.phase === 'wave'
const count = (g: Game, perk: string) => g.perks.filter(p => p === perk).length
export const refund = (t: Tower) => Math.floor(t.spent * 0.7)
export const upgradeCost = (t: Tower) => Math.round(TOWERS[t.kind].cost * (t.level === 1 ? 0.9 : 1.4))
// Battle time stops between waves. Round to simulation ticks so a save just
// before the weather changes gives the same shot on the next frame.
export function fogClock(g: Game) {
  if (!trialOf(g)?.fog) return
  const period = FOG_SECONDS / TICK
  const ticks = Math.round(g.time / TICK) % (2 * period)
  const remaining = period - ticks % period
  return { active: ticks >= period, seconds: Math.ceil(remaining / (0.1 / TICK)) / 10 }
}

const fullRange = (g: Game, t: Tower) => TOWERS[t.kind].range + (t.level - 1) * 7 + count(g, 'reach') * 10
export const bellCovers = (g: Game, bell: Tower, pad: number) =>
  bell.kind === 'bell' && separation(center(g, bell), STAGES[g.stage - 1].pads[pad]) <= fullRange(g, bell)
export const sheltered = (g: Game, pad: number) => g.towers.some(t => bellCovers(g, t, pad))
export function range(g: Game, t: Tower) {
  const reduced = t.kind === 'star' && fogClock(g)?.active && !sheltered(g, t.pad)
  return fullRange(g, t) - (reduced ? FOG_PENALTY : 0)
}
export const minimumRange = (g: Game, t: Tower) => t.kind === 'star' && trialOf(g)?.blind ? BLIND_RADIUS : 0
export const damage = (g: Game, t: Tower) => Math.round(TOWERS[t.kind].damage * [0, 1, 1.85, 3.1][t.level]
  * (g.beacon && lit(g, t.pad) ? 1.5 : 1)
  * (trialOf(g)?.charged?.[waveIndex(g)].includes(t.pad) ? 2 : 1)
  * (1 + g.training.power * 0.05 + count(g, 'power') * 0.15))

export function atTowerLimit(g: Game, kind: TowerKind | null) {
  const limit = trialOf(g)?.limit
  return (limit !== undefined && g.towers.length >= limit) ||
    (kind === 'prism' && g.towers.some(t => t.kind === 'prism'))
}

export function build(g: Game, pad: number, kind: TowerKind): boolean {
  if (!controllable(g) || !Number.isInteger(pad) || !STAGES[g.stage - 1].pads[pad] ||
    g.towers.some(t => t.pad === pad) || !Object.hasOwn(TOWERS, kind)) return false
  const trial = trialOf(g)
  if (trial ? !trial.towers.includes(kind) : kind === 'prism') return false
  if (atTowerLimit(g, kind)) return false
  if (g.beacon && !CREW.includes(kind)) return false
  const spent = TOWERS[kind].cost
  if (spent > g.gold) return false
  g.gold -= spent
  if (trial) g.spent! += spent
  g.towers.push({ pad, kind, spent, level: 1, cd: 0, shots: 0 })
  if (!g.built.includes(kind)) g.built.push(kind)
  return true
}
// This optional field is used only inside the new trial. Older saves have
// no field, which means the original, closest-to-keep targeting.
export function toggleFocus(g: Game, pad: number): boolean {
  const t = g.towers.find(t => t.pad === pad)
  if (!controllable(g) || !trialOf(g)?.hunt || t?.kind !== 'star') return false
  if (t.focus === 'sage') delete t.focus
  else t.focus = 'sage'
  return true
}

export function upgrade(g: Game, pad: number): boolean {
  const t = g.towers.find(t => t.pad === pad)
  if (!controllable(g) || trialOf(g)?.noUpgrade || !t || t.level >= 3 || upgradeCost(t) > g.gold) return false
  const price = upgradeCost(t)
  g.gold -= price
  if (g.mode === 'trial') g.spent! += price
  t.spent += price
  t.level++
  g.upgrades++
  return true
}
export function sell(g: Game, pad: number): boolean {
  const i = g.towers.findIndex(t => t.pad === pad)
  if (!controllable(g) || i < 0) return false
  g.gold += refund(g.towers.splice(i, 1)[0])
  return true
}
// Zero-based index for the wave shown in the HUD, pause sheet and enemy preview.
export const waveIndex = (g: Game) => g.phase === 'ready' ? g.wave : Math.max(0, g.wave - 1)

export function startWave(g: Game): boolean {
  if (g.phase !== 'ready' || g.wave >= stageFor(g).waves.length) return false
  g.phase = 'wave'
  g.wave++
  g.waveLoss = { partial: false, hits: [] }
  g.spawned = g.nextSpawn = 0
  g.effects = []
  if (g.light) g.light = { used: false, left: 0 }
  return true
}
export function ignite(g: Game): boolean {
  if (g.phase !== 'wave' || !g.light || g.light.used || !g.enemies.length) return false
  g.light.used = true
  g.light.left = 2
  return true
}
export function choose(g: Game, id: string): boolean {
  if (g.phase !== 'choice' || !g.choices.includes(id)) return false
  if (g.beacon) g.effects = []
  if (g.beacon && WATCHES[g.wave].storm) {
    if (id === 'storm') g.beacon.storms.push(g.wave + 1)
  } else g.perks.push(id)
  if (id === 'gold') g.gold += 70
  if (id === 'mend') g.life = Math.min(g.maxLife, g.life + 3)
  g.choices = []
  g.phase = 'ready'
  return true
}

function effect(g: Game, kind: Effect['kind'], to: Point, extra: Partial<Effect> = {}) {
  const fx: Effect = { kind, x: to.x, y: to.y, age: 0, duration: 0.3, ...extra }
  // Never retain an enemy or pad reference inside a serialized effect.
  if (fx.from) fx.from = { x: fx.from.x, y: fx.from.y }
  g.effects.push(fx)
}
// One-based wave number and zero-based slot, shared by scouting and combat.
// Summons and splits inherit their parent's path and aren't scheduled arrivals.
export function arrivalPath(g: Game, wave: number, slot: number) {
  const paths = STAGES[g.stage - 1].paths.length
  const offset = g.mode === 'daily' ? Math.abs(g.seed) % paths : 0
  return (slot + wave + offset) % paths
}

export function arrivalShield(g: Game, wave: number, kind: EnemyKind) {
  if (g.mode === 'relay' && g.stage === 8 && !ENEMIES[kind].boss) return 0.25
  return g.beacon ? formation(g, wave - 1).barrier ?? 0 : 0
}

function summon(g: Game, kind: EnemyKind, path: number, distance = 0, scale = 1) {
  const spec = ENEMIES[kind]
  const watch = g.beacon && WATCHES[g.wave - 1]
  const threat = watch ? (spec.boss ? watch.bossHealth! : watch.health) : spec.boss ? 1 + g.stage * 0.15
    : 1 + (g.stage - 1) * 0.033 + (g.wave - 1) * (0.08 + 0.036 * g.stage)
  if (g.beacon?.storms.includes(g.wave)) scale *= STORM_HEALTH
  if (g.mode === 'relay' && kind === 'eclipse') scale *= 0.75
  const maxHp = Math.round(spec.hp * threat * scale * (trialOf(g)?.health ?? 1))
  const e: Enemy = {
    x: 0, y: 0, distance: Math.max(0, distance), id: g.nextId++, kind, path, maxHp, hp: maxHp, slow: 0,
    elapsed: 0, ability: kind === 'guard' ? GUARD_DELAY : kind === 'tide' ? 0 : 2, barrier: 0,
  }
  e.barrier = Math.ceil(maxHp * arrivalShield(g, g.wave, kind))
  locate(g, e)
  g.enemies.push(e)
  if (!g.seen.includes(kind)) g.seen.push(kind)
  effect(g, 'spawn', e, { radius: spec.boss ? 29 : 13 })
}
export const shieldCapacity = (e: Enemy) => e.kind === 'tide' ? Math.ceil(e.maxHp * 0.08) : e.maxHp

function skill(g: Game, e: Enemy) {
  switch (e.kind) {
    case 'sage':
      e.ability = 3
      for (const ally of g.enemies) {
        if (ally === e || ally.hp <= 0 || ally.hp >= ally.maxHp || separation(e, ally) > 81) continue
        ally.hp = Math.min(ally.maxHp, ally.hp + Math.min(35, Math.ceil(ally.maxHp * 0.2)))
        effect(g, 'heal', ally, { targetId: ally.id, duration: 0.52 })
      }
      break
    case 'crown':
      e.ability = 4
      summon(g, 'puff', e.path, e.distance, 0.65)
      summon(g, 'puff', e.path, e.distance - 22, 0.65)
      effect(g, 'boss', e, { radius: 44, text: '소환', duration: 0.7 })
      break
    case 'tide':
      e.ability = 5
      e.barrier = shieldCapacity(e)
      effect(g, 'boss', e, { radius: 34, text: '물결 방패', duration: 0.7 })
      break
    case 'eclipse':
      e.ability = 4
      for (const t of g.towers) {
        if (inRoar(center(g, t), e)) t.cd = Math.max(1, t.cd)
      }
      effect(g, 'boss', e, { radius: ROAR_RADIUS, text: '포효', duration: 1 })
      break
  }
}
function advance(g: Game, e: Enemy, total: number) {
  const spec = ENEMIES[e.kind]
  e.elapsed += TICK
  e.slow = Math.max(0, e.slow - TICK)
  if (e.kind !== 'guard') e.ability = Math.max(0, e.ability - TICK)
  let speed = spec.speed
  if (g.beacon && !e.slow && formation(g, g.wave - 1).rush) speed *= 1.5
  if (g.mode === 'daily') speed *= 1.15
  if (g.mode === 'relay' && g.stage === 12 && !spec.boss && e.path !== 2) speed *= 1.25
  if (e.kind === 'dash' && e.distance > total / 2) speed *= 1.3
  if (e.kind === 'wisp' && !e.slow && e.elapsed % 3 < 1) speed *= 2
  if (e.slow) speed *= spec.boss ? 0.8 : 0.55
  e.distance += speed * TICK
}

// Project only the dragon's movement, never attacks, spawns or effects. Recompute
// after fresh frost hits. The lamp suspends both travel and the cast clock.
export function roarForecast(g: Game) {
  if (g.phase !== 'wave') return
  const dragon = g.enemies.find(e => e.kind === 'eclipse')
  if (!dragon || dragon.ability > ROAR_WARNING) return
  const origin = { ...dragon }
  const { total } = routes[g.stage - 1][origin.path]
  do {
    advance(g, origin, total)
    if (origin.distance >= total) return
  } while (origin.ability > 0)
  locate(g, origin)
  const pads = STAGES[g.stage - 1].pads.map(p => inRoar(p, origin))
  const towers = g.towers.filter(t => pads[t.pad])
  const seconds = Math.ceil(dragon.ability * 10) / 10
  return { origin, pads, towers, seconds, remaining: dragon.ability / ROAR_WARNING }
}

const lifeLost = (kind: EnemyKind, life: number) =>
  ENEMIES[kind].boss ? life : Math.min(life, kind === 'shell' ? 2 : 1)

function move(g: Game, e: Enemy) {
  const spec = ENEMIES[e.kind]
  const { total } = routes[g.stage - 1][e.path]
  advance(g, e, total)
  if (e.distance >= total) {
    const life = lifeLost(e.kind, g.life)
    if (life) {
      // An older mid-wave save can only describe damage after it was resumed.
      const loss = g.waveLoss ??= { partial: true, hits: [] }
      loss.hits.push({ path: e.path, kind: e.kind, life })
      g.life -= life
    }
    e.hp = 0
    effect(g, 'leak', e, { radius: 32, text: spec.boss ? '함락' : e.kind === 'shell' ? '−2' : '−1', duration: 0.55 })
    return
  }
  locate(g, e)
  if (e.ability === 0 && (spec.boss || e.kind === 'sage')) skill(g, e)
}

// Resolve after movement so the radius uses the same tick for the whole group.
// Zero means spent, whether interrupted by frost or discharged normally.
function escort(g: Game) {
  for (const guard of g.enemies) {
    if (guard.kind !== 'guard' || !guard.ability || guard.hp <= 0) continue
    guard.ability = Math.max(0, guard.ability - TICK)
    if (guard.ability) continue
    for (const ally of g.enemies) {
      if (ally.path === guard.path && ally.hp > 0 && separation(guard, ally) <= GUARD_RADIUS) {
        ally.barrier = ally.maxHp
      }
    }
    effect(g, 'ward', guard, { radius: GUARD_RADIUS, text: '방패', duration: 1.2 })
  }
}

function split(g: Game, path: number, distance: number) {
  summon(g, 'puff', path, distance, 0.4)
  summon(g, 'puff', path, distance - 21, 0.4)
}
function hit(g: Game, t: Tower, e: Enemy, base: number) {
  if (t.kind === 'frost') {
    e.slow = 1.6
    if (e.kind === 'guard' && e.ability > 0) {
      e.ability = 0
      effect(g, 'frost', e, { text: '차단', radius: 22, duration: 1.2 })
    }
  }
  if (e.kind === 'shell' && t.kind !== 'star') base *= 0.7
  if (e.kind === 'moth') base *= t.kind === 'volt' ? 1.5 : t.kind === 'bloom' ? 0.5 : 1
  if (e.kind === 'puff' && t.kind === 'bloom') base *= 1.2
  const shield = e.barrier
  if (e.barrier > 0) {
    const rate = t.kind === 'volt' ? 3 : 1
    const absorbed = Math.min(e.barrier, Math.round(base * rate))
    e.barrier -= absorbed
    base = Math.max(0, base - absorbed / rate)
  }
  const hpLost = Math.round(base)
  e.hp -= hpLost
  if (e.hp > 0) {
    effect(g, 'hit', e, { duration: 0.32, targetId: e.id,
      impact: { tower: t.kind, hpLost, shieldLost: shield - e.barrier } })
    return
  }
  const boss = ENEMIES[e.kind].boss
  g.kills++
  if (boss) g.bosses++
  if (!g.beacon) g.gold += boss ? 40 : 6
  effect(g, 'death', e, { radius: boss ? 49 : 17, duration: boss ? 0.75 : 0.38 })
  if (e.kind === 'bud') {
    if (g.light?.left) (g.light.buds ??= []).push({ path: e.path, distance: e.distance })
    else split(g, e.path, e.distance)
  }
}
export function interval(g: Game, t: Tower) {
  let aura = 0
  for (const bell of g.towers) {
    if (bell !== t && bellCovers(g, bell, t.pad)) {
      aura = Math.max(aura, (15 + bell.level * 10) / 100)
    }
  }
  return TOWERS[t.kind].interval / (1 + aura + count(g, 'haste') * 0.12)
}

// Links derive from the current pads, including after sales or restore. The
// placement ghost uses exactly the same test as a live star endpoint.
export const beamWidth = (level: number) => 20 + level * 8
export function linksTo(g: Game, prism: Tower, pad: number) {
  return separation(center(g, prism), STAGES[g.stage - 1].pads[pad]) <= range(g, prism)
}

export function inBeam(p: Point, a: Point, b: Point, width: number) {
  const dx = b.x - a.x, dy = b.y - a.y
  const projection = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)
  const u = Math.max(0, Math.min(1, projection))
  return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy) <= width / 2
}

function pulse(g: Game, prism: Tower) {
  const from = center(g, prism), width = beamWidth(prism.level)
  const ends = g.towers.filter(t => t.kind === 'star' && linksTo(g, prism, t.pad)).map(t => center(g, t))
  if (!ends.length) return
  // Snapshot before applying hits. Neither overlapping rays nor newly split
  // children can receive a second hit from the same pulse.
  const targets = g.enemies.filter(e => e.hp > 0 && ends.some(end => inBeam(e, from, end, width)))
  if (!targets.length) return
  prism.shots++
  prism.cd = interval(g, prism)
  const power = damage(g, prism)
  for (const end of ends) effect(g, 'prism', end, { from, duration: .21 })
  for (const e of targets) hit(g, prism, e, power)
}

// The battle cursor previews the same candidate that fire() uses. It may
// change until the next shot if enemies move or another tower hits them.
export function nextTarget(g: Game, t: Tower) {
  if (t.kind === 'prism') return
  const from = center(g, t)
  const reach = range(g, t)
  const minimum = minimumRange(g,t)
  let target: Enemy | undefined
  const needsFrost = t.kind === 'star' && trialOf(g)?.needsFrost
  let best = Infinity
  for (const e of g.enemies) {
    if (e.hp <= 0 || (needsFrost && !e.slow)) continue
    const distance = separation(e,from)
    if (distance > reach || distance < minimum) continue
    const left = routes[g.stage - 1][e.path].total - e.distance
    if (target && t.focus === 'sage' && target.kind === 'sage' && e.kind !== 'sage') continue
    if (left < best || (t.focus === 'sage' && e.kind === 'sage' && target?.kind !== 'sage')) {
      best = left
      target = e
    }
  }
  return target
}

function fire(g: Game, t: Tower) {
  t.cd = Math.max(0, t.cd - TICK)
  if (t.cd > 0) return
  if (t.kind === 'prism') return pulse(g, t)
  const from = center(g, t), reach = range(g,t)
  let target = nextTarget(g,t)
  if (!target) return
  t.shots++
  t.cd = interval(g, t)
  const power = damage(g, t)
  if (t.kind === 'volt') {
    const struck = new Set<Enemy>()
    let origin = from
    while (target) {
      const current: Enemy = target
      struck.add(current)
      effect(g, t.kind, current, { from: origin })
      hit(g, t, current, power * 0.84 ** (struck.size - 1))
      if (struck.size === 4) break
      origin = current
      target = undefined
      let nearest = 75
      for (const e of g.enemies) {
        if (e.hp <= 0 || struck.has(e)) continue
        const d = separation(origin, e)
        if (d <= nearest) {
          nearest = d
          target = e
        }
      }
    }
  } else if (t.kind === 'star') {
    effect(g, 'star', target, { from, duration: 0.22 })
    hit(g, t, target, power)
  } else {
    const radius = t.kind === 'bloom' ? 59 : t.kind === 'bell' ? reach : 44
    const impact = t.kind === 'bell' ? from : target
    effect(g, t.kind, impact, { from, radius, duration: 0.44 })
    for (const e of g.enemies.slice()) {
      if (e.hp > 0 && separation(impact, e) <= radius) hit(g, t, e, power)
    }
  }
}

function tick(g: Game) {
  const front = g.beacon && formation(g, g.wave - 1)
  const stage = front ? HARBOR : stageFor(g)
  const wave = front ? front.wave : stage.waves[g.wave - 1]
  if (g.beacon?.cooldown) g.beacon.cooldown--
  g.time += TICK
  if (g.effects.length) g.effects = g.effects.filter(fx => (fx.age += TICK) < fx.duration)
  if (!g.light?.left && g.spawned < wave.length) {
    g.nextSpawn -= TICK
    if (g.nextSpawn <= 0) {
      const schedule = front ?? trialOf(g)
      for (let i = 0; i < (schedule?.group ?? 1); i++) {
        const path = arrivalPath(g, g.wave, g.spawned)
        summon(g, wave[g.spawned++], path)
      }
      g.nextSpawn = schedule ? schedule.gap : g.mode === 'relay' && g.stage === 4 ? 0.46 :
        (1 - 0.026 * (g.stage - 1) - 0.03 * (g.wave - 1)) * (g.mode === 'free' ? 0.75 : 1)
    }
  }
  if (!g.light?.left) for (const e of g.enemies.slice()) move(g, e)
  if (trialOf(g)?.escort) escort(g)
  if (g.life > 0) for (const tower of g.towers) fire(g, tower)
  g.enemies = g.enemies.filter(e => e.hp > 0)
  if (g.light?.left) {
    const ticksLeft = Math.round(g.light.left / TICK) - 1
    g.light.left = Math.max(0, ticksLeft * TICK)
    if (!g.light.left && g.light.buds) {
      for (const bud of g.light.buds) split(g, bud.path, bud.distance)
      delete g.light.buds
    }
  }
  if (!g.life) {
    g.phase = 'lost'
  } else if (!g.enemies.length && !g.light?.buds?.length && g.spawned === wave.length) {
    delete g.waveLoss
    if (g.wave === (front ? WATCHES.length : stage.waves.length)) {
      g.phase = 'won'
      g.stars = g.mode === 'trial' ? medalRank(g) : g.life === g.maxLife ? 3 : g.life >= Math.ceil(g.maxLife / 2) ? 2 : 1
    } else {
      g.phase = 'choice'
      g.gold += g.beacon ? supplies(g) : 35
      const odd = (g.seed + g.wave + g.stage) % 2 !== 0
      g.choices = g.beacon ? expeditionChoices(g) : g.mode === 'trial' ? [...GIFTS] :
        ['power', odd ? 'reach' : 'haste', g.life < g.maxLife && odd ? 'mend' : 'gold']
    }
  }
  if (g.phase !== 'wave' && g.beacon) g.beacon.cooldown = 0
  if (g.phase !== 'wave' && g.light) g.light.left = 0
}

// Integer-rate ticks keep movement, shots and ability timers independent of FPS
// and speed controls. Stop immediately at decisions, even for a long frame.
export function step(g: Game, seconds: number): void {
  if (g.phase !== 'wave' || !Number.isFinite(seconds) || seconds <= 0) return
  g.remainder += seconds
  while (g.remainder >= TICK - 1e-10 && g.phase === 'wave') {
    g.remainder = Math.max(0, g.remainder - TICK)
    tick(g)
  }
  if (g.phase !== 'wave' || g.remainder < 1e-10) g.remainder = 0
}

const bounded = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max
const integer = (n: number, max: number) => Number.isInteger(n) && bounded(n, max)
const point = (v: Point) => v && bounded(v.x, 361) && bounded(v.y, 451)
const has = (table: object, key: string) => typeof key === 'string' && Object.hasOwn(table, key)
const distinct = (items: string[], table: object) =>
  Array.isArray(items) && new Set(items).size === items.length && items.every(x => has(table, x))
const effectKinds = [...Object.keys(TOWERS), 'hit', 'death', 'heal', 'leak', 'boss', 'spawn', 'ward']

/** Validate saved runs before handing positions or timers to the game loop. */
export function validGame(value: unknown): value is Game {
  const g = value as Game
  if (!g || !integer(g.stage, STAGES.length) || g.stage === 0 ||
    typeof g.id !== 'string' || !g.id || g.id.length > 128 || !Number.isSafeInteger(g.seed) ||
    typeof g.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(g.day) ||
    !['campaign', 'free', 'daily', 'relay', 'trial', 'expedition'].includes(g.mode) || !validBeacon(g) || !g.training ||
    ![g.training.power, g.training.life, g.training.gold].every(n => integer(n, 5))) return false
  const stage = stageFor(g)
  if (!stage) return false
  const gifted = takesGift(g.mode, g.stage)
  if (!['ready', 'wave', 'choice', 'won', 'lost'].includes(g.phase) ||
    !integer(g.wave, stage.waves.length) || (g.wave === 0 && g.phase !== 'ready') ||
    (g.wave === stage.waves.length && (g.phase === 'ready' || g.phase === 'choice')) ||
    !integer(g.spawned, stage.waves[g.wave - 1]?.length ?? 0) || !bounded(g.nextSpawn, 2) ||
    !integer(g.nextId, 2000) || g.nextId === 0 || !bounded(g.remainder, TICK) || !bounded(g.time, 5000) ||
    g.maxLife !== 9 + g.training.life || !integer(g.life, g.maxLife) || !integer(g.gold, 10000) ||
    !integer(g.stars, 3) || (g.phase === 'lost') !== (g.life === 0) || (g.phase === 'won') !== (g.stars > 0) ||
    (g.phase === 'won' && (g.wave !== stage.waves.length || (g.mode === 'relay' && (g.bosses !== 1 || !g.time)))) ||
    !integer(g.kills, g.nextId - 1) || !integer(g.bosses, g.beacon ? 3 : 1) || !integer(g.upgrades, 1000) ||
    !distinct(g.seen, ENEMIES) || !distinct(g.built, TOWERS) ||
    !Array.isArray(g.choices) || !Array.isArray(g.perks) || !g.perks.every(x => has(PERKS, x))) return false
  if (!g.beacon && (!distinct(g.choices, PERKS) || g.choices.length !== (g.phase === 'choice' ? 3 : 0) ||
    (gifted && !GIFTS.includes(g.perks[0])) ||
    g.perks.length !== Number(gifted) + (g.phase === 'ready' ? g.wave : g.wave - 1))) return false
  const trial = trialOf(g)
  if (g.waveLoss !== undefined) {
    const loss = g.waveLoss
    if (!loss || (g.phase !== 'wave' && g.phase !== 'lost') || typeof loss.partial !== 'boolean' ||
      !Array.isArray(loss.hits) || loss.hits.length > g.maxLife) return false
    let life = g.life
    for (let i = loss.hits.length - 1; i >= 0; i--) {
      const h = loss.hits[i]
      if (!h || !integer(h.path, stage.paths.length - 1) || !g.seen.includes(h.kind) ||
        !integer(h.life, g.maxLife - life) || !h.life || h.life !== lifeLost(h.kind, life + h.life)) return false
      life += h.life
    }
  }
  if (trial && (g.light !== undefined || g.training.power || g.training.life || g.training.gold ||
    !integer(g.spent!, 10000) || g.bosses || !g.built.every(k => trial.towers.includes(k)) ||
    ![...g.choices, ...g.perks].every(k => GIFTS.includes(k)) || g.spawned % trial.group ||
    (g.phase === 'won' && (!g.spent || !g.time || g.stars !== medalRank(g) || g.enemies?.length ||
      g.spawned !== stage.waves.at(-1)!.length)))) return false
  if (!trial && g.built.includes('prism')) return false
  if (!trial?.escort && g.seen.includes('guard')) return false
  if (g.light !== undefined) {
    const lamp = g.light
    if (!lamp || typeof lamp.used !== 'boolean' || !bounded(lamp.left, 2) ||
      (lamp.used && g.wave === 0) || (lamp.left && (!lamp.used || g.phase !== 'wave'))) return false
    if (lamp.buds !== undefined && (!lamp.left || !Array.isArray(lamp.buds) ||
      lamp.buds.length > stage.waves[g.wave - 1].filter(k => k === 'bud').length ||
      !lamp.buds.every(b => b && integer(b.path, stage.paths.length - 1) &&
        bounded(b.distance, routes[g.stage - 1][b.path].total)))) return false
  }
  if (!Array.isArray(g.towers) || g.towers.length > stage.pads.length ||
    !g.towers.every(t => t && integer(t.pad, stage.pads.length - 1) && g.built.includes(t.kind) &&
      ((t.focus === undefined) || (trial?.hunt && t.kind === 'star' && t.focus === 'sage')) &&
      integer(t.level, 3) && t.level > 0 && integer(t.shots, 100000) && bounded(t.cd, 2) &&
      t.spent === TOWERS[t.kind].cost + (t.level >= 2 ? upgradeCost({ ...t, level: 1 }) : 0)
        + (t.level >= 3 ? upgradeCost({ ...t, level: 2 }) : 0)) ||
    new Set(g.towers.map(t => t.pad)).size !== g.towers.length) return false
  if (g.beacon && !validExpedition(g)) return false
  if (trial && (g.towers.filter(t => t.kind === 'prism').length > 1 || g.towers.length > (trial.limit ?? stage.pads.length) ||
    (trial.noUpgrade && (g.upgrades || g.towers.some(t => t.level !== 1))) ||
    g.spent! < g.towers.reduce((sum, t) => sum + t.spent, 0))) return false
  if (!Array.isArray(g.enemies) || g.enemies.length > 200 ||
    (g.enemies.length && g.phase !== 'wave' && g.phase !== 'lost') ||
    !g.enemies.every(e => point(e) && integer(e.id, g.nextId - 1) && e.id > 0 && g.seen.includes(e.kind) &&
      integer(e.path, stage.paths.length - 1) && bounded(e.distance, routes[g.stage - 1][e.path].total) &&
      integer(e.maxHp, 10000) && integer(e.hp, e.maxHp) && e.hp > 0 && bounded(e.slow, 2) &&
      bounded(e.elapsed, 200) && bounded(e.ability, 5) && integer(e.barrier, 1000) &&
      (!trial?.escort || e.barrier <= e.maxHp) &&
      (e.kind !== 'guard' || !e.ability || (!e.slow && Math.abs(e.elapsed + e.ability - GUARD_DELAY) < 1e-8))) ||
    new Set(g.enemies.map(e => e.id)).size !== g.enemies.length) return false
  return Array.isArray(g.effects) && g.effects.length <= 1000 && g.effects.every(f =>
    point(f) && (f.kind !== 'ward' || trial?.escort) && (f.kind !== 'prism' || g.built.includes('prism')) && effectKinds.includes(f.kind) && (f.from === undefined || point(f.from)) &&
    (f.targetId === undefined || ((f.kind === 'heal' || f.kind === 'hit') && integer(f.targetId, g.nextId - 1) && f.targetId > 0)) &&
    (f.impact === undefined || (f.kind === 'hit' && f.targetId && f.impact && has(TOWERS, f.impact.tower) &&
      integer(f.impact.hpLost, 10000) && integer(f.impact.shieldLost, 1000))) &&
    (f.radius === undefined || bounded(f.radius, 250)) && (f.text === undefined ||
      (typeof f.text === 'string' && f.text.length <= 30)) && bounded(f.age, f.duration) &&
      bounded(f.duration, 2) && f.duration > 0)
}
