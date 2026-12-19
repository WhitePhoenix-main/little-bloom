import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chapterOf, chapters, flower, levels, rules, Trails } from '../src/trails'
import type { TrailLevel } from '../src/trail-types'

// Model choices from the visible board. Only Trails.hint() may use a solution.
// The three-star player also uses par, shown next to the move counter.
const policies = [
  { name: 'guided', lookahead: 0, hintAfter: 0, pauseAfter: null, targetPar: false },
  { name: 'nearest', lookahead: 1, hintAfter: 8, pauseAfter: null, targetPar: false },
  { name: 'scout', lookahead: 2, hintAfter: 14, pauseAfter: 8, targetPar: false },
  { name: 'planner', lookahead: 4, hintAfter: null, pauseAfter: null, targetPar: true },
] as const
type Policy = (typeof policies)[number]
const trials = 17
const gardens = Array.from({ length: chapters }, (_, i) => i)
const mandatory = chapters * rules.toBloom

function board({ cells, size: n }: TrailLevel) {
  const first = cells.indexOf('P'),
    last = cells.lastIndexOf('P'),
    hive = cells.indexOf('H')
  const distance = (a: number, b: number) =>
    Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n))
  const flowers = [...cells].flatMap((c, i) => (flower(c) ? [i] : []))
  const edges = [...cells].map((c, i) => {
    const wind = '^>v<'.indexOf(c)
    return [i - n, i + 1, i + n, i - 1].filter(
      (j, d) => cells[j] && cells[j] !== '#' && distance(i, j) === 1 && (wind < 0 || wind === d),
    )
  })
  const open = (i: number, path: number[]) =>
    !'23'.includes(cells[i]) || path.includes(cells.indexOf(String(Number(cells[i]) - 1)))
  function options(path: number[]) {
    return edges[path.at(-1)!].filter(
      (i) => !path.includes(i) && open(i, path) && (i !== hive || flowers.every((j) => path.includes(j))),
    )
  }
  function advance(path: number[], i: number) {
    return cells[i] === 'P' ? [...path, i, i === first ? last : first] : [...path, i]
  }
  // An optimistic visual check for a cut-off region. Ignore number order
  // and allow the remaining portal to connect both sides of the board.
  function connected(path: number[], required: number[]) {
    const seen = new Set([path.at(-1)!])
    for (const i of seen) {
      if (i === hive) continue
      for (const j of edges[i])
        if (!path.includes(j)) {
          seen.add(j)
          if (cells[j] === 'P') seen.add(j === first ? last : first)
        }
    }
    return seen.has(hive) && required.every((i) => seen.has(i))
  }
  function forecast(path: number[], to: number, depth: number, remaining: number): number {
    if (to === hive) return 100
    const next = advance(path, to)
    const required = flowers.filter((i) => !next.includes(i))
    const at = next.at(-1)!
    if (remaining < required.length + 1) return -Infinity
    // At two moves' notice, avoid using up the last way into the hive.
    if (depth > 1 && required.length && !edges[hive].some((j) => !next.includes(j))) return -Infinity
    if (Number.isFinite(remaining) && !connected(next, required)) return -Infinity
    const goals = required.length ? required.filter((i) => open(i, next)) : [hive]
    const nearest = Math.min(...goals.map((i) => distance(at, i)))
    const local = flower(cells[to]) ? 12 : -nearest
    if (depth === 1) return local
    const further = options(next).map((i) => forecast(next, i, depth - 1, remaining - 1))
    return local + 0.6 * Math.max(...further)
  }
  return { options, forecast }
}
const boards = levels.map(board)

function record(index: number) {
  return {
    id: index + 1,
    chapter: chapterOf(index) + 1,
    stars: 0,
    steps: 0,
    forward: 0,
    choices: 0,
    rewinds: 0,
    undone: 0,
    deadEnds: 0,
    hints: 0,
    hintRewinds: 0,
    skipped: 0,
  }
}
type RecordRow = ReturnType<typeof record>
const actions = (r: RecordRow) => r.forward + r.rewinds + r.hints

