import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

type Cross = [left: number, right: number, trait: number]
type Mode = 'open' | 'kin' | 'relay' | 'cycle' | 'kin-relay' | 'kin-cycle' | 'relay-cycle'
type Order = { sources: number[]; goals: number[]; mode: Mode; offset: number }
type Plan = [
  mode: Mode,
  length: number,
  targets: number,
  stock: number,
  offset?: number,
  fixed?: Pick<Order, 'sources' | 'goals'>,
]

// Teach each transfer first, then combine two decisions to make cultivar 16.
const lessons: [number[], number[], Cross[]][] = [
  [[0, 10, 13], [2], [[0, 10, 1]]],
  [[2, 16, 10], [18], [[2, 16, 0]]],
  [[18, 9, 17], [19], [[18, 9, 2]]],
  [
    [19, 10, 9],
    [16],
    [
      [19, 9, 1],
      [17, 10, 2],
    ],
  ],
  [
    [16, 0, 11],
    [1, 18],
    [
      [0, 11, 2],
      [16, 11, 1],
    ],
  ],
]

// Five orders per story. Give each new rule a shorter first exercise.
// prettier-ignore
const plans:Plan[][]=[
  [['open',2,2,3],['open',3,2,3],['open',3,2,4],['open',3,3,3],['open',4,3,4]],
  [['kin',1,1,3],['kin',2,1,4],['kin',3,2,3],['kin',3,2,4],['kin',4,3,4]],
  [['relay',2,2,3],['relay',3,2,3],['relay',3,2,4],['relay',4,3,3],['relay',5,3,3]],
  [['cycle',2,1,3,0],['cycle',3,2,3,1],['cycle',3,2,4,2],['cycle',4,3,4,0],['cycle',5,3,4,2]],
  [['open',4,3,3],['kin',4,2,4],['relay',4,3,4],['cycle',5,3,4,1],['kin',5,3,4]],
  [['kin-relay',3,2,4],['kin-relay',4,3,4],['kin-relay',4,2,4],['kin-relay',5,3,4],['kin-relay',6,4,4]],
  [['kin-cycle',3,2,4,0],['kin-cycle',4,3,4,2],['kin-cycle',4,2,4,1],['kin-cycle',5,3,5,0],['kin-cycle',6,4,4,2]],
  [['relay-cycle',3,2,3,0],['relay-cycle',4,2,4,1],['relay-cycle',5,3,4,2],['relay-cycle',6,3,4,0],['relay-cycle',7,4,4,1]],
  [['kin',5,4,4],['relay',5,4,4],['cycle',6,4,4,1],['kin-relay',6,3,4],['kin-cycle',7,4,5,2]],
  [['relay',6,4,4],['kin-relay',6,3,4],['kin-cycle',7,3,4,0],['relay-cycle',7,4,4,2],['kin-relay',8,4,4]],
  [['cycle',6,4,4,0],['kin-relay',7,4,4],['relay-cycle',8,4,4,2],['kin-cycle',8,4,4,1],
    ['relay-cycle',9,4,4,1,{sources:[11,4,15,16],goals:[3,21,8,6]}]],
]

const ids = Array.from({ length: 24 }, (_, i) => i)
// Restrict the entire product of source traits, including off-route results,
// so even improvised crosses cannot spoil the late requests in earlier stories.
const premieres = new Map([
  [21, 28],
  [20, 31],
  [6, 37],
  [7, 37],
  [14, 47],
  [15, 56],
])
const traits = ids.map((i) => [i >> 3, (i >> 1) & 3, i & 1])
const weights = [8, 2, 1]
const child = ([a, b, t]: Cross) => a + (traits[b][t] - traits[a][t]) * weights[t]
const pair = ([a, b]: Cross) => Math.min(a, b) * 24 + Math.max(a, b)
const common = (a: number, b: number) => traits[a].filter((v, t) => traits[b][t] === v).length
const bit = (id: number) => 1 << id
const mask = (values: number[]) => values.reduce((m, id) => m | bit(id), 0)
function count(m: number) {
  let total = 0
  for (; m; m &= m - 1) total++
  return total
}
const recipes = ids.map((a) =>
  ids.map((b) => {
    const crosses: Cross[] = [
      [a, b, 0],
      [a, b, 1],
      [a, b, 2],
    ]
    return crosses
      .map((cross) => ({ id: child(cross), cross, pair: pair(cross), kin: common(a, b) === 1 }))
      .filter((r) => r.id !== a && r.id !== b)
  }),
)

