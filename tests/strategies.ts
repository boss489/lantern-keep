import type { Game, TowerKind } from '../src/model'
import { build, choose, createGame, startWave, step, STAGES, upgrade } from '../src/engine'

// Fixed pad numbers, only using the same commands available to a new player.
// All purchases happen between waves so the script also works by touch.
const pads = [
  [1, 2, 4, 0, 6], [1, 8, 2, 0, 3], [3, 2, 4, 6, 1], [5, 6, 4, 7, 8],
  [0, 1, 5, 4, 3], [6, 7, 3, 0, 8], [2, 3, 6, 1, 4], [2, 3, 1, 0, 4],
  [2, 1, 3, 4, 5], [3, 2, 4, 7, 5], [5, 8, 4, 2, 3], [4, 5, 3, 2, 6],
]

export type Strategy = 'star' | 'volt'
export interface Order { pad: number; kind: TowerKind; level: number }
export function orders(stage: number, strategy: Strategy, relay = false): Order[] {
  const [a, b, c, d, e] = strategy === 'volt' && stage === 12 ? (relay ? [4, 5, 2, 6, 3] : [5, 4, 3, 7, 2])
    : strategy === 'volt' && stage === 8 && relay ? [3, 2, 0, 1, 4]
    : strategy === 'volt' && stage === 11 ? [7, 5, 3, 2, 4] : pads[stage - 1]
  const other = strategy === 'star' ? 'frost' : 'bloom'
  const sequence = [a, b, a, c, a, b, d, c, c, e, b, d, e, d, e]
  const levels = new Map<number, number>()
  return sequence.map(pad => {
    const level = (levels.get(pad) ?? 0) + 1
    levels.set(pad, level)
    return { pad, kind: pad === b || pad === e ? other : strategy, level }
  })
}

export const emptyTraining = { power: 0, life: 0, gold: 0 }
export function run(
  stage: number, strategy: Strategy, mode: Game['mode'] = 'campaign', seed = 0,
  trace?: (g: Game) => void, shift = 0,
) {
  const g = createGame(stage, mode, emptyTraining, 'run-' + stage, '2026-12-30', seed)
  const plan = orders(stage, strategy)
  // Sensitivity test: change only pad positions, retaining purchase order.
  for (const command of plan) command.pad = (command.pad + shift) % STAGES[stage - 1].pads.length
  while (g.phase === 'ready') {
    while (plan.length) {
      const { pad, kind, level } = plan[0]
      if (!(level === 1 ? build(g, pad, kind) : upgrade(g, pad))) break
      plan.shift()
    }
    trace?.(g)
    if (!startWave(g)) throw new Error('Wave did not start')
    step(g, 120)
    trace?.(g)
    choose(g, 'power')
  }
  return g
}

// A pair builds a tower on a zero-based pad. A number upgrades that pad.
// Each row is a complete medal run, with purchases only between waves.
export interface TrialPlan {
  stage: number
  waves: (number | [number, TowerKind])[][]
  perks: string[]
  focus?: number[][]
}
export const trialPlans: TrialPlan[][] = [
  [
    { stage: 3, waves: [[[3,'star'],[2,'star'],[4,'star']], [3], [3]], perks: ['power','power'] },
    { stage: 5, waves: [[[0,'bloom'],[1,'bloom'],[2,'frost']], [[4,'bloom']], [[3,'frost']]], perks: ['power','power'] },
    { stage: 9, waves: [[[1,'volt'],[2,'volt']], [[3,'volt']], [[4,'volt'],4]], perks: ['power','power'] },
    { stage: 11, waves: [[[5,'frost'],[7,'star'],7,[4,'frost'],[6,'star'],[8,'frost']], [7], []], perks: ['power','power'] },
    { stage: 6, waves: [[[0,'prism'],[3,'star'],[6,'star']], [0], [0]], perks: ['power','power'] },
    { stage: 10, waves: [[[2,'bell'],[3,'star'],[5,'star'],[7,'star']], [3], [3]], perks: ['power','power'] },
    { stage: 8, waves: [[[1,'frost'],[2,'volt'],[8,'volt']], [[0,'frost']], [2]], perks: ['power','power'] },
    { stage: 7, waves: [[[3,'star'],[4,'star'],[2,'bloom']], [3], [3]], perks: ['power','power'], focus: [[3],[],[]] },
    { stage: 2, waves: [[[0,'star'],[2,'star'],[3,'bloom']], [0], [0]], perks: ['power','reach'] },
  ], [
    { stage: 3, waves: [[[3,'star'],3,[4,'star']], [3], [4]], perks: ['haste','reach'] },
    { stage: 5, waves: [[[1,'bloom'],[0,'frost'],[4,'bloom']], [[5,'bloom']], [[2,'bloom']]], perks: ['haste','reach'] },
    { stage: 9, waves: [[[0,'volt'],0,[3,'volt']], [3], [[4,'volt']]], perks: ['power','power'] },
    { stage: 11, waves: [[[5,'frost'],[7,'star'],7,[4,'frost'],[6,'star'],[3,'frost']], [7], [6]], perks: ['reach','power'] },
    { stage: 6, waves: [[[5,'prism'],[3,'star'],[7,'star']], [5], [3]], perks: ['power','haste'] },
    { stage: 10, waves: [[[7,'bell'],[2,'star'],[3,'star'],[4,'star']], [2], [3]], perks: ['reach','power'] },
    { stage: 8, waves: [[[3,'frost'],[4,'volt'],[6,'volt']], [4], [6]], perks: ['power','haste'] },
    { stage: 7, waves: [[[2,'star'],[3,'star'],[1,'bloom']], [2], [2]], perks: ['haste','reach'], focus: [[2],[],[]] },
    { stage: 2, waves: [[[0,'star'],[1,'bloom'],[2,'bloom']], [0], [0]], perks: ['reach','reach'] },
  ],
]
