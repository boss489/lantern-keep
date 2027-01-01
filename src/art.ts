import { Brush, gold, ink, pearl } from './art-brush'
import type { TowerKind } from './model'
export { drawEnemy } from './art-shadows'
export { drawProp } from './art-garden'

const hues: Record<TowerKind,string> = {
  star:'#ffaf36', bloom:'#ff689a', frost:'#5be6ff', volt:'#c48cff', bell:'#92f58d', prism:'#54ffd6',
}

// Cosmetics recolor the masonry only. Magic above the tower always keeps its own hue.
function stone(skin: string) {
  switch (skin) {
    case 'rose': return { hi:'#ffceac', mid:'#e86386', dark:'#822e5d', trim:'#ffe995' }
    case 'moon': return { hi:'#e8edff', mid:'#9585df', dark:'#513582', trim:'#a2f5ff' }
    case 'jade': return { hi:'#c8ffb6', mid:'#39ba89', dark:'#135255', trim:'#fff481' }
    default: return { hi:'#8adddc', mid:'#307897', dark:'#233259', trim:gold }
  }
}

// Distinct badges let the player recognize a cosmetic even in grayscale.
function badge(b: Brush, skin:string, color:string, trim:string) {
  switch (skin) {
    case 'rose':
      b.withTransform(50,75,0,1,() => {
        for (let i=0;i<5;i++) {
          b.oval(0,-7,5,6,'#ff86ad',ink,2.3)
          b.c.rotate(2*Math.PI/5)
        }
        b.dot(0,0,5,pearl,'#a23463',2)
      })
      break
    case 'moon':
      b.shape('M52 63C29 64 37 96 56 85Q61 82 61 76C53 83 41 73 52 63Z',trim,ink,2.5)
      b.sparkle(56,69,7,'#fff')
      break
    case 'jade':
      b.pair(() => b.shape('M50 84Q34 84 34 70Q48 70 50 84Z','#73df86',ink,2.5))
      b.shape('M50 60Q63 69 50 81Q37 69 50 60Z','#aaf790',ink,2.5)
      b.line('M50 68V78','#269476',2)
      break
    default:
      b.shape('M39 67L50 64L61 67L59 80L50 87L41 80Z','#233259')
      b.shape('M50 66L57 74L50 82L43 74Z',color,trim,2)
      b.dot(48,72,2.3,pearl)
  }
}

function plinth(b: Brush, color: string, level: number, skin: string) {
  const s = stone(skin)
  b.shadow(39)
  b.shape('M21 73L30 66H70L79 73L82 85Q81 95 50 96Q19 95 18 85Z',s.dark)
  b.line('M21 83Q47 95 79 83',level > 1 ? s.trim : s.mid,4)
  b.shape('M33 51H67L74 80Q50 91 26 80Z',s.mid)
  b.shape('M30 69L46 70L44 83L28 79Z',s.hi,'')
  b.shape('M64 61L70 63L73 79L60 83Z',s.dark,'')
  b.shape('M20 52L50 47L80 52L77 63Q50 76 23 63Z',level > 1 ? s.trim : s.hi)
  b.line('M25 59Q50 68 75 59',s.dark,4)
  badge(b,skin,color,s.trim)
  if (level >= 2) {
    b.pair(() => {
      b.shape('M26 56Q12 53 7 40Q1 61 21 70L16 77L31 70Z',s.trim,ink,3.5)
      b.line('M10 54Q17 63 23 63',pearl,2.5)
    })
  }
}

function star(b: Brush, t: number) {
  b.shape('M20 25L50 14L80 25L73 54L50 62L27 54Z',
    b.gradient(28,58,'#e96128','#ffcc2a','#f1792f'))
  b.pair(() => {
    b.shape('M16 26L29 23L33 53L28 59L22 52Z',gold,ink,3.5)
    b.line('M23 30L26 47','#fff2a3',2.5)
  })
  b.shape('M12 25Q31 22 41 8L59 8Q69 22 88 25Q77 35 60 31L50 35L40 31Q23 35 12 25Z',
    b.gradient(11,31,'#fcad32','#d26132','#8c3243'))
  b.line('M18 25L39 25L49 14L58 25L81 25','#ffd95d',4)
  b.dot(50,8,6,gold,ink)
  b.glow(50,41,33+3*Math.sin(t*3),'#ffd322')
  b.shape('M50 19L57 32L72 34L61 45L64 60L50 52L36 60L39 45L28 34L43 32Z',
    '#fffad4','#ab491e',3)
  b.shape('M50 39L64 36L57 44L60 54L50 48L40 54Z','#ffe577','')
  b.sparkle(45,33,7,'#fff')
}

