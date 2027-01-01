import { formation } from './expedition'
import { threats, firstEncounter, scout, laneColors } from './scouting'
import { expeditionIntel } from './expedition-ui'
import type { Profile } from './profile'
import { canUseBell, campaignGoal, missions, trainCost, PRODUCTS, today } from './profile'
import { ARENAS, GIFTS, arenaFor, nextLeg, stageFor, totalCs, totalStars } from './relay'
import { TRIALS, trialOf, medalNames, type TrialRecord } from './trials'
import { icon, medal, stars } from './icons'
import { btn, close, money, art, towerKeys, towerList, stageNo, dailyMap, battleLabel, perkButton, shortcuts, weather } from './ui'
import { TOWERS, ENEMIES, STAGES, PERKS, waveIndex, startingGold, arrivalPath, fogClock, roarForecast } from './engine'
import type { Game, EnemyKind, TowerKind, Training } from './model'

export const panel=(title:string,body:string,back='close')=>
  `<div class="row heading"><h2>${title}</h2>${close(back)}</div>${body}`
function towerInfo(k:TowerKind,p:Profile,g:Game) {
  const t=TOWERS[k]
  return `<article>${art(k,61,p.skin)}<div><strong>${t.name} · ${t.role}</strong>
    ${k==='bell'&&!canUseBell(p,g)?'<small>1-1에서 승리하면 열려요.</small>':''}
    <p>${t.description}</p>
    ${k==='prism'?'<p>강화할 때마다 광선 폭이 28→36→44칸으로 넓어져요. 별빛탑을 팔면 그 탑으로 향하던 광선이 사라져요.</p>':''}
    <small>공격 ${t.damage} · ${t.interval}초 · 사거리 ${t.range}</small></div></article>`
}
function monster(k:EnemyKind) {
  const e=ENEMIES[k]
  return `<article>${art(k,57)}<div><strong>${e.boss?'보스 · ':''}${e.name}</strong>
    <p>${e.description}</p></div></article>`
}

