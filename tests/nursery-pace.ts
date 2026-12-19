import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import {
  Nursery,
  genes,
  greenhouse,
  hybrid,
  optionsFor,
  requests,
  stories,
  storyOf,
  varieties,
  type Cross,
  type Request,
} from '../src/nursery'
import proofs from '../qa/stage6/difficulty.json' with { type: 'json' }

const trials = 17
const policies = [
  { name: 'guided', depth: 0, extra: 0, undoBudget: 0 },
  { name: 'twoPreviews', depth: 1, extra: 3, undoBudget: 2 },
  { name: 'direct', depth: 1, extra: 2, undoBudget: 2 },
  { name: 'warned', depth: 1, extra: 2, undoBudget: 2 },
  { name: 'collector', depth: 1, extra: 3, undoBudget: 3 },
  { name: 'planner', depth: 3, extra: 0, undoBudget: 8 },
] as const
type Style = (typeof policies)[number] | { name: 'answer' | 'alternate' }
const { requiredBlooms, tasksPerStory, recipesPerVariety } = greenhouse
const catalog = (n: Nursery) => ({ known: n.known.length, mastered: n.mastered })
const family = ([a, b]: Cross) => Math.min(a, b) * varieties.length + Math.max(a, b)
const similarity = varieties.map((a) =>
  varieties.map((b) => genes(a).filter((value, i) => value === genes(b)[i]).length),
)

// Each offspring is one decision, even if it has several possible recipes.
// Only the collector also checks the journal to favour a new parent pair.
function offspring(task: Request, pool: number[], journal?: Nursery) {
  const found = new Map<number, Cross>()
  for (const cross of optionsFor(task, pool)) {
    const id = hybrid(cross)
    if (!found.has(id)) found.set(id, cross)
    else if (journal) {
      const used = journal.recipes(id).map(family)
      if (used.includes(family(found.get(id)!)) && !used.includes(family(cross))) found.set(id, cross)
    }
  }
  return found
}

// Use only visible goal traits, available stock and the displayed shortest
// length. A bot can miss a necessary detour beyond its horizon.
function rate(task: Request, pool: number[], id: number, depth: number, remaining: number): number {
  const next = [...pool, id]
  const pending = task.goals.filter((n) => !next.includes(n))
  if (pending.length > remaining) return -Infinity
  if (!pending.length) return 100
  const gain = task.goals.includes(id) ? 15 : Math.max(...pending.map((n) => similarity[id][n]))
  if (depth === 1) return gain
  let best = -Infinity
  for (const child of offspring(task, next).keys())
    best = Math.max(best, rate(task, next, child, depth - 1, remaining - 1))
  return gain + 0.75 * best
}

