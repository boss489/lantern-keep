import { Brush, ink, gold, pearl } from './art-brush'
import type { EnemyKind } from './model'

// A rounded mask, two lights, and a pair of pink cheeks link all the shadow families.
const night = '#19152e', blush = '#ff7fa3'

function face(b: Brush,y: number,scale: number,t: number,hue = '#ffdf6c',bold = false) {
  const blink = Math.sin(1.78*t) > .993
  b.withTransform(50,y,0,scale,() => {
    b.oval(0,1,29,19,night)
    for (const side of [-1,1]) {
      b.oval(side*22,8,4.6,2.4,blush)
      b.oval(side*12,-1,5.8,blink ? 1.4 : 8.3,hue,'',0,bold ? side*.39 : 0)
      if (!blink) b.dot(side*12-1,-4,2.5,'#fff')
    }
    if (bold) {
      b.shape('M-5 7Q0 6 5 7L0 11Z',hue,'')
    } else {
      b.line('M-4 7Q0 12 4 7','#fba2b3',2.5)
    }
  })
}

function feet(b: Brush,t:number,color:string) {
  b.pair(side => b.oval(29,84+4*side*Math.sin(t*11),11,9,color,ink,4,.3))
}

function puff(b: Brush,t:number) {
  feet(b,t,'#8760cc')
  b.shape('M15 40Q9 31 11 14Q25 29 40 23Q56 17 69 27L84 14L83 39C99 57 94 89 51 89C11 89 0 65 15 40Z',
    b.gradient(19,77,'#ad87f2','#6143af','#301e59'),ink,5)
  b.shape('M15 24L26 31L17 38Z','#ed9fef','')
  b.shape('M79 25L70 32L79 38Z','#ed9fef','')
  b.shape('M25 44Q31 27 57 29L44 36L52 39L40 45Z','#bf91f9','')
  b.oval(50,61,33,22,'#341d61')
  face(b,62,1.06,t)
}

function dash(b:Brush,t:number) {
  feet(b,t*1.5,'#ce499a')
  b.dot(80,67,13,'#fba2de',ink,4)
  b.pair(side => {
    b.withTransform(37,48,-.42+.14*Math.sin(t*9+side),1,() => {
      b.oval(0,-21,11.7,26,'#652968',ink,4)
      b.oval(0,-22,6.7,20,'#f368aa')
      b.oval(-2,-32,3,6,'#ffcaeb')
    })
  })
  b.shape('M27 40C48 24 79 37 83 55L93 65L84 68C84 91 16 91 16 68L7 65L17 55Z',
    b.gradient(37,80,'#d24396','#592557'),ink,5)
  b.shape('M28 43L50 48L72 43L50 58Z','#ffabcf','')
  face(b,64,1.05,t,'#ffe9e8',true)
}

function shell(b:Brush,t:number) {
  feet(b,t*.65,'#733962')
  b.oval(50,61,43,29,'#492652',ink,5)
  b.shape('M5 55L13 30L33 13L50 8L67 13L87 30L95 55L84 75L50 83L16 75Z',
    b.gradient(12,71,'#ffda8a','#ed7c49','#9c3c4b'),ink,5)
  b.pair(() => {
    b.shape('M10 49L18 30L34 24L40 41L29 58L13 61Z','#bf4d47','#632842',3.5)
    b.line('M14 47L20 34L30 30','#ffb560',5)
  })
  b.shape('M50 8L68 19L62 44L50 55L38 44L32 19Z','#ed7536','#632842',3.5)
  b.shape('M38 21L50 12L62 21L50 35Z',gold,'')
  b.shape('M39 21L50 12V34Z','#fff5bb','')
  b.shape('M14 69L22 54L44 55L50 60L56 55L78 54L86 69Q81 89 50 91Q19 89 14 69Z','#4d254d')
  face(b,72,.93,t,'#ffb247',true)
}

