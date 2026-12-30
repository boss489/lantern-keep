import { Brush, gold, ink, pearl } from './art-brush'

const biomes = [
  { edge:'#112942', deep:'#143745', leaf:'#20635c', tip:'#49a77a', sun:'#8bcc86', rock:'#718d96', moss:'#80ba61', petal:'#ffd475' },
  { edge:'#102746', deep:'#133051', leaf:'#1a526e', tip:'#36a3af', sun:'#91e2c8', rock:'#789bc1', moss:'#62c7bd', petal:'#ff9d9a' },
  { edge:'#231e43', deep:'#332353', leaf:'#5c3973', tip:'#9758a0', sun:'#da8ac6', rock:'#8f81ad', moss:'#b279d1', petal:'#f8aeff' },
]
type Biome = typeof biomes[number]

function pine(b:Brush,p:Biome) {
  b.shadow(35,88)
  b.shape('M42 62H59L61 92L50 96L39 92Z','#774152',p.edge,4)
  b.line('M45 85V91','#b67153',4)
  b.shape('M11 72Q29 56 33 33H67Q71 56 89 72L74 77L78 83L53 81L46 87L27 79L19 81L21 75Z',
    b.gradient(42,83,p.leaf,p.deep),p.edge,4)
  b.shape('M14 55Q34 44 42 15H59Q66 43 86 55L70 58L75 64L55 61L45 68L38 61L20 65L25 58Z',
    b.gradient(25,65,p.tip,p.leaf),p.edge,3)
  b.shape('M22 38Q42 21 50 1Q56 20 77 37L65 38L69 44L52 40L47 47L38 41L24 45L30 39Z',
    b.gradient(2,42,p.sun,p.leaf),p.edge,3.5)
  b.shape('M35 31L49 10L45 27L42 24Z',p.sun,'')
  b.shape('M27 55L35 46L34 54L41 53L37 58Z',p.tip,'')
  b.shape('M22 71L26 66L32 69L44 67L40 73L32 71Z',p.leaf,'')
}

function bush(b:Brush,p:Biome) {
  b.shadow(48,80)
  b.shape('M7 64Q-1 42 21 40Q31 11 49 29Q62 10 76 34Q93 32 90 53Q102 65 90 74Q86 88 66 81Q49 95 33 81Q12 91 7 64Z',
    b.gradient(21,83,p.tip,p.leaf,p.deep),p.edge,4)
  b.shape('M14 49Q11 41 24 44Q30 20 49 34L37 35L41 44L33 43L29 51Z',p.tip,'')
  b.shape('M43 63Q41 45 55 50Q69 39 78 53L64 53L59 60L56 55Z',p.tip,'')
  b.line('M55 31Q63 24 68 32M29 38L33 35',p.sun,4)
  b.dot(26,64,4,p.petal)
  b.dot(35,68,3,p.petal)
  b.dot(77,46,3,p.sun)
}

function rock(b:Brush,p:Biome) {
  b.shadow(43,79)
  b.shape('M5 66L18 37L47 22L75 28L95 61L83 81L32 85L12 78Z',p.deep,p.edge,4)
  b.shape('M9 67L21 40L48 25L72 31L57 58L31 68L29 80L14 75Z',p.rock,'')
  b.shape('M38 69L60 60L75 36L90 59L80 67L79 76L62 74L59 80L35 81Z',p.edge+'66','')
  b.shape('M14 47L29 23L52 17L71 24L77 33L56 30L48 43L44 35L29 41L31 51Z',p.moss,p.edge,3)
  b.line('M27 33L40 25L49 25',p.sun,4)
}

