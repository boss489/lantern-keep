import type { EnemyKind, Stage } from './model'

type Coordinate = [number, number]

// Round every bend without overshooting its two legs. Each point is on the
// route used by the simulation as well as by the painter, including forks.
function route(...corners: Coordinate[]) {
  const [x, y] = corners[0]
  const points = [{ x, y }]
  let from = corners[0]
  const length = ([a, b]: Coordinate, [c, d]: Coordinate) => Math.hypot(a - c, b - d)
  const lerp = ([a, b]: Coordinate, [c, d]: Coordinate, t: number): Coordinate =>
    [a + t * (c - a), b + t * (d - b)]
  function append(to: Coordinate, control?: Coordinate) {
    const distance = control ? length(from, control) + length(control, to) : length(from, to)
    const steps = Math.ceil(distance / 5)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const [x, y] = control
        ? lerp(lerp(from, control, t), lerp(control, to, t), t)
        : lerp(from, to, t)
      points.push({ x, y })
    }
    from = to
  }
  for (let i = 1; i < corners.length - 1; i++) {
    const a = corners[i - 1], b = corners[i], c = corners[i + 1]
    const radius = Math.min(59, length(a, b) * 0.46, length(b, c) * 0.46)
    append(lerp(b, a, radius / length(a, b)))
    append(lerp(b, c, radius / length(b, c)), b)
  }
  append(corners[corners.length - 1])
  return points
}

const pads = (...points: Coordinate[]) => points.map(([x, y]) => ({ x, y }))

const layouts = [
  {
    name: '이슬 오솔길',
    paths: [
      route([0,70],[290,70],[290,200],[66,200],[66,342],[235,342],[292,400]),
    ],
    pads: pads([99,132],[235,133],[166,135],[319,228],[121,268],[33,151],[232,285],[140,396],[45,394]),
  },
  {
    name: '졸졸 개울',
    paths: [
      route([74,0],[74,337],[183,337],[183,76],[296,76],[296,403]),
    ],
    pads: pads([129,105],[128,257],[240,157],[239,284],[30,178],[128,388],[230,364],[247,30],[129,183]),
  },
  {
    name: '두 갈래 수풀',
    paths: [
      route([0,62],[125,62],[125,163],[304,163],[304,287],[66,287],[66,402]),
      route([360,62],[218,62],[218,163],[304,163],[304,287],[66,287],[66,402]),
    ],
    pads: pads([68,115],[169,102],[267,113],[241,223],[158,222],[91,229],[123,350],[253,344],[30,259]),
  },
  {
    name: '사슴왕의 뜰',
    paths: [
      route([180,0],[180,76],[48,76],[48,238],[180,238],[180,399]),
      route([180,0],[180,76],[312,76],[312,238],[180,238],[180,399]),
    ],
    pads: pads([110,132],[249,132],[102,191],[254,191],[179,162],[122,284],[238,284],[128,358],[232,358]),
  },
  {
    name: '진줏빛 여울',
    paths: [
      route([360,80],[151,36],[36,129],[293,213],[307,355],[194,399],[47,325]),
    ],
    pads: pads([133,99],[207,113],[89,193],[168,232],[259,263],[239,323],[137,309],[76,392],[311,133]),
  },
  {
    name: '산호 고리',
    paths: [
      route([0,112],[105,112],[105,337],[301,337],[301,401]),
      route([0,112],[105,112],[105,52],[298,52],[298,226],[105,226],[105,337],[301,337],[301,401]),
    ],
    pads: pads([47,170],[159,112],[239,111],[161,177],[246,170],[50,274],[158,282],[238,282],[146,395]),
  },
  {
    name: '소용돌이 만',
    paths: [
      route([0,62],[312,62],[312,391],[47,391],[47,174],[203,174],[203,280],[137,280]),
    ],
    pads: pads([89,117],[196,117],[257,126],[257,221],[260,332],[173,338],[100,222],[98,334],[152,224]),
  },
  {
    name: '파도 궁전',
    paths: [
      route([52,0],[52,136],[304,136],[304,313],[180,313],[180,407]),
      route([304,0],[304,136],[52,136],[52,313],[180,313],[180,407]),
    ],
    pads: pads([104,79],[248,79],[112,190],[245,190],[179,230],[112,263],[245,263],[102,365],[255,365]),
  },
  {
    name: '별똥 비탈',
    paths: [
      route([360,58],[58,58],[304,242],[52,242],[52,370],[292,370]),
      route([0,58],[304,58],[58,242],[52,370],[292,370]),
    ],
    pads: pads([74,142],[284,140],[180,100],[178,199],[106,308],[202,306],[283,297],[139,412],[31,206]),
  },
  {
    name: '안개 계단',
    paths: [
      route([0,388],[285,388],[285,267],[76,267],[76,147],[286,147],[286,45]),
      route([360,206],[76,206],[76,147],[286,147],[286,45]),
    ],
    pads: pads([91,329],[216,329],[174,89],[238,86],[31,175],[329,157],[329,268],[99,91],[151,328]),
  },
  {
    name: '세 봉우리',
    paths: [
      route([0,99],[65,99],[65,294],[282,294],[282,397]),
      route([180,0],[180,294],[282,294],[282,397]),
      route([360,99],[282,99],[282,397]),
    ],
    pads: pads([119,82],[241,82],[121,163],[238,163],[120,238],[236,238],[125,353],[220,353],[333,335]),
  },
  {
    name: '그믐의 탑',
    paths: [
      route([47,0],[47,169],[180,169],[180,277],[47,277],[47,394],[180,394]),
      route([313,0],[313,169],[180,169],[180,277],[313,277],[313,394],[180,394]),
      route([180,0],[180,169],[180,277],[180,394]),
    ],
    pads: pads([114,60],[246,60],[112,121],[248,121],[120,224],[240,224],[114,334],[246,334],[47,222],[313,222]),
  },
]

