import { recordExpedition, validRecord, type ExpeditionRecord } from './expedition'
import { ENEMIES, TOWERS } from './balance'
import { ARENAS, nextLeg, recordLeg, validRelay, type Relay } from './relay'
import { trialOf, validTrials, recordTrial, type TrialBook } from './trials'
import { validGame } from './engine'
import type { EnemyKind, Game, Skin, TowerKind, Training } from './model'

export type Outcome = 'success' | 'cancel' | 'failure'
export type SaveStatus = 'ok' | 'recovered' | 'corrupt' | 'unavailable' | 'stale'
export interface Profile {
  version: 1
  revision: number
  coins: number
  gems: number
  stars: number[]
  training: Training
  settings: { sound: boolean; music?: boolean; vibration: boolean; motion: boolean }
  tutorial: boolean
  seen: EnemyKind[]
  built: TowerKind[]
  skin: Skin
  skins: Skin[]
  receipts: { orderId: string; sku: string }[]
  claimed: string[]
  // Separate optional list: a v1 client from before mastery will preserve the
  // unknown property while still accepting its original claimed ID list.
  masteryClaimed?: number[]
  game: Game | null
  // Separate slot so pre-expedition v1 clients can read and update the same
  // profile, even while this run is in progress.
  voyage?: { game: Game; docked: boolean }
  expedition?: ExpeditionRecord
  relay?: Relay
  trials?: TrialBook
  lastRun: string
  dailyDay: string
  adDay: string
  stats: { wins: number; losses: number; kills: number; bosses: number; upgrades: number; daily: number }
}

export function newProfile(): Profile {
  return {
    version: 1, revision: 0, coins: 0, gems: 0,
    stars: Array(12).fill(0),
    training: { power: 0, life: 0, gold: 0 },
    settings: { sound: true, music: true, vibration: true, motion: true },
    tutorial: false, seen: [], built: [],
    skin: 'default', skins: ['default'], receipts: [], claimed: [],
    game: null, lastRun: '', dailyDay: '', adDay: '',
    stats: { wins: 0, losses: 0, kills: 0, bosses: 0, upgrades: 0, daily: 0 },
  }
}

export function today(date = new Date()): string {
  return new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10)
}

export function canUseBell(p: Profile, g: Game) {
  return p.stars[0] > 0 || !!trialOf(g)?.towers.includes('bell')
}

export function unlocked(p: Profile): number {
  const next = p.stars.indexOf(0)
  return next < 0 ? p.stars.length : next + 1
}

// A campaign remains sequential until all twelve stages are cleared. After
// that, point to the earliest imperfect stage, without unlocking anything.
export function campaignGoal(p: Profile) {
  const cleared = p.stars.filter(Boolean).length
  const perfect = p.stars.filter(n => n === 3).length
  const stars = p.stars.reduce((a,b)=>a+b,0)
  const missing = p.stars.findIndex(n=>n<3)
  const kind = cleared < p.stars.length ? 'advance' : missing >= 0 ? 'perfect' : 'complete'
  const stage = kind === 'advance' ? unlocked(p) : kind === 'perfect' ? missing + 1 : p.stars.length
  return { kind, stage, perfect, stars } as const
}

export function trainCost(level: number) {
  return (level + 1) * 40
}

export function train(p: Profile, key: keyof Training): boolean {
  const level = p.training[key]
  if (!Number.isInteger(level) || level < 0 || level >= 5 || p.coins < trainCost(level)) return false
  p.coins -= trainCost(level)
  p.training[key]++
  return true
}

function discover(p: Profile, g: Game) {
  for (const id of g.seen) if (!p.seen.includes(id)) p.seen.push(id)
  for (const id of g.built) if (!p.built.includes(id)) p.built.push(id)
}

export const activeGame = (p: Profile) => p.game ?? (p.voyage && !p.voyage.docked ? p.voyage.game : null)

export function checkpointExpedition(p: Profile, g: Game) {
  if (activeGame(p)?.id !== g.id || p.voyage?.game.id !== g.id || g.id === p.lastRun || g.mode !== 'expedition' ||
      g.phase !== 'choice' || !validGame(g)) return 0
  const { record, gems } = recordExpedition(p.expedition, g)
  p.expedition = record
  p.gems += gems
  return gems
}

