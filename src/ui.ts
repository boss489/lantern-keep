import { placementReach } from './coverage'
import { laneColors, reviewLoss, scout, threats, towerCue } from './scouting'
import { drawEnemy, drawKeep, drawTower } from './art'
import { STAGES, TOWERS, ENEMIES, PERKS, atTowerLimit, bellCovers, sheltered, fogClock, beamWidth, linksTo, damage, interval, nextTarget, minimumRange, range, upgradeCost, refund, waveIndex } from './engine'
import { BLIND_RADIUS, FOG_PENALTY, trialOf, medalRank, medalNames, TRIALS } from './trials'
import { CREW, formation, WATCHES } from './expedition'
import { beacon, icon, medal, stars, type Icon } from './icons'
import { markers } from './landscape'
import { canUseBell, campaignGoal, missions, unlocked, type Profile } from './profile'
import { standardTowers } from './model'
import type { EnemyKind, Game, TowerKind, Skin, Tower, Mode } from './model'
import { ARENAS, arenaFor, nextLeg, stageFor } from './relay'
import { color } from './board'
import lantern from '../lantern.svg'

export const chapters=['반딧숲','유리 해안','그믐 산맥']
export const modeName={campaign:'캠페인',daily:'일일 도전',free:'자유 도전',relay:'보스 연전',trial:'마법탑 시련',expedition:'등대 원정'}
export const towerKeys=Object.keys(TOWERS) as TowerKind[]
export const stageNo=(i:number)=>Math.ceil(i/4)+'-'+((i-1)%4+1)
export const btn=(action:string,label:string,cls='',disabled=false,aria='')=>
  `<button data-do="${action}" class="${cls}" ${disabled?'disabled':''} ${aria?'aria-label="'+aria+'"':''}>${label}</button>`
export const close=(action='close')=>btn(action,icon('close'),'square',false,'닫기')
export const money=(id:'flame'|'gem'|'coin'|'heart'|'star',n:string|number)=>
  `<span class="money">${icon(id,18)}${n}</span>`
export const art=(id:TowerKind|EnemyKind|'keep',w=54,skin:Skin='default')=>
  `<canvas aria-hidden="true" data-art="${id}" data-skin="${skin}" width="${w*2}" height="${w*2}" style="width:${w}px"></canvas>`
export function illustrate(root:HTMLElement) {
  for (const el of root.querySelectorAll<HTMLCanvasElement>('canvas[data-art]')){
    const c=el.getContext('2d')!,id=el.dataset.art!,half=el.width/2
    if (id==='keep') drawKeep(c,half,half,half*1.82,.5,el.dataset.skin)
    else if(Object.hasOwn(TOWERS,id)) drawTower(c,id as TowerKind,half,half,half*1.82,2,.5,el.dataset.skin!)
    else drawEnemy(c,id as EnemyKind,half,half,half*1.71,.5)
  }
}
export function shortcuts(p:Profile,quick=true) {
  const prefix=quick?'quick:':''
  const leg=nextLeg(p.relay), voyage=p.voyage?.game
  const gold=TRIALS.filter(t=>p.trials?.[t.id]?.medal===3).length
  const relay=leg?(leg+1)+'전 계속':p.relay?.clears?'완주 '+p.relay.clears+'회':'3연전'
  const watch=voyage?(voyage.phase==='choice'?'선택 계속':(waveIndex(voyage)+1)+'/'+WATCHES.length+' 계속'):
    p.expedition?'최고 '+p.expedition.bestWave+'/'+WATCHES.length:'9웨이브'
  return `<div class="shortcuts" role="group" aria-label="무료 도전 바로가기">
    ${btn(prefix+'relay',art(ARENAS[leg].boss,32)+'<span>보스 연전<small>'+relay+'</small></span>',leg?'resume':'')}
    ${btn(prefix+'trials',medal(3,28)+'<span>탑 시련<small>금 '+gold+'/'+TRIALS.length+'</small></span>','',false,'마법탑 시련 · 금메달 '+gold+'/'+TRIALS.length)}
    ${btn(prefix+'expedition',beacon(30)+'<span>등대 원정<small>'+watch+'</small></span>',voyage?'resume':'')}
  </div>`
}

