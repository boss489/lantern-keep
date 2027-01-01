import { GUARD_DELAY } from './balance'
import { combatEffects, crowdLayers, enemySize } from './combat-effects'
import { laneColors } from './scouting'
import { lit } from './expedition'
import { drawEnemy, drawKeep, drawTower } from './art'
import { FOG_PENALTY, trialOf } from './trials'
import { beamWidth, bellCovers, fogClock, sheltered, inBeam, linksTo, minimumRange, nextTarget, range, shieldCapacity, waveIndex, ROAR_RADIUS, type roarForecast, STAGES, TOWERS } from './engine'
import { disk, glow, ground, type Ctx } from './landscape'
import type { Effect, Enemy, Game, Point, Skin, Stage, TowerKind } from './model'

export const color = { star:'#ffcc57', frost:'#67edff', bloom:'#ff8eb0', volt:'#d19bff', bell:'#87f0a4', prism:'#58ffdb',
  ward:'#73e7ff', boss:'#fe607f', spawn:'#c2acff', death:'#fff2b5', leak:'#ff593e', hit:'#ffedba', heal:'#60ff8f' }

function ring(c:Ctx, x:number, y:number, radius:number, col:string, w=2) {
  c.beginPath();c.arc(x,y,radius,0,Math.PI*2)
  c.lineWidth=w;c.strokeStyle=col;c.stroke()
}

function label(c:Ctx,x:number,y:number,msg:string,col:string,size=11) {
  c.font='bold '+size+'px system-ui,sans-serif'; c.textAlign='center'
  c.lineWidth=3;c.strokeStyle='#112036';c.strokeText(msg,x,y)
  c.fillStyle=col;c.fillText(msg,x,y)
}

function spell(c:Ctx,fx:Effect,motion:boolean) {
  const {x,y,kind,from,radius}=fx, a=motion?Math.min(1,fx.age/fx.duration):0, col=color[kind]
  c.save();c.globalAlpha=1-a*a
  if(from&&kind!=='heal'&&kind!=='bell') {
    const tx=from.x, ty=kind==='prism'?from.y:from.y-12
    c.beginPath(); c.moveTo(tx,ty)
    if(kind==='volt') {
      for(let j=1;j<9;j++) c.lineTo(tx+(x-tx)*j/9+7*Math.sin(j*67+a*4),ty+(y-ty)*j/9+7*Math.cos(j*56))
    } else if(kind==='bloom') {
      c.quadraticCurveTo((tx+x)/2,(ty+y)/2-38,x,y)
    }
    c.lineTo(x,y)
    if(motion){c.strokeStyle=col+'55';c.lineWidth=9;c.stroke()}
    c.strokeStyle=col;c.lineWidth=4;c.stroke()
    c.strokeStyle='#fffceb';c.lineWidth=1.7;c.stroke()
  }
  if(radius) {
    const r=motion?radius*(.28+.72*Math.sin(a*Math.PI/2)):radius
    disk(c,x,y,r,col+'20')
    ring(c,x,y,r,col,2*(1-a))
    if(kind==='bell'||kind==='boss')ring(c,x,y,r*.76,col)
  }
  if(kind==='death'||kind==='spawn') {
    const n=kind==='death'?6:4
    for(let i=0;i<n;i++){
      const t=i*6.28/n+a*.65, l=(radius||25)*(.27+a*.72)
      disk(c,x+l*Math.cos(t),y+l*Math.sin(t),(1-a)*2+.6,col,1.3)
    }
    glow(c,x,y,(1-a)*16+1,col)
  }
  c.restore()
}

function notice(c:Ctx,fx:Effect,motion:boolean) {
  const {x,y,kind}=fx,a=motion?fx.age/fx.duration:0,col=color[kind]
  c.save()
  if(fx.text){
    if(kind==='ward'||kind==='frost'){
      c.globalAlpha=Math.min(1,3*(1-a))
      label(c,x,Math.max(17,y-37-14*a),fx.text,kind==='ward'?'#fff4a7':'#baffff',16)
    }else label(c,Math.max(28,Math.min(332,x)),Math.max(15,y-16-18*a),fx.text,col,kind==='boss'?14:12)
  }
  c.restore()
}

