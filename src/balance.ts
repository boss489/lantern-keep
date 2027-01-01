import type { EnemyKind, EnemySpec, Perk, TowerKind, TowerSpec } from './model'

export const TOWERS: Record<TowerKind, TowerSpec> = {
  star: {
    name: '별빛탑', role: '단일', description: '그림자 하나에 별빛을 집중해요. 등딱지의 갑옷을 무시해요.',
    cost: 70, range: 103, damage: 20, interval: 0.44,
  },
  frost: {
    name: '서리탑', role: '둔화', description: '반경 44칸 안의 적을 1.6초간 늦춰요. 일반 적은 45%, 보스는 20% 느려져요.',
    cost: 65, range: 91, damage: 14, interval: 0.85,
  },
  bloom: {
    name: '꽃불탑', role: '범위', description: '꽃불이 터지며 반경 59칸 안의 그림자를 모두 공격해요.',
    cost: 95, range: 96, damage: 40, interval: 1.18,
  },
  volt: {
    name: '번개탑', role: '연쇄', description: '번개가 75칸 안의 적에게 옮겨 가며 최대 4명을 공격해요.',
    cost: 100, range: 98, damage: 23, interval: 0.69,
  },
  bell: {
    name: '종루', role: '지원', description: '종소리로 적을 공격하고 주위 탑의 공격 속도를 25~45% 높여요. 가장 큰 효과만 적용돼요.',
    cost: 85, range: 112, damage: 9, interval: 1.4,
  },
  prism: {
    name: '광선탑', role: '연결', description: '산호 시련 전용. 주변 별빛탑까지 광선을 쏴요. 선이 겹쳐도 피해는 한 번만 줘요.',
    cost: 80, range: 182, damage: 26, interval: 0.32,
  },
}

export const GUARD_DELAY = 4
export const GUARD_RADIUS = 90

export const ENEMIES: Record<EnemyKind, EnemySpec> = {
  puff: { name: '몽실이', description: '솜뭉치처럼 몰려다녀요. 꽃불에 약해요.', hp: 56, speed: 58 },
  dash: { name: '깡총이', description: '길을 절반 지나면 30% 빨라져요. 서리로 붙잡으세요.', hp: 43, speed: 85 },
  shell: { name: '등딱지', description: '별빛 외의 피해를 30% 줄여요. 성에 닿으면 생명 2개를 잃어요.', hp: 101, speed: 44 },
  moth: { name: '달나방', description: '꽃불 피해는 절반만 받고 번개 피해는 1.5배 받아요.', hp: 63, speed: 67 },
  bud: { name: '새싹이', description: '쓰러진 자리에서 작은 몽실이 두 마리가 나와요.', hp: 70, speed: 53 },
  sage: { name: '버섯술사', description: '3초마다 가까운 동료의 생명력을 채워요.', hp: 81, speed: 50 },
  wisp: { name: '도깨비불', description: '주기적으로 두 배 속도로 달려요. 서리로 질주를 끊을 수 있어요.', hp: 52, speed: 65 },
  crown: { name: '가시 사슴왕', description: '4초마다 몽실이 둘을 불러요. 꽃불로 무리를 정리하세요.', hp: 560, speed: 34, boss: true },
  tide: { name: '파도령', description: '5초마다 물결 방패를 만들어요. 번개는 방패에 세 배로 강해요.', hp: 780, speed: 36, boss: true },
  eclipse: { name: '그믐용', description: '4초마다 96칸 안의 탑을 1초간 멈춰요. 공격할 자리를 나눠 두세요.', hp: 1040, speed: 33, boss: true },
  guard: {
    name: '파수꾼', hp: 88, speed: 54,
    description: `${GUARD_DELAY}초 뒤 한 번, 자신과 같은 길의 동료(반경 ${GUARD_RADIUS}칸)에게 최대 체력만큼 방패를 씌워요.`,
  },
}

export const PERKS: Record<string, Perk> = {
  power: { name: '태양 조각', description: '모든 탑의 공격력 +15%' },
  reach: { name: '별자리 렌즈', description: '모든 탑의 사거리 +10' },
  haste: { name: '바람 깃털', description: '모든 탑의 공격 속도 +12%' },
  gold: { name: '금빛 주머니', description: '즉시 불씨 +70' },
  mend: { name: '새벽 이슬', description: '성의 생명 3개 회복' },
}