export function home(p:Profile,selection:number) {
  const stage=STAGES[selection-1],ch=stage.chapter,limit=unlocked(p)
  const locked=selection>limit
  const total=p.stars.filter(Boolean).length, goal=campaignGoal(p), best=p.stars[selection-1]
  const cleared=p.stars.slice(ch*4-4,ch*4).filter(Boolean).length
  const progress=locked?stageNo(selection-1)+' 승리 후 개방':
    best?(goal.kind==='perfect'&&best<3?'별 '+best+'/3 · 최대 +'+(3-best)*10+'코인':'최고 별 '+best+'/3'):
    selection===1?'승리 시 종루 개방':selection===4?'승리 시 시간등 개방':
    stage.paths.length+'개 경로'
  const ready=missions(p).some(m=>!m.claimed&&m.progress>=m.goal)
  const nav:[string,string,Icon][]=[['train','성장','train'],['book','도감','book'],['missions','업적','trophy'],['shop','상점','shop'],['challenge','전체 도전','compass']]
  return `<main class="home">
    <header class="wallet">
      <div class="brand"><img src="${lantern}" width="34" alt=""><span>LANTERN<em>KEEP</em></span></div>
      ${money('coin',p.coins)}${money('gem',p.gems)}
      ${btn('offline',icon('download',18)+'<span id="offline-label">설치</span>','pack-link',false,'설치 및 오프라인 플레이')}
      ${btn('settings',icon('gear',24),'square',false,'설정')}
    </header>
    <section class="map">
      <canvas id="world" aria-hidden="true"></canvas>
      <div class="chapter">
        ${btn('chapter:-1',icon('back'),'round',ch===1,'이전 장')}
        <div><small>${ch}장 · ${cleared}/4 완료</small><h1>${chapters[ch-1]}</h1></div>
        ${btn('chapter:1',icon('next'),'round',ch===3,'다음 장')}
      </div>
      ${goal.kind==='advance'?(selection!==limit?btn('frontier',icon('wave',16)+' '+stageNo(limit)+'로 이동','frontier'):
        '<div class="frontier"><small>캠페인 '+total+'/12</small>'+money('star',goal.stars+'/36')+'</div>'):
        goal.kind==='perfect'&&selection!==goal.stage?
        btn('frontier','<span>별 3개 목표<small>'+stageNo(goal.stage)+' · '+goal.perfect+'/12</small></span>','frontier mastery-frontier',false,'별 3개 목표 '+stageNo(goal.stage)+'로 이동'):
        '<div class="frontier mastery-frontier"><small>완벽 방어 '+goal.perfect+'/12</small>'+money('star',goal.stars+'/36')+'</div>'}
      ${markers.map(([x,y],i)=>{
        const id=4*(ch-1)+i+1, locked=id>limit
        return `<div class="stop ${id===selection?'current':''} ${locked?'locked':''}" style="left:${100*x/390}%;top:${100*y/600}%">
          ${btn('stage:'+id,locked?icon('lock'):stageNo(id),'marker',false,stageNo(id)+' '+STAGES[id-1].name+(locked?' 잠김':' 별 '+p.stars[id-1]+'개')+(id===selection?' 선택됨':''))}
          <div class="stopname">${STAGES[id-1].name}${locked?'':`<div class="stars">${stars(p.stars[id-1])}</div>`}</div>
        </div>`
      }).join('')}
      ${Array.from({length:18},(_,i)=>`<i class="firefly" style="top:${15+i*23%84}%;left:${i*71%99}%;animation-delay:-${i*.38}s"></i>`).join('')}
    </section>
    <footer class="homefoot">
      <div class="depart">
        <div><small>${stage.waves.length}웨이브 · ${progress}</small>
          <h2>${stageNo(selection)} ${stage.name}</h2></div>
        ${locked?btn('practice:'+selection,'자유 도전 '+icon('play',15),'secondary'):
          btn('play',(selection===1&&!p.tutorial?'첫 방어':best?(goal.kind==='perfect'&&best<3?'별 3개 도전':'다시 방어'):'방어 시작')+icon('play',17),'primary')}
      </div>
      ${shortcuts(p)}
      <nav>${nav.map(([id,name,ic])=>btn(id,icon(ic,28)+name,(id==='missions'&&ready)||(id==='challenge'&&(nextLeg(p.relay)||p.voyage))?'ready':'')).join('')}</nav>
    </footer>
  </main>`
}

