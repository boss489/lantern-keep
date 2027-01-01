import assert from 'node:assert/strict'
import test from 'node:test'
import { beamWidth, build, createGame, damage, inBeam, linksTo, range, sell, startWave, step, upgrade, validGame } from '../src/engine'
import { standardTowers, type Mode } from '../src/model'
import { missions, newProfile } from '../src/profile'
import { emptyTraining } from './strategies'

const fresh = (stage=6, mode:Mode='trial') => createGame(stage,mode,emptyTraining,'test','2027-01-02',0)

test('광선은 산호 시련에 한 기만 허용하고 기본 탑 업적과 다른 전투는 그대로 유지', () => {
  assert.deepEqual(standardTowers,['star','frost','bloom','volt','bell'])
  for (const g of [fresh(6,'campaign'),fresh(6,'daily'),fresh(6,'free'),fresh(4,'relay'),fresh(8,'expedition'),fresh(3)]) {
    const before=structuredClone(g)
    assert.equal(build(g,0,'prism'),false)
    assert.deepEqual(g,before)
    assert.ok(!validGame({...g,built:['prism']}))
  }
  const g=fresh()
  assert.ok(build(g,0,'prism'))
  assert.ok(!build(g,1,'prism'))
  assert.ok(!validGame({...g,spent:160,towers:[g.towers[0],{...g.towers[0],pad:1}]}))
  startWave(g)
  step(g,5)
  assert.equal(g.towers[0].shots,0)
  assert.ok(sell(g,0)&&build(g,1,'prism'))
  assert.equal(g.gold,220-160+56)
  assert.equal(g.spent,160)
  assert.ok(validGame(g))
  const p=newProfile()
  p.built=['prism','star','frost','bloom','volt']
  const progress=()=>missions(p).find(m=>m.id==='builder')!.progress
  assert.equal(progress(),4)
  p.built.push('bell')
  assert.equal(progress(),5)
})

test('광선의 폭과 양 끝 경계, 강화와 축복으로 늘어나는 연결 거리', () => {
  const a={x:10,y:10}, b={x:100,y:10}
  for(const level of [1,2,3]){
    const width=beamWidth(level)
    assert.equal(width,[28,36,44][level-1])
    for(const gap of [0,.01]){
      const d=width/2+gap
      assert.equal(inBeam({x:45,y:10+d},a,b,width),!gap)
      assert.equal(inBeam({x:100+d,y:10},a,b,width),!gap)
      assert.equal(inBeam({x:10-d,y:10},a,b,width),!gap)
    }
  }
  const g=fresh()
  g.gold=500
  build(g,5,'prism')
  const t=g.towers[0]
  for(const [level,power,reach,linked] of [[1,26,182,false],[2,48,189,true],[3,81,196,true]] as const){
    assert.deepEqual([t.level,damage(g,t),range(g,t),linksTo(g,t,7)],[level,power,reach,linked])
    assert.equal(upgrade(g,5),level<3)
  }
  assert.equal(linksTo(g,{...t,level:1},7),false)
  g.perks=['reach']
  assert.equal(linksTo(g,{...t,level:1},7),true)
})

test('두 광선이 겹쳐도 한 번만 피격, 등딱지 감쇠, 분열과 판매 직후 재판정', () => {
  // Both rays cross the short path at x=105 near y=276. Hold the stars'
  // attacks for one tick so only the beam contributes to the measured hit.
  const g=fresh()
  g.gold=500
  build(g,5,'prism')
  upgrade(g,5)
  build(g,6,'star')
  build(g,7,'star')
  startWave(g)
  step(g,.52)
  for(const t of g.towers.slice(1))t.cd=1
  const [puff,shell,bud,miss]=g.enemies
  shell.kind='shell'
  bud.kind='bud'
  bud.hp=1
  g.seen.push('shell','bud')
  for(const e of [puff,shell,bud]){e.path=0;e.distance=250}
  step(g,.02)
  assert.equal(g.effects.filter(f=>f.kind==='prism').length,2)
  assert.equal(puff.maxHp-puff.hp,48)
  assert.equal(shell.maxHp-shell.hp,34)
  assert.equal(miss.hp,miss.maxHp)
  assert.equal(g.kills,1)
  assert.equal(g.enemies.length,5)
  assert.ok(g.enemies.slice(-2).every(e=>e.kind==='puff'&&e.hp===e.maxHp))
  assert.ok(validGame(g))
  const restored=JSON.parse(JSON.stringify(g))
  assert.ok(validGame(restored))
  assert.ok(sell(g,6)&&sell(g,7))
  step(g,1)
  assert.equal(g.towers[0].shots,1)
  step(restored,1)
  assert.ok(restored.towers[0].shots>1)
})

test('같은 불씨로 길을 비껴간 배치는 패배하고 지름길과 합류점을 덮으면 무피해', () => {
  for(const [a,b,life] of [[1,2,0],[3,6,9]]){
    const g=fresh()
    assert.ok(build(g,0,'prism')&&build(g,a,'star')&&build(g,b,'star'))
    assert.equal(g.gold,0)
    startWave(g)
    step(g,90)
    assert.ok(g.towers[0].shots>0)
    assert.equal(g.life,life)
  }
})