function visit(game: Trails, policy: Policy, seed: number) {
  const index = game.index
  const { options, forecast } = boards[index]
  const row = record(index)
  const tried = new Map<string, Set<number>>()
  // A board-local random stream only breaks ties between equally ranked tiles.
  let state = Math.imul(seed + 1, 2654435761) + index
  function choose(candidates: number[]) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return candidates[Math.floor((state * candidates.length) / 4294967296)]
  }
  function available(path: number[]) {
    const seen = tried.get(path.join())
    return options(path).filter((i) => !seen?.has(i))
  }
  function rewind() {
    const path = game.path.slice()
    while (path.length > 1) {
      path.length -= game.level.cells[path.at(-1)!] === 'P' ? 2 : 1
      if (available(path).length) return path.at(-1)!
    }
    assert.fail('Out of routes on field ' + row.id)
  }
  function play(canSkip: boolean) {
    assert.equal(game.index, index)
    while (!game.won) {
      assert.ok(actions(row) < 100000, 'Excessive actions on field ' + row.id)
      const path = game.path
      const moves = available(path)
      const stuck = game.stuck
      assert.equal(stuck, options(path).length === 0)
      if (stuck) row.deadEnds++
      let to: number
      const help = policy.hintAfter !== null && row.undone >= policy.hintAfter
      if (help && moves.length !== 1) {
        to = game.hint()
        row.hints++
        if (path.includes(to)) row.hintRewinds++
      } else {
        const remaining = policy.targetPar ? game.par - game.steps - 1 : Infinity
        const scores = moves.map((i) => forecast(path, i, Math.max(1, policy.lookahead), remaining))
        const best = Math.max(...scores)
        to = best === -Infinity ? rewind() : choose(moves.filter((_, i) => scores[i] === best))
      }
      const back = path.includes(to)
      if (!back) {
        assert.ok(moves.includes(to), 'Unexpected forward move on field ' + row.id)
        if (moves.length > 1) row.choices++
        const key = path.join()
        if (!tried.has(key)) tried.set(key, new Set())
        tried.get(key)!.add(to)
      }
      const before = game.steps
      const result = game.move(to)
      row.steps = game.steps
      if (back) {
        assert.equal(result, 'back')
        assert.ok(row.steps < before)
        row.rewinds++
        row.undone += before - row.steps
        if (canSkip && policy.pauseAfter !== null && !row.skipped && row.undone >= policy.pauseAfter) {
          row.skipped++
          return
        }
      } else {
        assert.equal(row.steps, before + 1)
        row.forward++
      }
    }
    row.stars = game.stars
    assert.equal(row.forward - row.undone, row.steps)
    if (policy.targetPar) assert.equal(row.stars, 3)
  }
  return { row, play }
}

