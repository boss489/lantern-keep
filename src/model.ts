export const standardTowers = ['star','frost','bloom','volt','bell'] as const
export type TowerKind = typeof standardTowers[number] | 'prism'
export type EnemyKind = 'puff' | 'dash' | 'shell' | 'moth' | 'bud' | 'sage' | 'wisp' | 'crown' | 'tide' | 'eclipse' | 'guard'
export type Mode = 'campaign' | 'free' | 'daily' | 'relay' | 'trial' | 'expedition'
export type Skin = 'default' | 'rose' | 'moon' | 'jade'
export interface Training { power:number; life:number; gold:number }
export interface Point { x:number; y:number }
export interface Stage {
  id:number; name:string; chapter:number; paths:Point[][]; pads:Point[]
  waves:EnemyKind[][]; tip:string
}
export interface TowerSpec {
  name:string; role:string; description:string; cost:number; range:number; damage:number; interval:number
}
export interface EnemySpec {
  name:string; description:string; hp:number; speed:number; boss?:boolean
}
export interface Perk { name:string; description:string }
export interface Tower { pad:number; kind:TowerKind; level:number; spent:number; cd:number; shots:number; focus?:'sage' }
export interface Enemy extends Point {
  id:number; kind:EnemyKind; path:number; distance:number; hp:number; maxHp:number; slow:number
  elapsed:number; ability:number; barrier:number
}
export interface Effect extends Point {
  kind:TowerKind|'hit'|'death'|'heal'|'leak'|'boss'|'spawn'|'ward'
  from?:Point; radius?:number; text?:string; age:number; duration:number
  // Older checkpoints only have the world position of the effect.
  targetId?:number
  impact?:{tower:TowerKind; hpLost:number; shieldLost:number}
}
export interface Game {
  id:string; stage:number; mode:Mode; day:string; training:Training; seed:number
  phase:'ready'|'wave'|'choice'|'won'|'lost'
  wave:number; time:number; gold:number; life:number; maxLife:number; stars:number
  towers:Tower[]; enemies:Enemy[]; effects:Effect[]; perks:string[]; choices:string[]
  seen:EnemyKind[]; built:TowerKind[]; upgrades:number; kills:number; bosses:number
  spawned:number; nextSpawn:number; nextId:number; remainder:number
  waveLoss?: { partial:boolean; hits:{ path:number; kind:EnemyKind; life:number }[] }
  spent?:number // Trial construction and upgrade costs, before resale refunds.
  beacon?: { lower:boolean; cooldown:number; storms:number[] }
  light?:{ used:boolean; left:number; buds?:Pick<Enemy,'path'|'distance'>[] }
}