function options(order: Order, stock: number[], owned: number, banned?: Map<number, number>) {
  const { mode, offset, sources } = order
  const kin = mode.includes('kin')
  const prev = mode.includes('relay') && stock.length > sources.length ? stock.at(-1)! : -1
  const trait = mode.includes('cycle') ? (offset + stock.length - sources.length) % 3 : -1
  const result = new Map<number, Cross>()
  for (const a of stock)
    for (const b of stock) {
      if (prev >= 0 && a !== prev && b !== prev) continue
      for (const r of recipes[a][b]) {
        if (owned & bit(r.id) || (kin && !r.kin) || (trait >= 0 && r.cross[2] !== trait)) continue
        if (result.has(r.id) || banned?.get(r.id) === r.pair) continue
        result.set(r.id, r.cross)
      }
    }
  return result
}

// A breadth-first layer shares the allowed cycle trait. At that depth, a
// future depends only on the stock and, for relay, the newest cultivar.
type State = { stock: number[]; owned: number; route: Cross[]; paths: number; first: number }
function solve(order: Order, limit: number, banned?: Map<number, number>) {
  const { sources, goals, mode } = order
  const relay = mode.includes('relay')
  const goal = mask(goals)
  let layer: State[] = [{ stock: sources, owned: mask(sources), route: [], paths: 1, first: 0 }]
  let nodes = 0
  for (let turn = 1; turn <= limit; turn++) {
    const next = new Map<number, State>()
    let solution: Cross[] | undefined
    let paths = 0,
      first = 0
    for (const s of layer) {
      if (++nodes > 15000) return
      for (const [id, cross] of options(order, s.stock, s.owned, banned)) {
        const owned = s.owned | bit(id)
        const missing = goal & ~owned
        if (!missing) {
          solution ??= [...s.route, cross]
          paths += s.paths
          first |= s.first || bit(id)
          if (banned) return { solution, paths, first: count(first), nodes }
          continue
        }
        if (solution || count(missing) > limit - turn) continue
        const key = relay ? owned * 24 + id : owned
        const prev = next.get(key)
        if (prev) {
          prev.paths += s.paths
          prev.first |= s.first
        } else
          next.set(key, {
            owned,
            stock: [...s.stock, id],
            route: [...s.route, cross],
            paths: s.paths,
            first: s.first || bit(id),
          })
      }
    }
    if (solution) return { solution, paths, first: count(first), nodes }
    layer = [...next.values()]
    if (!layer.length) return
  }
}

function inspect(order: Order, length: number, manual?: Cross[]) {
  const result = solve(order, length)
  if (!result || result.solution.length !== length) return
  const { paths, first, nodes } = result
  const solution = manual ?? result.solution
  const { sources, goals, mode } = order
  const banned = new Map<number, number>()
  const branching: number[] = []
  const effects = { kin: 0, relay: 0, cycle: 0 }
  const stock = sources.slice()
  for (const cross of solution) {
    const output = child(cross)
    const owned = mask(stock)
    const possible = options(order, stock, owned)
    if (!possible.has(output)) return
    branching.push(possible.size)
    for (const rule of ['kin', 'relay', 'cycle'] as const) {
      if (!mode.includes(rule)) continue
      const relaxed = (mode
        .split('-')
        .filter((m) => m !== rule)
        .join('-') || 'open') as Mode
      effects[rule] += options({ ...order, mode: relaxed }, stock, owned).size - possible.size
    }
    stock.push(output)
    if (goals.includes(output)) banned.set(output, pair(cross))
  }
  if (banned.size !== goals.length) return
  if (mode !== 'open' && mode.split('-').some((r) => effects[r as keyof typeof effects] === 0)) return
  // Change the unordered pair for every goal on one complete alternate run.
  // Swapping the parents never counts as a second recipe.
  const alt = solve(order, length + 2, banned)
  if (!alt) return
  return {
    order: { ...order, solution },
    stats: { length, paths, first, nodes, branching, effects, alternate: alt.solution },
  }
}

