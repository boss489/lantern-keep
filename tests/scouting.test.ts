import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, ENEMIES, STAGES, startWave, step, TOWERS } from '../src/engine'
import { firstEncounter, laneColors, scout, threats, towerCue } from '../src/scouting'
import { TRIALS } from '../src/trials'
import { WATCHES } from '../src/expedition'
import { ARENAS, stageFor } from '../src/relay'
import type { EnemyKind, Game, Mode } from '../src/model'

function game(stage:number,mode:Mode,seed=0) {
  return createGame(stage,mode,{life:0,power:0,gold:0},'scout','2027-01-02',seed,
    mode==='relay'&&stage!==4?'reach':undefined)
}

// Capture each scheduled group at the spawn tick, before it can leave the board.
// Ignore extras summoned between groups. The preview is for all scheduled arrivals.
function verify(g:Game) {
  for(const [i,wave] of stageFor(g).waves.entries()){
    const round={...structuredClone(g),wave:i}
    const snapshot=structuredClone(round)
    const report=scout(round)
    assert.deepEqual(round,snapshot)
    assert.deepEqual(report.wave,wave)
    assert.ok(wave.includes(report.lead))
    assert.equal(report.lanes.length,STAGES[g.stage-1].paths.length)
    assert.ok(report.lanes.length<=laneColors.length)
    assert.equal(report.lanes.flat().length,wave.length)
    assert.ok(startWave(round))
    assert.deepEqual(scout(round),report)
    const actual=report.lanes.map(():EnemyKind[]=>[])
    while(round.spawned<wave.length){
      const slot=round.spawned,first=round.nextId
      // Look at a single tick per group. Avoid simulating combat, income or losses.
      round.nextSpawn=0
      step(round,.02)
      assert.equal(round.spawned-slot,report.group)
      for(const e of round.enemies.filter(e=>e.id>=first)){
        actual[e.path].push(e.kind)
        if(!ENEMIES[e.kind].boss)assert.equal(e.barrier,Math.ceil(report.shield*e.maxHp))
      }
    }
    assert.deepEqual(actual,report.lanes)
    assert.deepEqual(scout(round),report)
  }
}

test('캠페인·자유 도전의 모든 길과 일일 도전의 출발 순서를 실제 출현과 대조',()=>{
  for(const s of STAGES){
    verify(game(s.id,'campaign'))
    verify(game(s.id,'free'))
    for(let seed=0;seed<s.paths.length;seed++)verify(game(s.id,'daily',20270101+seed))
  }
  const daily=game(12,'daily',1)
  assert.equal(scout(daily).lanes[2][0],'puff')
  assert.deepEqual(scout(daily).lanes[0],['dash','shell','puff','moth','dash'])
})

test('보스 연전의 부하 방패와 보스 경로, 시련의 동시 출발 수',()=>{
  for(const a of ARENAS)verify(game(a.id,'relay'))
  for(const t of TRIALS)verify(game(t.id,'trial'))
  const tide=game(8,'relay')
  assert.equal(scout(tide).shield,.25)
  assert.equal(towerCue('volt',scout(tide)),'방패 ×3')
  tide.wave=1
  assert.ok(scout(tide).lanes[0].includes('tide'))
  const dragon=game(12,'relay')
  dragon.wave=1
  assert.ok(scout(dragon).lanes[2].includes('eclipse'))
})

test('같은 웨이브라도 폭풍 선택에 맞춰 편성·방패·상성이 달라진다',()=>{
  const sea=game(8,'expedition')
  verify(sea)
  const storm=structuredClone(sea)
  storm.beacon!.storms=WATCHES.flatMap((w,i)=>w.storm?[i+1]:[])
  verify(storm)
  sea.wave=storm.wave=3
  assert.equal(scout(sea).shield,0)
  assert.equal(scout(storm).shield,.5)
  assert.notDeepEqual(scout(storm).lanes,scout(sea).lanes)
  assert.equal(towerCue('volt',scout(storm)),'방패 ×3')
  storm.wave=1
  assert.equal(towerCue('volt',scout(storm)),'달나방 ×1.5')
  assert.equal(towerCue('bloom',scout(storm)),'달나방 ×0.5')
  storm.wave=4
  assert.equal(towerCue('frost',scout(storm)),'질주 차단')
})

test('그림자 11종의 첫 등장과 연결된 탑이 실제 도감과 일치',()=>{
  for(const k of Object.keys(ENEMIES) as EnemyKind[]){
    assert.ok(TOWERS[threats[k].tower])
    const {stage,wave,trial}=firstEncounter(k)
    if(k==='guard'){
      assert.deepEqual(firstEncounter(k),{stage:8,wave:1,trial:'물결 호위대'})
      assert.ok(TRIALS.find(t=>t.name===trial)!.waves[wave-1].includes(k))
      continue
    }
    assert.ok(STAGES[stage-1].waves[wave-1].includes(k))
    assert.ok(!STAGES.slice(0,stage-1).flatMap(s=>s.waves.flat()).includes(k))
    assert.ok(!STAGES[stage-1].waves.slice(0,wave-1).flat().includes(k))
  }
  assert.deepEqual(firstEncounter('eclipse'),{stage:12,wave:6})
  assert.deepEqual(firstEncounter('moth'),{stage:3,wave:3})
})

test('물결 호위대는 방패 없이 출발하고 호위 경로와 두 가지 대응법을 알린다',()=>{
  const g=game(8,'trial')
  for(const [wave,counts] of [[0,2],[3,0],[4,4]].entries()){
    g.wave=wave
    const report=scout(g)
    assert.deepEqual(report.lanes.map(l=>l.filter(k=>k==='guard').length),counts)
    assert.equal(report.lead,'guard')
    assert.equal(report.shield,0)
    assert.equal(towerCue('volt',report),'방패 ×3')
    assert.equal(towerCue('frost',report),'방패 차단')
  }
})