function mushroom(b:Brush,p:Biome) {
  b.shadow(41)
  const cap = (x:number,y:number,size:number,angle:number) =>
    b.withTransform(x,y,angle,size,() => {
      b.shape('M-10 -13Q-16 -3 -17 14Q0 25 17 14Q18 0 10 -13Z','#f2d5b6',p.edge,4)
      b.oval(0,-15,32,10,'#903b62',p.edge,4)
      b.shape('M-36 -14C-42 -30 -21 -60 -2 -60Q26 -60 37 -24Q44 -7 11 -10L-23 -7Q-38 -7 -36 -14Z',
        b.gradient(-60,-10,p.petal,'#ee6659','#a23e56'),p.edge,4)
      b.oval(-14,-39,9,6,pearl,'',0,-.6)
      b.dot(11,-26,5,pearl)
      b.dot(-25,-20,4,pearl)
    })
  cap(43,72,1,-.2)
  cap(67,79,.6,.25)
}

function lamp(b:Brush,p:Biome,t:number) {
  b.shadow(31)
  b.shape('M43 27H57L60 78L72 85V92H28V85L40 78Z','#884755',ink,5)
  b.line('M46 60V81L36 87','#d88858',4)
  b.glow(50,36,52+Math.sin(t*3)*5,'#ffb233')
  b.shape('M24 25H76L68 53L50 59L32 53Z',gold,ink,5)
  b.shape('M17 26L50 5L83 26L50 32Z',p.leaf,ink,4)
  b.line('M25 25L50 19L75 25',gold,3)
  b.dot(50,9,6,gold,ink)
  b.line('M37 54L33 30M63 54L67 30',p.edge,4)
  b.glow(50,41,33,'#ffcb27')
  b.sparkle(50,42,18,pearl)
}

function crystal(b:Brush,p:Biome) {
  b.shadow(40,85)
  b.pair(() => {
    b.shape('M10 32L30 39L48 70L46 89L25 80L14 58Z',p.leaf,p.edge)
    b.shape('M15 39L27 45L45 78L32 69Z',p.sun,'')
  })
  b.shape('M50 5L68 28L63 81L49 92L35 81L32 27Z',
    b.gradient(9,87,p.sun,p.tip,p.leaf),p.edge)
  b.shape('M50 10L50 38L38 28Z',pearl,'')
  b.shape('M53 40L65 30L60 77L52 83Z',p.sun,'')
  b.sparkle(44,27,12)
}

function flower(b:Brush,p:Biome,t:number) {
  b.shadow(30,86)
  b.shape('M50 85Q7 89 8 54Q36 55 50 79Q68 50 92 54Q93 83 50 85Z',p.tip,p.edge,4)
  b.withTransform(50,38,Math.sin(t*2)*.12,1,() => {
    for (let i=0;i<5;i++) {
      b.oval(0,-18,12,16,p.petal,p.edge,3.3)
      b.c.rotate(2*Math.PI/5)
    }
    b.dot(0,0,11,'#ff984d',p.edge)
    b.dot(-3,-4,4,pearl)
  })
}

const plants = { pine, bush, rock, mushroom, lamp, crystal, flower, ruin }

function ruin(b:Brush,p:Biome) {
  b.shadow(41)
  b.shape('M17 91V80L28 69L24 32L20 26L22 12L37 8L56 13L65 8L78 18V28L72 35V70L82 79V91Z',
    p.rock,p.edge,5)
  b.shape('M57 86L57 35L76 23L69 36V71L78 81V88Z',p.deep,'')
  b.line('M26 28L50 34L71 29M31 69L53 75L68 69M24 82L50 87',p.edge,4)
  b.shape('M23 10L39 5L52 14L62 9L80 14L76 24L60 21L55 27L34 19L25 28L17 16Z',p.moss,p.edge,3)
  b.shape('M42 39L51 51L42 64L33 51Z',p.sun,p.edge,3)
}

export function drawProp(c:CanvasRenderingContext2D,kind:keyof typeof plants,x:number,y:number,size:number,t:number,chapter:number) {
  const b = new Brush(c,x,y,size)
  plants[kind](b,biomes[chapter-1] ?? biomes[0],t)
  b.finish()
}
