import { lit } from './expedition'
import { drawEnemy, drawKeep, drawTower } from './art'
import { trialOf } from './trials'
import { ENEMIES, range, waveIndex, STAGES, TOWERS } from './engine'
import { disk, glow, ground, type Ctx } from './landscape'
import type { Effect, Game, Point, Skin, TowerKind } from './model'

export const color = { star:'#ffcc57', frost:'#67edff', bloom:'#ff8eb0', volt:'#d19bff', bell:'#87f0a4',
  boss:'#fe607f', spawn:'#c2acff', death:'#fff2b5', leak:'#ff593e', hit:'#ffedba', heal:'#60ff8f' }

function ring(c:Ctx, x:number, y:number, radius:number, col:string, w=2) {
  c.beginPath();c.arc(x,y,radius,0,Math.PI*2)
  c.lineWidth=w;c.strokeStyle=col;c.stroke()
}

function label(c:Ctx,x:number,y:number,msg:string,col:string,size=11) {
  c.font='bold '+size+'px system-ui,sans-serif'; c.textAlign='center'
  c.lineWidth=3;c.strokeStyle='#112036';c.strokeText(msg,x,y)
  c.fillStyle=col;c.fillText(msg,x,y)
}

function spell(c:Ctx,fx:Effect) {
  const {x,y,kind,from,radius}=fx, a=Math.min(1,fx.age/fx.duration), col=color[kind]
  c.save();c.globalAlpha=1-a*a
  if(from) {
    const tx=from.x, ty=from.y-12
    c.beginPath(); c.moveTo(tx,ty)
    if(kind==='volt') {
      for(let j=1;j<9;j++) c.lineTo(tx+(x-tx)*j/9+7*Math.sin(j*67+a*4),ty+(y-ty)*j/9+7*Math.cos(j*56))
    } else if(kind==='bloom') {
      c.quadraticCurveTo((tx+x)/2,(ty+y)/2-38,x,y)
    }
    c.lineTo(x,y)
    c.strokeStyle=col+'55';c.lineWidth=10;c.stroke()
    c.strokeStyle=col;c.lineWidth=4;c.stroke()
    c.strokeStyle='#fffceb';c.lineWidth=1.7;c.stroke()
    glow(c,tx,ty,16,col)
  }
  if(radius) {
    const r=radius*(.28+.72*Math.sin(a*Math.PI/2))
    disk(c,x,y,r,col+'33')
    ring(c,x,y,r,col,3*(1-a))
    if(kind==='bell'||kind==='boss')ring(c,x,y,r*.76,col)
  }
  if(kind!=='hit') {
    const n=kind==='death'?9:6
    for(let i=0;i<n;i++){
      const t=i*6.28/n+a*(kind==='frost'?0:.65), l=(radius||25)*(.27+a*.72)
      disk(c,x+l*Math.cos(t),y+l*Math.sin(t),(1-a)*3+.6,col,1.3)
    }
    glow(c,x,y,(1-a)*24+1,col)
    disk(c,x,y,(1-a)*5+.2,'#fffae1')
  }
  if(fx.text) label(c,Math.max(28,Math.min(332,x)),Math.max(15,y-16-18*a),fx.text,col,kind==='boss'?14:12)
  c.restore()
}

function pedestal(c:Ctx,pt:Point,selected:boolean,hint:boolean,t:number,empty:boolean) {
  const {x,y}=pt
  c.save(); c.translate(x,y);c.scale(1,.89)
  if(hint||selected) {
    glow(c,0,0,37,'#ffe18a')
    ring(c,0,0,21+Math.sin(t*4)*2,'#fff9b3')
  }
  disk(c,0,4,18.5,'#0f283da1')
  disk(c,0,2,17.5,'#4c4e47')
  disk(c,0,0,17,selected?'#fff4b0':'#d6cb9f')
  disk(c,0,0,14,selected?'#896336':'#34524d')
  ring(c,0,0,14,'#645533',1)
  for(let i=0;i<4;i++){
    disk(c,0,15.6,1.2,'#ffec98')
    if(empty){
      c.fillStyle=hint?'#ffe055':'#fff2b3'
      c.fillRect(-1.8,-8,3.6,9)
    }
    c.rotate(Math.PI/2)
  }
  c.restore()
}

const bolt = new Path2D('M-1 -10 L-8 2 H-2 L-4 11 L7 -3 H1 L5 -10 Z')