export const battleLabel=(g:Game)=>g.beacon?'등대 원정':modeName[g.mode]+' · '+(g.mode==='relay'?g.stage/4+'/3':stageNo(g.stage))

export const towerList=(g:Game)=>g.beacon?CREW:trialOf(g)?.towers??standardTowers
export function beaconControl(g:Game) {
  const b=g.beacon!,side=b.lower?'아래':'위'
  return `<span>${side} +50%</span>${beacon(42,b.lower)}<b>등대</b><small id="turn">방향 전환</small>`
}

export function battle(g:Game,p:Profile) {
  const stage=stageFor(g),trial=trialOf(g)
  return `<main class="battle">
    <header class="battlehead">
      <div class="row controls">
        ${btn('pause',icon('pause'),'square',false,'일시정지')}
        <div class="stagename"><small>${battleLabel(g)}${g.beacon?' · <span id="watch-time"></span>':''}</small><h2 id="stage-name">${stage.name}</h2><b id="roar"></b></div>
        ${btn('intel',icon('info',22),'square',false,'전투 정보')}
        ${btn('speed','1×','speed',false,'배속')}
      </div>
      <div class="status">
        ${money('heart','<b id="life"></b>')}${money('flame','<b id="gold"></b>')}
        <span class="wave">${icon('wave',17)} <b id="wave"></b></span>
      </div>
      <div class="progress"><i id="bar"></i></div>
    </header>
    <section class="field">
      <div class="board">
        <canvas id="board" aria-label="방어 경로"></canvas>
        ${stage.pads.map(({x,y},i)=>`<button class="pad" data-do="pad:${i}" aria-label="${i+1}번 자리" style="left:clamp(22px,${x/3.6}%,100% - 22px);top:clamp(22px,${y/4.5}%,100% - 22px)"></button>`).join('')}
      </div>
    </section>
    <aside id="tactic"></aside>
    <section class="deck">
      <div id="details"></div>
      <div class="towers">
        ${towerList(g).map(k=>{
          const info=TOWERS[k],locked=k==='bell'&&!canUseBell(p,g)
          return btn('tower:'+k,`<span style="color:${color[k]}">${info.role}</span>${art(k,46,p.skin)}<b>${info.name}</b>
            ${locked?icon('lock',16):money('flame',info.cost)}`,locked?'unavailable':'',false,info.name+' '+info.role)
        }).join('')}
        ${g.beacon?btn('beam',beaconControl(g),'beam'):''}
        ${trial?btn('intel','<span id="trial-meter"></span>','trial-card'):''}
      </div>
      <div id="command"></div>
    </section>
  </main>`
}

export function weather(fog:NonNullable<ReturnType<typeof fogClock>>) {
  return (fog.active?'안개':'맑음')+' · '+fog.seconds.toFixed(1)+'초 뒤 '+(fog.active?'맑음':'안개')
}

export function trialMeter(g:Game,pad:number,kind:TowerKind|null,selling:boolean) {
  const trial=trialOf(g)!,rank=medalRank(g)
  const tower=g.towers.find(t=>t.pad===pad)
  const price=tower&&!trial.noUpgrade&&tower.level<3?upgradeCost(tower):
    kind&&!atTowerLimit(g,kind)?TOWERS[kind].cost:0
  const projected=g.spent!+price
  const warn=!selling&&rank===3&&projected>trial.par&&price<=g.gold
  const label=warn?(tower?'강화':'건설')+' 시 은메달':'승리 시 '+medalNames[rank]
  return `${trial.fog?'<strong id="fog-clock"></strong>':'<strong>'+trial.rule+'</strong>'}
    <span>${medal(warn?2:rank)}${label}</span>
    <i><i style="width:${Math.min(100,100*g.spent!/trial.par)}%"></i></i>
    <small class="${warn?'warning':''}">${warn?'지출 예상 '+projected:'쓴 불씨 '+g.spent} / ${trial.par}</small>`
}