function frost(b: Brush, t: number) {
  b.pair(() => {
    b.shape('M41 32L28 23L10 19L13 40L28 58L50 60Z','#33b6f5')
    b.shape('M15 24L31 30L40 49Z','#b8ffff','')
    b.shape('M17 41L24 53L35 56Z','#126bcb','')
  })
  b.shape('M50 2L74 27L70 50L50 64L30 50L26 27Z',
    b.gradient(6,60,'#7dfffc','#169ddd','#125bb8'))
  b.line('M31 26L50 7L69 26','#a4ffff',4)
  b.glow(50,34,28+3*Math.sin(t*3),'#29dfff')
  b.withTransform(50,34,.13*Math.sin(t*1.4),1,() => {
    for (let i=0; i<6; i++) {
      b.line('M0 0V-21M-5 -16L0 -11L5 -16','#edffff',4)
      b.c.rotate(Math.PI/3)
    }
    b.dot(0,0,4,'#9cffff')
  })
}

function bloom(b: Brush, t: number) {
  b.pair(() => {
    b.shape('M48 56Q36 34 8 40Q17 65 48 60Z','#48c27d')
    b.line('M16 44Q31 48 38 55','#99f87e',3)
  })
  b.withTransform(50,32,.08*Math.sin(t*1.7),1,() => {
    for (let i=0; i<5; i++) {
      b.shape('M0 5C-30 -8 -17 -36 0 -27C17 -36 30 -8 0 5Z',
        b.gradient(-30,1,'#ffb6df','#ff6198','#c52d72'),ink,3.4)
      b.line('M-11 -19Q-10 -26 -4 -24','#ffe5ed',3)
      b.shape('M-8 -16L0 -11L6 -17L3 -3L-3 -3Z','#ffadd0','')
      b.c.rotate(2*Math.PI/5)
    }
    b.dot(0,0,12,'#ff9b2a','#8e2f59',3)
    b.dot(0,-1,9,'#ffdd45')
    b.glow(0,0,18+3*Math.sin(3*t),'#ffd259')
    b.sparkle(-1,-2,10,'#fff')
  })
}

function volt(b: Brush, t: number) {
  b.dot(50,32,26,b.gradient(6,60,'#302575','#631dad','#ac55f7'),ink,5)
  b.pair(() => {
    b.shape('M28 9L13 23L15 44L35 60L44 55L26 36Z','#9154dc')
    b.shape('M23 17L18 27L21 41L27 44L23 35Z','#ecc3ff','')
    b.dot(19,33,5,gold,ink,2.5)
  })
  b.glow(50,31,33+Math.sin(t*6)*3,'#d285ff')
  b.shape('M52 4L33 38H48L39 64L71 24H55L68 4Z','#fff4ff','#402076',3.8)
  b.shape('M55 8L39 34L54 32L48 46L64 27L50 29L62 8Z','#ead0ff','')
  b.sparkle(55,9,7+2*Math.sin(t*7))
}

function bell(b: Brush,t: number) {
  b.pair(() => {
    b.shape('M46 17Q36 1 10 11Q19 30 43 25Z','#35c87f')
    b.line('M18 14L36 19','#ceff8a',3)
  })
  b.withTransform(50,10,Math.sin(t*2.5)*.14,1,() => {
    b.dot(0,0,7,'#b95f28',ink)
    b.dot(0,0,4,'#ffe483')
    b.dot(0,43,10,'#e79536',ink,3.5)
    b.shape('M-29 39Q-21 32 -21 22C-21 -1 21 -1 21 22Q21 32 29 39L29 44Q0 50 -29 44Z',
      b.gradient(5,45,'#ffe777','#ffb435','#bc5023'))
    b.line('M-13 20Q-13 13 -6 12',pearl,4)
    b.shape('M-21 25Q0 32 21 25L24 34Q0 41 -24 34Z','#34d087','#723742',2.5)
    b.line('M-25 41Q0 46 25 41','#ffea7e',4)
    b.dot(0,27,12,'#0b8d68','#ffeb83',3)
    b.line('M0 21V33M-6 27H6','#f6ffcb',4.5)
  })
}

