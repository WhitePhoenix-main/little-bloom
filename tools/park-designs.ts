// Offline balance harness. No reference gardens are bundled in the client.
import { mkdirSync, writeFileSync } from 'node:fs'
import { parks, parkRules, type Metric } from '../src/park-levels'
import { evaluate, maps, empty, required, connects, isRoad, isGate } from '../src/park-rules'
import type { Feature } from '../src/park-types'

let seed = 0
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
function pick<T>(v: T[]) {
  return v[Math.floor(random() * v.length)]
}
const code = (f: Feature) => String.fromCharCode(65 + f.kind * 12 + f.turn * 3 + f.style)
const cell = (k: number, t = 0): Feature => ({ kind: k, turn: t, style: Math.floor(random() * 3) })
const features: Record<Metric, number[]> = {
  beds: [2],
  trees: [3],
  seats: [4],
  hues: [2],
  garden: [2],
  shade: [3, 4],
  shore: [2, 5],
  hives: [10, 2],
  grove: [3],
  view: [4, 5],
  tea: [7],
  picnic: [7, 4],
  cool: [5],
  lamps: [6],
  lit: [6],
  plaza: [9],
  bridges: [],
  pair: [4],
  ring: [],
  avenue: [],
  warm: [4, 6],
  colours: [3],
  orchard: [7, 3],
  junction: [],
  lakes: [5],
  beacons: [6, 5],
  perfume: [4, 2],
  winter: [6, 3],
}
function paths(index: number, b: number, round: number) {
  const p = parks[index],
    { side, around } = maps[index],
    t = p.terrain
  const goals = { ...p.briefs[b].goals, ...p.briefs[b].special }
  const cells = t.map(empty)
  const lawn = t.flatMap((v, i) => (v === '.' ? [i] : []))
  const rivers = t.flatMap((v, i) => (v === '~' ? [i] : []))
  const waypoints: number[] = []
  const path = (i: number, d = 0) => {
    if (t[i] === '~') cells[i] = cell(8, d % 2)
    if (t[i] === '.') cells[i] = cell(1)
  }
  if (goals.ring) {
    const centres = lawn.filter(
      (i) => around[i].length === 8 && around[i].every((j) => t[j] === '.' || isGate(t[j])),
    )
    if (!centres.length) return
    const c = pick(centres)
    cells[c] = cell(9)
    for (const j of around[c]) path(j)
    waypoints.push(pick(around[c]))
  }
  for (let n = 0; n < (goals.bridges ?? 0); n++) {
    const choices = rivers.filter(
      (i) =>
        !cells[i].kind &&
        [0, 1].some((d) => [d, d + 2].every((k) => t[side[i][k]] === '.' || isGate(t[side[i][k]]))),
    )
    if (!choices.length) return
    const i = pick(choices)
    const d = [0, 1].find((d) => [d, d + 2].every((k) => t[side[i][k]] === '.' || isGate(t[side[i][k]])))!
    path(i, d)
    path(side[i][d])
    path(side[i][d + 2])
    waypoints.push(i)
  }
  if (round % 3 !== 0 || goals.plaza || goals.junction || goals.lit || goals.avenue) {
    for (let k = 0; k < 1 + (round % 3); k++) {
      const i = pick(lawn)
      if (cells[i].kind === 0) waypoints.push(i)
    }
  }
  const targets = [...p.exits, ...waypoints].map((i) => ({ i, n: random() })).sort((a, b) => a.n - b.n)
  for (const { i: goal } of targets) {
    const cost = t.map((v, i) => (isRoad(cells[i].kind) ? 0.18 : v === '~' ? 3 : 1 + random() * 1.8))
    const prev = t.map(() => -1),
      dist = t.map(() => Infinity),
      used = t.map(() => false)
    dist[p.entry] = 0
    for (;;) {
      let u = -1
      for (let i = 0; i < t.length; i++) if (!used[i] && dist[i] < (u === -1 ? Infinity : dist[u])) u = i
      if (u < 0) return
      if (u === goal) break
      used[u] = true
      for (let d = 0; d < 4; d++) {
        const v = side[u][d]
        if (v < 0 || t[v] === '#' || t[v] === 'x' || cells[v].kind === 9 || !connects(cells[u], cells[v], d))
          continue
        if (t[u] === '~' && prev[u] !== side[u][(d + 2) % 4]) continue
        if (t[u] === '~' && t[v] === '~') continue
        if (dist[v] > dist[u] + cost[v]) {
          dist[v] = dist[u] + cost[v]
          prev[v] = u
        }
      }
    }
    for (let j = goal; j !== p.entry; j = prev[j])
      if (!cells[j].kind) path(j, Math.abs(j - prev[j]) === 1 ? 1 : 0)
  }
  return cells
}
function trial(i: number, b: number, r: number) {
  const cells = paths(i, b, r)
  if (!cells) return
  const p = parks[i],
    { side } = maps[i],
    brief = p.briefs[b],
    target = [...required(brief.goals), ...required(brief.special)]
  const first = evaluate(i, b, cells)
  if (
    !first.routes ||
    target.some(
      ([k, v]) => ['junction', 'bridges', 'avenue', 'ring'].includes(k) && first.marks[k].length < v,
    )
  )
    return
  const types = [...new Set(target.flatMap(([k]) => features[k]))]
  const slots = p.terrain.flatMap((t, j) => (t === '.' && !cells[j].kind ? [j] : []))
  const near = slots.filter((j) => side[j].some((k) => first.connected[k]))
  if (near.length < 3) return
  if (
    target.some(
      ([k, v]) =>
        k === 'plaza' &&
        near.filter((j) => side[j].filter((n) => first.connected[n]).length >= parkRules.plazaSides).length <
          v,
    )
  )
    return
  function quality() {
    const q = evaluate(i, b, cells!)
    let result = q.cost
    for (const [k, n] of target) {
      result += Math.max(0, n - q.marks[k].length) * 56
      for (const f of features[k])
        if (f !== 5 || !p.terrain.includes('~')) {
          const count = cells!.filter((c) => c.kind === f).length
          result +=
            Math.max(
              0,
              (['garden', 'grove', 'hues', 'colours', 'orchard', 'winter'].includes(k)
                ? n
                : k === 'pair'
                  ? n * 2
                  : 1) - count,
            ) * 4
        }
    }
    return result
  }
  let value = quality(),
    best: Feature[] | undefined
  const iterations = 620 + 140 * Math.floor(i / 4)
  for (let it = 0; it < iterations; it++) {
    const k = random() < 0.36 ? 0 : pick(types)
    const j = pick(k === 4 || k === 7 || random() < 0.83 ? near : slots)
    const before = cells[j]
    const faces = side[j].flatMap((n, d) => (first.connected[n] ? [d] : []))
    const turn = k === 4 || k === 7 ? pick(faces) : k === 9 ? 0 : Math.floor(random() * 4)
    cells[j] = k ? cell(k, turn) : empty()
    const alt = quality(),
      temp = 10 * (1 - it / iterations) ** 2 + 0.36
    if (alt <= value || random() < Math.exp((value - alt) / temp)) {
      value = alt
      if (
        alt < 90 &&
        (!best || value < evaluate(i, b, best).cost) &&
        evaluate(i, b, cells).ready &&
        evaluate(i, b, cells).special
      )
        best = cells.slice()
    } else cells[j] = before
  }
  return best
}
function generate(i: number, b: number) {
  const result: Feature[][] = []
  seed = 101 + 73791 * i + 1337 * b
  const rounds = Number(process.env.ROUNDS ?? (i === 13 && b === 1 ? 350 : 115))
  for (let r = 0; r < rounds; r++) {
    const cells = trial(i, b, r)
    if (!cells) continue
    const prev = result.findIndex((plan) => plan.every((c, j) => isRoad(c.kind) === isRoad(cells[j].kind)))
    if (prev < 0) result.push(cells)
    else if (evaluate(i, b, cells).cost < evaluate(i, b, result[prev]).cost) result[prev] = cells
    if (result.length >= 8 && r >= 15 && result.filter((c) => evaluate(i, b, c).stars === 3).length >= 4)
      break
  }
  result.sort((a, c) => evaluate(i, b, a).cost - evaluate(i, b, c).cost)
  console.log(
    i,
    b,
    'budget',
    parks[i].briefs[b].budget,
    'paths',
    result.length,
    result
      .slice(0, 6)
      .map((c) => evaluate(i, b, c).cost)
      .join(' '),
  )
  return result.slice(0, 4).map((board) => board.map(code).join(''))
}
const trials = parks.map((_, i) => [generate(i, 0), generate(i, 1)])
mkdirSync('qa/stage10', { recursive: true })
writeFileSync('qa/stage10/designs.json', JSON.stringify(trials, null, 2) + '\n')
