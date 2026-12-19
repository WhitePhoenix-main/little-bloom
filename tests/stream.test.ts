import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Terraces,
  fields,
  emptyPlan,
  initial,
  valid,
  release,
  refill,
  supply,
  risk,
  total,
  spent,
  goal,
} from '../src/stream'
import type { Terrace, Weather } from '../src/stream-types'

const plan = (pour: number[], turns = emptyPlan().turns) => ({ pour, turns })
function testField(weather: Weather[]): Terrace {
  return {
    flowers: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    needs: Array(9).fill(2),
    weather,
    base: 2,
    start: 3,
    capacity: 5,
    boards: 2,
    gates: 2,
    blocked: weather.map(() => 0),
    solution: [],
  }
}

test('two streams merge before absorption, carry the excess downhill and spill only below the last bed', () => {
  const t = testField(['rain', 'sun'])
  const p = plan([3, 2, 0], [1, 0, 0, 0, 1, 0])
  const s = initial(t)
  const r = release(t, s, p)
  assert.deepEqual(r.water, [3, 2, 0, 0, 3, 0, 0, 0, 2])
  assert.deepEqual(r.hits, [1, 1, 0, 0, 1, 0, 0, 0, 1])
  assert.equal(r.lost, 1)
  assert.equal(r.state.left, 0)
  assert.deepEqual(s, initial(t))
  assert.ok(valid(t, r.state, plan([1, 1, 0], [1, 0, 0, 0, 1, 0])))
  t.flowers[5] = -2
  assert.equal(release(t, s, plan([0, 0, 3])).lost, 2)
  assert.equal(release(t, s, plan([0, 0, 3])).exits[2], -1)
  assert.ok(!valid(t, s, plan([0, 0, 1], [0, 1, 0, 0, 0, 0])))
  t.blocked[0] = 4
  assert.throws(() => release(t, s, plan([0, 0, 1])))
  for (const wrong of [
    plan([1, 1, 1]),
    plan([3, 3, 0]),
    plan([4, 0, 0]),
    plan([0, -1, 2]),
    plan([1.5, 0, 0]),
    plan([2, 0, 0], [1, -1, 0, 0, 0, 0]),
    plan([1, 0, 0], [-1, 0, 0, 0, 0, 0]),
  ])
    assert.ok(!valid(t, s, wrong))
})

test('inflow, tank cap, free dew, shade and sun apply to the actual day, including days with no action', () => {
  const weather: Weather[] = ['sun', 'heat', 'cloud', 'rain', 'fog']
  const t = testField(weather)
  assert.deepEqual(
    weather.map((_, d) => refill(t, d)),
    [2, 1, 2, 4, 2],
  )
  let s = initial(t)
  for (const [i, expected] of [[0, 6], [0, 6], [3], [0, 3, 6], [3, 7]].entries()) {
    const before = { ...s, day: i }
    const r = release(t, before, plan([3, 0, 0]))
    assert.deepEqual(
      r.hits.flatMap((v, j) => (v ? [j] : [])),
      expected,
    )
    assert.equal(r.mist, Number(i === 4))
  }
  for (let d = 0; d < 4; d++) s = release(t, s, emptyPlan()).state
  assert.equal(supply(t, s), 5)
  const free = release(t, s, emptyPlan())
  assert.equal(free.mist, 1)
  assert.equal(free.state.spent, 0)
  assert.equal(free.state.left, 5)
  assert.equal(free.state.grown[7], 1)
  assert.equal(free.lost, 0)
  const both = release(t, s, plan([0, 3, 0]))
  assert.equal(both.hits[7], 1)
  assert.equal(both.mist, 1)
  assert.equal(both.lost, 2)
})