function guard(b:Brush,t:number) {
  feet(b,t*.65,'#328eba')
  b.oval(50,57,40,34,'#235596',ink,5)
  b.pair(() => {
    b.shape('M29 53Q10 51 4 32L8 68L22 81L34 73Z','#49e1e7',ink,4)
    b.line('M10 50L14 65L21 70',pearl,3)
  })
  face(b,66,1,t,'#7bfffc',true)
  b.shape('M9 51Q13 12 50 12Q87 12 91 51L66 47L50 55L34 47Z',
    b.gradient(15,54,'#acfbff','#188ace','#34367e'),ink,5)
  b.shape('M50 3L71 12Q72 38 50 48Q28 38 29 12Z',gold,ink,4)
  b.shape('M50 11L64 17Q64 32 50 40Q36 32 36 17Z','#16497c','')
  b.sparkle(50,24,11+Math.sin(t*4))
}

function moth(b:Brush,t:number) {
  b.pair(() => {
    b.line('M46 39Q42 17 29 15',ink,5)
    b.dot(28,14,5,'#95fff6',ink)
    b.withTransform(42,55,Math.sin(11*t)*.22,1,() => {
      b.shape('M0 0Q-10 -38 -38 -34Q-45 -9 -29 3Q-42 26 -27 30Q-12 31 0 0Z',
        b.gradient(-34,28,'#a7ffe2','#37becc','#7651c8'),ink,5)
      b.shape('M-34 -28L-19 -14L-23 -4Q-35 -8 -34 -28Z','#36558f','')
      b.dot(-27,-13,4,pearl)
      b.oval(-21,12,5,9,'#acfbff','',0,.53)
    })
  })
  b.oval(50,65,15,21,'#644a9e',ink,4)
  b.line('M40 73Q50 78 60 73','#97fff8',4)
  b.dot(50,46,23,'#447bae',ink,4)
  b.shape('M37 28L43 32L49 22L55 31L64 28L50 44Z','#b4fff1','')
  face(b,50,.75,t,'#91fff1')
}

function bud(b:Brush,t:number) {
  feet(b,t,'#595795')
  b.withTransform(50,36,.14*Math.sin(t*4),1,() => {
    b.shape('M0 -3Q-11 -32 -36 -25Q-35 1 0 0Q32 3 29 -32Q4 -28 0 -3Z',
      b.gradient(-26,0,'#e0f962','#5ccb5b'),ink,4.4)
    b.line('M-23 -17L0 0L18 -19','#248364',4)
  })
  b.oval(50,59,36,31,b.gradient(29,90,'#9289d2','#583485'),ink,4.5)
  b.shape('M18 50Q15 41 33 35L29 29Q47 32 50 39Q54 30 72 30L67 36Q81 40 82 50L61 46L50 58L40 46Z','#95d76a',ink,3.5)
  b.pair(() => {
    b.dot(16,58,12,'#8872b9',ink)
    b.dot(14,58,7,'#baff69')
    b.dot(13,56,3,pearl)
  })
  face(b,67,.93,t,'#beff6f')
}

function sage(b:Brush,t:number) {
  b.shape('M22 47Q25 71 12 85L31 83Q42 99 52 85L75 89Q63 69 66 49Z',
    b.gradient(40,90,'#2c3069','#4b4c89','#60dfb4'),ink,5)
  b.dot(42,78,5,'#9affc0',ink)
  b.oval(42,55,30,22,'#302356',ink,4)
  b.withTransform(41,39,.06*Math.sin(t*4),1,() => {
    b.shape('M-37 3Q-21 -10 -20 -19Q-18 -31 3 -33L30 -29L17 -23Q17 -12 38 2Q11 13 -37 3Z',
      b.gradient(-28,9,'#6affb6','#1d977b','#2e3971'),ink,5)
    b.line('M-26 -3Q1 4 28 -2','#fdf391',4)
    b.dot(-7,-20,5,'#baffb8')
    b.dot(6,-13,3,'#baffb8')
  })
  face(b,59,.82,t,'#9affe4')
  b.withTransform(80,59,.08*Math.sin(t*4),1,() => {
    b.line('M1 28V-8',ink,9)
    b.line('M1 28V-8',gold,4)
    b.dot(1,-11,15,'#16b691',ink,4)
    b.line('M-7 -11H9M1 -19V-3','#efffd0',5.5)
    b.dot(-2,9,7,'#6b5ca2',ink,3)
  })
}

