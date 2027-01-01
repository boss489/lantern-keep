import type { TowerKind } from '../src/model'

// Touch orders on the nine pads of the palace, zero-based like the buttons.
// A bare pad upgrades that tower. No actions during combat are required.
export type Purchases = (number | [number, TowerKind])[]
export interface Plan {
  path: 'calm' | 'storm'
  lower: boolean
  life: number
  orders: Purchases[]
}
export const calm: Plan = {
  path: 'calm', lower: false, life: 9,
  orders: [
    [[2,'star'],[3,'frost'],2,[4,'star']], [4,2], [[5,'star']],
    [[6,'frost'],4], [5], [5,[1,'star']], [[0,'star'],3], [1,0], [3],
  ],
}
export const storm: Plan = {
  path: 'storm', lower: true, life: 9,
  orders: [
    [[2,'star'],[3,'frost'],2,[4,'volt']], [4], [2,[5,'star']],
    [[6,'bloom']], [4], [5,5], [[1,'star'],[0,'star']], [3,1], [0,3],
  ],
}
export const chain: Plan = {
  path: 'storm', lower: false, life: 5,
  orders: [
    [[3,'volt'],[2,'bloom'],3], [2], [[4,'volt'],4],
    [], [3,[5,'bloom']], [[6,'volt']], [4], [5,6], [2],
  ],
}