export function intro(skin:Profile['skin']) {
  return `<div class="center"><div class="row center">${art('puff',60)+art('keep',98,skin)+art('dash',60)}</div>
    <h2>왕국의 마지막 등불</h2>
    <p>화살표를 따라오는 그림자들로부터 성을 지켜 주세요.</p></div>
    <article>${art('star',52,skin)}<div><strong>① 자리 선택 → 탑 선택 → 건설</strong>
    <p>+ 자리에 별빛탑을 골라 보세요. 길에서 굵게 빛나는 구간을 자동으로 공격해요.</p></div></article>
    <article>${icon('flame',35)}<div><strong>② 웨이브 시작</strong><p>시작 전에 왼쪽 경로 버튼으로 적을 살펴보세요. 세운 탑을 누르면 강화할 수 있어요.</p></div></article>
    <article>${icon('star',35)}<div><strong>③ 축복 선택</strong><p>웨이브 사이에 무료로 하나씩 골라요. 생명을 모두 지키면 별 3개를 받아요.</p></div></article>
    ${btn('guide-ok','등불 지키기 '+icon('play',16),'primary wide')}`
}
// Separate silhouettes keep crossings and shared entrances legible at a glance.
function routeChart(g:Game) {
  const {lanes,wave,group,shield,boss,lead}=scout(g)
  const paths=STAGES[g.stage-1].paths,index=waveIndex(g)
  const lines=paths.map(points=>points.map((p,i)=>(i?'L':'M')+Math.round(p.x)+' '+Math.round(p.y)).join(''))
  const castle=paths[0].at(-1)!
  const rows=lanes.map((lane,i)=>{
    const from=paths[i][0],color=laneColors[i]
    const figures=[...new Set(lane)].map(k=>{
      const count=lane.filter(x=>x===k).length
      return `<span aria-label="${ENEMIES[k].name} ${count}마리">${art(k,28)}×${count}</span>`
    }).join('')
    const warning=boss&&lane.includes(boss)?ENEMIES[boss].name:
      lane.includes('guard')?'파수꾼 '+lane.filter(k=>k==='guard').length+'마리':
      g.mode==='relay'&&g.stage===12&&i!==2?'부하 속도 +25%':''
    return `<div class="route" style="--lane:${color}">
      <svg viewBox="-20 -20 400 490" width="46" height="56" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="${lines.join('')}" stroke="#415371" stroke-width="24"/>
        <path d="${lines[i]}" stroke="${color}" stroke-width="24"/>
        <circle cx="${from.x}" cy="${from.y}" r="19" fill="#fff8c8"/>
        <path d="M-30 24V-9L0 -34 30 -9V24Z" transform="translate(${castle.x} ${castle.y})" fill="#ffc561" stroke="#ffeec6" stroke-width="9"/>
      </svg>
      <div><strong>${i+1}번 길 · ${lane.length}마리</strong> ${warning}
        <div class="lineup">${figures}</div>
      </div></div>`
  }).join('')
  const tip=shield?`${g.mode==='relay'?'부하':'모든 적'} 방패 · 체력의 ${shield*100}% · 번개 피해 3배`:
    trialOf(g)?.tip??(g.beacon?formation(g,index).tip:threats[lead].hint)
  return `<section class="routes">
    <strong>웨이브 ${index+1} · 총 ${wave.length}마리</strong>
    <small>${group>1?group+'마리씩 동시 출발':(arrivalPath(g,index+1,0)+1)+'번 길부터 출발'} · 소환·분열 제외</small>
    <div class="lanes">${rows}</div>
    <p class="advice">${shield||boss==='tide'||lead==='guard'?icon('shield'):icon('compass')}${tip}</p>
  </section>`
}
export function intel(g:Game,p:Profile,focus:TowerKind|null) {
  const s=stageFor(g),i=waveIndex(g)
  const trial=trialOf(g)
  const towers=towerList(g).filter(k=>k!==focus)
  const wave=s.waves[i],arena=g.mode==='relay'?arenaFor(g.stage):undefined
  return panel('전투 정보',`
    ${focus?'<small>선택한 탑 · 기본 1단계</small>'+towerInfo(focus,p,g):''}
    ${routeChart(g)}
    ${trial?.fog?'<p>별빛탑을 누르면 노란 점선으로 현재 사거리가 보여요. 하늘색 원은 날씨가 바뀐 뒤의 사거리예요. 아래 화살표가 뜨면 안개로 사거리가 줄어든 상태예요.</p>':''}
    ${g.beacon?expeditionIntel(g):trial?'':`<p class="tip">${arena?arena.rule+' · ':''}${s.tip}</p>`}
    ${trial?`<strong>${trial.rule} · 쓴 불씨 ${g.spent} / ${trial.par}</strong>
      ${medalGuide(trial.par)}<p>적 ${trial.group}마리씩 ${trial.gap}초 간격 · 체력 ${trial.health}배</p>`:''}
    ${arena&&i===0?'<h3>두 번째 웨이브에 등장</h3>'+monster(arena.boss):''}
    <h3>이번 웨이브의 그림자</h3>
    ${[...new Set(wave)].map(monster).join('')}
    ${trial||g.beacon?'':`<h3>왕국 기술 · 시간등</h3>
    <p>${g.light?'전투 중에 탑 선택을 해제한 뒤 시간등을 누르세요. 웨이브마다 한 번, 그림자의 이동과 기술, 등장을 2초간 멈춰요. 탑은 계속 공격해요.':'캠페인 1-4에서 사슴왕을 물리치면 사용할 수 있어요.'}</p>`}
    <h3>받은 축복</h3><p>${g.perks.map(k=>PERKS[k].name).join(' · ')||(g.beacon?'보스전 전에 축복을 골라요.':'첫 웨이브를 막으면 축복을 고를 수 있어요.')}</p>
    ${towers.length?'<h3>마법탑 기본 능력</h3>'+towers.map(k=>towerInfo(k,p,g)).join(''):''}
    ${trial||g.beacon?'':`<h3>별을 받는 조건</h3><p>생명이 가득 차면 3개, 절반 이상이면 2개, 남은 생명이 절반보다 적으면 1개를 받아요. 보스가 성에 닿으면 바로 패배해요.</p>`}`)
}
const foes=Object.keys(ENEMIES) as EnemyKind[]

