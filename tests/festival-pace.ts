import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Festival, type Legacy } from '../src/festival'
import { festivalRules, nine } from '../src/festival-acts'
import { forecast, growPlan, hint, pollen, wait } from '../src/festival-grow-logic'
import type { FestivalTask, Shipment } from '../src/festival-types'
import { SWAP, voyage, voyagePlan, WAIT } from '../src/festival-voyage-rules'
import { genes, greenhouse, Nursery, varieties } from '../src/nursery'

// One bloom, one story at each gate and all four seasons. Get the collection
// through the same five contracts as a player. Other legal first stories can
// give different specimens.
function starter() {
  const n = new Nursery(1)
  for (let i = 0; i < greenhouse.tasksPerStory; i++) {
    assert.ok(n.select(i))
    for (const [a, b, k] of n.task!.solution) {
      assert.ok(n.choose([a, b, k]))
      assert.ok(n.pollinate())
    }
  }
  assert.equal(n.completed, 1)
  return n.known
}
const minimum: Legacy = {
  known: starter(),
  blooms: 1,
  terraces: 1,
  islands: 1,
  shops: 1,
  invitation: 0,
  parkB: 0,
}
const full: Legacy = {
  known: varieties,
  blooms: 6,
  terraces: 6,
  islands: 4,
  shops: 6,
  invitation: 1,
  parkB: 16,
}
const supports = { minimum, full }
type Support = keyof typeof supports
type Style = 'planned' | 'direct' | 'over'
type Team = { grower: number; courier: number }

// The deliberately slow strategy is a reachability check. Use only legal
// delays and solve from the new weather/phase after the budget runs out.
function sow(t: FestivalTask, slow: boolean) {
  const flower = t.targets[0]
  if (!slow) return growPlan(t, flower)
  const path = [flower]
  for (;;) {
    const q = forecast(t, path)
    if (q.done) return path
    if (q.cost <= q.par && q.legal.includes(wait)) path.push(wait)
    else path.push(forecast(t, [...path, hint]).tip)
  }
}
function sail(t: Shipment, style: Style) {
  if (style === 'over') {
    // Keep the crossing phase unchanged. Repeating a whole cycle is always
    // legal, including after consuming the free waits from the Island Post.
    const path = voyagePlan(t, 0, 0)
    const { map } = voyage(t, path)
    while (voyage(t, path).gold) path.unshift(...map.phase.map(() => WAIT))
    return path
  }
  if (style === 'planned' && t.program === 1) return voyagePlan(t, t.round % 3, t.round % 2)
  return voyagePlan(t, -1, -1)
}

// Solve the arrangement independently of the game's rating function. Require
// all eight links or four pairs, even if the award threshold is lower.
function position(f: Festival, style: Style) {
  if (style === 'direct' || f.program === 1) return 0
  const { cells, order } = f.rating
  const traits = cells.map((c) => genes(c!.flower))
  const parade = f.program === 0
  const route = parade ? order : [0, 8, 1, 7, 2, 6, 3, 5, 4]
  const needed = style === 'planned'
  const selected: number[] = []
  function place(): boolean {
    const k = selected.length
    if (k === route.length) return true
    for (const i of nine) {
      if (selected.includes(i)) continue
      if (parade ? k > 0 : k % 2 === 1) {
        const [a, b, c] = traits[selected[k - 1]],
          [x, y, z] = traits[i]
        const matches = parade ? a !== x && b !== y : b === y && c !== z
        if (matches !== needed) continue
      }
      selected.push(i)
      if (place()) return true
      selected.pop()
    }
    return false
  }
  assert.ok(place())
  let changes = 0
  route.forEach((slot, k) => {
    const old = f.play.layout.indexOf(selected[k])
    if (old === slot) return
    assert.ok(f.swap(slot, old))
    changes++
  })
  return changes
}