export function stats(g:Game,tw:Tower){
  const minimum=minimumRange(g,tw)
  if(minimum)return `공격 ${damage(g,tw)} · 사거리 ${minimum}~${range(g,tw)}`
  if(tw.kind==='prism')return `공격 ${damage(g,tw)} · 폭 ${beamWidth(tw.level)} · 연결 거리 ${range(g,tw)}`
  return `공격 ${damage(g,tw)} · ${interval(g,tw).toFixed(2)}초 · 사거리 ${range(g,tw)}`
}
function beamHint(g:Game,prism:Tower) {
  const n=g.towers.filter(t=>t.kind==='star'&&linksTo(g,prism,t.pad)).length
  return n?`<b>광선 ${n}줄 · ${waveIndex(g)===2?'등딱지는 별빛으로 잡으세요.':prism.level===3?'최대 폭 44칸':'강화하면 광선이 넓어져요.'}</b>`:
    '<b>광선이 없어요. 가까운 자리에 별빛탑을 세우세요.</b>'
}
function waveButton(report:ReturnType<typeof scout>) {
  const {wave,lanes,lead,shield}=report
  const guard=shield>0||lead==='tide',title=guard?'방패':threats[lead].trait
  const text=lanes.length+'개 경로 · '+wave.length+'마리'
  const aria='전투 정보 · '+text+' · '+[...new Set(wave)].map(k=>ENEMIES[k].name).join(', ')+(guard?' · 방패':'')
  return btn('intel',art(lead,34)+`<span>${guard?icon('shield',15):''}${title}<small>${text}</small></span>`+icon('next',14),'preview',false,aria)
}

function comparison(g:Game,t:Tower) {
  if(t.level===3||trialOf(g)?.noUpgrade)return stats(g,t)
  const next={...t,level:t.level+1}
  const minimum=minimumRange(g,t)
  if(minimum)return `공격 ${damage(g,t)}<em>→${damage(g,next)}</em> · 사거리 ${minimum}~${range(g,t)}<em>→${range(g,next)}</em>`
  if(t.kind==='prism')return `공격 ${damage(g,t)}<em>→${damage(g,next)}</em> · 폭 ${beamWidth(t.level)}<em>→${beamWidth(next.level)}</em><span class="cadence"> · 거리 ${range(g,t)}<em>→${range(g,next)}</em></span>`
  return `공격 ${damage(g,t)}<em>→${damage(g,next)}</em><span class="cadence"> · ${interval(g,t).toFixed(2)}초</span> · 사거리 ${range(g,t)}<em>→${range(g,next)}</em>`
}

function reachLine(g: Game, t: Tower, proposed: boolean) {
  if(g.phase!=='ready'||(trialOf(g)?.towers.includes('prism')))return ''
  const lanes=placementReach(g,t)
  if(!lanes)return ''
  const percent=(n:number,total:number)=>Math.round(100*n/total)
  const totals=lanes.reduce((sum,lane)=>({length:sum.length+lane.length,additional:sum.additional+lane.additional}),{length:0,additional:0})
  const parts=lanes.map((lane,i)=>'<span style="color:'+laneColors[i]+'">'+(lanes.length===1?'':(i+1)+'길 ')+percent(lane.direct,lane.length)+'%</span>').join(' · ')
  const extra=proposed?' · <em>신규 +'+percent(totals.additional,totals.length)+'%p</em>':''
  return '<small class="range-info" title="직접 사거리 비율 · 실제 공격 가능 여부와는 다름">직접 사거리 '+parts+extra+'</small>'
}

function targetLine(g: Game, t: Tower) {
  if(g.phase!=='wave'||['prism','bell'].includes(t.kind))return ''
  const target=nextTarget(g,t)
  return '<small class="range-info">다음 표적 · '+(target?ENEMIES[target.kind].name:'사거리 내 없음')+'</small>'
}

