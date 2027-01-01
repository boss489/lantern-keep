import { placementReach } from './coverage'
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
  eclipse: { trait: '포효', hint: '포효하면 붉은 원 안의 탑이 1초간 멈춰요.', tower: 'star' },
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

// Trial restrictions take precedence over general codex matchups.
function counter(g: Game, foe: EnemyKind): [TowerKind, string] {
  const trial = trialOf(g)
  if (trial?.hunt && !g.towers.some(t => t.focus === 'sage'))
    return ['star', '별빛탑을 누르고 ‘술사 우선’으로 바꿔 치유부터 막아 보세요.']
  if (trial?.needsFrost) return ['frost', '서리탑으로 먼저 늦춰야 별빛탑이 공격해요. 두 탑의 사거리를 겹쳐 보세요.']
  if (trial?.fog) return ['star', '종루의 초록 테두리 안에 별빛탑을 세우면 안개가 껴도 사거리가 그대로예요.']
  if (trial?.charged) return ['volt', '이번 웨이브에 번개 표식이 켜지는 자리에 번개탑을 세우면 공격력이 두 배예요.']
  if (trial?.towers.includes('prism')) return ['star', '광선탑과 별빛탑을 이 길 양쪽에 세워 광선이 길을 가로지르게 해 보세요.']
  if (trial?.escort) return foe === 'guard' || !g.towers.some(t => t.kind === 'frost')
    ? ['frost', '입구에 서리탑을 세워 파수꾼이 방패를 펼치기 전에 맞히세요.']
    : ['volt', '서리탑 뒤에 번개탑을 세워 남은 방패를 깨 보세요.']
  if (trial?.blind) return foe === 'shell'
    ? ['star', '별빛탑의 노란 띠로 등딱지를 노리고 붉은 원 안은 꽃불탑으로 지켜 보세요.']
    : ['bloom', '별빛탑이 쏠 수 없는 붉은 원 안쪽 길을 꽃불탑으로 막아 보세요.']
  if (trial?.limit) return ['star', '두 길이 만나는 굽이에 별빛탑을 세우고 그 탑부터 강화해 보세요.']
  if (trial?.noUpgrade) return ['bloom', '서리탑으로 적을 모은 뒤 꽃불탑 여러 기로 한꺼번에 공격해 보세요.']
  if (foe === 'crown') return ['star', '꽃불탑으로 소환된 무리를 정리하고 별빛탑으로 사슴왕을 노려 보세요.']
  if (foe === 'eclipse') return ['star', '포효에 한꺼번에 멈추지 않도록 별빛탑을 길 앞뒤에 나눠 세워 보세요.']
  if (arrivalShield(g,g.wave,foe)) return ['volt', '방패에 세 배의 피해를 주는 번개탑을 입구에 세워 보세요.']
  if (trial?.hunt && foe === 'dash') return ['bloom', '별빛탑이 술사를 노리는 동안 꽃불탑으로 깡총이 무리를 막아 보세요.']
  if (foe === 'puff') return ['bloom', '굽이에 꽃불탑을 세워 몽실이 무리를 한꺼번에 맞혀 보세요.']
  if (foe === 'shell') return ['star', '등딱지는 생명을 두 개씩 깎아요. 갑옷을 무시하는 별빛탑을 굽이에 세워 보세요.']
  return [threats[foe].tower, threats[foe].hint]
}

export function reviewLoss(g: Game) {
  if (g.phase !== 'lost' || !g.waveLoss?.hits.length) return
  const { hits, partial } = g.waveLoss
  const damage = STAGES[g.stage - 1].paths.map(() => 0)
  for (const h of hits) damage[h.path] += h.life
  // Prefer the fatal route on ties. A boss ends the run even at one life.
  const last = hits.at(-1)!
  const worst = Math.max(...damage)
  const path = ENEMIES[last.kind].boss || damage[last.path] === worst ? last.path : damage.indexOf(worst)
  const lane = hits.filter(h => h.path === path)
  const groups = new Map<EnemyKind, { kind: EnemyKind; count: number; life: number }>()
  for (const h of lane) {
    const group = groups.get(h.kind) ?? { kind: h.kind, count: 0, life: 0 }
    group.count++
    group.life += h.life
    groups.set(h.kind, group)
  }
  const foes = [...groups.values()].sort((a,b) =>
    Number(!!ENEMIES[b.kind].boss) - Number(!!ENEMIES[a.kind].boss) || b.life - a.life || b.count - a.count)
  const [tower, advice] = counter(g, foes[0].kind)
  const placed = g.towers.filter(t => t.kind === tower)
  // Only direct range at defeat. Splash, beams and actual shots are separate.
  const inRange = placed.filter(t => (placementReach(g,t)?.[path].direct ?? 0) > 0)
  const hint = !trialOf(g) && tower === 'frost' && inRange.length
    ? '서리탑과 별빛탑의 사거리를 겹쳐 느려진 적을 집중 공격해 보세요.' : advice
  return { damage, path, partial, foes, count: lane.length, tower, hint,
    placed: placed.length, inRange: inRange.length }
}