// Settlement and clearing the active run are persisted in a single profile write.
export function finish(p: Profile, g: Game) {
  const active = activeGame(p)
  if (!active || active.id !== g.id || active.mode !== g.mode || g.id === p.lastRun ||
      (g.phase !== 'won' && g.phase !== 'lost') ||
      (g.mode === 'relay' && (g.stage !== ARENAS[nextLeg(p.relay)].id || !validGame(g))) ||
      (g.mode === 'trial' && !validGame(g)) ||
      (g.mode === 'expedition' && (p.voyage?.game.id !== g.id || !validGame(g))) ||
      (g.mode === 'campaign' && g.stage > unlocked(p))) return null
  let gems = 0
  if (g.mode === 'expedition') {
    const result = recordExpedition(p.expedition, g)
    if (result.record) p.expedition = result.record
    gems = result.gems
    delete p.voyage
  } else p.game = null
  p.lastRun = g.id
  discover(p, g)
  p.stats.kills += g.kills
  p.stats.upgrades += g.upgrades
  p.stats.bosses += g.bosses
  if (g.phase === 'lost') {
    p.stats.losses++
    p.gems += gems
    return { coins: 0, gems, stars: 0, first: false }
  }
  p.stats.wins++
  let coins = 20, first = false
  if (g.mode === 'campaign') {
    const best = p.stars[g.stage - 1]
    first = best === 0
    if (first) {
      coins += 30 + 5 * g.stage
      gems += g.stage % 4 === 0 ? 6 : 3
    }
    coins += Math.max(0, g.stars - best) * 10
    p.stars[g.stage - 1] = Math.max(g.stars, best)
  } else if (g.mode === 'trial') {
    const book = p.trials ??= {}
    const previous = book[g.stage]
    const record = recordTrial(previous, g)
    first = !previous
    gems = record.medal - (previous?.medal ?? 0)
    book[g.stage] = record
  } else if (g.mode === 'relay') {
    p.relay = recordLeg(p.relay, g)
  } else if (g.mode === 'daily' && g.day > p.dailyDay) {
    first = true
    p.dailyDay = g.day
    p.stats.daily++
    coins += 40
    gems += 5
  }
  p.coins += coins
  p.gems += gems
  return { coins, gems, stars: g.stars, first }
}

export function missions(p: Profile) {
  const stages = p.stars.filter(Boolean).length
  const stars = p.stars.reduce((a, b) => a + b, 0)
  function item(id: string, name: string, progress: number, goal: number, coins: number, gems: number, mastery?: number) {
    return { id, name, progress: Math.min(progress, goal), goal, coins, gems, mastery,
      claimed: mastery ? !!p.masteryClaimed?.includes(mastery) : p.claimed.includes(id) }
  }
  return [
    item('welcome', '첫 승리 거두기', p.stats.wins, 1, 40, 3),
    item('builder', '기본 탑 5종 세우기', p.built.filter(k => k !== 'prism').length, 5, 50, 4),
    item('tinker', '전투 중 탑 10회 강화하기', p.stats.upgrades, 10, 40, 3),
    item('hunter', '그림자 100마리 물리치기', p.stats.kills, 100, 50, 3),
    item('chapter1', '첫 번째 장 완주하기', stages, 4, 60, 5),
    item('chapter2', '두 번째 장 완주하기', stages, 8, 80, 5),
    item('guardian', '모든 장 완주하기', stages, 12, 100, 8),
    item('stars', '캠페인 별 36개 모으기', stars, 36, 100, 8),
    item('perfect1', '반딧숲 · 4개 지도 별 3개', p.stars.slice(0,4).filter(v=>v===3).length, 4, 40, 2, 1),
    item('perfect2', '유리 해안 · 4개 지도 별 3개', p.stars.slice(4,8).filter(v=>v===3).length, 4, 50, 3, 2),
    item('perfect3', '그믐 산맥 · 4개 지도 별 3개', p.stars.slice(8,12).filter(v=>v===3).length, 4, 60, 4, 3),
    item('bestiary', '그림자 10종 만나기', p.seen.length, 10, 50, 3),
    item('daily', '일일 도전 3일 성공하기', p.stats.daily, 3, 70, 6),
  ]
}

export function claim(p: Profile, id: string) {
  const m = missions(p).find(m => m.id === id)
  if (!m || m.claimed || m.progress < m.goal) return false
  if(m.mastery)(p.masteryClaimed ??= []).push(m.mastery)
  else p.claimed.push(m.id)
  p.coins += m.coins
  p.gems += m.gems
  return true
}