test('all forward schedules round-trip before and after each of 197 committed days with no false warning', () => {
  let game = new Terraces(),
    days = 0,
    drops = 0,
    dew = 0
  const reload = () => {
    const save = game.snapshot()
    game = Terraces.restore(JSON.parse(JSON.stringify(save)))
    assert.deepEqual(game.snapshot(), save)
  }
  assert.equal(game.select(2), false)
  for (const [index, t] of fields.entries()) {
    assert.ok(game.select(index))
    for (const [d, move] of t.solution.entries()) {
      assert.ok(game.visit(d))
      assert.ok(game.choose(move))
      assert.equal(game.day, 0)
      if (d) assert.equal(game.pour(), false)
      reload()
    }
    assert.ok(game.visit(0))
    for (const move of t.solution) {
      const result = game.preview
      assert.deepEqual(game.plan, move)
      assert.equal(risk(t, result.state), -1)
      assert.equal(spent(move) + result.mist, total(result.hits) + result.lost)
      assert.ok(game.pour())
      assert.deepEqual(game.state, result.state)
      drops += spent(move)
      dew += result.mist
      days++
      reload()
    }
    assert.equal(game.state.spent, goal(t))
    assert.equal(game.best(index), 3)
    assert.ok(game.won && game.ended)
    assert.ok(!game.undo() && !game.pour() && !game.acceptHint())
  }
  assert.deepEqual([days, drops, dew, game.solved, game.completed, game.next()], [197, 386, 39, 30, 6, -1])
})

test('changing a stored day clears only incompatible plans, undo restores the day and changing boards preserves drafts', () => {
  let g = new Terraces()
  for (let i = 0; i < 4; i++) {
    assert.ok(g.select(i))
    for (const p of g.level.solution) assert.ok(g.choose(p) && g.pour())
  }
  assert.ok(g.select(4))
  const path = g.level.solution
  assert.ok(!g.select(5))
  for (const p of path) assert.ok(g.choose(p) && g.pour())
  g.restart()
  for (const [d, p] of path.entries()) assert.ok(g.visit(d) && g.choose(p))
  assert.ok(g.visit(1))
  assert.ok(g.choose(plan([0, 1, 0])))
  assert.deepEqual(g.queue, [path[0], plan([0, 1, 0]), emptyPlan(), path[3], path[4]])
  assert.ok(g.select(5))
  const diverted = plan([1, 0, 0], [1, 0, 0, 0, 0, 0])
  assert.ok(g.choose(diverted))
  const before = g.snapshot()
  assert.ok(g.pour() && g.undo())
  assert.deepEqual(g.snapshot(), before)
  g = Terraces.restore(g.snapshot())
  assert.ok(g.select(4))
  assert.equal(g.cursor, 1)
  assert.ok(g.visit(0) && g.pour())
  assert.equal(g.day, 1)
  assert.deepEqual(g.queue.slice(2), path.slice(3))
  assert.ok(g.select(5))
  assert.deepEqual(g.plan, diverted)
})

test('a missed weather window can be reversed at no cost or repaired by a confirmed hint', () => {
  const g = new Terraces()
  assert.ok(g.pour())
  assert.ok(risk(g.level, g.state) >= 0)
  assert.equal(g.suggest()?.keep, 0)
  assert.equal(g.run.helped, false)
  assert.ok(g.undo())
  assert.deepEqual(g.state, initial(g.level))
  for (let i = 0; i < 3; i++) assert.ok(g.pour())
  assert.ok(g.ended && !g.won)
  assert.ok(g.acceptHint())
  assert.equal(g.day, 0)
  assert.ok(g.pour() && g.undo())
  assert.ok(g.run.helped)
  for (const p of g.level.solution) assert.ok(g.choose(p) && g.pour())
  assert.equal(g.best(0), 2)
  g.restart()
  assert.ok(!g.run.helped)
  assert.equal(g.best(0), 2)
  for (const p of g.level.solution) assert.ok(g.choose(p) && g.pour())
  assert.equal(g.best(0), 3)
})

test('forged irrigation plans, future records and locked fields fail before activation', () => {
  const g = new Terraces()
  const save = g.snapshot()
  for (const forge of [
    (s: typeof save) => (s.boards[0]!.queue[0].pour[1] = 7),
    (s: typeof save) => (s.boards[0]!.queue[1].turns[0] = 1),
    (s: typeof save) => (s.boards[0]!.offset = 3),
    (s: typeof save) => (s.boards[0]!.best = { moves: [], helped: false }),
    (s: typeof save) => (s.boards[5] = s.boards[0]),
    (s: typeof save) => (s.index = -1),
  ]) {
    const bad = structuredClone(save)
    forge(bad)
    assert.throws(() => Terraces.restore(bad))
  }
  g.pour()
  const broken = g.snapshot()
  broken.boards[0]!.run.moves[0].pour[0] = -1
  assert.throws(() => Terraces.restore(broken))
})