function play(f: Festival, program: number, team: Team, props: number, style: Style) {
  assert.ok(f.choose(program))
  assert.ok(f.crew(team.grower, team.courier))
  const actions = {
    flowers: 0,
    water: 0,
    cross: 0,
    gardenWait: 0,
    crossings: 0,
    tideWait: 0,
    exchanges: 0,
    install: 0,
    blueprints: 0,
    recipes: 0,
    builds: 0,
    rehearsals: 0,
    swaps: 0,
  }
  const budget = { days: 0, allowedDays: 0, expenses: 0, allowance: 0, gardenAwards: 0, shippingAwards: 0 }
  const deliveries: string[] = []
  const rehearsals: { seed: number; steps: number; recipes: number; opening: number[] }[] = []
  const slow = style === 'over'
  for (const round of nine) {
    assert.ok(f.begin())
    const path = sow(f.work!.task, slow)
    assert.ok(f.cultivate(path))
    const garden = f.garden!
    assert.equal(garden.done, true)
    actions.flowers++
    for (const m of path.slice(1)) {
      if (m === wait) actions.gardenWait++
      else if (m >= pollen) actions.cross++
      else actions.water++
    }
    budget.days += garden.cost
    budget.allowedDays += garden.par
    budget.gardenAwards += Number(garden.gold)
    const trip = sail(f.shipment!, style)
    assert.ok(f.transport(trip))
    const result = f.delivery!
    assert.equal(result.done, true)
    for (const m of trip) {
      if (m === WAIT) actions.tideWait++
      else if (m === SWAP) actions.exchanges++
      else actions.crossings++
    }
    budget.expenses += result.cost
    budget.allowance += result.par
    budget.shippingAwards += Number(result.gold)
    deliveries.push(`${result.decor}${result.port}`)
    assert.ok(f.install(round))
    actions.install++
    if ((round + 1) % 3) continue
    assert.ok(f.making)
    assert.ok(f.blueprint((props >> f.act) & 1))
    actions.blueprints++
    const recipes = f.studio.next()
    for (const id of recipes) assert.ok(f.produce(id))
    actions.recipes += recipes.length
    assert.ok(f.build())
    actions.builds++
    const p = f.rehearsal!
    for (let i = 0; i < festivalRules.history; i++) {
      const puzzle = f.rehearsal!
      if (puzzle.done) break
      assert.equal(puzzle.back, 0)
      assert.ok(f.step(puzzle.hint))
      actions.rehearsals++
    }
    assert.equal(f.rehearsal!.done, true)
    rehearsals.push({
      seed: f.play.acts[f.act].seed,
      steps: f.play.acts[f.act].steps.length,
      recipes: recipes.length,
      opening: program ? p.board : p.goal,
    })
  }
  actions.swaps = position(f, style)
  assert.ok(f.ready && f.premiere())
  const { matches, stars, medals } = f.rating
  if (style === 'planned') {
    assert.equal(matches.length, [8, 3, 4][program])
    assert.equal(stars, 3)
  }
  if (slow) {
    assert.equal(medals, 0)
    assert.equal(matches.length, 0)
    assert.equal(stars, 1)
  }
  assert.deepEqual(
    f.frame().props,
    [0, 1, 2].map((n) => (props >> n) & 1),
  )
  assert.equal(f.frame().signature, props >> 2)
  const copy = Festival.restore(JSON.parse(JSON.stringify(f.snapshot())), f.support)
  assert.ok(copy.credits() && copy.replay())
  assert.deepEqual(copy.frame(), f.frame())
  assert.ok(f.credits())
  f.free()
  const steps = Object.values(actions).reduce((a, b) => a + b, 0)
  return { program, stars, medals, matches: matches.length, steps, actions, budget, deliveries, rehearsals }
}

function campaign(support: Support, style: Style, team: Team, props: number, legacy = supports[support]) {
  const f = new Festival(legacy)
  const start = { grower: f.play.grower, signature: f.play.signature, accent: f.play.accent }
  const shows = [0, 1, 2].map((p) => play(f, p, team, props, style))
  assert.equal(f.performed, 3)
  const total = (key: 'steps' | 'medals') => shows.reduce((sum, p) => sum + p[key], 0)
  return {
    support,
    style,
    team,
    props,
    start,
    stars: f.total,
    steps: total('steps'),
    medals: total('medals'),
    shows,
  }
}

