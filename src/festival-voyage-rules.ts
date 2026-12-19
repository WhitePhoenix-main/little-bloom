import config from '../BALANCE.json' with { type: 'json' }
import type { Shipment } from './festival-types'
import { genes } from './nursery'

export const fares = config.festivalVoyage
export const WAIT = 11
export const SWAP = 12

// 9 and 10 are the two gates to the exhibition. They cannot be used as shortcuts.
// 1..3 are the workshops. Entering the first loads a decoration, subsequent
// workshops only change it when the player deliberately chooses a replacement.
export const workshop = (id: number) => id >= 1 && id <= 3
export const goal = (id: number) => id === 9 || id === 10
type Link = [number, number]
type Leg = { a: number; b: number; kind: number; gate: number }
const roads: Link[] = [
  [0, 4],
  [4, 1],
  [1, 6],
  [6, 7],
  [7, 8],
  [8, 3],
  [3, 5],
  [5, 0],
  [1, 2],
  [2, 3],
  [2, 7],
  [0, 2],
  [6, 9],
  [7, 9],
  [7, 10],
  [8, 10],
]
// Remove some straights and open one diagonal per square at most.
const detours: [number[], Link[]][] = [
  [[11], []],
  [[9, 11], [[0, 3]]],
  [[8, 10], [[2, 6]]],
  [
    [8, 11, 14],
    [
      [4, 2],
      [7, 3],
    ],
  ],
  [
    [9, 10, 13],
    [
      [5, 2],
      [7, 1],
    ],
  ],
  [
    [2, 9, 11, 14],
    [
      [2, 6],
      [0, 1],
      [2, 5],
    ],
  ],
  [
    [5, 8, 11, 13],
    [
      [2, 8],
      [0, 3],
      [2, 4],
    ],
  ],
  [
    [8, 10, 11, 13, 14],
    [
      [4, 2],
      [5, 2],
    ],
  ],
  [
    [9, 10, 11, 13, 14],
    [
      [0, 1],
      [2, 8],
    ],
  ],
]
// Each programme has its own stops. The parade can collect flags in any
// order. Pearls are collected on arrival at the required tide or by waiting.
// In the ball the stars form an ordered constellation.
const visits = [
  [[6], [5], [6, 7], [4, 8], [6, 8], [4, 6, 8], [4, 5, 7], [5, 6, 8], [4, 5, 6, 8]],
  [[7], [4], [7, 8], [5, 7], [4, 6], [5, 6, 8], [4, 7, 8], [4, 5, 6], [4, 5, 7, 8]],
  [[8], [6, 7], [4, 7], [7, 5], [8, 6], [5, 7, 6], [6, 4, 8], [5, 4, 7], [4, 6, 5, 8]],
]
const tides = [
  [1, 0],
  [1, 0, 0],
  [1, 1, 0],
  [1, 0, 1, 0, 0],
  [1, 1, 0, 0],
  [1, 0, 1, 1, 0],
]

export type VoyageMap = {
  stops: number[]
  phase: number[]
  pearls: number[]
  edges: Leg[]
  near: number[][]
}
export function chart(t: Shipment): VoyageMap {
  const { program: p, round: i } = t
  const [skip, extra] = detours[(i + p * 3) % detours.length]
  const links = roads.filter((_, k) => !skip.includes(k)).concat(extra)
  // The first programme shows prices before introducing tidal crossings.
  const gates = i === 0 ? 0 : 1 + Math.floor(i / 2)
  const edges = links.map(([a, b], k) => {
    const gateIndex = (k + i * 3 + p) % links.length
    const gate = gateIndex % 3 === 0 && gateIndex / 3 < gates ? (i + p + k) % 2 : -1
    const kind = (k + i + p) % 3 === 0 ? -1 : (k + i + p + Number(i === 8 || (i === 7 && p === 2))) % 2
    return { a, b, kind, gate }
  })
  const near = Array.from({ length: 11 }, () => [] as number[])
  for (const { a, b } of edges) {
    near[a].push(b)
    near[b].push(a)
  }
  const stops = visits[p][i]
  const phase = tides[(i + p) % tides.length].map((x) => x ^ genes(t.flower)[2])
  return { stops, edges, near, phase, pearls: stops.map((n, j) => (i + n + j) % 2) }
}
export type Journey = { at: number; turn: number; cost: number; cargo: number; stamps: number; free: number }
export const complete = (m: VoyageMap, s: Journey) => s.stamps === (1 << m.stops.length) - 1
export const tide = (m: VoyageMap, s: Journey) => m.phase[s.turn % m.phase.length]
export function fare(t: Shipment, m: VoyageMap, s: Journey, l: Leg) {
  const open = l.gate < 0 || l.gate === tide(m, s)
  const amount = fares.fare + (l.kind >= 0 && l.kind !== t.courier ? fares.surcharge : 0)
  return { open, amount }
}
export function start(t: Shipment): Journey {
  return { at: 0, turn: 0, stamps: 0, cargo: -1, cost: 0, free: (t.islands - 1) * fares.freeWaitPerIsland }
}
export function hop(t: Shipment, m: VoyageMap, s: Journey, id: number): Journey | null {
  if (goal(s.at)) return null
  if (id === SWAP) {
    if (!workshop(s.at) || s.cargo === s.at - 1) return null
    return { ...s, cargo: s.at - 1 }
  }
  const n = { ...s, turn: s.turn + 1 }
  if (id === WAIT) {
    if (n.free > 0) n.free--
    else n.cost += fares.wait
  } else {
    const leg = m.edges.find((e) => (e.a === s.at && e.b === id) || (e.b === s.at && e.a === id))
    if (!leg || (goal(id) && (s.cargo < 0 || !complete(m, s)))) return null
    const rate = fare(t, m, s, leg)
    if (!rate.open) return null
    n.at = id
    n.cost += rate.amount
    if (workshop(id) && s.cargo < 0) n.cargo = id - 1
  }
  const j = m.stops.indexOf(n.at)
  if (j >= 0) {
    const collect =
      t.program === 0 || (t.program === 1 ? tide(m, n) === m.pearls[j] : n.stamps === (1 << j) - 1)
    if (collect) n.stamps |= 1 << j
  }
  return n
}