function towerPage(p:Profile,k:TowerKind) {
  const t=TOWERS[k],trial=TRIALS.find(it=>it.towers[0]===k)
  const enemy:Record<TowerKind,EnemyKind>={star:'shell',frost:'wisp',volt:'tide',bloom:'puff',bell:'eclipse',prism:'shell'}
  const record=trial&&p.trials?.[trial.id]
  const target=enemy[k]
  const note=k==='prism'?'광선 피해 30% 감소 · 별빛에 약해요.':k==='bell'?'포효에 함께 멈추지 않게 거리를 두세요.':threats[target].hint
  const state=k==='bell'&&!p.stars[0]?'1-1 승리 전에는 종루 시련에서만 사용 가능':p.built.includes(k)?'건설 기록 있음':'아직 짓지 않은 탑'
  return `<div class="folio">
    <div class="portrait">${art(k,68,p.skin)}<div><small>${state}</small>
      <h2>${t.name} · ${t.role}</h2>${money('flame',t.cost)} 건설</div></div>
    <div class="measures"><span>기본 공격 <b>${t.damage}</b></span><span>간격 <b>${t.interval}초</b></span><span>사거리 <b>${t.range}</b></span></div>
    <p>${t.description}</p>
    ${btn('enemies:'+target,art(target,40)+'<span><strong>'+ENEMIES[target].name+'</strong>'+note+'</span>'+icon('next',16),'matchup')}
    ${trial?btn('trials:'+trial.id,medal(record?.medal??0,20)+' '+trial.name+' · '+(record?medalNames[record.medal]:'시련 보기'),'secondary wide'):''}
  </div>`
}

function foePage(p:Profile,k:EnemyKind) {
  const e=ENEMIES[k],{trait,tower}=threats[k],{stage,wave,trial}=firstEncounter(k)
  const tactic:Record<EnemyKind,string>={
    puff:'꽃불 피해가 20% 늘어요.',dash:'후반 길목까지 서리가 닿게 해 보세요.',
    shell:'갑옷을 무시하고 한 마리에 집중해요.',moth:'연쇄 공격으로 무리를 노려 보세요.',
    bud:'갈라진 뒤에도 폭발 범위에 남도록 해 보세요.',sage:'치유할 틈을 주지 않게 화력을 모아 보세요.',
    wisp:'둔화가 풀리면 다시 질주할 수 있어요.',crown:'소환된 몽실이도 폭발에 휘말려요.',
    guard:'숫자가 뜨면 서리로 차단하세요. 번개는 방패에 3배로 강해요.',
    tide:'방패가 깨지면 피해가 원래대로 돌아와요.',eclipse:'사거리를 늘리면 포효 범위 밖에서도 공격해요.'
  }
  return `<div class="folio">
    <div class="portrait">${art(k,68)}<div><small>${p.seen.includes(k)?'만난 그림자':'미발견'} · ${e.boss?'보스 · ':''}${trait}</small>
      <h2>${e.name}</h2><small>첫 등장 · ${trial??stageNo(stage)} 웨이브 ${wave}</small></div></div>
    <div class="measures"><span>기본 체력 <b>${e.hp}</b></span><span>기본 속도 <b>${e.speed}칸/초</b></span></div>
    <p>${e.description}</p>
    ${btn('book:'+tower,art(tower,40,p.skin)+'<span><strong>'+TOWERS[tower].name+'</strong>'+tactic[k]+'</span>'+icon('next',16),'matchup')}
    ${trial?btn('trials:'+stage,icon('shield',16)+' '+trial+' · 무료 시련','secondary wide'):
      btn('practice:'+stage,icon('play',14)+' 자유 도전 · '+stageNo(stage)+' 처음부터','secondary wide')}
  </div>`
}