function summary(support: Support) {
  const planned: ReturnType<typeof campaign>[] = []
  for (const grower of [0, 1])
    for (const courier of [0, 1])
      for (let props = 0; props < 8; props++) {
        planned.push(campaign(support, 'planned', { grower, courier }, props))
      }
  const team = { grower: 0, courier: 0 }
  const direct = campaign(support, 'direct', team, 0)
  const over = campaign(support, 'over', team, 0)
  assert.ok(direct.shows.every((show) => show.stars === 2))
  const range = (nums: number[]) => [Math.min(...nums), Math.max(...nums)]
  const stats = {
    actions: range(planned.map((c) => c.steps)),
    medals: range(planned.map((c) => c.medals)),
    directStars: direct.stars,
    directActions: direct.steps,
    overStars: over.stars,
    overActions: over.steps,
    shows: direct.shows.map((show, i) => {
      const same = planned.map((c) => c.shows[i])
      return {
        program: i,
        actions: range(same.map((s) => s.steps)),
        medals: range(same.map((s) => s.medals)),
        recipes: range(same.map((s) => s.actions.recipes)),
        directStars: show.stars,
        overStars: over.shows[i].stars,
      }
    }),
  }
  console.log(support, JSON.stringify(stats))
  return { stats, runs: [...planned, direct, over] }
}
// Change only one legacy value, replaying the same team, targets and prop
// choices. These are isolated effects, not a second story progression.
function influences() {
  const probe = (legacy: Legacy) => {
    const c = campaign('minimum', 'planned', { grower: 0, courier: 0 }, 0, legacy)
    const sum = (k: keyof (typeof c.shows)[number]['budget']) => c.shows.reduce((n, s) => n + s.budget[k], 0)
    return {
      start: c.start,
      actions: c.steps,
      days: sum('days'),
      allowedDays: sum('allowedDays'),
      expenses: sum('expenses'),
      allowance: sum('allowance'),
      medals: c.medals,
      opening: c.shows.map((s) => s.rehearsals.map((r) => r.opening.join(','))),
    }
  }
  const keys = Object.keys(full) as (keyof Legacy)[]
  return {
    base: probe(minimum),
    ...Object.fromEntries(keys.map((k) => [k, probe({ ...minimum, [k]: full[k] })])),
  }
}

function crossings(legacy: Legacy) {
  let bear = 0,
    raccoon = 0,
    even = 0,
    scent = 0,
    plans = 0,
    awards = 0
  const lengths: number[] = []
  for (const program of [0, 1, 2])
    for (const round of nine) {
      const prices: number[] = []
      for (const flower of [0, 1]) {
        for (const courier of [0, 1]) {
          const t = {
            ...legacy,
            program,
            round,
            grower: 0,
            courier,
            flower,
            targets: [0, 1],
            gardenGold: false,
          }
          const optimal = voyage(t, voyagePlan(t, -1, -1))
          assert.ok(optimal.gold)
          prices.push(optimal.cost)
          for (const decor of [0, 1, 2])
            for (const port of [0, 1]) {
              const plan = voyagePlan(t, decor, port)
              const trip = voyage(t, plan)
              assert.ok(trip.done && trip.decor === decor && trip.port === port)
              plans++
              if (trip.gold) awards++
              lengths.push(plan.length)
            }
        }
        const [a, b] = prices.slice(-2)
        if (a < b) bear++
        else if (a > b) raccoon++
        else even++
      }
      if (prices[0] !== prices[2] || prices[1] !== prices[3]) scent++
    }
  return {
    plans,
    awards,
    minActions: Math.min(...lengths),
    maxActions: Math.max(...lengths),
    bear,
    raccoon,
    even,
    scent,
  }
}
const report = {
  supports,
  minimum: summary('minimum'),
  full: summary('full'),
  influences: influences(),
  crossings: { minimum: crossings(minimum), full: crossings(full) },
}
await mkdir('qa/stage11', { recursive: true })
await writeFile('qa/stage11/pace-festival.json', JSON.stringify(report) + '\n')