// The coloured tail is the most recent loss, never part of the remaining fill.
function vitals(c:Ctx,m:Enemy,size:number,hit:Effect['impact'],healed:boolean){
  const {x,y}=m,w=size*.82,h=y-size*.57-7,left=x-w/2
  const shield=m.barrier>0||!!hit?.shieldLost
  c.fillStyle='#17182d'
  c.fillRect(left-1,h-(shield?6:1),w+2,shield?11:6)
  const hp=w*m.hp/m.maxHp
  c.fillStyle=m.hp/m.maxHp>.4?'#a3ef72':'#ff806d'
  c.fillRect(left,h,hp,4)
  if(hit?.hpLost){
    c.fillStyle=color[hit.tower]
    c.fillRect(left+hp,h,Math.min(w-hp,w*hit.hpLost/m.maxHp),4)
    c.fillStyle='#fff'
    c.fillRect(left+hp-1,h-1,2,6)
  }
  if(shield){
    const capacity=shieldCapacity(m),remaining=w*Math.min(1,m.barrier/capacity)
    c.fillStyle='#54dcff'
    c.fillRect(left,h-5,remaining,3)
    if(hit?.shieldLost){
      c.fillStyle='#fff'
      c.fillRect(left+remaining,h-5,Math.min(w-remaining,w*hit.shieldLost/capacity),3)
    }
  }
  if(healed){
    const cx=x-size*.4,cy=y-10
    disk(c,cx,cy,8,'#0c342c')
    c.fillStyle=color.heal
    c.fillRect(cx-5,cy-1.5,10,3)
    c.fillRect(cx-1.5,cy-5,3,10)
  }
}

