import { GUARD_DELAY } from './balance'
import { parseWave, STAGES } from './maps'
import type { Game, Stage, TowerKind } from './model'

interface Trial extends Stage {
  towers: TowerKind[]
  gold: number
  par: number
  rule: string
  limit?: number
  noUpgrade?: boolean
  charged?: number[][]
  needsFrost?: boolean
  escort?: boolean
  fog?: boolean
  hunt?: boolean
  blind?: boolean
  group: number
  gap: number
  health: number
}

export const BLIND_RADIUS = 74
export const FOG_SECONDS = 4
export const FOG_PENALTY = 45

// Each group arrives together, one enemy per route. Paths and pads stay in
// campaign coordinates so the board and the engine use the same geometry.
export const TRIALS: Trial[] = [
  {
    ...STAGES[2], name: '별빛 초소', towers: ['star'], gold: 210, par: 371,
    limit: 3, rule: '탑은 최대 3기', group: 1, gap: .52, health: 1.5,
    tip: '별빛은 등딱지의 갑옷을 무시해요. 두 길이 합쳐지는 굽이에 탑을 세우고 강화하세요.',
    waves: ['ssdd sspp ssdd', 'shss ddss hssd ddss', 'sshh ssdd sssh hssd ddss'].map(parseWave),
  },
  {
    ...STAGES[4], name: '꽃불 여울', towers: ['bloom', 'frost'], gold: 255, par: 445,
    noUpgrade: true, rule: '강화 금지', group: 1, gap: .42, health: 2,
    tip: '새싹이가 둘로 갈라져요. 서리로 무리를 묶고 꽃불이 연달아 터지도록 길을 따라 배치하세요.',
    waves: ['bbpp bppb bppb bbpp', 'bbdh bbbd dhbb ppbb ddbb', 'bbbh ddbb hhbb ddbb bbbh ddbb'].map(parseWave),
  },
  {
    ...STAGES[8], name: '천둥 고개', towers: ['volt'], gold: 290, par: 490,
    charged: [[0,1],[2,3,8],[4,5,6,7]], rule: '번개 자리 공격 2배', group: 2, gap: .68, health: 2.25,
    tip: '달나방이 양쪽에서 함께 와요. 번개 표식이 윗길에서 교차로, 아랫길로 옮겨 가요.',
    waves: ['mmmm mmdd mmmm mmdd', 'mmhh mmww mmhh ddmm mmww', 'sshh mmww mmhh ssmm wwmm hhmm'].map(parseWave),
  },
  {
    ...STAGES[10], name: '서리 결계', towers: ['frost', 'star'], gold: 530, par: 560,
    needsFrost: true, rule: '둔화 중에만 별빛 공격', group: 3, gap: 1.16, health: 1,
    tip: '세 길에서 동시에 몰려와요. 서리탑과 별빛탑의 사거리를 겹치고 가장 짧은 오른쪽 길부터 막으세요.',
    waves: ['ddd www ddw wdw www', 'dww wdd ssd www wwd dwd', 'ssw www ddw wws sdd www wdw'].map(parseWave),
  },
  {
    ...STAGES[5], name: '산호 시련', towers: ['prism', 'star'], gold: 220, par: 404,
    rule: '광선탑은 1기만', group: 2, gap: .48, health: 1.4,
    tip: '길 양쪽에 광선탑과 별빛탑을 세우세요. 광선이 길을 비스듬히 가로지르면 적이 여러 번 맞아요.',
    waves: ['pppp ppdd pppp ddpp', 'bbpp ddbb ppdd bbpp ddbb ppdd', 'sspp ddss bbpp ddss ssbb ddpp ssdd ssbb'].map(parseWave),
  },
  {
    ...STAGES[7], name: '물결 호위대', towers: ['frost', 'volt'], gold: 265, par: 445,
    escort: true, rule: `${GUARD_DELAY}초 뒤 방패`, group: 2, gap: .62, health: 1.5,
    tip: '길 입구에 서리탑을 세워 파수꾼의 숫자가 사라지기 전에 맞히세요. 이미 생긴 방패는 번개로 깨세요.',
    waves: ['gppp pppm gppp pppm', 'gppm ppmp ppgp pmpp mpgp pmpp', 'gppm pgmp gppm pgmp gppm pgmp gppm pgmp'].map(parseWave),
  },
  {
    ...STAGES[9], name: '안개 속 종소리', towers: ['bell', 'star'], gold: 295, par: 456,
    fog: true, rule: '안개 속 사거리 −' + FOG_PENALTY, group: 2, gap: .86, health: 1.7,
    tip: `안개가 ${FOG_SECONDS}초마다 끼고 걷혀요. 두 길이 만나는 곳에 종루를 세우세요. 초록 테두리가 있는 자리에서는 별빛탑의 사거리가 줄지 않아요.`,
    waves: ['ddpp ddpp ddpp', 'ddss ddpp ssdd ppdd', 'ssdd ppdd ssdd ddss ppdd'].map(parseWave),
  },
  {
    ...STAGES[6], name: '버섯술사 사냥', towers: ['star', 'bloom'], gold: 245, par: 396,
    hunt: true, rule: '별빛탑 표적 전환', group: 2, gap: .7, health: 1.5,
    tip: '별빛탑을 누른 후 앞선 적/술사 우선 표적을 바꾸세요. 버섯술사가 동료를 치유하기 전에 잡고 꽃불로 새싹 무리를 정리하세요.',
    waves: ['sshh bbpp sshh bbpp', 'bbhh bbss hhpp bbss hhbb', 'sshh bbpp hhbb hhss bbdd hhbb'].map(parseWave),
  },
  {
    ...STAGES[1], name: '메아리 초소', towers: ['star', 'bloom'], gold: 260, par: 421,
    blind: true, rule: '별빛탑 근접 사각지대', group: 1, gap: .46, health: 2.25,
    tip: '별빛탑의 붉은 원 안은 공격할 수 없어요. 노란 띠가 길을 가로지르게 배치하고 가까운 길은 꽃불탑으로 막으세요.',
    waves: ['sspp ddpp ssdd ppdd', 'ssbb ddss bbpp ddss bbpp', 'ssdd bbss ddpp ssbb ddss bbpp'].map(parseWave),
  },
]
export const trialFor = (stage: number) => TRIALS.find(t => t.id === stage)
export const trialOf = (g: Game) => g.mode === 'trial' ? trialFor(g.stage) : undefined
export const medalNames = ['미획득', '동메달', '은메달', '금메달']
export const medalRank = (g: Game) => g.life !== g.maxLife ? 1 : g.spent! > trialFor(g.stage)!.par ? 2 : 3

export interface TrialRecord { medal: number; wins: number; bestSpent: number }
export type TrialBook = Partial<Record<number, TrialRecord>>

export function recordTrial(previous: TrialRecord | undefined, g: Game): TrialRecord {
  const medal = medalRank(g), best = previous?.medal ?? 0
  return {
    medal: Math.max(medal, best), wins: (previous?.wins ?? 0) + 1,
    bestSpent: !previous || medal > best ? g.spent! :
      medal < best ? previous.bestSpent : Math.min(g.spent!, previous.bestSpent),
  }
}

export function validTrials(book: TrialBook) {
  return book && typeof book === 'object' && !Array.isArray(book) &&
    Object.entries(book).every(([key, r]) => {
      const trial = TRIALS.find(t => String(t.id) === key)
      return trial && r && [1,2,3].includes(r.medal) && Number.isSafeInteger(r.wins) && r.wins > 0 &&
        Number.isInteger(r.bestSpent) && r.bestSpent > 0 && r.bestSpent <= 10000 &&
        (r.medal === 1 || (r.medal === 3) === (r.bestSpent <= trial.par))
    })
}