export function book(p:Profile,enemy:boolean,selection:string) {
  const foe=foes.find(k=>k===selection)??foes.find(k=>!p.seen.includes(k))??foes[0]
  const tower=towerKeys.find(k=>k===selection)??towerKeys[0]
  const gallery=(enemy?foes:towerKeys).map(k=>{
    const name=Object.hasOwn(ENEMIES,k)?ENEMIES[k as EnemyKind].name:TOWERS[k as TowerKind].name
    const known=enemy?p.seen.includes(k as EnemyKind):p.built.includes(k as TowerKind)
    const chosen=k===(enemy?foe:tower)
    return btn((enemy?'enemies:':'book:')+k,art(k,40,p.skin)+(k==='crown'?'사슴왕':name)+(known?icon('check',14):''),
      chosen?'viewing':'',false,name+(known?' 기록 있음':' 미기록')+(chosen?' 선택됨':''))
  }).join('')
  return panel('왕국 도감',`<div class="library"><div>
    <div class="row tabs">
      ${btn('book','마법탑 '+p.built.length+'/'+towerKeys.length,enemy?'secondary':'primary')}
      ${btn('enemies','그림자 '+p.seen.length+'/'+foes.length,enemy?'primary':'secondary')}</div>
    <div class="gallery${enemy?'':' tower-gallery'}">${gallery}</div>
    <small class="ledger">${icon('check',15)} 전투를 마치면 ${enemy?'만난 그림자를':'세운 탑을'} 기록해요.</small>
    </div>${enemy?foePage(p,foe):towerPage(p,tower)}</div>`)
}
export function training(p:Profile) {
  const texts={power:['별빛 연마','모든 탑 공격력',5,'%'],life:['성벽 복원','성의 생명',1,''],gold:['불씨 비축','시작 불씨',10,'']} as const
  return panel('왕국 성장',`<div class="row center">${art('keep',92,p.skin)}<div>${money('coin',p.coins)}<p>다음 전투부터 계속 적용돼요.</p></div></div>
    ${(Object.keys(texts) as (keyof Training)[]).map(k=>{
      const lv=p.training[k], [name,desc,val,suffix]=texts[k], price=trainCost(lv)
      return `<article><div><strong>${name} · ${lv}/5</strong>
        <p>${desc} +${lv*val}${suffix}${lv===5?'':' → +'+(lv+1)*val+suffix}</p>
        <div class="progress"><i style="width:${lv*20}%"></i></div></div>
        ${btn('level:'+k,lv===5?'최고 단계':money('coin',price)+' 강화','primary',lv===5||p.coins<price)}</article>`
    }).join('')}
    <p>다시 도전해도 승리할 때마다 코인 20개를 받아요.</p>
    <h3>왕국 기술 · 시간등</h3><p>${p.stars[3]?'웨이브마다 한 번, 적의 시간만 2초 동안 멈출 수 있어요.':'캠페인 1-4 승리 후 사용할 수 있어요.'}</p>
    ${btn('missions',icon('trophy')+' 업적 보상 확인','secondary wide')}`)
}
export function awards(p:Profile) {
  const goal=campaignGoal(p)
  return panel('업적과 임무',`<div class="row center">${money('coin',p.coins)}${money('gem',p.gems)}</div>
    <p>승리 ${p.stats.wins}회 · 처치 ${p.stats.kills}마리 · 보스 ${p.stats.bosses}마리</p>
    ${goal.kind==='perfect'?btn('frontier',icon('star')+` 완벽 방어 ${goal.perfect}/12 · 다음 ${stageNo(goal.stage)}`,'secondary wide'):goal.kind==='complete'?'<p class="mastery-result center">완벽 방어 12/12 · 별 36개 달성!</p>':''}
    ${missions(p).map(m=>`<article><div><strong>${m.name}</strong>
      <div class="progress"><i style="width:${100*m.progress/m.goal}%"></i></div>
      <small>${m.progress}/${m.goal}　${money('coin',m.coins)} ${money('gem',m.gems)}</small></div>
      ${btn('claim:'+m.id,m.claimed?'완료':m.progress>=m.goal?'받기':'진행 중','primary',m.claimed||m.progress<m.goal)}</article>`).join('')}`)
}
export function shop(p:Profile){
  return panel('등불 공방',`<div class="row center">${money('coin',p.coins)}${money('gem',p.gems)}</div>
    <p>전투 능력은 그대로예요. 승리와 업적으로 모은 보석을 쓰거나 모의 결제를 체험해 보세요. 실제 결제는 없습니다.</p>
    ${[{skin:'default' as const,name:'호박빛 성채',sku:'',gems:0},...PRODUCTS].map(it=>{
      const has=p.skins.includes(it.skin),equipped=p.skin===it.skin
      return `<article>${art('keep',72,it.skin)}<div><strong>${it.name}</strong>
        <div class="row">${has?btn('equip:'+it.skin,equipped?'사용 중':'적용','secondary',equipped):
          btn('exchange:'+it.sku,money('gem',it.gems),'primary',p.gems<it.gems)+btn('billing:'+it.sku,'모의 결제','secondary')}</div></div></article>`
    }).join('')}
    ${btn('restore','모의 구매 내역 복원','secondary wide')}
    <h3>선택 보상 · 하루 한 번</h3>
    ${btn('ads',p.adDay>=today()?'오늘 보상 수령 완료':'모의 광고 체험 '+money('coin','+15'),'secondary wide',p.adDay>=today())}`)
}
export function payment(sku:string,gem:boolean){
  const it=PRODUCTS.find(i=>i.sku===sku)
  return panel(it?.name||'모의 광고',`<div class="center">
    ${it?art('keep',105,it.skin):icon('coin',56)}
    <p>${it?it.description:'완료하면 코인 15개를 받아요.'}</p>
    ${gem?`<p>보석 ${it!.gems}개로 교환할까요?</p>${btn('buy:'+sku,'교환하기','primary wide')}`:
      `<small>${sku||'하루 한 번'}</small><p>실제 결제나 광고 없이 결과를 선택해 볼 수 있어요.</p>
      ${btn('outcome:success',it?'성공 · 외형 받기':'완료 · 보상 받기','primary wide')}
      <div class="row">${btn('outcome:failure','실패','secondary')+btn('outcome:cancel','취소','secondary')}</div>`}
    </div>`,'shop')
}
export function challenges(p:Profile){
  const day=today(),id=dailyMap(day)
  const levels=STAGES.map(s=>{
    const boss=s.waves.at(-1)!.find(k=>ENEMIES[k].boss)
    return btn('free:'+s.id,`<span>${boss?art(boss,24):''}${stageNo(s.id)}</span><small>${s.name}</small>`,
      'secondary',false,`자유 도전 ${stageNo(s.id)} ${s.name}${boss?' · '+ENEMIES[boss].name:''}`)
  }).join('')
  return panel('전체 도전',`<div class="modes">
    ${shortcuts(p,false)}
    <article class="daily-entry">${art('wisp',40)}<div>
      <strong>일일 도전 · ${stageNo(id)} ${STAGES[id-1].name}</strong>
      <small>한국 시각 자정 갱신 · 적 속도 +15%</small></div>
      ${btn('daily',p.dailyDay>=day?'다시 도전 · 코인 20':'오늘의 도전 '+money('coin',60)+money('gem',5),'primary')}
    </article>
    <div class="practice"><h3>자유 도전 · 지도 12개</h3>
      <p>시작 불씨 +75 · 출현 간격 25% 단축</p>
      <div class="levels">${levels}</div>
    </div>
    <small class="center">도전에서 이겨도 캠페인의 별은 그대로예요.</small>
  </div>`)
}
export function offline(back:string) {
  return panel('오프라인 플레이',`
    <article><div role="status"><strong id="offline-status"></strong><p id="offline-note"></p></div></article>
    <p>지도 12개와 보스 연전, 마법탑 시련 ${TRIALS.length}개, 등대 원정, 음악과 효과음을 이 브라우저에 저장해요.</p>
    <div id="offline-actions"></div>
    <h3>홈 화면에서 열기</h3>
    <p>브라우저 메뉴에서 ‘앱 설치’나 ‘홈 화면에 추가’를 선택하세요. iPhone에서는 Safari의 공유 메뉴를 여세요.</p>
    <p>앱과 브라우저에 기록이 따로 저장될 수 있어요. 설치 전 설정에서 기록을 백업하고, 앱에서도 오프라인 저장 상태를 확인하세요.</p>`,back)
}
export function options(p:Profile,inGame:boolean) {
  const fields={sound:'전체 소리',music:'배경 음악',motion:'장식 애니메이션',vibration:'진동'}
  return panel('설정',`${(Object.keys(fields) as (keyof typeof fields)[]).map(k=>{
    const muted=k==='music'&&!p.settings.sound
    const on=!muted&&(p.settings[k]??true)
    const label=on?'켜짐':'꺼짐'
    return `<article><div><strong>${fields[k]}</strong></div>${btn('toggle:'+k,label,on?'primary':'secondary',muted,fields[k]+' '+label)}</article>`
  }).join('')}
    <p>진동은 지원하는 기기에서만 작동해요.</p>
    ${btn('guide','놀이 방법','secondary wide')}
    ${btn('offline',icon('download')+' 설치 및 오프라인 플레이','secondary wide')}
    <h3>기기 저장 · 버전 ${p.version}</h3>
    <p>이 브라우저에 자동으로 저장해요. 데이터를 지우기 전에 백업 파일을 받아 두세요.</p>
    <div class="row">${btn('export','백업 저장','secondary')+btn('import','파일 복원','secondary')}</div>
    <input id="file" type="file" accept=".json,application/json" hidden>`,inGame?'pause':'close')
}
export function pauseView(g:Game){
  const fog=fogClock(g)
  const roar=roarForecast(g)
  const targets=roar?.towers.map(t=>(t.pad+1)+'번 '+TOWERS[t.kind].name).join(' · ')
  const advice=g.light?.left?'시간등이 켜진 동안 포효도 늦춰져요.':
    g.light&&!g.light.used?'시간등을 켜면 포효를 2초 늦출 수 있어요.':
    '붉은 원 안의 탑은 1초간 멈춰요. 원 밖에 지으세요.'
  return `<div class="center"><small>${battleLabel(g)} ${stageFor(g).name}</small>
    <h2>일시정지</h2><p>웨이브 ${waveIndex(g)+1} · 처치 ${g.kills} · 생명 ${g.life}/${g.maxLife}</p>
    ${fog?`<p class="tip">${weather(fog)}<small>종루가 지키는 별빛탑은 사거리가 줄지 않아요.</small></p>`:''}
    ${roar?`<p class="tip">포효까지 ${roar.seconds.toFixed(1)}초 · ${targets?'탑 '+roar.towers.length+'기 위험':'범위 안에 탑 없음'}
      ${targets?'<br>'+targets:''}<small>${advice}</small></p>`:''}
    ${btn('close',icon('play',16)+' 계속하기','primary wide')}
    <div class="row">${btn('intel',icon('book')+' 전투 정보','secondary')+btn('settings',icon('gear')+' 설정','secondary')}</div>
    <div class="row">${btn('restart',icon('retry')+' 재도전','secondary')+
      (g.beacon?btn('dock',icon('map')+' 저장 후 지도','secondary'):btn('leave',icon('map')+' 지도','secondary'))}</div></div>`
}
export function confirmBox(title:string,desc:string,action:string,back:string) {
  return `<h2>${title}</h2><p>${desc}</p><div class="row">${btn(back,'취소','secondary')+btn(action,'확인','danger')}</div>`
}

