import { arrivalPath, arrivalShield, ENEMIES, STAGES, waveIndex } from './engine'
import { stageFor } from './relay'
import { formation } from './expedition'
import { TRIALS, trialOf } from './trials'
import type { EnemyKind, Game, TowerKind } from './model'

export const laneColors = ['#85f6ee', '#ffdf81', '#ffc1f5']

// One useful interaction per foe. Descriptions in the codex cover the full rule.
export const threats: Record<EnemyKind, { trait: string; hint: string; tower: TowerKind }> = {
  puff: { trait: '무리', hint: '몽실이는 꽃불 피해를 20% 더 받아요.', tower: 'bloom' },
  dash: { trait: '가속', hint: '깡총이는 중간부터 빨라져요. 서리로 늦춰 보세요.', tower: 'frost' },
  shell: { trait: '갑옷', hint: '별빛은 등딱지의 갑옷을 무시해요.', tower: 'star' },
  moth: { trait: '꽃불 저항', hint: '달나방은 꽃불 피해가 절반, 번개 피해가 1.5배예요.', tower: 'volt' },
  bud: { trait: '분열', hint: '새싹이가 갈라진 뒤에도 꽃불이 닿아야 해요.', tower: 'bloom' },
  sage: { trait: '치유', hint: '버섯술사가 치료하기 전에 화력을 모아 보세요.', tower: 'star' },
  wisp: { trait: '질주', hint: '서리로 도깨비불의 질주를 끊을 수 있어요.', tower: 'frost' },
  guard: { trait: '호위', hint: '숫자가 뜨면 서리로 차단 · 방패는 번개로 파괴', tower: 'frost' },
  crown: { trait: '소환', hint: '사슴왕이 부른 몽실이는 꽃불에 약해요.', tower: 'bloom' },
  tide: { trait: '물결 방패', hint: '번개는 파도령의 방패에 3배 피해를 줘요.', tower: 'volt' },
  eclipse: { trait: '포효', hint: '포효에 함께 멈추지 않도록 탑을 나눠 세우세요.', tower: 'star' },
}

export function firstEncounter(kind: EnemyKind) {
  const stage = [...STAGES, ...TRIALS].find(s => s.waves.some(w => w.includes(kind)))!
  return { stage: stage.id, wave: stage.waves.findIndex(w => w.includes(kind)) + 1,
    ...(STAGES.includes(stage) ? {} : { trial: stage.name }) }
}

export function scout(g: Game) {
  const stage = stageFor(g), index = waveIndex(g), wave = stage.waves[index]
  const lanes = stage.paths.map((): EnemyKind[] => [])
  wave.forEach((k, slot) => lanes[arrivalPath(g, index + 1, slot)].push(k))
  const group = (g.beacon ? formation(g, index) : trialOf(g))?.group ?? 1
  const shield = Math.max(...wave.map(k => arrivalShield(g, index + 1, k)))
  const boss = wave.find(k => ENEMIES[k].boss)
  const priority: EnemyKind[] = ['wisp', 'moth', 'sage', 'bud', 'shell', 'dash']
  // Feature the largest special group. Break ties by threat, keeping bosses first.
  const specials = priority.filter(k => wave.includes(k))
  const size = (k: EnemyKind) => wave.filter(foe => foe === k).length
  const lead = boss ?? (wave.includes('guard') ? 'guard' : specials.sort((a,b) => size(b) - size(a))[0] ?? 'puff')
  return { wave, lanes, group, shield, lead, boss }
}

export function towerCue(kind: TowerKind, { wave, shield }: ReturnType<typeof scout>) {
  switch (kind) {
    case 'star': return wave.includes('shell') ? '갑옷 무시' : '단일 집중'
    case 'frost': return wave.includes('guard') ? '방패 차단' : wave.includes('wisp') ? '질주 차단' : '둔화 1.6초'
    case 'bloom': return wave.includes('moth') ? '달나방 ×0.5' : wave.includes('puff') ? '몽실이 ×1.2' : '범위 공격'
    case 'volt': return shield || wave.includes('tide') || wave.includes('guard') ? '방패 ×3' : wave.includes('moth') ? '달나방 ×1.5' : '4연쇄'
    case 'bell': return '공속 지원'
    case 'prism': return '별빛탑 연결'
  }
}