export function command(g:Game,pad:number,kind:TowerKind|null,guide:boolean,selling:boolean){
  const tower=g.towers.find(t=>t.pad===pad)
  const info=kind&&TOWERS[kind]
  const arena=g.mode==='relay'?arenaFor(g.stage):undefined
  const trial=trialOf(g),prism=g.towers.find(t=>t.kind==='prism')
  const full=atTowerLimit(g,kind)
  const ready=g.phase==='ready'
  const report=scout(g)
  const preview=waveButton(report)
  const start=ready?btn('wave',icon('play',15)+(g.wave?'다음 웨이브':'웨이브 시작'),'primary'):
    g.light?btn('light',`<img src="${lantern}" width="24" alt="">${g.light.left?'시간 정지 중':g.light.used?'사용 완료':'시간등 · 2초'}`,'secondary skill',g.light.used||!g.enemies.length):
    btn('pause','작전 정지 '+icon('pause',15),'secondary')
  let detail='',buttons=preview+start
  if(tower){
    const spec=TOWERS[tower.kind],cost=upgradeCost(tower)
    detail=`<b style="color:${color[tower.kind]}">${spec.name} Lv.${tower.level}</b><span>${selling?stats(g,tower):comparison(g,tower)}</span>`+(!selling?(reachLine(g,tower,false)||targetLine(g,tower)):'')
    buttons=close('deselect')+(selling?
      btn('cancel-sell','취소','secondary')+btn('sell','판매 확정 '+money('flame','+'+refund(tower)),'danger'):
      btn('ask-sell','판매 '+money('flame',refund(tower)),'secondary')+
      (trial?.hunt&&tower.kind==='star'?btn('focus',tower.focus==='sage'?'술사 우선':'앞선 적','secondary focus-button',false,'표적 전환 · '+(tower.focus==='sage'?'술사 우선':'앞선 적')):'')+
      btn('upgrade',trial?.noUpgrade?'강화 금지':tower.level===3?'최고 등급':'강화 '+money('flame',cost),'primary',trial?.noUpgrade||tower.level===3||cost>g.gold))
  } else if(info&&kind) {
    const sample={kind,level:1,pad,cd:0,shots:0,spent:info.cost}
    let cue=towerCue(kind,report)
    if(trial?.fog&&pad>=0){
      if(kind==='bell'){
        const n=g.towers.filter(t=>t.kind==='star'&&bellCovers(g,sample,t.pad)).length
        cue=n?'별빛탑 '+n+'기 보호':'안개 차단'
      }else cue=sheltered(g,pad)?'종루 보호':'안개 시 −'+FOG_PENALTY
    }
    if(trial?.blind&&kind==='star')cue='별빛 · '+BLIND_RADIUS+'칸 안 공격 불가'
    if(pad>=0&&kind==='star'&&prism)cue=linksTo(g,prism,pad)?'광선 연결':'연결 불가'
    if(pad>=0&&kind==='prism'&&!full){
      const n=g.towers.filter(t=>linksTo(g,sample,t.pad)).length
      cue=n?'광선 '+n+'줄':'별빛탑 필요'
    }
    detail=`<b style="color:${color[kind]}">${cue}</b><span>${pad===-1?'탑을 + 자리로 끌어 보세요':stats(g,sample)}</span>`+(pad>=0&&!full?reachLine(g,sample,true):'')
    buttons=close('deselect')+btn('intel',icon('book')+' 탑 정보','secondary')+btn('build',full?'탑 수 제한':pad<0?'자리 선택':info.cost>g.gold?'불씨 부족':'건설 '+money('flame',info.cost),'primary',full||pad<0||g.gold<info.cost)
  } else if (pad!==-1){
    detail='<b>탑을 고르면 사거리가 보여요.</b>'
    buttons=close('deselect')+btn('intel',icon('book')+' 탑 정보','secondary')+start
  } else {
    const boss=g.enemies.find(e=>ENEMIES[e.kind].boss)
    detail=guide?'<b>빛나는 + 자리를 누르고 별빛탑을 골라 보세요.</b>':
      ready&&g.stage===1&&g.towers.length===1&&g.wave===0?'<b>탑을 더 세우거나 웨이브를 시작하세요.</b>':
      g.beacon&&!boss?`<b class="counter">${formation(g,waveIndex(g)).tip}</b>`:
      trial?.towers.includes('prism')?prism?beamHint(g,prism):'<b>광선탑과 별빛탑 사이에 길을 두세요.</b>':
      trial?.fog?`<b>안개가 끼면 초록 테두리 밖의 별빛탑 사거리 −${FOG_PENALTY}</b>`:
      trial?.blind?'<b>별빛은 노란 띠에서만 공격 · 붉은 원 안은 꽃불로 방어</b>':
      trial?.hunt?'<b>별빛탑으로 술사를 먼저 잡고 꽃불로 무리를 막으세요.</b>':
      trial?.escort?ready?`<b>파수꾼 · ${report.lanes.flatMap((lane,i)=>lane.includes('guard')?[i+1]:[]).join('·')}번 길 입구를 서리로 지키세요.</b>`:
        `<b>${threats.guard.hint}</b>`:
      trial?.charged?`<b>번개 표식 · ${['윗길','교차로','아랫길'][waveIndex(g)]}의 탑이 더 강해요.</b>`:
      trial?.needsFrost?'<b>서리로 늦춘 적만 별빛탑이 노려요.</b>':
      trial?.noUpgrade?'<b>새싹이가 갈라질 때 꽃불로 잡으세요.</b>':
      trial?.limit?`<b>별빛탑 ${g.towers.length}/${trial.limit}기 · ${full?'탑을 눌러 강화하세요.':'두 길이 만나는 곳을 노리세요.'}</b>`:
      ready&&report.shield?`<b>부하 방패 · 체력의 ${report.shield*100}% · 번개 피해 3배</b>`:
      ready&&arena&&!g.wave?`<b>${arena.rule} · ${g.perks.length?PERKS[g.perks[0]].name:'선발대'} · ${ENEMIES[arena.boss].name}</b>`:
      ready?`<span>${g.towers.length?threats[report.lead].hint:'+ 자리를 눌러 마법탑을 세우세요.'}</span>`:
      boss?`<b id="boss">${ENEMIES[boss.kind].name}</b>${arena||g.beacon||boss.kind==='eclipse'?'<span id="countdown"></span>':''}`:
      g.light&&!g.light.used?'<b>시간등을 누르면 적이 2초간 멈춰요.</b>':
      `<span>전투 중에도 탑을 짓고 강화할 수 있어요.</span>`
  }
  if(pad>=0)detail=`<span class="pad-number">${pad+1}번</span>`+detail
  return {detail,buttons}
}