interface Product { sku: string; skin: Skin; name: string; description: string; gems: number }
export const PRODUCTS: readonly Product[] = [
  { sku: 'keep.rose', skin: 'rose', name: '장밋빛 정원', description: '성채와 탑에 장밋빛을 입혀요.', gems: 18 },
  { sku: 'keep.moon', skin: 'moon', name: '달빛 궁전', description: '성채와 탑이 달빛을 머금어요.', gems: 24 },
  { sku: 'keep.jade', skin: 'jade', name: '비취의 숲', description: '성채와 탑에 비취빛이 감돌아요.', gems: 30 },
]

export function equip(p: Profile, skin: Skin) {
  if (!p.skins.includes(skin)) return false
  p.skin = skin
  return true
}

export function buy(p: Profile, sku: string) {
  const product = PRODUCTS.find(x => x.sku === sku)
  if (!product || p.gems < product.gems || p.skins.includes(product.skin)) return false
  p.gems -= product.gems
  p.skins.push(product.skin)
  return true
}

interface BillingProvider {
  purchase(sku: string, orderId: string): { outcome: Outcome; sku: string; orderId: string }
}

export class MockBillingProvider implements BillingProvider {
  constructor(private outcome: Outcome) {}
  purchase(sku: string, orderId: string) {
    return { outcome: this.outcome, sku, orderId }
  }
}

const validOrder = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(id)

export function mockPurchase(p: Profile, sku: string, outcome: Outcome, orderId = 'mock-' + sku) {
  const result = new MockBillingProvider(outcome).purchase(sku, orderId)
  const product = PRODUCTS.find(x => x.sku === result.sku)
  if (!product || result.outcome !== 'success' || !validOrder(result.orderId) ||
      p.skins.includes(product.skin) ||
      p.receipts.some(r => r.orderId === result.orderId || r.sku === result.sku)) return false
  p.receipts.push({ sku: result.sku, orderId: result.orderId })
  p.skins.push(product.skin)
  return true
}

export function restore(p: Profile) {
  let count = 0
  for (const receipt of p.receipts) {
    const product = PRODUCTS.find(x => x.sku === receipt.sku)
    if (product && !p.skins.includes(product.skin)) {
      p.skins.push(product.skin)
      count++
    }
  }
  return count
}

export class MockRewardedAdProvider {
  constructor(private outcome: Outcome) {}
  show() { return this.outcome }
}

export function mockAd(p: Profile, outcome: Outcome) {
  const day = today()
  if (p.adDay >= day || new MockRewardedAdProvider(outcome).show() !== 'success') return false
  p.adDay = day
  p.coins += 15
  return true
}

export const SAVE_KEY = 'lantern-keep.save'
export const MIRROR_KEY = SAVE_KEY + '.backup'
type Store = Pick<Storage, 'getItem' | 'setItem'>
const count = (x: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && x >= 0 && x <= max
const day = (x: unknown) => typeof x === 'string' && (x === '' || /^\d{4}-\d{2}-\d{2}$/.test(x))
const unique = (a: string[], allowed: string[]) =>
  Array.isArray(a) && new Set(a).size === a.length && a.every(x => allowed.includes(x))

function validProfile(value: unknown): value is Profile {
  const p = value as Profile
  if (!p || p.version !== 1 || !count(p.revision) || !count(p.coins) || !count(p.gems) ||
      typeof p.tutorial !== 'boolean' || typeof p.lastRun !== 'string' ||
      !day(p.adDay) || !day(p.dailyDay) || !p.settings || !p.training || !p.stats ||
      !Array.isArray(p.stars) || p.stars.length !== 12 || !p.stars.every(n => count(n, 3)) ||
      !p.stars.slice(unlocked(p)).every(n => n === 0) ||
      !unique(p.skins, ['default', ...PRODUCTS.map(x => x.skin)]) ||
      !p.skins.includes('default') || !p.skins.includes(p.skin) ||
      !unique(p.seen, Object.keys(ENEMIES)) ||
      !unique(p.built, Object.keys(TOWERS)) || !Array.isArray(p.claimed) ||
      !Array.isArray(p.receipts) || p.receipts.length > PRODUCTS.length ||
      !p.receipts.every(r => r && validOrder(r.orderId)) ||
      !unique(p.receipts.map(r => r.sku), PRODUCTS.map(x => x.sku)) ||
      new Set(p.receipts.map(r => r.orderId)).size !== p.receipts.length) return false
  const { power, life, gold } = p.training
  const { sound, music, motion, vibration } = p.settings
  const { wins, losses, kills, bosses, upgrades, daily } = p.stats
  return [power, life, gold].every(n => count(n, 5)) &&
    [sound, motion, vibration].every(b => typeof b === 'boolean') &&
    (music === undefined || typeof music === 'boolean') &&
    [wins, losses, kills, bosses, upgrades, daily].every(n => count(n)) &&
    unique(p.claimed, missions(p).filter(x=>!x.mastery).map(x => x.id)) &&
    (p.masteryClaimed === undefined || (Array.isArray(p.masteryClaimed) &&
      new Set(p.masteryClaimed).size === p.masteryClaimed.length &&
      p.masteryClaimed.every(n=>[1,2,3].includes(n)&&p.stars.slice((n-1)*4,n*4).every(v=>v===3)))) &&
    (p.expedition === undefined || validRecord(p.expedition)) &&
    (p.voyage === undefined || (p.voyage && typeof p.voyage.docked === 'boolean' &&
      validGame(p.voyage.game) && p.voyage.game.mode === 'expedition' &&
      p.voyage.game.id !== p.lastRun && p.voyage.game.id !== p.game?.id)) &&
    (p.trials === undefined || validTrials(p.trials)) &&
    (p.relay === undefined || validRelay(p.relay)) &&
    (p.game === null || (validGame(p.game) && p.game.mode !== 'expedition' && p.game.id !== p.lastRun &&
      (p.game.mode !== 'relay' || p.game.stage === ARENAS[nextLeg(p.relay)].id) &&
      (!p.game.light || p.stars[3] > 0) &&
      (!p.game.built.includes('bell') || canUseBell(p, p.game)) &&
      (p.game.mode !== 'campaign' || p.game.stage <= unlocked(p))))
}

// A checksum catches accidental edits even when the resulting JSON still parses.
function checksum(text: string) {
  let sum = 0x811c9dc5
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193)
  return (sum >>> 0).toString(16)
}

