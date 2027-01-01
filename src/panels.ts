import { expeditionDoor, expeditionIntel } from './expedition-ui'
import type { Profile } from './profile'
import { missions, trainCost, PRODUCTS, today } from './profile'
import { ARENAS, GIFTS, arenaFor, nextLeg, stageFor, totalCs, totalStars } from './relay'
import { TRIALS, trialOf, medalNames, type TrialRecord } from './trials'
import { icon, medal, stars } from './icons'
import { btn, close, money, art, towerKeys, towerList, stageNo, dailyMap, battleLabel, perkButton } from './ui'
import { TOWERS, ENEMIES, STAGES, PERKS, waveIndex, startingGold } from './engine'
import type { Game, EnemyKind, TowerKind, Training } from './model'

export const panel=(title:string,body:string,back='close')=>
  `<div class="row heading"><h2>${title}</h2>${close(back)}</div>${body}`
function towerInfo(k:TowerKind,p:Profile) {
  const t=TOWERS[k]
  return `<article>${art(k,61,p.skin)}<div><strong>${t.name} · ${t.role}</strong>
    ${k==='bell'&&!p.stars[0]?'<small>1-1에서 승리하면 열려요.</small>':''}
    <p>${t.description}</p><small>공격 ${t.damage} · ${t.interval}초 · 사거리 ${t.range}</small></div></article>`
}
function monster(k:EnemyKind) {
  const e=ENEMIES[k]
  return `<article>${art(k,57)}<div><strong>${e.boss?'보스 · ':''}${e.name}</strong>
    <p>${e.description}</p></div></article>`
}

