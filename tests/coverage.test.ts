import assert from 'node:assert/strict'
import test from 'node:test'
import { insideCircle, laneReach, placementReach } from '../src/coverage'
import { build, createGame, nextTarget, startWave, step, toggleFocus, upgrade } from '../src/engine'
import { emptyTraining } from './strategies'
const circle=(x:number,radius:number,y=0)=>({center:{x,y},radius})
const path=[{x:-10,y:0},{x:10,y:0}]

test('direct circle clips exact segment ends; overlapping covers do not count twice',()=>{
  assert.deepEqual(insideCircle(...path as [{x:number,y:number},{x:number,y:number}],circle(0,5)),[.25,.75])
  assert.equal(insideCircle(path[0],path[1],circle(0,5,5)),undefined)
  const overlapping=laneReach(path,circle(0,5),[circle(-3,3),circle(-1,2)])
  assert.equal(overlapping.length,20);assert.equal(overlapping.direct,10)
  assert.ok(Math.abs(overlapping.additional-4)<1e-9)
  assert.deepEqual(laneReach(path,circle(0,100),[circle(0,100)]),{length:20,direct:20,additional:0})
  assert.deepEqual(laneReach([path[0],path[0],path[1]],circle(-10,5),[]),{length:20,direct:5,additional:5})
})

test('placement measures each route, coverage uses upgraded range and excludes its own circle',()=>{
  const g=createGame(12,'free',emptyTraining,'cover','2027-01-02',0)
  assert.ok(build(g,4,'star'))
  const star=g.towers[0]
  const before=placementReach(g,star)!
  assert.equal(before.length,3)
  assert.ok(before.every(r=>r.direct>0&&r.additional===r.direct))
  assert.ok(upgrade(g,4))
  const raised=placementReach(g,star)!
  assert.ok(raised.some((r,i)=>r.direct>before[i].direct))
  const ghost={...star,pad:5}
  const result=placementReach(g,ghost)!
  assert.ok(result.some(r=>r.additional<r.direct))
  assert.ok(result.every(r=>r.direct<=r.length&&r.additional>=0&&r.additional<=r.direct))
  const snapshot=structuredClone(g);placementReach(g,ghost);assert.deepEqual(g,snapshot)
  assert.equal(placementReach(g,{...star,kind:'prism'}),undefined)
})

test('next target marks the actual first shot and obeys the healer switch',()=>{
  const g=createGame(7,'trial',emptyTraining,'cover','2027-01-02',0)
  assert.ok(build(g,0,'star'));startWave(g);step(g,2.4)
  const star=g.towers[0], front=g.enemies.find(e=>e.kind==='shell')!, sage=g.enemies.find(e=>e.kind==='sage')!
  assert.ok(front&&sage)
  star.cd=0;g.enemies=g.enemies.filter(e=>e.id===front.id||e.id===sage.id);g.nextSpawn=1.5
  assert.equal(nextTarget(g,star)?.id,front.id)
  assert.ok(toggleFocus(g,0))
  const snapshot=structuredClone(g)
  assert.equal(nextTarget(g,star)?.id,sage.id)
  assert.deepEqual(g,snapshot)
  step(g,.02)
  const shot=g.effects.filter(e=>e.kind==='star').at(-1)!
  assert.equal(shot.x,sage.x);assert.equal(shot.y,sage.y)
  assert.equal(nextTarget(g,{...star,kind:'prism'}),undefined)
})

test('an annulus excludes its inner blind zone and measures overlap from both firing windows',()=>{
  const ring={...circle(0,8),minimum:3}
  assert.deepEqual(laneReach(path,ring,[]),{length:20,direct:10,additional:10})
  const result=laneReach(path,ring,[circle(0,5)])
  assert.ok(Math.abs(result.direct-10)<1e-9)
  assert.ok(Math.abs(result.additional-6)<1e-9)
  const other=laneReach(path,circle(0,5),[ring])
  assert.ok(Math.abs(other.additional-6)<1e-9)
  const g=createGame(2,'trial',emptyTraining,'annulus','2027-01-02',0)
  assert.ok(build(g,0,'star'))
  const covered=placementReach(g,g.towers[0])![0]
  const base=createGame(2,'campaign',emptyTraining,'plain','2027-01-02',0)
  assert.ok(build(base,0,'star'))
  assert.ok(covered.direct<placementReach(base,base.towers[0])![0].direct)
})
