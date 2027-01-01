import { ENEMIES } from './balance'
import type { Effect, Enemy } from './model'

export const enemySize = (e: Enemy) => ENEMIES[e.kind].boss ? 53 : e.kind === 'guard' ? 36 : 29

// Draw the selected enemy in front. At crossings give its bar first claim
// on the space, then bosses, guards and sages. Never reorder the simulation.
export function crowdLayers(enemies: readonly Enemy[], target?: Enemy) {
  const priority = (e: Enemy) => e === target ? 3 : ENEMIES[e.kind].boss ? 2 :
    e.kind === 'guard' || e.kind === 'sage' || e.barrier > 0 ? 1 : 0
  const sprites = [...enemies].sort((a,b) => priority(a) - priority(b) || a.y - b.y)
  const markers: Enemy[] = []
  for (let i = sprites.length - 1; i >= 0; i--) {
    const e = sprites[i]
    if (!markers.some(m => Math.abs(m.x-e.x) < 20 && Math.abs(m.y-e.y) < 16)) markers.push(e)
  }
  return { sprites, markers: markers.reverse() }
}

// Multiple sages can heal the same enemy on the same tick. Keep one cross and
// the latest actual strike per recipient, even if their paths overlap.
export function combatEffects(effects: readonly Effect[], motion: boolean) {
  const hits = new Map<number, NonNullable<Effect['impact']>>()
  const healed = new Set<number>()
  const spells: Effect[] = [], notices: Effect[] = []
  let bursts = motion ? 4 : 0
  for (const fx of effects) {
    if (fx.kind === 'hit') {
      if (fx.targetId && fx.impact) hits.set(fx.targetId, fx.impact)
    } else if (fx.kind === 'heal' && fx.targetId) {
      healed.add(fx.targetId)
    } else if (fx.text) {
      // Includes legacy heals which only have a position and a '+'.
      notices.push(fx)
    } else if (fx.kind === 'spawn' || fx.kind === 'death') {
      if (bursts > 0) {
        spells.push(fx)
        bursts--
      }
    } else {
      spells.push(fx)
    }
  }
  return { hits, healed, spells, notices }
}
