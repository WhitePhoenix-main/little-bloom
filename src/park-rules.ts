import {
  parks,
  parkRules as rules,
  unlockedTool,
  type Parcel,
  type Metric,
  type Targets,
} from './park-levels'
import type { Feature } from './park-types'

export const directions = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
]
export const empty = (): Feature => ({ kind: 0, turn: 0, style: 0 })
export const same = (a: Feature, b: Feature) => a.kind === b.kind && a.turn === b.turn && a.style === b.style
export const isRoad = (kind: number) => kind === 1 || kind === 8
export const isGate = (t: string) => t === 'S' || t === 'G'
export const adjacent = (p: Parcel, i: number, k: number) => {
  const x = (i % p.w) + directions[k][0],
    y = Math.floor(i / p.w) + directions[k][1]
  return x < 0 || x >= p.w || y < 0 || y >= p.h ? -1 : y * p.w + x
}
export function fits(index: number, i: number, f: Feature) {
  if (
    !f ||
    !Number.isInteger(i) ||
    !unlockedTool(index, f.kind) ||
    !Number.isInteger(f.turn) ||
    f.turn < 0 ||
    f.turn > 3 ||
    !Number.isInteger(f.style) ||
    f.style < 0 ||
    f.style > 2
  )
    return false
  const t = parks[index].terrain[i]
  if (f.kind === 0) return t !== undefined && !f.turn && !f.style
  return f.kind === 8 ? t === '~' : t === '.'
}
function links(p: Parcel) {
  const side = p.terrain.map((_, i) => directions.map((_, k) => adjacent(p, i, k)))
  const near = (r: number) =>
    side.map((_, i) =>
      side.flatMap((_, j) =>
        i !== j &&
        Math.abs((i % p.w) - (j % p.w)) <= r &&
        Math.abs(Math.floor(i / p.w) - Math.floor(j / p.w)) <= r
          ? [j]
          : [],
      ),
    )
  const rim = side.flatMap((a, i) => (a.includes(-1) ? [i] : []))
  return { side, around: near(1), district: near(rules.teaRadius), rim }
}
export const maps = parks.map(links)
export function connects(a: Feature, b: Feature, dir: number) {
  return (a.kind !== 8 || a.turn % 2 === dir % 2) && (b.kind !== 8 || b.turn % 2 === dir % 2)
}
export function roadNetwork(index: number, cells: Feature[]) {
  const p = parks[index],
    { side } = maps[index],
    connected = cells.map(() => false)
  const prev = cells.map(() => -1)
  const queue = [p.entry]
  connected[p.entry] = true
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]
    for (let d = 0; d < 4; d++) {
      const j = side[i][d]
      if (
        j < 0 ||
        connected[j] ||
        !(isRoad(cells[j].kind) || isGate(p.terrain[j])) ||
        !connects(cells[i], cells[j], d)
      )
        continue
      prev[j] = i
      connected[j] = true
      queue.push(j)
    }
  }
  return { connected, prev, queue }
}
export const required = (g: Targets) => Object.entries(g) as [Metric, number][]
export const keys: Metric[] = [
  'beds',
  'trees',
  'seats',
  'hues',
  'garden',
  'shade',
  'shore',
  'hives',
  'grove',
  'view',
  'tea',
  'picnic',
  'cool',
  'lamps',
  'lit',
  'plaza',
  'bridges',
  'pair',
  'ring',
  'avenue',
  'warm',
  'colours',
  'orchard',
  'junction',
  'lakes',
  'beacons',
  'perfume',
  'winter',
]
export function evaluate(index: number, brief: number, cells: Feature[]) {
  const p = parks[index],
    { side, around, district, rim } = maps[index],
    b = p.briefs[brief]
  const { connected, prev, queue } = roadNetwork(index, cells)
  const marks = Object.fromEntries(keys.map((k) => [k, []])) as unknown as Record<Metric, number[]>
  const touches = (i: number) => side[i].some((j) => connected[j])
  const water = (j: number) => p.terrain[j] === '~' || cells[j].kind === 5 || cells[j].kind === 9
  const nearKind = (i: number, k: number) => around[i].some((j) => cells[j].kind === k)
  const watered = (i: number) => around[i].some(water)
  const seen = [new Set<number>(), new Set<number>()]
  const vacant: number[] = [],
    detached: number[] = []
  let cost = 0
  const paved = (i: number) => connected[i] && isRoad(cells[i].kind)
  for (let i = 0; i < cells.length; i++) {
    const { kind, turn, style } = cells[i]
    if (!kind) continue
    cost += rules.cost[kind]
    if (isRoad(kind)) {
      if (!connected[i]) detached.push(i)
      else if (kind === 8) {
        const crossing = [turn, (turn + 2) % 4].every((d) => {
          const n = side[i][d]
          return connected[n] && connects(cells[i], cells[n], d)
        })
        if (crossing) marks.bridges.push(i)
        else detached.push(i)
      }
      continue
    }
    if (kind === 4 || kind === 7) {
      if (!connected[side[i][turn]] || !connects(cells[i], cells[side[i][turn]], turn)) vacant.push(i)
      else marks[kind === 4 ? 'seats' : 'tea'].push(i)
      continue
    }
    if (!touches(i)) continue
    if (kind === 2 || kind === 3) {
      const flower = kind === 2
      marks[flower ? 'beds' : 'trees'].push(i)
      const shades = seen[kind - 2]
      if (!shades.has(style)) {
        shades.add(style)
        marks[flower ? 'hues' : 'colours'].push(i)
      }
      if (nearKind(i, kind)) marks[flower ? 'garden' : 'grove'].push(i)
      if (flower && watered(i)) marks.shore.push(i)
    } else if (kind === 5) marks.lakes.push(i)
    else if (kind === 6) {
      marks.lamps.push(i)
      if (watered(i)) marks.beacons.push(i)
    } else if (kind === 9 && side[i].filter((j) => connected[j]).length >= rules.plazaSides)
      marks.plaza.push(i)
    else if (kind === 10 && around[i].filter((j) => cells[j].kind === 2).length >= rules.hiveFlowers)
      marks.hives.push(i)
  }
  const nearGroup = (i: number, group: number[]) => around[i].some((j) => group.includes(j))
  for (const i of marks.seats) {
    if (nearKind(i, 3)) marks.shade.push(i)
    if (nearKind(i, 2)) marks.perfume.push(i)
    if (watered(i)) marks.view.push(i)
    if (nearGroup(i, marks.lamps)) marks.warm.push(i)
    if (district[i].some((j) => marks.tea.includes(j))) marks.picnic.push(i)
    const d = cells[i].turn,
      other = side[side[i][d]][d]
    if (other > i && marks.seats.includes(other) && cells[other].turn === (d + 2) % 4) marks.pair.push(i)
  }
  for (const i of marks.trees) {
    if (nearGroup(i, marks.lamps)) marks.winter.push(i)
    if (district[i].some((j) => marks.tea.includes(j))) marks.orchard.push(i)
  }
  for (const i of queue) {
    if (!paved(i)) continue
    if (nearGroup(i, marks.lamps)) marks.lit.push(i)
    if (watered(i)) marks.cool.push(i)
    if (side[i].filter((j, d) => connected[j] && connects(cells[i], cells[j], d)).length >= 3)
      marks.junction.push(i)
  }
  for (const d of [0, 3])
    for (const i of queue) {
      const back = side[i][(d + 2) % 4]
      if (connected[back] && connects(cells[i], cells[back], d)) continue
      let j = i,
        n = 1
      while (connected[side[j][d]] && connects(cells[j], cells[side[j][d]], d)) {
        j = side[j][d]
        n++
      }
      if (n >= rules.laneLength) marks.avenue.push(i)
    }
  // Flood unpaved cells from the perimeter, diagonally as well. A corner
  // contact between two paths alone cannot enclose a fountain.
  if (cells.some((f) => f.kind === 9)) {
    const outside = new Set(rim.filter((i) => !connected[i]))
    for (const i of outside) for (const j of around[i]) if (!connected[j]) outside.add(j)
    cells.forEach((f, i) => {
      if (f.kind === 9 && !outside.has(i)) marks.ring.push(i)
    })
  }
  const missing = p.exits.filter((i) => !connected[i])
  const complete = (goals: Targets) => required(goals).every(([k, n]) => marks[k].length >= n)
  const routes = missing.length === 0 && detached.length === 0
  const ready = routes && !vacant.length && complete(b.goals)
  const special = complete(b.special)
  const efficient = cost <= b.budget
  const stars = ready ? 1 + Number(special) + Number(efficient) : 0
  return { marks, cost, stars, connected, prev, missing, detached, vacant, ready, special, efficient, routes }
}
export type ParkScore = ReturnType<typeof evaluate>