const seconds=(cs:number)=>(cs/100).toFixed(2)+'초'
function records(r:Profile['relay']) {
  return r?.clears
    ? `<div class="row center records">${icon('trophy')} 완주 ${r.clears}회 · 최고 ${money('star',r.bestStars+'/9')} · 최단 ${seconds(r.bestCs)}</div>`
    : '<small class="center">이긴 세 전투의 별과 전투 시간을 합산해요.</small>'
}

export function relay(p:Profile,selected=nextLeg(p.relay),back='challenge') {
  const current=nextLeg(p.relay), arena=ARENAS[selected], boss=ENEMIES[arena.boss]
  const score=p.relay?.legs[selected]
  const route=ARENAS.map((a,i)=>{
    const leg=current?p.relay?.legs[i]:undefined
    const status=leg?'승리 · 별 '+leg.stars+'개':i===current?'도전 가능':'미리 보기'
    return btn('relay:'+i,`${art(a.boss,48)}<b>${ENEMIES[a.boss].name}</b>
      ${leg?`<span class="stars">${stars(leg.stars)}</span>`:`<small>${status}</small>`}`,
      i===selected?'viewing':'',false,`${i+1}전 ${ENEMIES[a.boss].name} ${status}${i===selected?' 선택됨':''}`)
  }).join('')
  return panel('보스 연전',`<div class="relay-route">${route}</div>
    <article class="arena ${arena.boss}"><div>
      <small>${selected+1}전 · ${arena.name} · 시작 ${money('flame',startingGold(arena.id,'relay',p.training))}</small>
      <h2>${arena.rule}</h2><p>${arena.tip}</p>
      <strong>${boss.name} · 웨이브 2</strong> <small class="first-cast">${arena.boss==='tide'?'등장 즉시':'등장 2초 뒤'} 첫 ${arena.skill}</small><p>${boss.description}</p>
      ${score?`<small>${current?'이번 연전':'지난 완주'} · 별 ${score.stars}개 · ${seconds(score.cs)}</small>`:''}
    </div></article>
    ${selected!==current?btn('relay',`${current+1}전 준비로 돌아가기`,'secondary wide'):
      current?`<div class="gifts"><strong>모든 탑에 줄 축복을 하나 고르세요.</strong>
        ${GIFTS.map(k=>perkButton(k,'relay-start')).join('')}</div>`:
      btn('relay-start',icon('play',16)+' 첫 전투 준비','primary wide')}
    <p class="center">${current?'축복은 이번 전투가 끝나면 사라져요.':'보스를 이길 때마다 저장해요. 패배해도 그 전투부터 다시 도전할 수 있어요.'}</p>
    ${records(p.relay)}
    ${current?btn('relay-reset','첫 전투부터 다시 시작','secondary wide'):''}`,back)
}

