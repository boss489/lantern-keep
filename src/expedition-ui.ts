import { BONUS, GATES, START, STORMS, STORM_HEALTH, SUPPLY, WATCHES, cleared, formation, supplies } from './expedition'
import { ENEMIES, waveIndex } from './engine'
import { art, btn, close, money, perkButton } from './ui'
import { beacon, icon } from './icons'
import type { Profile } from './profile'
import type { Game } from './model'

const total = WATCHES.length
const beamTip = '금빛 테두리가 있는 탑은 공격력이 50% 올라요. 등대를 눌러 위아래를 바꾸세요. 전투 중에는 3초마다 바꿀 수 있어요.'
const stormTip = `폭풍 항로에서는 적 체력이 ${Math.round(100*(STORM_HEALTH-1))}% 늘어요. 막으면 불씨를 ${BONUS}개 더 받아요.`

function records(p: Profile) {
  const r = p.expedition
  return `<div class="logbook">${icon('trophy')} 최고 ${r?.bestWave ?? 0}/${total} · 완주 ${r?.clears ?? 0}회
    ${r?.clears ? `<small>최고 · 폭풍 ${r.bestStorms}/${STORMS} · 생명 ${r.bestLife}/9 · ${(r.bestCs/100).toFixed(2)}초</small>` : ''}</div>`
}

export function expeditionDoor(p: Profile) {
  const g = p.voyage?.game
  return btn('expedition', `${beacon(52)}<span><strong>등대 원정 · ${g ? '이어하기' : '무료 도전'}</strong>
    <small>${g ? '웨이브 '+(waveIndex(g)+1)+'/'+total+' · 생명 '+g.life+'/9' :
      p.expedition ? '최고 '+p.expedition.bestWave+'/'+total+' · 완주 '+p.expedition.clears+'회' : '9웨이브 · 폭풍 항로 선택'}</small></span>
    ${icon('next')}`, 'relay-door lighthouse')
}

export function expeditionBrief(p: Profile) {
  const g = p.voyage?.game
  const gates = GATES.map(n => {
    const boss = WATCHES[n-1].calm.wave.find(k => ENEMIES[k].boss)!
    const passed = (p.expedition?.bestWave ?? 0) >= n
    return `<div class="${passed ? 'passed' : ''}">${art(boss, 46)}${ENEMIES[boss].name}
      <small>${n}웨이브 ${passed ? icon('check',16) : money('gem',1)}</small></div>`
  }).join('')
  return `<div class="row heading"><h2>등대 원정</h2>${close('challenge')}</div>
    <div class="watch-gates">${gates}</div>
    <article class="lighthouse">${beacon(54)}<div><strong>쌍둥이 등대 · ${total}웨이브</strong><p>${beamTip}</p></div></article>
    <p>웨이브 사이에 불씨 ${SUPPLY}개, 보스전 첫 승리에 보석 1개씩 받아요. ${stormTip}</p>
    ${records(p)}
    ${btn('expedition-start', icon('play',16)+(g ? ' 원정 이어하기 · 생명 '+g.life+'/9' : ' 무료 출항 '+money('flame',START)), 'primary wide')}
    <p class="center watch-note">${g ? '저장된 탑과 불씨, 항로를 그대로 이어가요.' :
      '성장과 시간등은 적용되지 않아요. 일시정지에서 저장하고 나갈 수 있어요.'}</p>`
}

function track(g: Game) {
  const done = cleared(g)
  return `<div class="watch-track" aria-label="${done}웨이브 방어">${WATCHES.map((w,i) =>
    `<span class="${i<done?(g.beacon!.storms.includes(i+1)?'tempest':'passed'):i===done?'here':''}">${w.bossHealth ? icon('crown',17) : i+1}</span>`).join('')}</div>`
}

