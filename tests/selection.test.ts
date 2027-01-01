import assert from 'node:assert/strict'
import test from 'node:test'
import { STAGES } from '../src/maps'
import { nearestPad } from '../src/selection'

test('shared touch area goes to the closer pad on both sides of the bisector',()=>{
  const pads=[{x:0,y:0,width:44,height:44},{x:34,y:2,width:44,height:44}]
  assert.equal(nearestPad(38,23,pads),0)
  assert.equal(nearestPad(40,23,pads),1)
  assert.equal(nearestPad(38,23,pads.reverse()),1)
  assert.equal(nearestPad(0,0,pads),-1)
})

test('all twelve maps keep every pad reachable at phone sizes',()=>{
  for(const {pads} of STAGES)for(const width of [232,256,312,390]){
    const edge=Math.max(44,width*.12)
    const rects=pads.map(p=>({
      x:Math.max(22,Math.min(width-22,p.x*width/360))-edge/2,
      y:Math.max(22,Math.min(width*1.25-22,p.y*width/360))-edge/2,
      width:edge,height:edge,
    }))
    pads.forEach(({x,y},i)=>{
      for(const [dx,dy] of [[0,0],[12,0],[-12,0],[0,12],[0,-12]])
        assert.equal(nearestPad(x*width/360+dx,y*width/360+dy,rects),i)
    })
  }
})