// The tinted strip matches the round-ended hit area. Use a dashed core for
// proposed links and keep the real links visible while the player shops.
function ray(c:Ctx, a:Point, b:Point, width:number, ghost:boolean, time:number, roads?:Point[][]) {
  c.save()
  const line=new Path2D()
  line.moveTo(a.x,a.y);line.lineTo(b.x,b.y)
  c.strokeStyle=ghost?'#fff99755':'#3bffdf47';c.lineWidth=width;c.stroke(line)
  if(roads){
    // Mark the actual sections of road touched by the strip while planning.
    for(const path of roads){
      for(const p of path)if(inBeam(p,a,b,width))disk(c,p.x,p.y,3.5,'#cdfff4')
    }
  }
  if(ghost)c.setLineDash([7,6])
  c.strokeStyle='#12223eaa';c.lineWidth=5;c.stroke(line)
  const light=c.createLinearGradient(a.x,a.y,b.x,b.y)
  light.addColorStop(0,'#81ffed');light.addColorStop(.5,'#fbabff');light.addColorStop(1,'#fff08c')
  c.strokeStyle=light;c.lineWidth=2.6;c.stroke(line)
  if(!ghost){
    const u=(time*.72)%1
    disk(c,a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,2.6,'#fff')
  }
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

// Draw once on a separate transparent layer. The trail disappears at wave start.
// Number forks beyond their shared entrance, so the two signs never cover each other.
function trails(stage:Stage,prismTrial:boolean) {
  const canvas=document.createElement('canvas')
  canvas.width=720;canvas.height=900
  const c=canvas.getContext('2d')!
  c.scale(2,2)
  c.lineCap=c.lineJoin='round'
  const signs:Point[]=[]
  stage.paths.forEach((points,i)=>{
    const col=laneColors[i],offset=stage.paths.length===3?(i-1)*7:i*7
    const track=new Path2D()
    const arrows=new Path2D()
    let travel=0,next=80+i*28
    // Keep the short route's number upstream of the first possible beam.
    const mark=prismTrial&&i===0?92:stage.id===4?128:stage.id===6?150:37
    for(let n=1;n<points.length;n++){
      const pt=points[n],prev=points[n-1],dx=pt.x-prev.x,dy=pt.y-prev.y
      const length=Math.hypot(dx,dy)
      if(!length)continue
      const u=dx/length,v=dy/length,x=pt.x-v*offset,y=pt.y+u*offset
      travel+=length
      if(travel>=mark&&!signs[i])signs[i]=pt
      track.lineTo(x,y)
      if(travel>=next&&n<points.length-9){
        arrows.moveTo(x-u*6-v*4,y-v*6+u*4)
        arrows.lineTo(x,y)
        arrows.lineTo(x-u*6+v*4,y-v*6-u*4)
        next+=94
      }
    }
    c.strokeStyle='#30223999';c.lineWidth=5;c.stroke(track)
    c.strokeStyle=col;c.lineWidth=2;c.stroke(track)
    c.strokeStyle='#2b203d';c.lineWidth=5;c.stroke(arrows)
    c.strokeStyle=col;c.lineWidth=2.5;c.stroke(arrows)
  })
  signs.forEach(({x,y},i)=>{
    disk(c,x,y+2,17,'#261f36')
    disk(c,x,y,16,laneColors[i])
    disk(c,x,y,13,'#11253f')
    label(c,x,y+6,String(i+1),laneColors[i],18)
  })
  return canvas
}

function ward(c:Ctx,x:number,y:number){
  c.save();c.translate(x,y)
  c.beginPath();c.moveTo(0,-8);c.lineTo(7,-5);c.quadraticCurveTo(8,4,0,8)
  c.quadraticCurveTo(-8,4,-7,-5);c.closePath()
  c.fillStyle='#116ca1';c.fill();c.lineWidth=2;c.strokeStyle='#bffcff';c.stroke()
  c.fillStyle='#fff7a9';c.scale(.55,.55);c.fill(bolt)
  c.restore()
}

// Draw last so a crossing, a spell or another shadow cannot hide the warning.
function guardClock(c:Ctx,x:number,y:number,left:number) {
  // Move from the outside of the entrance to above the horizontal road.
  const turn=Math.max(0,Math.min(1,(y-82)/44))
  x+=(x<180?-32:32)*(1-turn)
  const cy=Math.max(15,y-42*turn),col=left<=1?'#ff9c76':'#ffe481'
  disk(c,x,cy,14,'#102139')
  c.beginPath()
  c.arc(x,cy,12,-Math.PI/2,Math.PI*(2*left/GUARD_DELAY-.5))
  c.lineWidth=3;c.strokeStyle=col;c.stroke()
  label(c,x,cy+5,String(Math.ceil(left)),col,15)
}

export class Board {
  private preview:HTMLCanvasElement
  private roads:Path2D[]
  c:Ctx
  background:HTMLCanvasElement
  constructor(canvas:HTMLCanvasElement,g:Game) {
    const scale=Math.min(2.5,Math.max(1.5,devicePixelRatio))
    canvas.width=360*scale;canvas.height=450*scale
    this.c=canvas.getContext('2d',{alpha:false})!
    this.c.scale(scale,scale)
    this.c.lineJoin=this.c.lineCap='round'
    const stage=STAGES[g.stage-1]
    this.background=ground(stage)
    this.roads=stage.paths.map(points=>{
      const path=new Path2D()
      for(const p of points)path.lineTo(p.x,p.y)
      return path
    })
    this.preview=trails(stage,!!trialOf(g)?.towers.includes('prism'))
  }
  paint(g:Game,skin:Skin,t:number,selected:number,blueprint:TowerKind|null,guide:boolean,roar:ReturnType<typeof roarForecast>) {
    const c=this.c,s=STAGES[g.stage-1]
    c.drawImage(this.background,0,0,360,450)
    if(g.phase==='ready')c.drawImage(this.preview,0,0,360,450)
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
    const trial=trialOf(g)
    const prism=trial?.towers.includes('prism')?g.towers.find(t=>t.kind==='prism'):undefined
    const ghost=pt&&!focused&&blueprint&&!(blueprint==='prism'&&prism)?
      {kind:blueprint,pad:selected,level:1,spent:TOWERS[blueprint].cost,cd:0,shots:0}:null
    const selection=focused||ghost
    const next=focused&&g.phase==='wave'&&!['bell','prism'].includes(focused.kind)?nextTarget(g,focused):undefined
    const fog=fogClock(g)
    if(fog?.active){
      // Keep the mist behind range highlights, enemies and towers.
      c.fillStyle='#bddaff42'
      c.fillRect(0,0,360,450)
      for(let i=0;i<6;i++){
        const x=180+105*Math.sin(i*4+t*.4),y=45+i*73
        const haze=c.createLinearGradient(0,y-42,0,y+42)
        haze.addColorStop(0,'#ddfaff00')
        haze.addColorStop(.5,'#ddfaff67')
        haze.addColorStop(1,'#ddfaff00')
        disk(c,x,y,225,haze,42)
      }
    }
    if (selection){
      const k=selection.kind
      const r=range(g,selection)
      const minimum=minimumRange(g,selection)
      if(minimum){
        c.save();c.beginPath();c.arc(pt.x,pt.y,r,0,Math.PI*2)
        c.moveTo(pt.x+minimum,pt.y);c.arc(pt.x,pt.y,minimum,0,Math.PI*2)
        c.fillStyle=color[k]+'42';c.fill('evenodd');c.restore()
      }else disk(c,pt.x,pt.y,r,color[k]+'28')
      if(k!=='prism'){
        c.save()
        c.beginPath();c.arc(pt.x,pt.y,r,0,Math.PI*2)
        if(minimum){c.moveTo(pt.x+minimum,pt.y);c.arc(pt.x,pt.y,minimum,0,Math.PI*2)}
        c.clip('evenodd')
        for(const path of this.roads){
          c.lineWidth=g.phase==='wave'?7:10;c.strokeStyle='#202643';c.stroke(path)
          c.lineWidth=g.phase==='wave'?4:6;c.strokeStyle=color[k];c.stroke(path)
        }
        c.restore()
      }
      c.save();c.setLineDash([5,4]);c.lineDashOffset=-t*12
      ring(c,pt.x,pt.y,r,'#12243daa',4)
      ring(c,pt.x,pt.y,r,color[k]);c.restore()
      if(minimum){
        disk(c,pt.x,pt.y,minimum,'#aa263642')
        c.save();c.setLineDash([3,5]);ring(c,pt.x,pt.y,minimum,'#ffa1a1',2.2);c.restore()
        label(c,pt.x,pt.y+minimum-10,'공격 불가','#ffd1cc',10)
      }
      if(fog&&k==='star'&&!sheltered(g,selected)){
        // The gold circle is always the current firing range.
        const other=r+(fog.active?FOG_PENALTY:-FOG_PENALTY)
        ring(c,pt.x,pt.y,other,'#29416eaa',3)
        ring(c,pt.x,pt.y,other,'#b9eeff',1.5)
      }
    }
    if(roar){
      const {x,y}=roar.origin
      c.save()
      disk(c,x,y,ROAR_RADIUS,'#ff374b39')
      ring(c,x,y,ROAR_RADIUS,'#45162c',5)
      c.setLineDash([10,6])
      ring(c,x,y,ROAR_RADIUS,'#ffae81',3)
      // Keep the boundary fixed as the inner ring closes on the cast point.
      ring(c,x,y,ROAR_RADIUS*roar.remaining,'#ffdfacaa',1.5)
      c.restore()
    }
    const source=prism??(ghost?.kind==='prism'?ghost:null)
    if(source) {
      const from=s.pads[source.pad],width=beamWidth(source.level)
      const roads=g.phase==='ready'?s.paths:undefined
      for(const star of g.towers){
        if(star.kind==='star'&&linksTo(g,source,star.pad))ray(c,from,s.pads[star.pad],width,!prism,t,roads)
      }
      if(ghost?.kind==='star'&&linksTo(g,source,selected))ray(c,from,pt,width,true,t,roads)
    }
    const showLinks=selection?.kind==='prism'||blueprint==='star'||(g.phase==='ready'&&!prism?.shots)
    for(const [i,point] of s.pads.entries()){
      const tower=g.towers.find(tw=>tw.pad===i),empty=!tower
      pedestal(c,point,selected===i,guide&&i===1,t,empty)
      if(fog&&tower?.kind!=='bell'&&!(ghost?.kind==='bell'&&selected===i)){
        const preview=ghost?.kind==='bell'&&bellCovers(g,ghost,i)
        if(sheltered(g,i)||preview){
          ring(c,point.x,point.y,21,'#143e42',5)
          ring(c,point.x,point.y,21,color.bell,3)
        }
      }
      if(source&&empty&&i!==source.pad&&showLinks&&linksTo(g,source,i)){
        ring(c,point.x,point.y,20,color.prism)
      }
    }
    for(const i of trial?.charged?.[waveIndex(g)]??[]) {
      const {x,y}=s.pads[i]
      ring(c,x,y,21+Math.sin(t*4),'#fff487',2.5)
      c.save();c.translate(x+15,y-16)
      c.strokeStyle='#44255c';c.lineWidth=4;c.stroke(bolt)
      c.fillStyle='#fff987';c.fill(bolt);c.restore()
    }
    const motion=t>0 // main passes a stopped clock for either reduced-motion setting.
    const {hits,healed,spells,notices}=combatEffects(g.effects,motion)
    drawKeep(c,castle.x,castle.y-6,68,t,skin)
    for (const tw of g.towers) {
      const {x,y}=s.pads[tw.pad]
      const active=motion&&spells.some(e=>e.from?.x===x&&e.from.y===y&&e.age<.15&&e.kind===tw.kind)
      const height=active?51:48
      drawTower(c,tw.kind,x,y-10,height,tw.level,t,skin)
      if(tw.focus==='sage'){
        disk(c,x+16,y-22,10,'#244c44')
        ring(c,x+16,y-22,10,'#d2ffad',1.5)
        label(c,x+16,y-18,'술','#efffdc',12)
      }
      if(fog?.active&&tw.kind==='star'&&!sheltered(g,tw.pad)){
        disk(c,x+16,y-22,10,'#192e57')
        ring(c,x+16,y-22,10,'#b9eeff',1.5)
        label(c,x+16,y-16,'↓','#d0f5ff',17)
      }
      for(let i=0;i<tw.level;i++){
        const dx=x+8*(i-(tw.level-1)/2)
        disk(c,dx,y+13,4,'#2e2440');disk(c,dx,y+13,2.5,'#ffe280')
      }
    }
    if(ghost) {
      c.globalAlpha=.68;drawTower(c,ghost.kind,pt.x,pt.y-10,47,1,t,skin);c.globalAlpha=1
    }
    // Keep the trails under the crowd and all tactical markers above them.
    for(const fx of spells)spell(c,fx,motion)
    for(const fx of notices)spell(c,fx,motion)
    const {sprites,markers}=crowdLayers(g.enemies,next)
    for (const m of sprites) {
      const {x,y}=m,size=enemySize(m)
      if(m.slow>0) {
        if(trial?.needsFrost)ring(c,x,y-3,size*.63,'#9affff')
        disk(c,x,y+6,size*.53,'#90ecffb0',7)
      }
      drawEnemy(c,m.kind,x,y-3,size,(frozen?0:t)+m.id)
      if(trial?.hunt&&m.kind==='sage'){
        ring(c,x,y-3,size*.63,'#e0ffa3',1.5)
      }
      if(frozen)ring(c,x,y-3,size*.62,'#fff9c4')
      if(m.barrier>0){
        disk(c,x,y-3,size*.59,'#33ceff44')
        ring(c,x,y-3,size*.59,'#affaff')
      }
    }
    for(const m of markers){
      const {x,y}=m,size=enemySize(m)
      if(m===next){
        ring(c,x,y-3,size*.7,'#182039',4)
        ring(c,x,y-3,size*.7,'#fff4b0',2)
      }
      if(m.slow>0){
        disk(c,x+12,y+5,8,'#163c63')
        label(c,x+12,y+9,'❄','#baf7ff',13)
      }
      if(m.barrier>0)ward(c,Math.min(351,x+size*.42),Math.max(9,y-size*.35))
      vitals(c,m,size,hits.get(m.id),healed.has(m.id))
    }
    if(trial?.hunt)for(const m of sprites)if(m.kind==='sage')
      label(c,m.x,m.y-27,Math.ceil(m.ability*10)/10+'s','#ecffcd',10)
    for(const fx of notices)notice(c,fx,motion)
    if(roar)for(const [i,{x,y}] of s.pads.entries()){
      if(!roar.pads[i])continue
      if(roar.towers.some(t=>t.pad===i)){
        disk(c,x+16,y-20,12,'#41152b')
        disk(c,x+16,y-20,10,'#dc344c')
        ring(c,x+16,y-20,10,'#ffe595',1.6)
        label(c,x+16,y-14,'!','#fff8df',17)
      }else{
        ring(c,x,y,18,'#57142c',5)
        ring(c,x,y,18,'#ff856d',3)
      }
    }
    if(trial?.escort)for(const e of g.enemies){
      if(e.kind==='guard'&&e.ability>0)guardClock(c,e.x,e.y,e.ability)
    }
    if(frozen){
      label(c,180,25,'시간등 · '+frozen.toFixed(1)+'초','#ffef9c',16)
      ring(c,180,225,190-45*frozen,'#fff7cc7d',4)
    }
    for(let i=0;i<21;i++){
      const x=(i*2411)%360+Math.cos(t+i)*5,y=(i*11321+450-((t*6)%450))%450
      disk(c,x,y,1+.65*Math.sin(t*2+i),'#fff3a7b0')
    }
    // Above spells and crowds, leaving the level dots and right-side warnings clear.
    if(pt){
      const {x,y}=pt
      c.beginPath()
      for(const side of [-1,1]){
        c.moveTo(x+side*23,y-6)
        c.lineTo(x+side*23,y+7)
        c.lineTo(x+side*14,y+16)
      }
      c.strokeStyle='#11273e';c.lineWidth=7;c.stroke()
      c.strokeStyle='#acffec';c.lineWidth=3.5;c.stroke()
      const left=Math.max(13,x-20),top=Math.max(13,y-19)
      disk(c,left,top,13,'#11273e')
      disk(c,left,top,11,'#acffec')
      c.fillStyle='#11273e';c.font='900 16px system-ui,sans-serif';c.textAlign='center'
      c.fillText(String(selected+1),left,top+5.5)
    }
    if(guide&&selected===-1){
      const {x,y}=s.pads[1]
      label(c,x,y-28+Math.sin(t*4)*3,'여기부터 ▼','#fff3a6',14)
    }
    return next
  }
}
