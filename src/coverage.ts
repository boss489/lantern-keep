import { minimumRange, range, STAGES } from './engine'
import type { Game, Point, Tower } from './model'

type Circle = { center: Point; radius: number; minimum?: number }
type Span = [number, number]

// Fraction of a road segment inside a tower's direct firing circle.
// The path coordinates and radius are shared with the simulation, so short
// arcs, forks, upgrades and the current fog state are all measured as drawn.
export function insideCircle(a: Point, b: Point, circle: Circle): Span | undefined {
  const dx = b.x - a.x, dy = b.y - a.y
  const x = a.x - circle.center.x, y = a.y - circle.center.y
  const aa = dx * dx + dy * dy
  if (!aa) return
  const bb = dx * x + dy * y
  const cc = x * x + y * y - circle.radius * circle.radius
  const discriminant = bb * bb - aa * cc
  if (discriminant <= 0) return
  const root = Math.sqrt(discriminant)
  const lo = Math.max(0, (-bb - root) / aa), hi = Math.min(1, (-bb + root) / aa)
  if (hi > lo) return [lo, hi]
}

// The inner blind zone may split a firing circle into two separate spans.
function firingSpans(a: Point, b: Point, circle: Circle): Span[] {
  const outer = insideCircle(a,b,circle)
  if (!outer) return []
  const inner = circle.minimum && insideCircle(a,b,{center:circle.center,radius:circle.minimum})
  if (!inner) return [outer]
  const [lo,hi] = outer, spans: Span[] = []
  if (inner[0] > lo) spans.push([lo,Math.min(hi,inner[0])])
  if (inner[1] < hi) spans.push([Math.max(lo,inner[1]),hi])
  return spans
}

function unionLength(spans: Span[]) {
  spans.sort((a,b) => a[0] - b[0])
  let total = 0, end = 0
  for (const [lo,hi] of spans) {
    total += Math.max(0, hi - Math.max(lo, end))
    end = Math.max(hi, end)
  }
  return total
}

export interface LaneReach { length: number; direct: number; additional: number }

export function laneReach(path: Point[], candidate: Circle, existing: Circle[]): LaneReach {
  let length = 0, direct = 0, additional = 0
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], distance = Math.hypot(b.x - a.x,b.y - a.y)
    length += distance
    const intervals = firingSpans(a,b,candidate)
    for (const [lo,hi] of intervals) {
      const used: Span[] = []
      for (const tower of existing) {
        for (const old of firingSpans(a,b,tower)) {
          if (old[0] < hi && old[1] > lo) used.push([Math.max(lo,old[0]),Math.min(hi,old[1])])
        }
      }
      const part = hi - lo
      direct += distance * part
      additional += distance * Math.max(0,part - unionLength(used))
    }
  }
  return { length, direct, additional }
}

// A prism uses a beam, not a firing circle. Existing prisms contribute no
// direct-circle coverage; this is a geometric guide, not a prediction of DPS.
export function placementReach(g: Game, tower: Tower) {
  if (tower.kind === 'prism') return
  const stage = STAGES[g.stage - 1]
  if (!stage.pads[tower.pad]) return
  const circle = (t: Tower): Circle => ({ center: stage.pads[t.pad], radius: range(g,t), minimum: minimumRange(g,t) })
  const existing = g.towers.filter(t => t.kind !== 'prism' && t.pad !== tower.pad).map(circle)
  return stage.paths.map(path => laneReach(path,circle(tower),existing))
}
