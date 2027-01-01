import { parseWave, STAGES } from './maps'
import type { Game, Stage, TowerKind } from './model'

export const START = 310
export const SUPPLY = 120
export const BONUS = 30
export const STORM_HEALTH = 1.65
export const TURN_TICKS = 150 // Three seconds of simulation time.
export const CREW: TowerKind[] = ['star', 'frost', 'bloom', 'volt']

interface Formation {
  name: string
  tip: string
  wave: ReturnType<typeof parseWave>
  gap: number
  group: number
  barrier?: number
  rush?: boolean
}

function front(name: string, tip: string, order: string, gap: number,
  rules: Partial<Pick<Formation, 'group' | 'barrier' | 'rush'>> = {}): Formation {
  return { name, tip, wave: parseWave(order), gap, group: 1, ...rules }
}

// One persistent defence. Each fork changes the next encounter, including
// its spawn rhythm. Bosses have their own health curve and send escorts.
interface Watch { health: number; calm: Formation; storm?: Formation; bossHealth?: number }
export const WATCHES: Watch[] = [
  { health: 1.55,
    calm: front('첫 물결', '윗길 굽이 안쪽에 별빛탑과 서리탑을 세우세요.', 'ppdd ppsp dpdp', .72) },
  { health: 1.95,
    calm: front('갑옷 행렬', '별빛탑은 등딱지의 갑옷을 무시해요.', 'sppd sspd dspp ss', .72),
    storm: front('쌍둥이 떼', '양쪽에서 함께 오는 달나방에 번개를 튕기세요.', 'mmmm ddmm ppmm mmdd mmmm', .74, { group: 2 }) },
  { health: 2.1, bossHealth: 2.3,
    calm: front('가시 사슴왕', '꽃불탑으로 사슴왕이 부르는 몽실이를 잡으세요.', 'bbpp C dhpd bbpp dsdp', .56) },
  { health: 2.65,
    calm: front('새싹 정원', '갈라진 새싹이는 꽃불탑으로 마무리하세요.', 'bppb ddpb bppd bdhb pp', .56),
    storm: front('밀물 방패', '체력 50%짜리 방패는 번개로 깨세요.', 'mmss hmmd ddmm shmm ddmm', .48, { barrier: .5 }) },
  { health: 3.15,
    calm: front('해무', '도깨비불의 질주는 서리탑이 끊을 수 있어요.', 'wwdp mmdp whpd mmwd wdpd', .52),
    storm: front('급류', '서리로 늦추지 않으면 적이 50% 빨라요.', 'ddww ddpp wwwd ddww ppdw wwdp', .36, { rush: true }) },
  { health: 3.45, bossHealth: 3.05,
    calm: front('파도령', '파도령이 방패를 다시 만들면 번개탑을 비추세요.', 'mmsh ddT mmds hmsd ddmm ssd', .46) },
  { health: 4.15,
    calm: front('치유 행렬', '치료 전에 별빛탑으로 버섯술사를 잡으세요.', 'sshh sdpp wwhd shss ddww mmdp', .48),
    storm: front('포자 폭풍', '둘씩 몰려오는 새싹이를 서리로 모아 꽃불로 잡으세요.', 'bbhh bbbb ddww bbhh bbdd bbww bbbb', .60, { group: 2 }) },
  { health: 4.7,
    calm: front('달빛 군단', '번개는 달나방에, 별빛은 등딱지에 강해요.', 'ssmm mmww shmm ddww ssmm hhdd mm', .44),
    storm: front('쌍둥이 파도', '두 줄로 오는 방패병은 번개와 서리로 막으세요.', 'mmdd wwhh ssmm ddww mmss hhww mmdd wwmm', .58, { group: 2, barrier: .5 }) },
  { health: 5.2, bossHealth: 4.15,
    calm: front('그믐용', '포효로 윗길 탑이 멈추면 아랫길을 비추세요.', 'wshm bbdd E smmh wwdh bbsd mmww dhss', .38) },
]
export const GATES = WATCHES.flatMap((w,i) => w.bossHealth ? [i + 1] : [])
export const STORMS = WATCHES.filter(w => w.storm).length
export const HARBOR = STAGES[7]
export const formation = (g: Game, index: number) => {
  const w = WATCHES[index]
  return g.beacon?.storms.includes(index + 1) ? w.storm! : w.calm
}

export function expeditionStage(g: Game): Stage {
  return { ...HARBOR, name: '쌍둥이 등대', tip: '등대로 비춘 탑은 공격력이 50% 올라요.',
    waves: WATCHES.map((_, i) => formation(g, i).wave) }
}