function play(n: Nursery, style: Style, seed: number) {
  const { index } = n
  const task = n.task!
  const row = {
    id: index + 1,
    story: storyOf(index) + 1,
    par: task.solution.length,
    crosses: 0,
    undos: 0,
    hints: 0,
    rewoundByHint: 0,
    blocked: 0,
    warnings: 0,
    choices: 0,
    comparisons: 0,
    discoveries: 0,
    newRecipes: 0,
  }
  const tried = new Set<string>()
  let state = (seed + 1) * 897013 + index * 7919
  function draw(count: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor((state * count) / 4294967296)
  }
  while (!n.won) {
    assert.ok(row.crosses + row.undos < 120, 'No progress on order ' + row.id)
    const before = n.run.moves.length
    const pool = n.pool
    const options = offspring(task, pool, style.name === 'collector' ? n : undefined)
    if (options.size === 0) row.blocked++
    if (options.size > 1) row.choices++
    if (!('depth' in style)) {
      // Separate controls for the two verified complete routes.
      const route = style.name === 'answer' ? task.solution : proofs[index].alternate
      assert.ok(n.choose(route[before] as Cross))
    } else if (row.undos >= style.undoBudget) {
      assert.ok(n.acceptHint(), 'Hint failed on order ' + row.id)
      row.rewoundByHint += before - n.run.moves.length
      row.hints++
    } else {
      const known = n.known
      const limit = row.par + style.extra - before - 1
      let best = -Infinity
      const shortlist: number[] = []
      const evaluated = [...options].filter(([id]) => !tried.has([...pool, id].join()))
      // Compare two legal forecasts. The first tutorial starts preselected.
      if (style.name === 'twoPreviews') {
        if (index === 0 && before === 0) evaluated.splice(0, evaluated.length, [n.preview, n.pair])
        while (evaluated.length > 2) evaluated.splice(draw(evaluated.length), 1)
      }
      row.comparisons += evaluated.length
      for (const [id, pair] of evaluated) {
        if (style.name === 'warned') {
          assert.ok(n.choose(pair))
          if (n.deadEnd) {
            row.warnings++
            continue
          }
        }
        let score = rate(task, pool, id, style.depth, limit)
        if (style.name === 'collector') {
          const recipes = n.recipes(id)
          if (!known.includes(id)) score += 20
          if (recipes.length < recipesPerVariety && !recipes.some((r) => family(r) === family(pair)))
            score += 3
        }
        if (!Number.isFinite(score) || score < best) continue
        if (score > best) shortlist.length = 0
        shortlist.push(id)
        best = score
      }
      if (!shortlist.length) {
        assert.ok(n.undo(), 'Exhausted options on order ' + row.id)
        row.undos++
        continue
      }
      const id = shortlist[draw(shortlist.length)]
      tried.add([...pool, id].join())
      assert.ok(n.choose(options.get(id)!))
    }
    const result = n.pollinate()
    assert.ok(result)
    row.crosses++
    row.newRecipes += Number(result.added)
    row.discoveries += Number(result.fresh)
  }
  const length = n.run.moves.length
  assert.equal(length, row.crosses - row.undos - row.rewoundByHint)
  assert.ok(length >= row.par)
  return { ...row, length, stars: n.stars, ...catalog(n) }
}

type Performance = ReturnType<typeof play>
function summarize(rows: Performance[]) {
  const sum = (k: keyof Performance) => rows.reduce((s, r) => s + r[k], 0)
  return {
    crosses: sum('crosses'),
    stepsKept: sum('length'),
    undos: sum('undos'),
    rewoundByHint: sum('rewoundByHint'),
    hints: sum('hints'),
    assisted: rows.filter((r) => r.hints).length,
    blocked: sum('blocked'),
    warnings: sum('warnings'),
    choices: sum('choices'),
    comparisons: sum('comparisons'),
    stars: sum('stars'),
    perfect: rows.filter((r) => r.stars === 3).length,
    newRecipes: sum('newRecipes'),
    known: rows.at(-1)!.known,
    mastered: rows.at(-1)!.mastered,
  }
}
function simulate(style: Style, seed: number) {
  let n = new Nursery(requiredBlooms)
  const tasks: Performance[] = []
  const curve = []
  for (const i of requests.keys()) {
    assert.ok(n.select(i))
    tasks.push(play(n, style, seed))
    if (n.wins(storyOf(i)) === tasksPerStory) {
      curve.push({ story: storyOf(i) + 1, ...summarize(tasks.slice(-tasksPerStory)) })
      n = Nursery.restore(n.snapshot(), requiredBlooms)
    }
  }
  assert.equal(n.completed, stories)
  assert.equal(n.next(), -1)
  assert.equal(n.known.length, varieties.length)
  return { seed, summary: summarize(tasks), curve, tasks }
}

function distribution(input: number[]) {
  const values = input.slice().sort((a, b) => a - b)
  const at = (p: number) => values[Math.ceil(values.length * p) - 1]
  return { min: values[0], p25: at(0.25), median: at(0.5), p75: at(0.75), max: values.at(-1)! }
}

