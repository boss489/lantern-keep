import {drawEnemy, drawKeep, drawProp} from './art'
import type {Skin, Stage, Point} from './model'

export type Ctx = CanvasRenderingContext2D
export function randomFor(seed:number) {
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export function disk(c:Ctx,x:number,y:number,r:number,fill:string|CanvasGradient,h=r) {
  c.beginPath(); c.ellipse(x,y,r,h,0,0,2*Math.PI); c.fillStyle=fill; c.fill()
}
export function glow(c:Ctx,x:number,y:number,r:number,color:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color+'a8'); g.addColorStop(1,color+'00')
  disk(c,x,y,r,g)
}
function gradient(c:Ctx,y:number,y2:number,...colors:string[]) {
  const g=c.createLinearGradient(0,y,0,y2)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
}
function fill(c:Ctx,d:string,color:string|CanvasGradient){
  c.fillStyle=color; c.fill(new Path2D(d))
}
function line(c:Ctx,d:string,color:string|CanvasGradient,w:number) {
  c.strokeStyle=color; c.lineWidth=w; c.stroke(new Path2D(d))
}
export const markers=[[106,493],[263,383],[123,274],[267,170]]
const palettes=[
  ['#0d203a','#255375','#ffc882','#306378','#205466','#153d50','#236453','#57a063','#0f3939','#376a51','#388c78'],
  ['#122048','#38629c','#f8afad','#596699','#38417c','#22385a','#296c8c','#4fb9b1','#143854','#256381','#4bb2b7'],
  ['#191636','#533566','#ff9283','#65376a','#483066','#291e48','#553663','#985887','#302041','#563559','#934973']
]
const boss=['crown','tide','eclipse'] as const