export function relayResult(g:Game,p:Profile,coins:number) {
  const arena=arenaFor(g.stage)!, won=g.phase==='won', r=p.relay
  const complete=won&&r?.legs.length===ARENAS.length
  return `<div class="center result">
    <small>${battleLabel(g)} · ${arena.name}</small>
    ${art(complete?'keep':arena.boss,88)}
    <h1>${complete?'보스 연전 완주':won?'방어 성공':'등불이 꺼졌어요'}</h1>
    ${won&&r?`<div class="stars">${stars(g.stars)}</div>
      ${money('coin','+'+coins)} · 생명 ${g.life}/${g.maxLife} · ${seconds(r.legs.at(-1)!.cs)}
      <p class="tip">${complete?'완주 기록':'누적 기록'} · ${money('star',totalStars(r)+'/9')} · ${seconds(totalCs(r))}</p>
      ${complete?records(r):'<p>다음 전투부터 이어갈 수 있어요.</p>'}
      ${btn('relay',complete?'새 연전 준비':'다음 상대 · '+ENEMIES[ARENAS[nextLeg(r)].boss].name+icon('next'),'primary wide')}`:
      `<p>웨이브 ${g.wave} · 처치 ${g.kills} · 연전 ${nextLeg(r)}승</p>
       <p class="tip">${arena.tip}</p><p>${ENEMIES[arena.boss].description}</p>
       ${btn('retry',icon('retry')+' 이번 전투 재도전','primary wide')}
       ${nextLeg(r)?btn('relay','축복 다시 고르기','secondary wide'):''}`}
    ${btn('home',icon('map')+' 지도','secondary wide')}
  </div>`
}