export function perkButton(k:string,action:'perk'|'relay-start') {
  const glyphs:Record<string,Icon>={power:'star',reach:'compass',gold:'flame',mend:'heart',haste:'wave'}
  const effect=action==='perk'?PERKS[k].description:PERKS[k].description.replace('모든 탑의 ','')
  return btn(action+':'+k,`${icon(glyphs[k],32)}<div><strong>${PERKS[k].name}</strong><p>${effect}</p></div>${icon('next')}`,'perk')
}
export function perks(g:Game) {
  return `<div class="center"><small>웨이브 ${g.wave} 방어 성공 · 불씨 +35</small><h2>축복을 하나 고르세요</h2><p>이번 전투가 끝날 때까지 유지됩니다.</p></div>
    ${g.choices.map(k=>perkButton(k,'perk')).join('')}
    <div class="row center">${money('heart',g.life+'/'+g.maxLife)}${money('flame',g.gold)}</div>`
}

// Keep route numbers, colors and orientation identical to the scouting sheet.
export function laneMap(g: Game, i: number) {
  const paths = STAGES[g.stage-1].paths, from = paths[i][0], color = laneColors[i]
  const lines=paths.map(points=>points.map((p,i)=>(i?'L':'M')+Math.round(p.x)+' '+Math.round(p.y)).join(''))
  const castle=paths[0].at(-1)!
  return `<svg viewBox="-20 -20 400 490" width="46" height="56" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="${lines.join('')}" stroke="#415371" stroke-width="24"/>
        <path d="${lines[i]}" stroke="${color}" stroke-width="24"/>
        <circle cx="${from.x}" cy="${from.y}" r="19" fill="#fff8c8"/>
        <path d="M-30 24V-9L0 -34 30 -9V24Z" transform="translate(${castle.x} ${castle.y})" fill="#ffc561" stroke="#ffeec6" stroke-width="9"/>
      </svg>`
}