// Chapter panorama. The islands, lamps and trails stay aligned with the HTML buttons.
export function world(canvas:HTMLCanvasElement,chapter:number,skin:Skin) {
  canvas.width=975; canvas.height=1500
  const c=canvas.getContext('2d')!
  c.scale(2.5,2.5)
  c.lineJoin=c.lineCap='round'
  const p=palettes[chapter-1], rand=randomFor(chapter*717)
  // Keep character proportions when the chapter panorama widens on rotation.
  const aspect=canvas.clientHeight*390/(canvas.clientWidth*600)
  const sprite=(x:number,y:number,paint:()=>void)=>{
    c.save()
    c.translate(x,y)
    c.scale(aspect,1)
    c.translate(-x,-y)
    paint()
    c.restore()
  }
  c.fillStyle=gradient(c,0,190,p[0],p[1],p[2]); c.fillRect(0,0,390,600)
  for(let i=0;i<130;i++)disk(c,rand()*390,rand()*128,rand()*1.2,'#ffebbc99')
  glow(c,90,115,88,'#fff1a9')
  disk(c,90,115,32,'#ffedb6')
  disk(c,83,107,26,'#fffae1')
  for(let i=0;i<20;i++){
    const x=rand()*390,y=95+rand()*75
    disk(c,x,y,22+rand()*73,'#ffd69635',rand()*3)
  }
  for(let i=0;i<3;i++) {
    let x=-60
    while(x<430) {
      const h=65+rand()*93, y=205+i*31-h*.7
      c.save(); c.translate(x,y)
      fill(c,'M-98 130L-54 70 -43 64 -34 39 -21 33 0 0 33 46 50 56 74 98 105 130Z',p[3+i])
      fill(c,'M0 0 -14 46 -8 41 -21 81 -51 99 -98 130 -54 70 -43 64 -34 39 -21 33Z','#fee1ac28')
      fill(c,'M0 0 -19 32 -6 24 -2 31 4 21 19 29Z','#fff4d958')
      c.restore(); x+=33+rand()*115
    }
  }
  c.fillStyle=gradient(c,200,590,p[5],p[4],p[0]);c.fillRect(0,210,390,390)
  for(let i=0;i<300;i++) disk(c,rand()*390,215+rand()*385,rand()*18,'#a4ffff24',rand()*1.5)
  for(let i=0;i<100;i++){
    const x=rand()*390,y=160+rand()*75
    fill(c,'M'+x+' '+(y-27)+'l-10 38h20Z',p[5])
  }
  function land(x:number,y:number,rx:number,ry:number) {
    c.save(); c.translate(x,y); c.scale(rx/140,ry/77)
    const edge='M-138 7Q-154 -12 -120 -29Q-123 -48 -79 -50Q-37 -85 4 -70Q49 -90 76 -56Q135 -55 129 -28Q158 -3 134 22Q137 45 90 48Q77 69 48 65Q8 87 -21 69Q-70 80 -98 49Q-140 46 -138 7Z'
    for(const [h,col] of [[52,p[0]],[40,p[5]],[25,p[8]],[12,p[6]],[6,p[7]],[0,gradient(c,-65,85,p[7],p[6],p[8])]] as const) {
      c.save(); c.translate(0,h); fill(c,edge,col); c.restore()
    }
    for(let i=0;i<130;i++) {
      const a=rand()*6.28,d=Math.sqrt(rand())
      const u=Math.cos(a)*d*130,v=Math.sin(a)*d*63
      disk(c,u,v,rand()*9,i%2?'#a4e59c29':'#16274a26',1+rand()*3)
      if(i%6===0) disk(c,u,v,1.4,'#ffe590')
    }
    c.restore()
  }
  land(58,199,115,46)
  sprite(62,155,()=>drawKeep(c,62,155,97,1,skin))
  for(let i=0;i<9;i++) drawProp(c,'pine',rand()*128,199+rand()*27,26+rand()*28,0,chapter)
  land(318,200,141,63)
  land(67,293,150,77)
  // Cascading spring along the cliff.
  fill(c,'M45 344Q59 393 18 445H90Q104 407 81 343Z',gradient(c,340,445,'#b1faea','#3cacc3','#417799'))
  for(let i=0;i<17;i++) {
    const x=45+rand()*36
    line(c,'M'+x+' 344q17 46 -14 99','#ccfffa73',rand()*3)
  }
  land(337,390,162,85)
  land(102,515,208,94)
  land(360,575,146,85)
  const trail='M-10 581Q24 502 106 493C204 481 272 459 263 383S112 345 123 274S255 239 267 170'
  for(const [col,width] of [['#10182f',21],['#694342',16],['#b77c50',12]] as const) line(c,trail,col,width)
  c.setLineDash([3,10]); line(c,trail,'#ffda82',5); c.setLineDash([])
  const woods=[
    [3,241,59,5],[180,188,39,3],[341,132,65,5],[309,212,51,4],[0,300,72,4],
    [349,336,77,6],[72,390,49,4],[283,474,91,6],[8,471,99,3],[185,563,73,7],[312,575,94,5]
  ]
  for(const [x,y,s,n] of woods) {
    for(let i=0;i<n;i++) {
      const u=x+rand()*58-14,v=y+rand()*38
      drawProp(c,chapter!==1&&i%3===1?'crystal':'pine',u,v,s*(.61+rand()*.56),0,chapter)
      drawProp(c,i%2?'bush':'rock',u-8,v+s*.32,s*.61,1,chapter)
    }
  }
  for(const [x,y] of [[41,530],[186,447],[307,369],[72,301],[204,227],[332,189],[161,540]]) {
    glow(c,x,y,38,'#ffae42')
    drawProp(c,'lamp',x,y,49,1,chapter)
    drawProp(c,'mushroom',x+15,y+18,23,1,chapter)
  }
  for(const [x,y,s] of [[15,180,62],[324,280,82],[145,404,48],[348,551,65]]) {
    drawProp(c,chapter===1?'ruin':'crystal',x,y,s,0,chapter)
  }
  sprite(266,122,()=>drawEnemy(c,boss[chapter-1],266,117,82,1))
  sprite(223,514,()=>drawKeep(c,223,514,87,1,skin))
  sprite(47,445,()=>drawEnemy(c,'puff',47,445,45,0))
  sprite(343,310,()=>drawEnemy(c,chapter===1?'dash':chapter===2?'sage':'wisp',343,310,54,0))
  for(let i=0;i<85;i++){
    const x=rand()*390,y=165+rand()*430
    glow(c,x,y,rand()*8+4,'#fbd74e');disk(c,x,y,rand()*1.7,'#fff3a2')
  }
  for(const x of [0,390]) {
    c.save(); c.translate(x,0); if(x)c.scale(-1,1)
    line(c,'M-15 11Q33 57 104 -5','#18213a',4)
    for (const [u,v,s] of [[11,33,26],[48,36,19],[77,18,15]]) {
      line(c,'M'+u+' '+(v-10)+'v21','#251f38',2)
      glow(c,u,v+15,s*1.65,'#ff964d')
      disk(c,u,v+15,s*.32,'#f29031',s*.49);disk(c,u,v+14,s*.23,'#ffde6a',s*.4)
      disk(c,u,v+14,s*.12,'#fffbc0',s*.35)
      for(const a of [-.46,.46]) disk(c,u,v+15+a*s,s*.24,'#693d31',2)
    }
    c.restore()
  }
  c.fillStyle=gradient(c,540,600,'#101c3100','#101c31');c.fillRect(0,540,390,60)
}