export function intro(skin:Profile['skin']) {
  return `<div class="center"><div class="row center">${art('puff',60)+art('keep',98,skin)+art('dash',60)}</div>
    <h2>왕국의 마지막 등불</h2>
    <p>해가 지자 그림자들이 성으로 몰려와요.<br>길목에 마법탑을 세워 등불을 지켜 주세요.</p></div>
    <article>${art('star',52,skin)}<div><strong>① 자리 선택 → 탑 선택 → 건설</strong>
    <p>+ 자리에 별빛탑을 세워 보세요. 점선 안에 들어오는 적을 알아서 공격해요.</p></div></article>
    <article>${icon('flame',35)}<div><strong>② 웨이브 시작</strong><p>적을 막아 모은 불씨로 탑을 더 짓거나 기존 탑을 눌러 강화하세요.</p></div></article>
    <article>${icon('star',35)}<div><strong>③ 축복 선택</strong><p>웨이브 사이에 무료로 하나씩 골라요. 생명을 모두 지키면 별 3개를 받아요.</p></div></article>
    ${btn('guide-ok','등불 지키기 '+icon('play',16),'primary wide')}`
}
export function intel(g:Game,p:Profile,focus:TowerKind|null) {
  const s=stageFor(g),i=waveIndex(g)
  const trial=trialOf(g)
  const towers=towerList(g).filter(k=>k!==focus)
  const wave=s.waves[i],arena=g.mode==='relay'?arenaFor(g.stage):undefined
  return panel('전투 정보',`${g.beacon?expeditionIntel(g):`<p class="tip">${arena?arena.rule+' · ':''}${s.tip}</p>`}
    ${trial?`<strong>${trial.rule} · 쓴 불씨 ${g.spent} / ${trial.par}</strong>
      ${medalGuide(trial.par)}<p>적 ${trial.group}마리씩 ${trial.gap}초 간격 · 체력 ${trial.health}배</p>`:''}
    ${arena&&i===0?'<h3>두 번째 웨이브에 등장</h3>'+monster(arena.boss):''}
    ${focus?towerInfo(focus,p):''}
    <h3>웨이브 ${i+1} · ${wave.length}마리</h3>
    <div class="lineup">${[...new Set(wave)].map(k=>`<span>${art(k,38)}×${wave.filter(x=>x===k).length}</span>`).join('')}</div>
    ${[...new Set(wave)].map(monster).join('')}
    ${trial||g.beacon?'':`<h3>왕국 기술 · 시간등</h3>
    <p>${g.light?'전투 중에 탑 선택을 해제한 뒤 시간등을 누르세요. 웨이브마다 한 번, 그림자의 이동과 기술, 등장을 2초간 멈춰요. 탑은 계속 공격해요.':'캠페인 1-4에서 사슴왕을 물리치면 사용할 수 있어요.'}</p>`}
    <h3>받은 축복</h3><p>${g.perks.map(k=>PERKS[k].name).join(' · ')||(g.beacon?'보스전 전에 축복을 골라요.':'첫 웨이브를 막으면 축복을 고를 수 있어요.')}</p>
    ${towers.length?'<h3>마법탑 기본 능력</h3>'+towers.map(k=>towerInfo(k,p)).join(''):''}
    ${trial||g.beacon?'':`<h3>별을 받는 조건</h3><p>생명이 가득 차면 3개, 절반 이상이면 2개, 남은 생명이 절반보다 적으면 1개를 받아요. 보스가 성에 닿으면 바로 패배해요.</p>`}`)
}
export function book(p:Profile,enemy:boolean) {
  return panel('왕국 도감',`<div class="row tabs">
    ${btn('book','마법탑 '+p.built.length+'/5',enemy?'secondary':'primary')}
    ${btn('enemies','그림자 '+p.seen.length+'/10',enemy?'primary':'secondary')}</div>
    <p>${enemy?'만난 그림자의 특징과 약점을 기록해요.':'직접 세워 본 탑의 수를 기록해요. 수치는 기본 1단계 기준이에요.'}</p>
    ${enemy?(Object.keys(ENEMIES) as EnemyKind[]).map(k=>p.seen.includes(k)?monster(k):
      `<article>${icon('lock',26)}<p>${stageNo(STAGES.find(s=>s.waves.flat().includes(k))!.id)}에서 처음 등장해요.</p></article>`).join(''):
      towerKeys.map(k=>towerInfo(k,p)).join('')}`)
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
  return panel('업적과 임무',`<div class="row center">${money('coin',p.coins)}${money('gem',p.gems)}</div>
    <p>승리 ${p.stats.wins}회 · 처치 ${p.stats.kills}마리 · 보스 ${p.stats.bosses}마리</p>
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
  const leg=nextLeg(p.relay)
  const gold=TRIALS.filter(t=>p.trials?.[t.id]?.medal===3).length
  return panel('특별 도전',`${btn('relay',`${art(ARENAS[leg].boss,60)}
    <span><strong>보스 연전 · ${leg?(leg+1)+'전 이어하기':'무료 도전'}</strong>
    <small>${leg?leg+'승 · 다음 상대는 '+ENEMIES[ARENAS[leg].boss].name:'보스 셋과 차례로 겨뤄 보세요.'}</small></span>${icon('next')}`,'relay-door')}
    ${btn('trials',`${medal(3,48)}<span><strong>마법탑 시련 · 금메달 ${gold}/${TRIALS.length}</strong>
      <small>탑마다 다른 규칙 · 무료 도전</small></span>${icon('next')}`,'relay-door trials-door')}
    ${expeditionDoor(p)}
    <article class="daily-entry">${art('wisp',44)}<div>
      <strong>일일 도전 · ${stageNo(id)} ${STAGES[id-1].name}</strong>
      <small>${day} · 한국 시각 자정에 변경</small>
      <p>적이 15% 더 빨라요.</p></div>
      ${btn('daily',p.dailyDay>=day?'다시 도전 · 코인 20':'오늘의 도전 '+money('coin',60)+money('gem',5),'primary')}
    </article>
    <h3>자유 도전 · 지도 12개</h3><p>어디서든 시작 불씨를 75개 더 받아요. 적은 25% 짧은 간격으로 나와요.</p>
    <div class="levels">${STAGES.map(s=>btn('free:'+s.id,stageNo(s.id)+'<small>'+s.name+'</small>','secondary')).join('')}</div>
    <p>도전에서 이기면 코인을 받아요. 캠페인 진행도와 최고 별 기록은 그대로예요.</p>`)
}
export function offline(back:string) {
  return panel('오프라인 플레이',`
    <article><div role="status"><strong id="offline-status"></strong><p id="offline-note"></p></div></article>
    <p>지도 12개와 보스 연전, 마법탑 시련 4개, 등대 원정, 음악과 효과음을 이 브라우저에 저장해요.</p>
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
  return `<div class="center"><small>${battleLabel(g)} ${stageFor(g).name}</small>
    <h2>일시정지</h2><p>웨이브 ${waveIndex(g)+1} · 처치 ${g.kills} · 생명 ${g.life}/${g.maxLife}</p>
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

export function relay(p:Profile,selected=nextLeg(p.relay)) {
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
    ${current?btn('relay-reset','첫 전투부터 다시 시작','secondary wide'):''}`,'challenge')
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

export function trials(p:Profile,stage?:number) {
  const trial=TRIALS.find(t=>t.id===stage)??TRIALS.find(t=>p.trials?.[t.id]?.medal!==3)??TRIALS[0]
  const tabs=TRIALS.map(t=>{
    const rank=p.trials?.[t.id]?.medal??0
    const name=TOWERS[t.towers[0]].name
    return btn('trials:'+t.id,`${art(t.towers[0],47,p.skin)}<b>${name}</b>
      <small>${rank?medal(rank,16)+medalNames[rank]:'도전 가능'}</small>`,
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
    <p class="center">성장 효과와 시간등 없이 시작해요.<br>메달이 한 등급 오를 때마다 보석 1개를 받아요.</p></div>`,'challenge')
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