// Integer fares allow a small bucket queue. Each crossing advances the tide,
// including a free wait. Keep only the cheapest arrival at each state. The
// search works after arbitrary detours and honours the chosen decoration.
export function route(t: Shipment, m: VoyageMap, from: Journey, decor: number, port: number) {
  type Node = { state: Journey; prior: Node | null; step: number }
  const key = (s: Journey) =>
    (((s.stamps * 4 + s.cargo + 1) * 11 + s.at) * m.phase.length + (s.turn % m.phase.length)) *
      (1 + from.free) +
    s.free
  const bins: Node[][] = [[{ state: from, prior: null, step: -1 }]]
  const seen = new Set<number>()
  for (let price = 0; price < bins.length; price++) {
    const bin = bins[price]
    if (!bin) continue
    for (const node of bin) {
      const s = node.state
      const code = key(s)
      if (seen.has(code)) continue
      seen.add(code)
      if (goal(s.at)) {
        const path: number[] = []
        for (let q: Node = node; q.prior; q = q.prior) path.push(q.step)
        return path.reverse()
      }
      const add = (id: number) => {
        if (goal(id) && ((decor >= 0 && s.cargo !== decor) || (port >= 0 && id !== 9 + port))) return
        const state = hop(t, m, s, id)
        if (!state || seen.has(key(state))) return
        const value = state.cost - from.cost
        const bucket = bins[value] ?? (bins[value] = [])
        bucket.push({ state, prior: node, step: id })
      }
      if (decor >= 0 && s.at === decor + 1) add(SWAP)
      for (const to of m.near[s.at]) add(to)
      add(WAIT)
    }
  }
  throw Error('No festival route')
}
function replay(t: Shipment, m: VoyageMap, moves: number[]) {
  if (!Array.isArray(moves) || moves.length > fares.history) throw Error('Invalid festival route length')
  let s = start(t)
  for (const id of moves) {
    const n = hop(t, m, s, id)
    if (!n) throw Error('Invalid festival crossing')
    s = n
  }
  return s
}

const parCache = new Map<number, number>()
function budget(t: Shipment, m: VoyageMap) {
  const code = 2 * (9 * t.program + t.round) + genes(t.flower)[2]
  let base = parCache.get(code)
  if (base === undefined) {
    base = 0
    for (const courier of [0, 1]) {
      const rookie = { ...t, courier, islands: 1 }
      const path = route(rookie, m, start(rookie), -1, -1)
      base = Math.max(base, replay(rookie, m, path).cost)
    }
    parCache.set(code, base)
  }
  return (
    base +
    fares.allowance[t.round] +
    (t.gardenGold ? fares.gardenBonus : 0) +
    Math.floor(t.shops / fares.shopsPerBonus)
  )
}

export function voyagePlan(t: Shipment, decor: number, port: number) {
  if (![-1, 0, 1, 2].includes(decor) || ![-1, 0, 1].includes(port))
    throw Error('Invalid festival destination')
  return route(t, chart(t), start(t), decor, port)
}
export function voyage(t: Shipment, moves: number[]) {
  const map = chart(t)
  const s = replay(t, map, moves)
  const par = budget(t, map),
    done = goal(s.at)
  return {
    ...s,
    map,
    par,
    done,
    port: done ? s.at - 9 : -1,
    decor: done ? s.cargo : -1,
    gold: done && s.cost <= par,
  }
}