function summarize(rows: RecordRow[]) {
  const sum = (key: keyof RecordRow) => rows.reduce((s, r) => s + r[key], 0)
  return {
    wins: rows.filter((r) => r.stars).length,
    stars: sum('stars'),
    perfect: rows.filter((r) => r.stars === 3).length,
    steps: sum('steps'),
    forward: sum('forward'),
    choices: sum('choices'),
    rewinds: sum('rewinds'),
    undone: sum('undone'),
    deadEnds: sum('deadEnds'),
    hints: sum('hints'),
    hintRewinds: sum('hintRewinds'),
    helped: rows.filter((r) => r.hints && r.stars).length,
    skipped: sum('skipped'),
    actions: rows.reduce((s, r) => s + actions(r), 0),
  }
}
function simulate(policy: Policy, seed: number, allowPauses = true) {
  const game = new Trails()
  const visits = new Map<number, ReturnType<typeof visit>>()
  const wins: number[] = []
  function report() {
    const rows = [...visits.values()].map((v) => v.row)
    const byChapter = gardens.map((c) => summarize(rows.filter((r) => r.chapter === c + 1)))
    assert.deepEqual(
      byChapter.map((s) => s.stars),
      gardens.map((c) => game.points(c)),
    )
    return { ...summarize(rows), gold: gardens.filter((c) => game.gold(c)).length, byChapter }
  }
  function run(limit: number) {
    while (game.cleared < limit) {
      let index = game.cleared === 0 ? 0 : game.next()
      let canSkip = false
      if (allowPauses && policy.pauseAfter !== null && game.blooms < chapters) {
        const fresh = levels.flatMap((_, i) =>
          chapterOf(i) === game.blooms && !visits.has(i) && game.unlocked(i) ? [i] : [],
        )
        canSkip = fresh.length > 1
        index =
          fresh[0] ??
          levels.findIndex((_, i) => chapterOf(i) === game.blooms && !game.best(i) && game.unlocked(i))
      }
      assert.ok(game.select(index) && !game.won)
      if (!visits.has(index)) visits.set(index, visit(game, policy, seed))
      visits.get(index)!.play(canSkip)
      if (game.won) wins.push(index + 1)
    }
    assert.equal(game.blooms, chapters)
    assert.equal(game.cleared, limit)
    return report()
  }
  const main = run(mandatory)
  const all = run(levels.length)
  assert.equal(game.next(), -1)
  return { seed, main, all, wins, fields: [...visits.values()].map((v) => v.row).sort((a, b) => a.id - b.id) }
}

function spread(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b)
  const at = (p: number) => sorted[Math.ceil(p * sorted.length) - 1]
  return { min: sorted[0], p25: at(0.25), median: at(0.5), p75: at(0.75), max: sorted.at(-1)! }
}

const results = policies.map((policy) => {
  const runs = Array.from({ length: trials }, (_, seed) => simulate(policy, seed))
  function compare(stage: 'main' | 'all') {
    const rows = runs.map((r) => r[stage])
    return Object.fromEntries(
      (
        [
          'actions',
          'forward',
          'choices',
          'rewinds',
          'undone',
          'deadEnds',
          'hints',
          'hintRewinds',
          'helped',
          'skipped',
          'stars',
          'perfect',
          'gold',
        ] as const
      ).map((key) => [key, spread(rows.map((r) => r[key]))]),
    )
  }
  const main = compare('main'),
    all = compare('all')
  const hardest = levels
    .map((_, i) => {
      const rows = runs.map((r) => r.fields[i])
      return {
        id: i + 1,
        actions: spread(rows.map(actions)),
        helped: rows.filter((r) => r.hints).length,
        paused: rows.filter((r) => r.skipped).length,
      }
    })
    .sort((a, b) => b.actions.median - a.actions.median)
    .slice(0, 8)
  const sample = runs.find((r) => r.all.actions === all.actions.median)!
  // Repeat with identical board-specific choices and the default Next button.
  // At 72 wins, resuming a field must preserve all previous decisions.
  let pauseEffect
  if (policy.pauseAfter !== null) {
    const sequential = runs.map((r) => simulate(policy, r.seed, false))
    for (const [i, r] of runs.entries()) {
      assert.equal(r.all.actions, sequential[i].all.actions)
      assert.equal(r.all.stars, sequential[i].all.stars)
    }
    pauseEffect = {
      nextButtonMainActions: spread(sequential.map((r) => r.main.actions)),
      extraMainActions: spread(runs.map((r, i) => r.main.actions - sequential[i].main.actions)),
      extraMainStars: spread(runs.map((r, i) => r.main.stars - sequential[i].main.stars)),
    }
  }
  console.log(policy.name, 'main / all', main.actions, all.actions, 'hardest', hardest.slice(0, 3))
  return { policy, main, all, pauseEffect, hardest, sample }
})
await mkdir('qa/stage5', { recursive: true })
await writeFile(
  'qa/stage5/pace-garden.json',
  JSON.stringify({ trials, mandatory, total: levels.length, rules, results }, null, 2) + '\n',
)
