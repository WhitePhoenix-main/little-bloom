import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { SeasonPark } from '../src/park'
import { parks, parkRules, seasonOf, unlockedTool, type Metric } from '../src/park-levels'
import { connects, empty, evaluate, isRoad, maps, required, same, type ParkScore } from '../src/park-rules'
import type { Feature } from '../src/park-types'
import { examples } from './park-plans'

const trials = 24
const seed = 170301
function picker(state: number) {
  return (bag: number[]) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const i = Math.floor((state / 4294967296) * bag.length)
    return bag.splice(i, 1)[0]
  }
}
const draw = picker(seed),
  drawNear = picker(seed + 1)
const sum = (values: number[]) => values.reduce((n, x) => n + x, 0)
const spread = (values: number[]) => {
  assert(values.length)
  const sorted = values.slice().sort((a, b) => a - b)
  const n = sorted.length
  return {
    min: sorted[0],
    median: (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2,
    max: sorted[n - 1],
    sum: sum(sorted),
  }
}
const indices = (cells: Feature[], test: (f: Feature, i: number) => boolean) =>
  cells.flatMap((f, i) => (test(f, i) ? [i] : []))
const price = (board: Feature[]) => sum(board.map((f) => parkRules.cost[f.kind]))
const route = (f: Feature) => (isRoad(f.kind) ? (f.kind === 8 ? 8 + (f.turn % 2) : 1) : 0)
const changedRoads = (a: Feature[], b: Feature[]) => indices(a, (f, i) => route(f) !== route(b[i])).length

// Compare the cost of the same network with different decorations. Pruning
// actual plans is a feasible upper bound, not a search for the global optimum.
function prune(
  index: number,
  b: number,
  from: Feature[],
  valid: (score: ParkScore) => boolean,
  keepPaths = true,
) {
  const plan = from.slice()
  const order = indices(plan, (f) => !!f.kind && (!keepPaths || !isRoad(f.kind))).sort(
    (a, b) => parkRules.cost[plan[b].kind] - parkRules.cost[plan[a].kind],
  )
  let again = true
  while (again) {
    again = false
    for (const i of order) {
      const f = plan[i]
      if (!f.kind) continue
      plan[i] = empty()
      if (valid(evaluate(index, b, plan))) again = true
      else plan[i] = f
    }
  }
  return plan
}
function analyze(index: number, b: number, plan: Feature[]) {
  const score = evaluate(index, b, plan)
  assert.equal(score.stars, 3, parks[index].title[0] + ' ' + b)
  const roadCost = price(plan.filter((f) => isRoad(f.kind)))
  const base = prune(index, b, plan, (s) => s.ready)
  const bonus = prune(index, b, plan, (s) => s.routes && !s.vacant.length && s.special)
  const separate = price(base) + price(bonus) - roadCost
  const union = base.map((f, i) => (f.kind ? f : bonus[i]))
  assert.equal(evaluate(index, b, union).stars, 3)
  const both = prune(index, b, union, (s) => s.stars === 3)
  const gold = prune(index, b, both, (s) => s.stars === 3, false)
  const basic = prune(index, b, base, (s) => s.ready, false)
  assert(price(both) <= separate)
  return {
    gold,
    basic,
    roadCost,
    shared: separate - price(both),
    separate,
    combined: price(both),
    cost: score.cost,
    budgetLeft: parks[index].briefs[b].budget - score.cost,
    tiles: indices(plan, (f) => !!f.kind).length,
    paths: indices(plan, (f) => isRoad(f.kind)).length,
  }
}

const districtPlans = examples.map((plot, i) =>
  plot.map((variants, b) => {
    assert.equal(variants.length, 4)
    assert.equal(new Set(variants.map((v) => v.map(route).join(''))).size, 4)
    return variants.map((plan) => analyze(i, b, plan))
  }),
)
const cheapest = (plans: Feature[][]) => plans.slice().sort((a, b) => price(a) - price(b))[0]
const budgeted = districtPlans.map((plot) => plot.map((list) => cheapest(list.map((x) => x.gold))))
const minimal = districtPlans.map((plot) => plot.map((list) => cheapest(list.map((x) => x.basic))))

// Any secondary plan retaining these exact roads must respect the following
// limits. Saturating the open grass is an optimistic bound per metric, not
// a claim that a single plan can meet every bound at once.
function blocked(index: number, board: Feature[], full: boolean) {
  const b = parks[index].briefs[1]
  const fill = (kind: number) =>
    evaluate(
      index,
      1,
      board.map((f, i) =>
        isRoad(f.kind)
          ? f
          : parks[index].terrain[i] === '.' && unlockedTool(index, kind)
            ? { ...empty(), kind }
            : empty(),
      ),
    ).marks
  const road = fill(0),
    fountain = fill(9),
    lamp = fill(6),
    pond = fill(5)
  const bounds: Partial<Record<Metric, number[]>> = {
    bridges: road.bridges,
    junction: road.junction,
    avenue: road.avenue,
    plaza: fountain.plaza,
    ring: fountain.ring,
    lit: lamp.lit,
    cool: pond.cool,
  }
  const targets = [...required(b.goals), ...(full ? required(b.special) : [])]
  return targets.filter(([k, n]) => bounds[k] && bounds[k]!.length < n).map(([k]) => k)
}

const plans = examples.map(([a, b], index) => {
  const p = parks[index]
  const cross = a.flatMap((x) => b.map((y) => changedRoads(x, y)))
  const reuse = a.map((plan) => {
    const copied = evaluate(index, 1, plan)
    const requiredChanges = blocked(index, plan, false)
    const goldChanges = blocked(index, plan, true)
    if (copied.ready) assert(!requiredChanges.length)
    if (copied.stars === 3) assert(!goldChanges.length)
    return { copied: copied.stars, requiredChanges, goldChanges }
  })
  const briefs = p.briefs.map(({ budget, goals, special }, k) => {
    const data = districtPlans[index][k]
    const refs = examples[index][k]
    const routeEdits = refs.flatMap((v, j) => refs.slice(0, j).map((u) => changedRoads(v, u)))
    return {
      budget,
      goals,
      special,
      cost: data.map((d) => d.cost),
      reserve: data.map((d) => d.budgetLeft),
      basicCost: price(minimal[index][k]),
      efficientCost: price(budgeted[index][k]),
      tiles: spread(data.map((d) => d.tiles)),
      paths: spread(data.map((d) => d.paths)),
      routeEdits: spread(routeEdits),
      shared: spread(data.map((d) => d.shared)),
      separate: sum(data.map((d) => d.separate)),
      combined: sum(data.map((d) => d.combined)),
      roadCost: spread(data.map((d) => d.roadCost)),
    }
  })
  return {
    district: index + 1,
    title: p.title[0],
    season: seasonOf(index),
    exits: p.exits.length,
    grass: p.terrain.filter((t) => t === '.').length,
    briefs,
    copy: reuse,
    acrossBriefs: spread(cross),
  }
})

// For every reference layout, take cumulative non-overlapping samples.
// Move one tile to a formerly empty grass square, or paint in a different
// colour. Undo through SeasonPark so samples always start at the same board.
const changes = ['move', 'road', 'paint'] as const
const groups = [...changes, 'matchedMove', 'alongPath'] as const
const tally = () => ({ attempts: 0, opened: 0, gold: 0, routes: 0, badFacing: 0 })
const counts = () =>
  Object.fromEntries(groups.map((mode) => [mode, Array.from({ length: 3 }, tally)])) as Record<
    (typeof groups)[number],
    ReturnType<typeof tally>[]
  >
const global = counts()
const perturbation = plans.map((p) => ({ district: p.district, briefs: p.briefs.map(counts) }))
function disturb(game: SeasonPark) {
  const { index, brief, level } = game,
    board = game.frame.cells
  const local = perturbation[index].briefs[brief]
  const space = indices(board, (f, i) => !f.kind && level.terrain[i] === '.')
  const initial = game.score.cost
  // A decorative bed can go anywhere free on the lawn. Check with an
  // actual edit and verify that the budget alone decides the third star.
  assert(space.length)
  for (const kind of [2, 3]) {
    assert(game.edit(space[0], kind))
    assert.equal(game.score.stars, initial + parkRules.cost[kind] <= game.request.budget ? 3 : 2)
    assert(game.undo())
  }
  const near = space.filter((i) =>
    maps[index].side[i].some((j, d) => game.score.connected[j] && connects(board[i], board[j], d)),
  )
  function record(mode: keyof typeof local, step: number) {
    const score = game.score
    assert.equal(score.cost, initial)
    for (const log of [global[mode][step], local[mode][step]]) {
      log.attempts++
      log.opened += Number(score.ready)
      log.gold += Number(score.stars === 3)
      log.routes += Number(score.routes)
      log.badFacing += Number(score.vacant.length > 0)
    }
  }
  function restore(actions: number) {
    for (let j = 0; j < actions; j++) assert(game.undo())
    assert.equal(game.score.stars, 3)
    assert(board.every((f, k) => same(f, game.cell(k))))
  }
  for (const mode of changes) {
    const pool = indices(board, (f) => (mode === 'road' ? f.kind === 1 : !!f.kind && !isRoad(f.kind)))
    for (let trial = 0; trial < trials; trial++) {
      const from = pool.slice(),
        to = space.slice()
      const n = Math.min(3, from.length, mode === 'paint' ? 3 : to.length)
      const origins: number[] = []
      for (let j = 0; j < n; j++) {
        const i = draw(from),
          f = board[i]
        if (mode === 'paint') assert(game.edit(i, f.kind, f.turn, (f.style + 1 + draw([0, 1])) % 3))
        else assert(game.move(i, draw(to)))
        record(mode, j)
        if (mode === 'move' && j < near.length) {
          record('matchedMove', j)
          origins.push(i)
        }
      }
      restore(n)
      if (!origins.length) continue
      // Move the same objects, this time preserving access to a path.
      // Some reference boards do not have three such destinations.
      const places = near.slice()
      let actions = 0
      for (const [j, i] of origins.entries()) {
        const f = board[i],
          dest = drawNear(places)
        assert(game.move(i, dest))
        actions++
        const turn = game.orient(dest, f.kind, f.turn)
        if (turn !== f.turn) {
          assert(game.edit(dest, f.kind, turn, f.style))
          actions++
        }
        assert(!game.score.vacant.length)
        record('alongPath', j)
      }
      restore(actions)
    }
  }
}

// Reuse colours and orientation when they have no effect on the targets.
function matches(a: Feature, b: Feature) {
  if (a.kind !== b.kind) return false
  if (a.kind === 8) return route(a) === route(b)
  if (a.kind === 4 || a.kind === 7) return a.turn === b.turn
  if (a.kind === 2 || a.kind === 3) return a.style === b.style
  return true
}
const edits = (a: Feature[], b: Feature[]) => indices(a, (f, i) => !matches(f, b[i])).length

// Keep useful objects and prefer one exchange over two separate moves.
// The editor requires erasing an occupied tile before replacing its type.
function build(game: SeasonPark, plan: Feature[]) {
  let moves = 0,
    erased = 0,
    placed = 0,
    adjusted = 0
  if (game.hasWork) {
    for (const [i, want] of plan.entries()) {
      if (!want.kind || matches(want, game.cell(i))) continue
      const candidates = indices(game.frame.cells, (f, j) => matches(want, f) && !matches(f, plan[j]))
      if (!candidates.length) continue
      const from = candidates.find((j) => matches(game.cell(i), plan[j])) ?? candidates[0]
      assert(game.move(from, i))
      moves++
    }
  }
  for (const [i, f] of plan.entries()) {
    const old = game.cell(i)
    if (matches(old, f)) continue
    if (old.kind === f.kind) {
      if (f.kind === 2 || f.kind === 3) {
        assert(game.edit(i, f.kind, old.turn, f.style))
        adjusted++
      } else {
        for (let r = 0; r < 3 && !matches(game.cell(i), f); r++) {
          assert(game.rotate(i))
          adjusted++
        }
      }
    } else {
      if (old.kind) {
        assert(game.edit(i, 0))
        erased++
      }
      if (f.kind) {
        assert(game.edit(i, f.kind, f.turn, f.style))
        placed++
      }
    }
  }
  assert.equal(edits(game.frame.cells, plan), 0)
  return { moves, erased, placed, adjusted, edits: moves + erased + placed + adjusted }
}
function decorate(index: number, board: Feature[]) {
  const accents = [2, 3, 5].filter((k) => unlockedTool(index, k))
  return board.map((f, i) =>
    f.kind || parks[index].terrain[i] !== '.'
      ? f
      : { kind: accents[i % accents.length], turn: 0, style: i % 3 },
  )
}
function play(name: string, reference = -1) {
  const game = new SeasonPark()
  const log = []
  for (let i = 0; i < parks.length; i++) {
    const first = price(minimal[i][1]) < price(minimal[i][0]) ? 1 : 0
    const briefs = name === 'story' ? [first] : [0, 1]
    for (const b of briefs) {
      assert(game.select(i, b))
      let plan = budgeted[i][b]
      if (name === 'story' || name === 'mandatory') plan = minimal[i][b]
      if (name === 'decor') plan = decorate(i, plan)
      if (reference >= 0) plan = examples[i][b][reference]
      let copyScore: number | null = null,
        routeChanges = 0
      if (name === 'reuse' && b === 1) {
        assert(game.copy())
        const old = game.frame.cells
        copyScore = game.score.stars
        const choices = [...examples[i][b], plan]
        choices.sort((x, y) => edits(old, x) - edits(old, y))
        plan = copyScore === 3 ? old : choices[0]
        routeChanges = changedRoads(old, plan)
      }
      const changed = build(game, plan)
      assert(game.open(), name + ' ' + i + ' ' + b)
      assert.equal(game.walkPaths().length, parks[i].exits.length)
      const { cost, stars, special } = game.score
      if (reference >= 0 || name === 'reuse' || name === 'economy') assert.equal(stars, 3)
      const budget = game.request.budget
      log.push({
        district: i + 1,
        brief: b,
        stars,
        cost,
        budget,
        special,
        ...changed,
        copyScore,
        routeChanges,
        actions: changed.edits + Number(copyScore !== null),
      })
      if (reference >= 0) disturb(game)
    }
  }
  assert.equal(game.solved, parks.length)
  assert.equal(game.designs, log.length)
  const restored = SeasonPark.restore(game.snapshot())
  assert.deepEqual(restored.snapshot(), game.snapshot())
  assert.equal(restored.total, game.total)
  return {
    name,
    designs: game.designs,
    stars: game.total,
    cost: sum(log.map((r) => r.cost)),
    overBudget: log.filter((r) => r.cost > r.budget).length,
    special: log.filter((r) => r.special).length,
    actions: spread(log.map((r) => r.actions)),
    log,
  }
}
const campaigns = ['story', 'mandatory', 'economy', 'decor', 'reuse'].map((name) => play(name))
for (let k = 0; k < 4; k++) campaigns.push(play('reference' + (k + 1), k))

const aggregate = (rows: typeof plans) => {
  const briefs = rows.flatMap((row) => row.briefs)
  const project = rows.flatMap((row) => row.copy)
  const reserves = briefs.flatMap((b) => b.reserve)
  const combined = briefs.reduce((n, b) => n + b.combined, 0)
  const separate = briefs.reduce((n, b) => n + b.separate, 0)
  const edits = (name: string) =>
    sum(
      campaigns
        .find((c) => c.name === name)!
        .log.filter((r) => rows.some((p) => p.district === r.district))
        .map((r) => r.actions),
    )
  return {
    plans: reserves.length,
    storyEdits: edits('story'),
    economyEdits: edits('economy'),
    targets: new Set(briefs.flatMap((b) => [...Object.keys(b.goals), ...Object.keys(b.special)])).size,
    reserve: spread(reserves),
    noReserve: reserves.filter((v) => !v).length,
    affordBed: reserves.filter((v) => v >= parkRules.cost[2]).length,
    affordTree: reserves.filter((v) => v >= parkRules.cost[3]).length,
    separate,
    combined,
    shared: separate - combined,
    savingsAgainstDearest: sum(briefs.map((b) => Math.max(...b.cost) - Math.min(...b.cost))),
    copyCases: project.length,
    copyReady: project.filter((c) => c.copied).length,
    needRoads: project.filter((c) => c.requiredChanges.length).length,
    needRoadsGold: project.filter((c) => c.goldChanges.length).length,
    sameNetwork: rows.filter((r) => !r.acrossBriefs.min).map((p) => p.district),
  }
}
const seasons = [...new Set(plans.map((x) => x.season))].map((s) =>
  aggregate(plans.filter((x) => x.season === s)),
)
const total = aggregate(plans)
const report = { seed, trials, total, seasons, campaigns, plans, changes: global, perturbation }
await mkdir('qa/stage10', { recursive: true })
await writeFile('qa/stage10/pace-park.json', JSON.stringify(report, null, 2) + '\n')
console.table(
  campaigns.map(({ name, designs, stars, cost, overBudget, special, actions }) => ({
    name,
    designs,
    stars,
    cost,
    overBudget,
    special,
    actions: actions.sum,
  })),
)
console.log(total, global)
