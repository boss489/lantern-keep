import { expeditionStage } from './expedition'
import { trialFor } from './trials'
import { parseWave, STAGES } from './maps'
import type { Game, Mode, Stage } from './model'

// Share the painted routes and pads, never the campaign's wave arrays.
const encounters = [
  {
    ...STAGES[3], boss: 'crown', gold: 350, rule: '가시 행렬', skill: '소환',
    tip: '적이 0.46초마다 몰려와요. 두 길이 만나는 곳에서 새싹이 무리를 막으세요.',
    waves: ['ppbd ddpp bbpp dpdb pppd', 'bbpp ssdd C pbpb dddd bbpp sspp'],
  },
  {
    ...STAGES[7], boss: 'tide', gold: 550, rule: '거품 갑옷', skill: '방패',
    tip: '부하들은 체력의 25%만큼 방패를 두르고 나와요. 파도령은 왼쪽에서 출발해요.',
    waves: ['mmdp ssmm bhmd ppsh ddmm', 'shmm bddp T msbh ssmm bddp hhmm'],
  },
  {
    ...STAGES[11], boss: 'eclipse', gold: 960, rule: '그믐바람', skill: '포효',
    tip: '양옆 길의 부하는 25% 빨라져요. 가운데 지름길로 오는 그믐용은 체력이 25% 낮아요.',
    waves: ['ddd wwm shb ddw mmp bbs www dhp', 'shd wwb mdp E bm ssd hhw bbd wwm mmd'],
  },
] as const
export const ARENAS = encounters.map(a => ({ ...a, waves: a.waves.map(parseWave) }))

export const GIFTS = ['power', 'reach', 'haste']
export const takesGift = (mode: Mode, stage: number) => mode === 'relay' && stage !== ARENAS[0].id
export const arenaFor = (stage: number) => ARENAS.find(a => a.id === stage)
export const stageFor = (g: Game): Stage => g.mode === 'relay' ? arenaFor(g.stage)! :
  g.mode === 'trial' ? trialFor(g.stage)! : g.mode === 'expedition' ? expeditionStage(g) : STAGES[g.stage - 1]

// Integer centiseconds reflect active simulation time at any playback speed.
interface Leg { stars: number; cs: number }
export interface Relay {
  legs: Leg[]
  clears: number
  bestStars: number
  bestCs: number
}

// Keep the last completed scorecard until the next first victory.
export const nextLeg = (r?: Relay) => (r?.legs.length ?? 0) % ARENAS.length
export const totalStars = (r: Relay) => r.legs.reduce((n, leg) => n + leg.stars, 0)
export const totalCs = (r: Relay) => r.legs.reduce((n, leg) => n + leg.cs, 0)

export function recordLeg(previous: Relay | undefined, g: Game): Relay {
  const legs = previous?.legs.slice(0, nextLeg(previous)) ?? []
  legs.push({ stars: g.stars, cs: Math.round(g.time * 100) })
  const r = { clears: 0, bestStars: 0, bestCs: 0, ...previous, legs }
  if (r.legs.length === ARENAS.length) {
    r.clears++
    r.bestStars = Math.max(r.bestStars, totalStars(r))
    r.bestCs = Math.min(r.bestCs || Infinity, totalCs(r))
  }
  return r
}

const positive = (n: number, limit: number) => Number.isInteger(n) && n > 0 && n <= limit
export function validRelay(r: Relay) {
  if (!r || !Array.isArray(r.legs) || r.legs.length > ARENAS.length ||
      !r.legs.every(l => l && positive(l.stars, 3) && positive(l.cs, 500000))) return false
  const complete = r.legs.length === ARENAS.length
  if (!r.clears) return r.clears === 0 && !complete && r.bestStars === 0 && r.bestCs === 0
  return positive(r.clears, Number.MAX_SAFE_INTEGER) && positive(r.bestStars, 9) && r.bestStars >= 3 &&
    positive(r.bestCs, 1500000) && (!complete || (r.bestStars >= totalStars(r) && r.bestCs <= totalCs(r)))
}