function decode(text: string | null): Profile | null {
  if (!text || text.length > 2_000_000) return null
  try {
    const { profile, sum } = JSON.parse(text)
    return validProfile(profile) && checksum(JSON.stringify(profile)) === sum ? profile : null
  } catch {
    return null
  }
}

export class ProfileStore {
  status: SaveStatus = 'ok'
  private storage?: Store
  private revision = 0
  private quarantine = false
  private main: string | null = null
  private mirror: string | null = null
  constructor(storage?: Store) {
    try { this.storage = storage ?? globalThis.localStorage } catch { this.status = 'unavailable' }
  }

  load(): Profile {
    this.revision = 0
    this.quarantine = false
    try {
      if (!this.storage) throw Error()
      this.main = this.storage.getItem(SAVE_KEY)
      this.mirror = this.storage.getItem(MIRROR_KEY)
      const main = decode(this.main), mirror = decode(this.mirror)
      if (main || mirror) {
        const latest = !main || (mirror && mirror.revision > main.revision) ? mirror! : main
        this.revision = latest.revision
        this.status = this.main === this.mirror ? 'ok' : 'recovered'
        return latest
      }
      this.quarantine = this.main !== null || this.mirror !== null
      this.status = this.quarantine ? 'corrupt' : 'ok'
    } catch { this.status = 'unavailable' }
    return newProfile()
  }

  export(p: Profile): string {
    return JSON.stringify({ profile: p, sum: checksum(JSON.stringify(p)) })
  }

  import(current: Profile, text: string): Profile | null {
    const p = decode(text)
    if (!p) return null
    p.revision = current.revision
    return this.save(p) ? p : null
  }

  save(p: Profile): boolean {
    try {
      if (!this.storage) throw Error()
      if (p.revision !== this.revision || this.storage.getItem(SAVE_KEY) !== this.main ||
          this.storage.getItem(MIRROR_KEY) !== this.mirror) {
        this.status = 'stale'
        return false
      }
      if (this.quarantine) {
        this.storage.setItem(SAVE_KEY + '.damaged', JSON.stringify([this.main, this.mirror]))
      }
      if (p.game) discover(p, p.game)
      if (p.voyage) discover(p, p.voyage.game)
      const next = { ...p, revision: p.revision + 1 }
      if (!validProfile(next)) throw Error()
      const text = this.export(next)
      if (text.length > 2_000_000) throw Error()
      this.storage.setItem(SAVE_KEY, text)
      this.quarantine = false
      this.revision = next.revision
      p.revision = next.revision
      this.main = text
      this.status = 'ok'
      try {
        this.storage.setItem(MIRROR_KEY, text)
        this.mirror = text
      } catch { this.status = 'recovered' }
      return true
    } catch {
      this.status = 'unavailable'
      return false
    }
  }
}