export function ground(stage:Stage) {
  const b=document.createElement('canvas')
  b.width=900;b.height=1125
  const c=b.getContext('2d')!, p=palettes[stage.chapter-1], rand=randomFor(stage.id*494)
  c.scale(2.5,2.5)
  c.lineJoin=c.lineCap='round'
  c.fillStyle=gradient(c,0,450,p[9],p[10],p[9]);c.fillRect(0,0,360,450)
  for(let i=0;i<560;i++) {
    const x=rand()*360,y=rand()*450
    if(i%6===0)disk(c,x,y,16+rand()*35,'#0d26401c',rand()*32)
    disk(c,x,y,rand()*8,i%2?'#bfe0931e':'#15263925',rand()*3)
    if (i%4===0) line(c,'M'+x+' '+y+'l-3 -4m3 4v-6m0 6l4 -3','#d1ef9770',1.4)
  }
  const path=new Path2D()
  for(const points of stage.paths) {
    path.moveTo(points[0].x,points[0].y)
    for(const pt of points)path.lineTo(pt.x,pt.y)
  }
  const roads=[['#693f39','#b47b54','#d7a669'],['#424463','#937975','#d4b89a'],['#432747','#8c5366','#c98887']][stage.chapter-1]
  for(const [n,w] of [49,43,39,34,29].entries()){
    c.lineWidth=w;c.strokeStyle=['#1122394a',p[8],roads[0],roads[1],roads[2]][n];c.stroke(path)
  }
  for (const points of stage.paths) {
    for (let i=0;i<points.length-1;i+=2){
      const {x,y}=points[i],next=points[i+1]
      c.save();c.translate(x,y);c.rotate(Math.atan2(next.y-y,next.x-x))
      for(let j=0;j<5;j++)disk(c,rand()*9,rand()*30-15,rand()*3.7,j%2?'#fffbc541':'#682f322f',rand()*2)
      if (i%22===6)line(c,'M-3 -5 2 0 -3 5','#fff6bcab',2.8)
      c.restore()
    }
  }
  const end=stage.paths[0].at(-1)!
  const space=[...stage.pads,end], route=stage.paths.flat()
  const distance=(x:number,y:number,pts:Point[])=>Math.min(...pts.map(pt=>Math.hypot(x-pt.x,y-pt.y)))
  const props: [number,number,number,Parameters<typeof drawProp>[1]][]=[]
  for(let i=0;i<680;i++) {
    const x=rand()*372-6,y=rand()*460-5
    const edge=Math.min(x,360-x,y,450-y)<26
    const s=edge?rand()*42+28:(i<240?27+rand()*22:10+rand()*17)
    if(distance(x,y,space)<s*.44+23||distance(x,y,route)<s*.34+21)continue
    if(props.some(([u,v,z])=>Math.hypot(u-x,v-y)<(s+z)*.30))continue
    const list=(s<26?['flower','bush','mushroom','rock']:['pine','pine',stage.chapter>1?'crystal':'pine','ruin','bush','lamp']) as Parameters<typeof drawProp>[1][]
    props.push([x,y,s,list[Math.floor(rand()*list.length)]])
  }
  for (const [x,y,s,k] of props.sort((a,b)=>a[1]-b[1])) drawProp(c,k,x,y,s,0,stage.chapter)
  const vignette=c.createRadialGradient(180,225,125,180,225,297)
  vignette.addColorStop(0,'#10162d00');vignette.addColorStop(1,'#10162d89')
  c.fillStyle=vignette;c.fillRect(0,0,360,450)
  for(const points of stage.paths) {
    const pt=points[0]
    c.save();c.translate(pt.x,pt.y);c.rotate(Math.atan2(points[3].y-pt.y,points[3].x-pt.x))
    fill(c,'M-2 -14H12L24 0 12 14H-2Z','#9d3a40')
    line(c,'M6 -6L13 0 6 6','#ffdea0',3)
    c.restore()
  }
  return b
}