// A rename of shapes, colors or scents alone cannot create a new puzzle.
function permutations(xs: number[]): number[][] {
  return xs.length
    ? xs.flatMap((x) => permutations(xs.filter((i) => i !== x)).map((rest) => [x, ...rest]))
    : [[]]
}
const transforms = permutations([0, 1, 2]).flatMap((shapes) =>
  permutations([0, 1, 2, 3]).flatMap((colors) =>
    [0, 1].map((swap) => traits.map(([s, c, p]) => 8 * shapes[s] + 2 * colors[c] + (p ^ swap))),
  ),
)
function key({ sources, goals }: Order) {
  let min = Infinity
  for (const map of transforms) {
    const k = mask(sources.map((i) => map[i])) * 2 ** 24 + mask(goals.map((i) => map[i]))
    min = Math.min(min, k)
  }
  return min
}
const used = new Set<number>()
const requested = ids.map(() => 0)
type Puzzle = NonNullable<ReturnType<typeof inspect>>
const puzzles: Puzzle[] = []
function add(p: Puzzle) {
  const { sources, goals, mode } = p.order
  const { length, nodes, paths, first, branching, alternate } = p.stats
  const signature = key(p.order)
  assert.ok(!used.has(signature))
  if (puzzles.length) {
    assert.ok(puzzles.at(-1)!.order.goals.includes(sources[0]))
    assert.ok(p.order.solution.some(([a, b]) => a === sources[0] || b === sources[0]))
  }
  used.add(signature)
  goals.forEach((i) => requested[i]++)
  puzzles.push(p)
  console.log(
    puzzles.length,
    mode,
    length,
    nodes,
    paths,
    first,
    branching.join('/'),
    alternate.length,
    sources.join(','),
    goals.join(','),
  )
}

function design([mode, length, targets, stock, offset = 0, fixed]: Plan, index: number) {
  if (fixed) {
    const puzzle = inspect({ ...fixed, mode, offset }, length)
    assert.ok(puzzle && fixed.sources.length === stock && fixed.goals.length === targets)
    return puzzle
  }
  let seed = 127213 + 391517 * index
  function draw<T>(values: T[]): T {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return values[Math.floor((seed * values.length) / 4294967296)]
  }
  const preceding = puzzles.at(-1)!.order.goals
  let best: Puzzle | undefined
  let score = -Infinity,
    qualified = 0
  const allowed = ids.filter((i) => (premieres.get(i) ?? 0) <= index)
  const debut = ids.filter((i) => premieres.get(i) === index + 1)
  for (let trial = 0; trial < (length === 8 ? 12000 : 30000); trial++) {
    const sources = [draw(preceding)]
    while (sources.length < stock) sources.push(draw(allowed.filter((i) => !sources.includes(i))))
    const possible = ids.filter(
      (i) => !sources.includes(i) && traits[i].every((v, t) => sources.some((s) => traits[s][t] === v)),
    )
    if (
      possible.length < length ||
      possible.some((i) => (premieres.get(i) ?? 0) > index + 1) ||
      debut.some((i) => !possible.includes(i))
    )
      continue
    const goals = debut.slice()
    while (goals.length < targets) {
      const rest = possible.filter((i) => !goals.includes(i))
      const distant = rest.filter((i) => sources.every((s) => common(i, s) < 2))
      goals.push(draw(distant.length && goals.length < length - targets ? distant : rest))
    }
    const candidate = inspect({ sources, goals, mode, offset }, length)
    if (!candidate) continue
    const { paths, first, branching, alternate } = candidate.stats
    if (branching.filter((n) => n > 1).length < Math.ceil(length / 2)) continue
    if (branching[0] > (mode.includes('relay') ? 13 : 10)) continue
    if (length > 1 && paths < 2) continue
    if (used.has(key(candidate.order))) continue
    const coverage = goals.reduce((total, id) => total + 1 / (1 + requested[id]), 0)
    const links = candidate.order.solution.some(([a, b]) => a === sources[0] || b === sources[0])
    if (!links) continue
    const rating =
      10 * coverage +
      2 * Number(first > 1) +
      Number(alternate.length === length) -
      Math.abs(branching[0] - 5) * 0.24 -
      Math.log2(paths) * 0.36 +
      Math.log2(candidate.stats.nodes) * 0.38
    if (rating > score) {
      score = rating
      best = candidate
    }
    if (++qualified === 12) break
  }
  assert.ok(
    best,
    'Missing order ' + (index + 1) + ' ' + JSON.stringify([mode, length, targets, stock, offset]),
  )
  return best
}

for (const [sources, goals, route] of lessons) {
  const tutorial = inspect({ sources, goals, mode: 'open', offset: 0 }, route.length, route)
  assert.ok(tutorial)
  add(tutorial)
}
for (const plan of plans.flat()) add(design(plan, puzzles.length))
assert.ok(requested.every((x) => x > 0))
console.log('Orders per cultivar', requested.join(','))
await mkdir('qa/stage6', { recursive: true })
await writeFile(
  'src/crosses.json',
  '[\n' + puzzles.map(({ order }) => '  ' + JSON.stringify(order)).join(',\n') + '\n]\n',
)
const report = puzzles.map(({ order, stats }, i) => ({
  id: i + 1,
  story: Math.floor(i / 5) + 1,
  mode: order.mode,
  targets: order.goals.length,
  premieres: order.goals.filter((n) => premieres.get(n) === i + 1),
  ...stats,
}))
await writeFile('qa/stage6/difficulty.json', JSON.stringify(report, null, 2) + '\n')