export function lossCard(g: Game, fallback: string) {
  const review = reviewLoss(g)
  if (!review) return { foe: undefined, html: `<p class="tip">${fallback}</p>` }
  const { damage, path, partial, foes, count, tower, hint, placed, inRange } = review
  const lanes = damage.map((n,i) =>
    `<span style="color:${laneColors[i]}">${i+1}번 길 ${n?'−'+n:0}</span>`).join('')
  const names = foes.map(r => ENEMIES[r.kind].name+' ×'+r.count).join(' · ')
  const status = placed ? `이 길에 닿는 ${TOWERS[tower].name} ${inRange}/${placed}기` : TOWERS[tower].name+' 미배치'
  const html = `<section class="review routes">
    <small>웨이브 ${g.wave} · ${partial?'이어하기 후 ':''}잃은 생명</small>
    <div class="loss-lanes">${lanes}</div>
    <div class="route" style="--lane:${laneColors[path]}">
      ${laneMap(g,path)}
      <div><strong>${path+1}번 길 · ${count}마리 통과</strong><small>${names}</small></div>
    </div>
    <div class="advice">${art(tower,38)}<div><small>종료 시점 · ${status}</small>${hint}</div></div>
  </section>`
  return { foe: foes[0].kind, html }
}

export function result(g:Game,prize:{coins:number;gems:number;stars:number;first:boolean},p:Profile,previousBest:number){
  const won=g.phase==='won',story=g.mode==='campaign'
  const loss=won?null:lossCard(g,STAGES[g.stage-1].tip)
  const goal=campaignGoal(p), best=story?p.stars[g.stage-1]:0
  const improve=story&&won&&previousBest>0&&best>previousBest
  const replay=story&&won&&goal.kind==='perfect'&&best<3
  const next=story&&won&&goal.kind!=='complete'&&!replay&&goal.stage!==g.stage
  const available=story&&won&&missions(p).some(m=>m.mastery===Math.ceil(g.stage/4)&&!m.claimed&&m.progress>=m.goal)
  const reward=story&&won&&goal.kind==='complete'&&missions(p).some(m=>!m.claimed&&m.progress>=m.goal)
  const title=won?(story&&g.stage===12&&prize.first?'왕국에 빛이 돌아왔어요':'방어 성공'):'등불이 꺼졌어요'
  return `<div class="center result">
    <small>${modeName[g.mode]} · ${stageNo(g.stage)} ${STAGES[g.stage-1].name}</small>
    ${art(won?'keep':loss?.foe??'puff',100)}
    <h1>${title}</h1>
    ${won?`<div class="stars">${stars(g.stars)}</div><div class="row center">${money('coin','+'+prize.coins)}${money('gem','+'+prize.gems)}</div>`:''}
    <p>웨이브 ${g.wave} · 처치 ${g.kills} · 남은 생명 ${g.life}</p>
    ${won&&story&&prize.first&&g.stage===1?'<strong>지원 탑 ‘종루’ 해금</strong>':''}
    ${won&&story&&prize.first&&g.stage%4===0&&g.stage<12?'<strong>'+chapters[g.stage/4]+' 개방</strong>':''}
    ${won&&story&&prize.first&&g.stage===4?'<p>왕국 기술 ‘시간등’을 얻었어요.<br>웨이브마다 한 번, 적을 2초 동안 멈춰요.</p>':''}
    ${story&&previousBest?'<small class="best-record">'+(improve?'최고 기록 '+previousBest+'→'+best+' · 추가 코인 +'+(best-previousBest)*10:'최고 별 '+best+'개 유지')+'</small>':''}
    ${story&&won&&goal.kind!=='advance'?'<p class="mastery-result">완벽 방어 '+goal.perfect+'/12 · 별 '+goal.stars+'/36'+(goal.kind==='complete'?' · 모두 달성':'')+'</p>':''}
    ${available&&!reward?'<small class="best-record">이 장 완벽 방어 보상 · 업적에서 받기</small>':''}
    ${loss?.html??''}
    ${next?btn('next',(goal.kind==='perfect'?'별 3개 목표 '+stageNo(goal.stage):'다음 스테이지')+' '+icon('next'),'primary wide'):''}
    ${reward?btn('campaign-awards',icon('trophy')+' 완벽 방어 보상 보기','primary wide'):''}
    <div class="row">${btn('home',icon('map')+' 지도','secondary')+btn('retry',icon('retry')+(replay?' 별 3개 재도전':' 재도전'),won&&!replay?'secondary':'primary')}</div>
  </div>`
}
export function dailyMap(day:string){
  return 1+Math.floor(Date.parse(day)/86400000)%12
}
export const seedFor=(mode:Mode,day:string,stage:number)=>mode==='daily'?Number(day.replaceAll('-','')):stage