function wisp(b:Brush,t:number) {
  b.glow(50,52,49,'#53bbff')
  b.shape('M50 88C19 88 1 63 26 26L34 39Q48 26 42 4Q64 13 68 37L80 25C96 60 82 88 50 88Z',
    b.gradient(5,85,'#d6ffff','#4cbff9','#2649c4'),ink,4.4)
  b.shape('M25 64Q22 53 31 43Q36 53 49 36L48 46L71 40L75 64Z','#8afffe','')
  b.dot(79,17+3*Math.cos(t*6),6,'#88eaff',ink)
  b.dot(15,37+4*Math.sin(t*6),4,'#c6ffff',ink)
  face(b,64,.96,t,'#67ecff')
}

// The forest monarch carries a pair of branching gold antlers and a scarlet jewel.
function crown(b:Brush,t:number) {
  feet(b,t*.57,'#bf5f41')
  b.shape('M29 48Q24 60 12 74L23 76L18 86L35 83L50 96L65 83L82 86L77 76L88 74Q76 60 71 48Z',
    b.gradient(51,95,'#285851','#407d57','#152948'))
  b.pair(() => {
    b.shape('M29 41Q14 32 14 22L7 20L1 8L10 12L16 5L19 19L26 24L25 9L32 3L34 21L42 31L37 44Z',
      b.gradient(5,39,'#fffdb0',gold,'#bd5c2e'),ink,3.5)
    b.line('M16 18Q18 27 28 31','#fff6a8',3)
    b.shape('M31 43Q14 35 1 41Q8 59 29 56Z','#883355',ink,3)
    b.line('M9 45L24 49','#f88b7b',4)
    b.shape('M17 56L32 64L42 80Q25 77 17 56Z','#8fbb5a',ink,3)
  })
  b.shape('M50 27C75 26 88 51 76 65L80 69L62 71Q51 85 38 71L20 69L24 65C12 51 25 26 50 27Z',
    b.gradient(30,76,'#a2485d','#49244e'),ink,4.3)
  face(b,57,.94,t,'#ffda63',true)
  b.shape('M30 21L43 25L50 10L57 25L70 21L65 39L50 44L35 39Z',gold,ink,3.5)
  b.shape('M50 22L56 33L50 39L44 33Z','#f84556','#a32c43',2)
  b.sparkle(48,30,5+2*Math.sin(t*3))
  b.shape('M38 76L50 79L62 76L50 91Z',gold,ink,3)
}