function compare(policy: Style) {
  const count = 'depth' in policy && policy.depth > 0 ? trials : 1
  const runs = Array.from({ length: count }, (_, i) => simulate(policy, i))
  const keys = Object.keys(runs[0].summary) as (keyof ReturnType<typeof summarize>)[]
  const stats = Object.fromEntries(keys.map((k) => [k, distribution(runs.map((r) => r.summary[k]))]))
  const sample = runs.find((r) => r.summary.crosses === stats.crosses.median)!
  const hardest = requests
    .map((task, i) => {
      const rows = runs.map((r) => r.tasks[i])
      return {
        id: i + 1,
        par: task.solution.length,
        crosses: distribution(rows.map((r) => r.crosses)),
        assisted: rows.filter((r) => r.hints).length,
        blocked: rows.filter((r) => r.blocked).length,
      }
    })
    .sort((a, b) => b.assisted - a.assisted || b.blocked - a.blocked || b.crosses.median - a.crosses.median)
    .slice(0, 6)
  const curve = sample.curve.map(({ story }, i) => {
    const rows = runs.map((r) => r.curve[i])
    return {
      story,
      known: distribution(rows.map((r) => r.known)),
      mastered: distribution(rows.map((r) => r.mastered)),
      crosses: distribution(rows.map((r) => r.crosses)),
    }
  })
  console.log(
    policy.name,
    'median crosses',
    stats.crosses.median,
    'stars',
    stats.stars.median,
    'hints',
    stats.hints.median,
    'mastered',
    stats.mastered.median,
  )
  return { policy, count, stats, curve, hardest, sample }
}

function free(blooms: number) {
  const n = new Nursery(blooms)
  assert.ok(n.experiment())
  const curve = [catalog(n)]
  while (n.mastered < varieties.length) {
    assert.ok(curve.length <= varieties.length * recipesPerVariety)
    assert.ok(n.acceptHint())
    assert.ok(n.pollinate()?.added)
    curve.push(catalog(n))
  }
  assert.equal(Nursery.restore(n.snapshot(), blooms).mastered, varieties.length)
  return {
    blooms,
    allKnownAt: curve.findIndex((c) => c.known === varieties.length),
    allMasteredAt: curve.length - 1,
    curve,
  }
}

// On each alternate route try every other distinct result in turn. A single
// undo is always enough to restore the known viable prefix in these probes.
function checkDetours() {
  const n = new Nursery(requiredBlooms)
  let prefixes = 0,
    deviations = 0,
    warned = 0,
    rewound = 0
  for (const [i, proof] of proofs.entries()) {
    assert.ok(n.select(i))
    for (const [depth, cross] of proof.alternate.entries()) {
      assert.equal(n.suggest()?.keep, depth)
      prefixes++
      const state = n.snapshot()
      for (const [id, pair] of offspring(n.task!, n.pool)) {
        if (id === hybrid(cross)) continue
        const probe = Nursery.restore(state, requiredBlooms)
        assert.ok(probe.choose(pair))
        const warning = probe.deadEnd
        assert.ok(probe.pollinate())
        assert.equal(warning, !probe.won && !optionsFor(probe.task, probe.pool).length)
        if (probe.won) continue
        deviations++
        warned += Number(warning)
        assert.ok(probe.acceptHint())
        const keep = probe.run.moves.length
        assert.ok(keep >= depth, 'Unnecessary undo on order ' + (i + 1))
        rewound += Number(keep === depth)
        assert.ok(probe.pollinate())
      }
      assert.ok(n.choose(cross as Cross) && n.pollinate())
    }
    assert.ok(n.won)
  }
  return { prefixes, deviations, warned, rewound, retained: deviations - rewound }
}

const results = [...policies, { name: 'answer' } as const, { name: 'alternate' } as const].map(compare)
const experiments = [requiredBlooms, greenhouse.gardenSamples.length].map(free)
const detours = checkDetours()
await mkdir('qa/stage6', { recursive: true })
await writeFile(
  'qa/stage6/pace-nursery.json',
  JSON.stringify({ results, experiments, detours }, null, 2) + '\n',
)