function medalGuide(par:number) {
  return `<div class="medal-guide">
    <span>${medal(1)}동 · 승리</span><span>${medal(2)}은 · 무피해</span>
    <span>${medal(3)}금 · 무피해로 불씨 ${par}개 이하 사용</span>
    <small>탑을 팔아도 쓴 불씨는 줄지 않아요.</small></div>`
}
function trialBest(record?:TrialRecord) {
  return record?`<small>최고 ${medalNames[record.medal]} · 최소 지출 ${record.bestSpent} · ${record.wins}승</small>`:''
}

export function trials(p:Profile,stage?:number,back='challenge') {
  const trial=TRIALS.find(t=>t.id===stage)??TRIALS.find(t=>p.trials?.[t.id]?.medal!==3)??TRIALS[0]
  const tabs=TRIALS.map(t=>{
    const rank=p.trials?.[t.id]?.medal??0
    const name=t.blind?'사각지대':t.hunt?'술사':t.escort?ENEMIES.guard.name:TOWERS[t.towers[0]].name
    return btn('trials:'+t.id,`${art(t.hunt?'sage':t.escort?'guard':t.towers[0],47,p.skin)}<b>${name}</b>
      <small>${rank?medal(rank,14)+medalNames[rank]:'도전'}</small>`,
      t===trial?'viewing':'',false,`${name} 시련 ${medalNames[rank]}${t===trial?' 선택됨':''}`)
  }).join('')
  return panel('마법탑 시련',`<div class="relay-route trial-tabs">${tabs}</div>
    <article class="trial-brief">${art(trial.waves[0][0],56)}<div>
      <h2>${trial.name}</h2>
      <strong>${trial.towers.map(k=>TOWERS[k].name).join(' + ')} · ${trial.rule}</strong>
      <p>${trial.tip}</p>
      <small>${STAGES[trial.id-1].name} · ${trial.waves.length}웨이브 · 시작 ${money('flame',trial.gold)}</small>
    </div></article>
    <div class="trial-goal">${medalGuide(trial.par)}
    <div class="center">${trialBest(p.trials?.[trial.id])}</div>
    ${btn('trial-start:'+trial.id,icon('play',16)+' 무료 도전','primary wide')}
    <p class="center">성장 효과와 시간등 없이 시작해요.<br>메달이 한 등급 오를 때마다 보석 1개를 받아요.</p></div>`,back)
}

export function trialResult(g:Game,p:Profile,prize:{coins:number;gems:number}) {
  const t=trialOf(g)!,won=g.phase==='won'
  return `<div class="center result">
    <small>${t.name} · 웨이브 ${g.wave}/${t.waves.length}</small>
    ${won?medal(g.stars,84):art('puff',84)}
    <h1>${won?medalNames[g.stars]+' 획득':'등불이 꺼졌어요'}</h1>
    ${won?`<div class="row center">${money('coin','+'+prize.coins)}
      ${prize.gems?'최고 등급 갱신 '+money('gem','+'+prize.gems):''}</div>`:''}
    <p>생명 ${g.life}/${g.maxLife} · 쓴 불씨 ${g.spent}/${t.par} · 처치 ${g.kills}</p>
    ${trialBest(p.trials?.[t.id])}
    ${!won?`<p class="tip">${t.tip}</p>`:g.stars<3?medalGuide(t.par):''}
    ${btn('retry',icon('retry')+' 무료 재도전','primary wide')}
    <div class="row">${btn('home',icon('map')+' 지도','secondary')+btn('trials:'+g.stage,'시련 선택','secondary')}</div>
  </div>`
}