// Draw the tentacles one at a time so the little suction cups undulate with the tips.
function tide(b:Brush,t:number) {
  b.pair(side => {
    b.withTransform(34,63,.19*Math.sin(t*4*side),1,() => {
      b.shape('M3 10Q-22 23 -32 7Q-38 -6 -27 -10Q-15 -11 -19 -2Q-5 -4 -5 -20Z',
        b.gradient(-12,15,'#53e0ed','#5b5bcf','#61247c'),ink,3.4)
      b.dot(-27,-3,3,'#c5ffff')
      b.dot(-22,7,3,'#fb8fd9')
      b.dot(-13,8,3,'#fb8fd9')
    })
    b.withTransform(40,70,.16*Math.sin(t*5*side),1,() => {
      b.shape('M12 -9Q9 12 -6 20Q-23 28 -24 16Q-26 10 -18 9Q-8 8 -13 -12Z',
        b.gradient(-8,24,'#54bafa','#4945af','#ce61c3'),ink,3.4)
      b.dot(-17,15,3,'#fdb5ff')
      b.dot(-7,12,3,'#fdb5ff')
    })
  })
  b.shape('M16 47Q4 12 50 10Q96 12 84 47L91 52L80 60C78 80 22 80 20 60L9 52Z',
    b.gradient(12,73,'#4edeea','#5954da','#4b196f'),ink,4)
  b.pair(() => {
    b.shape('M34 28L9 21L14 33L8 35L30 45Z','#de70bd',ink,3)
    b.line('M16 27L27 37','#ffc7ea',3)
  })
  b.shape('M28 13L42 19L50 2L58 19L72 13L64 31L50 40L36 31Z',gold,ink,3.4)
  b.shape('M50 13L57 25L50 34L43 25Z','#48ffed','#3469ab',2)
  b.sparkle(48,22,5+1.5*Math.cos(t*4))
  face(b,54,1.02,t,'#7bffff',true)
  b.dot(50,65,7,'#ff91c9',ink,2.5)
  b.dot(50,65,3,ink)
}

function eclipse(b:Brush,t:number) {
  b.glow(50,34,47,'#ff55ae')
  b.dot(50,33,29,'#392253',ink,7)
  b.dot(50,33,29,'',gold,4)
  b.dot(53,31,26,'#251737')
  b.sparkle(43,8,7)
  b.pair(() => {
    b.withTransform(34,66,.1*Math.sin(t*4),1,() => {
      b.shape('M5 2Q-18 -14 -35 -37L-31 -9L-35 11Q-24 6 -21 18Q-12 12 -10 21L2 14Z',
        b.gradient(-35,18,'#ff8057','#d53777','#763773'),ink,3.5)
      b.line('M-30 -26L-20 -2L-22 14M-20 -2L-9 12','#592647',3)
    })
    b.shape('M35 44Q14 29 13 6L25 19L31 14L32 26L42 34Z',
      b.gradient(6,42,'#fff5a1','#ef813a','#972959'),ink,3.5)
    b.oval(31,87,10,7,'#934484',ink)
  })
  b.oval(50,76,23,18,'#773873',ink)
  b.shape('M36 73L50 80L64 73L60 84L50 90L40 84Z','#ff9856',ink,3)
  b.shape('M15 31L32 36L39 28L50 18L61 28L68 36L85 31L79 49L88 55L77 58L80 67L65 68Q51 83 35 68L20 67L23 58L12 55L21 49Z',
    b.gradient(24,72,'#b54fae','#502354','#28183e'),ink,4)
  face(b,54,1.02,t,'#ff9753',true)
  b.shape('M37 64L44 66L41 72ZM63 64L56 66L59 72Z',pearl,'')
  b.shape('M38 32L50 19L62 32L50 45Z','#ff6b69',ink,3)
  b.shape('M44 32L50 25L56 32L50 39Z','#ffe0a8','')
  b.sparkle(50,32,6+2*Math.sin(4*t))
}

const family = { puff, dash, shell, guard, moth, bud, sage, wisp, crown, tide, eclipse }

export function drawEnemy(c: CanvasRenderingContext2D, kind:EnemyKind,x:number,y:number,size:number,t:number) {
  const b = new Brush(c,x,y,size)
  const flier = kind === 'moth' || kind === 'wisp'
  const heavy = kind === 'guard' || kind === 'shell' || kind === 'crown' || kind === 'tide' || kind === 'eclipse'
  b.shadow(flier ? 22 : 37,92)
  const stride = t * (flier ? 4 : heavy ? 5 : kind === 'dash' ? 16 : 11)
  c.translate(0,Math.sin(stride)*(flier ? 5 : heavy ? 1.5 : 3))
  family[kind](b,t)
  b.finish()
}