export function expeditionChoices(g: Game) {
  return WATCHES[g.wave].storm ? ['calm', 'storm'] :
    ['power', 'reach', g.life < g.maxLife ? 'mend' : 'gold']
}
export const cleared = (g: Game) => g.wave - Number(g.phase === 'wave' || g.phase === 'lost')
export const supplies = (g: Game) => SUPPLY + (g.beacon!.storms.includes(g.wave) ? BONUS : 0)
const lowerPad = (pad: number) => HARBOR.pads[pad]?.y >= 225
export const lit = (g: Game, pad: number) => pad >= 0 && g.beacon?.lower === lowerPad(pad)
export function turnBeam(g: Game) {
  const b = g.beacon
  if (!b || b.cooldown || (g.phase !== 'ready' && g.phase !== 'wave')) return false
  b.lower = !b.lower
  if (g.phase === 'wave') b.cooldown = TURN_TICKS
  return true
}

export interface ExpeditionRecord {
  bestWave: number
  clears: number
  bestStorms: number
  bestLife: number
  bestCs: number // All three scores describe the same clear, in priority order.
}

export function validRecord(r: ExpeditionRecord) {
  return r && Number.isInteger(r.bestWave) && r.bestWave >= 1 && r.bestWave <= WATCHES.length &&
    Number.isSafeInteger(r.clears) && r.clears >= 0 && !!r.clears === (r.bestWave === WATCHES.length) &&
    Number.isInteger(r.bestStorms) && r.bestStorms >= 0 && r.bestStorms <= (r.clears ? STORMS : 0) &&
    Number.isInteger(r.bestLife) && (r.clears ? r.bestLife >= 1 && r.bestLife <= 9 : r.bestLife === 0) &&
    Number.isInteger(r.bestCs) && (r.clears ? r.bestCs > 0 && r.bestCs <= 500000 : r.bestCs === 0)
}

export function recordExpedition(previous: ExpeditionRecord | undefined, g: Game) {
  const r = { bestWave: 0, clears: 0, bestStorms: 0, bestLife: 0, bestCs: 0, ...previous }
  const wave = cleared(g)
  const gems = GATES.filter(n => n > r.bestWave && n <= wave).length
  r.bestWave = Math.max(r.bestWave, wave)
  if (g.phase === 'won') {
    r.clears++
    const storms = g.beacon!.storms.length
    const cs = Math.round(g.time * 100)
    if (storms > r.bestStorms || (storms === r.bestStorms &&
        (g.life > r.bestLife || (g.life === r.bestLife && cs < r.bestCs)))) {
      r.bestStorms = storms
      r.bestLife = g.life
      r.bestCs = cs
    }
  }
  return { record: r.bestWave ? r : undefined, gems }
}

// Called before resolving route-dependent wave data from a save.
export function validBeacon(g: Game) {
  const b = g.beacon
  if (g.mode !== 'expedition') return b === undefined
  const selected = g.wave + Number(g.phase === 'ready')
  return !!b && g.stage === HARBOR.id && typeof b.lower === 'boolean' &&
    Number.isInteger(b.cooldown) && b.cooldown >= 0 && b.cooldown <= (g.phase === 'wave' ? TURN_TICKS : 0) &&
    Array.isArray(b.storms) && b.storms.length <= STORMS &&
    b.storms.every((n,i) => Number.isInteger(n) && n > (b.storms[i-1] ?? 0) && n <= selected && !!WATCHES[n-1]?.storm)
}

export function validExpedition(g: Game) {
  const done = cleared(g)
  const gates = GATES.filter(n => n <= done).length
  const selected = g.wave + Number(g.phase === 'ready')
  const expected = g.phase === 'choice' ? expeditionChoices(g) : []
  const last = g.wave && formation(g, g.wave - 1)
  const complete = g.phase === 'choice' || g.phase === 'ready' || g.phase === 'won'
  const storms = g.beacon!.storms.filter(n => n <= done).length
  const income = START + SUPPLY * Math.min(done, WATCHES.length - 1) + storms * BONUS +
    g.perks.filter(k => k === 'gold').length * 70
  return g.light === undefined && g.spent === undefined && !g.training.power && !g.training.life &&
    !g.training.gold && g.built.every(k => CREW.includes(k)) &&
    g.gold + g.towers.reduce((n,t) => n + t.spent, 0) <= income &&
    g.perks.length === GATES.filter(n => n <= selected).length &&
    g.perks.every(k => ['power', 'reach', 'mend', 'gold'].includes(k)) &&
    g.choices.length === expected.length && expected.every((key,i) => g.choices[i] === key) &&
    g.kills >= g.bosses && g.bosses >= gates && g.bosses <= GATES.filter(n => n <= g.wave).length &&
    (!last || (!(g.spawned % last.group) && (!complete || (g.spawned === last.wave.length && g.time >= .02)))) &&
    (g.phase !== 'won' || g.stars === (g.life === 9 ? 3 : g.life >= 5 ? 2 : 1))
}