export class Board {
  c:Ctx
  background:HTMLCanvasElement
  constructor(canvas:HTMLCanvasElement,stage:number) {
    const scale=Math.min(2.5,Math.max(1.5,devicePixelRatio))
    canvas.width=360*scale;canvas.height=450*scale
    this.c=canvas.getContext('2d',{alpha:false})!
    this.c.scale(scale,scale)
    this.c.lineJoin=this.c.lineCap='round'
    this.background=ground(STAGES[stage-1])
  }
  paint(g:Game,skin:Skin,t:number,selected:number,blueprint:TowerKind|null,guide:boolean) {
    const c=this.c,s=STAGES[g.stage-1]
    c.drawImage(this.background,0,0,360,450)
    if(g.beacon){
      // Sweep the lit half in amber. The centre pad sits just below the divide.
      const y=g.beacon.lower?314:121
      const light=c.createLinearGradient(0,y-111,0,y+111)
      light.addColorStop(0,'#ffed8e00')
      light.addColorStop(.5,'#ffdf783b')
      light.addColorStop(1,'#ffed8e00')
      c.fillStyle=light
      c.fillRect(0,y-111,360,222)
      for(const [i,p] of s.pads.entries()){
        if(!lit(g,i))continue
        glow(c,p.x,p.y,31,'#ffca57')
        ring(c,p.x,p.y,21,'#795039',4)
        ring(c,p.x,p.y,21,'#fff18e',2.5)
        c.save()
        c.translate(p.x+18,p.y-13)
        c.rotate(Math.PI/4)
        c.fillStyle='#ffcc4c';c.strokeStyle='#593322';c.lineWidth=2
        c.strokeRect(-4,-4,8,8);c.fillRect(-4,-4,8,8)
        c.restore()
      }
    }
    const frozen=g.light?.left||0
    if(frozen){
      c.fillStyle='#5551c551'
      c.fillRect(0,0,360,450)
      glow(c,180,220,205,'#b1edff')
    }
    const castle=s.paths[0].at(-1)!
    const focused=g.towers.find(t=>t.pad===selected)
    const pt=s.pads[selected]
    if (pt && (focused||blueprint)){
      const k=focused?.kind||blueprint!
      const r=range(g,focused||{kind:k,pad:selected,level:1,spent:TOWERS[k].cost,cd:0,shots:0})
      disk(c,pt.x,pt.y,r,color[k]+'28')
      c.save();c.setLineDash([5,4]);c.lineDashOffset=-t*12
      ring(c,pt.x,pt.y,r,color[k]);c.restore()
    }
    for(const [i,point] of s.pads.entries())pedestal(c,point,selected===i,guide&&i===1,t,!g.towers.some(tw=>tw.pad===i))
    const trial=trialOf(g)
    for(const i of trial?.charged?.[waveIndex(g)]??[]) {
      const {x,y}=s.pads[i]
      ring(c,x,y,21+Math.sin(t*4),'#fff487',2.5)
      c.save();c.translate(x+15,y-16)
      c.strokeStyle='#44255c';c.lineWidth=4;c.stroke(bolt)
      c.fillStyle='#fff987';c.fill(bolt);c.restore()
    }
    drawKeep(c,castle.x,castle.y-6,68,t,skin)
    for (const tw of g.towers) {
      const {x,y}=s.pads[tw.pad]
      const active=g.effects.find(e=>e.from&&e.from.x===x&&e.age<.15&&e.kind===tw.kind)
      const height=active?51:48
      drawTower(c,tw.kind,x,y-10,height,tw.level,t,skin)
      for(let i=0;i<tw.level;i++){
        const dx=x+8*(i-(tw.level-1)/2)
        disk(c,dx,y+13,4,'#2e2440');disk(c,dx,y+13,2.5,'#ffe280')
      }
    }
    if(pt&&!focused&&blueprint) {
      c.globalAlpha=.68;drawTower(c,blueprint,pt.x,pt.y-10,47,1,t,skin);c.globalAlpha=1
    }
    for (const m of [...g.enemies].sort((a,b)=>a.y-b.y)) {
      const {x,y}=m, size=ENEMIES[m.kind].boss?53:29
      if(m.slow>0) {
        if(trial?.needsFrost)ring(c,x,y-3,size*.63,'#9affff')
        disk(c,x,y+6,size*.53,'#90ecffb0',7)
        label(c,x+12,y-10,'❄','#baf7ff')
      }
      drawEnemy(c,m.kind,x,y-3,size,(frozen?0:t)+m.id)
      if(frozen)ring(c,x,y-3,size*.62,'#fff9c4')
      if(m.barrier>0){
        disk(c,x,y-3,size*.59,'#33ceff44')
        ring(c,x,y-3,size*.59,'#affaff')
      }
      const w=size*.82, h=y-size*.57-7
      c.fillStyle='#251c34';c.fillRect(x-w/2-1,h-1,w+2,5)
      c.fillStyle=m.barrier?'#77e2ff':m.hp/m.maxHp>.4?'#a3ef72':'#ff806d'
      c.fillRect(x-w/2,h,w*Math.max(0,m.hp/m.maxHp),3)
    }
    for(const fx of g.effects)spell(c,fx)
    if(frozen){
      label(c,180,25,'시간등 · '+frozen.toFixed(1)+'초','#ffef9c',16)
      ring(c,180,225,190-45*frozen,'#fff7cc7d',4)
    }
    for(let i=0;i<21;i++){
      const x=(i*2411)%360+Math.cos(t+i)*5,y=(i*11321+450-((t*6)%450))%450
      disk(c,x,y,1+.65*Math.sin(t*2+i),'#fff3a7b0')
    }
    if(guide&&selected===-1){
      const {x,y}=s.pads[1]
      label(c,x,y-28+Math.sin(t*4)*3,'여기부터 ▼','#fff3a6',14)
    }
  }
}