// Read left to right in spawn order. Groups are spaced for readability only.
const key: Record<string, EnemyKind> = {
  p: 'puff', d: 'dash', s: 'shell', m: 'moth', b: 'bud', h: 'sage', w: 'wisp',
  g: 'guard', C: 'crown', T: 'tide', E: 'eclipse',
}

export const parseWave = (wave: string) => Array.from(wave.replaceAll(' ', ''), symbol => key[symbol])

const fronts = [
  ['길이 두 번 꺾이는 자리에 별빛탑을 세우면 적을 오래 공격해요.',
    'pppp pppp pp', 'ppd ppd ppd ppp', 'pddp pppp pddp ppp', 'pppd ddpp pddd ppdd'],
  ['잽싼 깡총이를 서리탑으로 늦춰 보세요.',
    'ppdd pppd ppd', 'ppp dddd ppp ddd', 'sppp sddd ppps', 'sppd pdds pdds ppps'],
  ['두 길이 만나는 곳에서 번개를 연달아 터뜨려 보세요.',
    'pppd ppdd pppd', 'sppp ddps ppdd pp', 'pms pmp pms pmp pm', 'smpd ddmp sspp dddm s'],
  ['사슴왕은 작은 그림자를 불러내요. 두 길이 만나는 곳에 꽃불탑을 놓아 보세요.',
    'pppd dppp ppdd', 'spdp sppm ddpp dddp', 'mppd mspp mpdd smpp', 'sppd ppms ppmd dpps sm', 'ppds ppm C pddp mpdd'],
  ['새싹이는 쓰러지면 둘로 나뉘어요. 뒤쪽 길도 지켜 주세요.',
    'ppdp sppd ppds', 'bpp pdd bpp ppd bp', 'ssmp dddp mdpp sddd', 'bbpp spmd bbpd smpd bp', 'msbb ppmd sdms bbdd smpd'],
  ['바로 내려오는 지름길과 고리를 돌아오는 길을 함께 지켜야 해요.',
    'dpps pdps pddp', 'bmpp bppm dmpp bmdp', 'sppm ddms bppd msbp', 'hpsp spdm hpsm bddp s', 'shmp bdds pphs dbbm smdh'],
  ['길이 길어 버섯술사가 여러 번 동료를 치료해요. 첫 굽이에 별빛탑을 세워 보세요.',
    'shpp sppd bppd p', 'bmdp pdhb smdp ddpp', 'sshb msph sddm pbhs b', 'bhpm bhss pddd smhp bbpm', 'sshs ddmh bbbp sssh ddmh b'],
  ['파도령은 물결 방패를 다시 만들어요. 번개탑이 방패를 잘 깨요.',
    'pdmp dpps mdps dp', 'sdmh dbpm shps dmpp', 'bshm bbps bmhd pmhs p', 'ddhs ddhm shbb mssd shpm', 'shdp bddm T dshp bbdh ms'],
  ['도깨비불은 불꽃처럼 내달려요. 서리탑에 맞으면 잠시 멈칫해요.',
    'pdpw sppm pdwd dp', 'wwdp ppmw bshp bwdd m', 'mppd shbp wwdd bmhs dp', 'bmdw wssh bbmh sddp wwhm', 'shsh mwbw bhdd sswp dmbs wb', 'wwdd bsmh wbdd shhs mpbw wd'],
  ['아랫길과 옆길이 겹치는 계단에 사거리가 긴 탑을 세워 보세요.',
    'sddw ppbw ppsp mw', 'mwhp bdwd mdhs pbbd w', 'hbww dmhs bssh pwwd mw', 'bwwd bwwh mssh msbh ddmw', 'sshs dwmb hwws mdds hbww mw', 'wssh sshm bbww bbhm sdww sh'],
  ['가장 짧은 오른쪽 길은 첫 굽이부터 지켜 주세요.',
    'dpmp wdds ppwd mpd', 'bsph ddsw wshp bwmd p', 'swwb bmhd wwdd mhbb dss', 'mwws mwws bdhs dhbs ddww', 'sshb wwsd mhbw bmhd wwsh bmd', 'hssb bhmm sswd wwdh bbss wwdh'],
  ['그믐용이 포효하면 가까운 탑이 잠시 멈춰요. 길 앞뒤에 나눠 세우세요.',
    'pddw spmp pdmw sdp', 'bwdh msdw wbdp hssw dd', 'shmw wbmd hsbb pdww dms', 'hsbw hmsw ddwb dmws bhmw ws', 'bshm wdwh sbhm ddwh bbww shms', 'swhb ddhm ws E mmwb hdds bwww'],
]

export const STAGES: Stage[] = layouts.map((layout, index) => {
  const [tip, ...waves] = fronts[index]
  return {
    ...layout, id: index + 1, chapter: Math.floor(index / 4) + 1, tip,
    waves: waves.map(parseWave),
  }
})