function prism(b: Brush,t: number) {
  b.oval(50,53,33,10,'#463880',ink)
  b.oval(50,52,27,6,'#8effee','#197f94',3)
  b.withTransform(50,31+2*Math.sin(t*3),0,1,() => {
    b.glow(0,0,42,'#57ffd8')
    b.shape('M0 -27L35 16L0 27L-35 16Z','#4853bb',ink,5)
    b.shape('M0 -24L31 14L0 5Z','#ff83b9','')
    b.shape('M0 -24L0 5L-31 14Z','#53ffe0','')
    b.shape('M0 5L31 14L0 24L-31 14Z','#5ab5ff','')
    b.line('M-29 13L0 5L29 13M0 5V-21','#fff9cf',3)
    b.sparkle(0,4,10+2*Math.sin(t*4),'#fff')
    b.sparkle(-12,-9,6)
  })
}

const tops = { star, frost, bloom, volt, bell, prism }

export function drawTower(c:CanvasRenderingContext2D, kind:TowerKind, x:number, y:number,
  size:number, level:number, t:number, skin='default') {
  const b = new Brush(c,x,y,size)
  const light = hues[kind]
  b.glow(50,34,47,light)
  plinth(b,light,level,skin)
  tops[kind](b,t)
  if (level >= 3) {
    b.pair(side => {
      const dy = 5 * Math.sin(t*3*side)
      b.withTransform(10,21+dy,0,1,() => {
        b.shape('M0 -11L6 0L0 10L-6 0Z',light,ink,3)
        b.line('M-2 -1L0 -6',pearl,2.5)
        b.sparkle(0,-8,6)
      })
    })
    b.line('M26 87L44 91M56 91L74 87',pearl,2.7)
  }
  b.finish()
}

export function drawKeep(c:CanvasRenderingContext2D,x:number,y:number,size:number,t:number,skin='default') {
  const b = new Brush(c,x,y,size)
  const s = stone(skin)
  b.shadow(49,90)
  b.glow(50,43,55,s.trim)
  b.pair(() => {
    b.line('M17 40V17',ink,4)
    b.withTransform(17,18,Math.sin(t*3)*.1,1,() => {
      b.shape('M0 0Q-5 3 -17 0L-12 6L-17 11L0 10Z','#f4615c',ink,2.2)
      b.dot(0,0,3,s.trim)
    })
    b.shape('M5 51H31V85L18 90L5 86Z',s.mid)
    b.shape('M7 56H17V85L7 83Z',s.hi,'')
    b.shape('M0 54L17 26L34 54L17 59Z',s.dark)
    b.shape('M17 31L7 51L17 54Z',s.mid,'')
    b.line('M2 54L17 58L30 54',s.trim,3)
    b.shape('M13 72V66Q17 60 21 66V72Z','#ffdd67',ink,2.7)
    b.shape('M2 78L30 75V90L14 93L2 88Z',s.dark)
    b.line('M5 81L20 84',s.mid,4)
  })
  b.shape('M22 38H78L81 90Q50 99 19 90Z',s.mid)
  b.shape('M24 41L41 46L39 91L22 88Z',s.hi,'')
  b.shape('M66 42L76 39L79 88L63 91Z',s.dark,'')
  b.shape('M15 39Q36 27 50 6Q64 27 85 39L50 48Z',s.dark)
  b.shape('M24 37L50 11L41 40Z',s.mid,'')
  b.line('M19 39L49 46L81 39M50 10V3',s.trim,3)
  b.dot(50,7,6,gold,ink)
  b.dot(49,5,2,pearl)
  b.shape('M20 56Q50 65 80 56L78 66Q50 73 22 66Z',s.dark)
  b.line('M24 60Q50 67 76 60',s.trim,3)
  b.shape('M35 94V78Q35 63 50 63Q65 63 65 78V94Z',s.dark)
  b.shape('M41 94V79C41 66 59 66 59 79V94Z',b.gradient(70,95,'#fa7235','#fff281'),ink,3)
  b.line('M50 72V93M41 81H59','#b46531',2)
  b.pair(() => {
    b.shape('M26 85V76Q29 70 32 76V85Z',gold,ink,2.6)
    b.line('M28 47V53',pearl,3)
  })
  b.shape('M50 22L68 38L63 56L50 63L37 56L32 38Z',s.trim)
  b.shape('M50 30L61 40L58 52L50 57L42 52L39 40Z','#fc7e25','#8b4330',2.7)
  b.glow(50,44,29+5*Math.sin(t*3),'#ffcd34')
  b.shape('M50 31Q54 40 57 42C65 57 35 57 43 42L46 45Z','#fff8bd','')
  b.sparkle(50,43,9,'#fffffa')
  b.finish()
}