export function expeditionChoice(g: Game, gems = 0) {
  const next = WATCHES[g.wave]
  const watch = g.wave+1
  const body = next.storm ? `
    <h2>웨이브 ${watch} · 항로 선택</h2><p>${stormTip}</p>
    ${(['calm','storm'] as const).map(key => {
      const f = next[key]!
      const storm = key === 'storm'
      return btn('perk:'+key, `<div><strong>${storm?'폭풍':'잔잔한 바다'} · ${f.name}</strong>
        <small>${f.wave.length}마리 · 방어 시 ${money('flame','+'+(SUPPLY+(storm?BONUS:0)))}</small>
        <p>${f.tip}</p></div>
        <span>${[...new Set(f.wave)].slice(0,3).map(k => art(k,36)).join('')}</span>`, 'perk sea '+key)
    }).join('')}` : `
    <h2>웨이브 ${watch} · 보스전 준비</h2>
    <article class="lighthouse">${art(next.calm.wave.find(k => ENEMIES[k].boss)!,58)}
      <div><strong>${next.calm.name}</strong><p>${next.calm.tip}</p></div></article>
    <small>이번 원정에 쓸 축복을 고르세요.</small>
    <div class="gifts">${g.choices.map(k => perkButton(k,'perk')).join('')}</div>`
  return `<div class="watch-choice center">
    <strong>${g.wave}웨이브 방어 · 불씨 +${supplies(g)} ${gems ? money('gem','+'+gems) : ''}</strong>
    ${track(g)}${body}
    <div class="row center">${money('heart',g.life+'/9')}${money('flame',g.gold)}
      <small>폭풍 ${g.beacon!.storms.length}/${STORMS}</small></div>
    ${btn('dock', icon('map',17)+' 저장하고 지도로', 'secondary wide')}</div>`
}

export function expeditionIntel(g: Game) {
  const f = formation(g, waveIndex(g))
  return `<p class="tip">${f.name} · ${f.tip}</p>
    <article class="lighthouse">${beacon(48,g.beacon!.lower)}<div><strong>지금은 ${g.beacon!.lower?'아랫길':'윗길'}을 비춰요</strong>
    <p>${beamTip}</p></div></article>
    <p>적은 ${f.group}마리씩 ${f.gap}초 간격으로 나와요. 마지막 웨이브를 제외하고 매번 방어에 성공하면 불씨 ${SUPPLY}개를 받아요. ${stormTip}</p>
    <p>3·6·9웨이브의 보스가 성에 닿으면 바로 패배해요. 완주 기록은 막은 폭풍 수, 남은 생명 순으로 비교해요. 둘 다 같으면 전투 시간이 짧을수록 좋아요. 배속과 준비 시간은 기록에 영향을 주지 않아요.</p>`
}

export function expeditionResult(g: Game, p: Profile, prize: {coins:number;gems:number}) {
  const won = g.phase === 'won', f = formation(g,g.wave-1)
  const storms = g.beacon!.storms.filter(n => n <= cleared(g)).length
  return `<div class="center result">
    <small>등대 원정 · 쌍둥이 등대</small>
    ${won ? beacon(86) : art(f.wave.find(k => ENEMIES[k].boss) ?? f.wave[0],80)}
    <h1>${won ? '등대 원정 완주' : '등불이 꺼졌어요'}</h1>
    ${track(g)}
    <strong>${cleared(g)}/${total}웨이브 방어 · 폭풍 ${storms}/${STORMS}</strong>
    <p>생명 ${g.life}/9 · 처치 ${g.kills} · ${g.time.toFixed(2)}초</p>
    ${won ? `<div class="row center">${money('coin','+'+prize.coins)}${prize.gems ? money('gem','+'+prize.gems) : ''}</div>` :
      `<p class="tip">${f.name} · ${f.tip}</p>`}
    ${records(p)}
    ${btn('retry',icon('retry')+' 무료 재도전','primary wide')}
    ${btn('home',icon('map')+' 지도','secondary wide')}
  </div>`
}
