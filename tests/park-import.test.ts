import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SeasonPark } from '../src/park'
import { parkRules, parks } from '../src/park-levels'
import { plans } from './park-plans'

type Album = ReturnType<SeasonPark['snapshot']>
function finish(game: SeasonPark, index: number, brief = 0) {
  assert.ok(game.select(index, brief))
  plans[index][brief].forEach(({ kind, turn, style }, i) => {
    if (kind) assert.ok(game.edit(i, kind, turn, style))
  })
  assert.ok(game.open())
}

function parcel(index: number) {
  const g = new SeasonPark()
  for (let n = 0; n < index; n++) finish(g, n)
  assert.ok(g.select(index))
  return g
}

function transfer(g: SeasonPark) {
  const data = g.snapshot()
  const restored = SeasonPark.restore(JSON.parse(JSON.stringify(data)))
  assert.deepEqual(restored.snapshot(), data)
  assert.deepEqual(restored.frame.cells, g.frame.cells)
  assert.deepEqual(restored.score, g.score)
  assert.deepEqual(restored.walkPaths(), g.walkPaths())
  assert.equal(restored.total, g.total)
  return restored
}

test('illegal strokes and swaps are atomic and leave a pending redo intact', () => {
  const g = parcel(1)
  assert.ok(g.stroke([1, 2, 1, 3], 2, 2, 1))
  assert.ok(g.edit(6, 3, 1, 2))
  assert.ok(g.undo())
  const state = g.snapshot()
  for (const i of [-1, 0, 4, 8, 24, 29, 30, 2.5, Infinity, NaN]) {
    assert.ok(!g.stroke([6, 7, i, 9], 1))
    assert.ok(!g.move(1, i))
  }
  for (const n of [-1, 1.5, 11, NaN, Infinity]) {
    assert.ok(!g.edit(1, n))
    assert.ok(!g.edit(1, 2, n))
    assert.ok(!g.edit(1, 2, 1, n))
  }
  assert.ok(!g.edit(1, 0, 1))
  assert.ok(!g.edit(1, 0, 0, 1))
  assert.ok(!g.edit(1, 4, 4))
  assert.ok(!g.edit(1, 3, 0, 3))
  assert.ok(!g.edit(1, 8) && !g.edit(1, 10))
  assert.ok(!g.rotate(6) && !g.move(1, 2) && !g.stroke([], 1))
  assert.ok(!g.open() && !g.recall() && !g.copy())
  assert.deepEqual(g.snapshot(), state)
  assert.ok(g.redo() && g.move(1, 6))
  assert.deepEqual(g.cell(1), { kind: 3, turn: 1, style: 2 })
  assert.deepEqual(g.cell(6), { kind: 2, turn: 2, style: 1 })
  assert.ok(g.undo() && g.undo() && g.undo())
  assert.ok(!g.hasWork && !g.canUndo)
  assert.ok(g.redo() && g.edit(6, 1) && !g.redo())
})

test('row boundaries, diagonal gaps and unconnected paths cannot supply seats or exits', () => {
  const g = parcel(0)
  assert.ok(g.stroke([21, 20, 19, 14, 9, 4, 3], 1))
  assert.ok(g.edit(18, 4, 3))
  assert.deepEqual(g.score.missing, [2])
  assert.deepEqual(g.score.vacant, [18])
  assert.deepEqual(g.score.detached, [3, 4, 9, 14, 19])
  assert.ok(g.stroke([15, 16, 17], 1))
  assert.deepEqual(g.score.missing, [2])
  assert.ok(g.edit(18, 1))
  assert.ok(g.score.routes)
  assert.ok(g.stroke([12, 7], 1))
  assert.deepEqual(g.walkPaths(), [[22, 17, 12, 7, 2]])
  assert.ok(g.edit(11, 4, 1))
  assert.deepEqual(g.score.vacant, [11])
  assert.equal(g.orient(11, 4, 1), 3)
  assert.ok(g.edit(11, 4, 3))
  assert.deepEqual(g.score.marks.seats, [11])
})

test('auto-facing prefers usable paths and full river crossings while manual turns remain possible', () => {
  const first = parcel(0)
  assert.ok(first.stroke([17, 12, 7, 10], 1))
  assert.equal(first.orient(11, 4, 0), 3)
  assert.ok(first.edit(11, 4, 1))
  assert.deepEqual(first.score.vacant, [11])
  const tea = parcel(5)
  assert.ok(tea.stroke([24, 18, 13], 1))
  assert.equal(tea.orient(19, 7, 2), 1)
  assert.ok(tea.edit(18, 0))
  assert.equal(tea.orient(19, 7, 1), 2)
  const river = parcel(3)
  assert.ok(river.stroke([29, 22, 15, 16, 18], 1))
  assert.ok(river.edit(17, 8, 1))
  assert.equal(river.orient(24, 8, 0), 1)
  assert.ok(river.rotate(17))
  assert.equal(river.orient(24, 8, 0), 1)
})

test('a bridge serves both banks only on its axis and walks take the shortest route per exit', () => {
  const g = parcel(3)
  assert.ok(g.stroke([29, 22, 15, 8, 1, 16, 18, 19, 23, 9], 1))
  assert.ok(!g.edit(17, 1) && !g.edit(16, 8))
  assert.equal(g.orient(17, 8, 2), 1)
  assert.ok(g.edit(17, 8, 1))
  assert.deepEqual(g.score.marks.bridges, [17])
  assert.ok(g.score.routes)
  const [west, east] = g.walkPaths()
  assert.deepEqual(west, [36, 29, 22, 15, 8, 1, 0])
  assert.equal(east.length, 9)
  assert.deepEqual(east.slice(-5), [16, 17, 18, 19, 20])
  assert.ok(!g.move(17, 18))
  assert.ok(g.rotate(17))
  assert.deepEqual(g.score.missing, [20])
  assert.deepEqual(g.score.detached, [17, 18, 19])
  assert.deepEqual(g.walkPaths(), [west])
  assert.ok(g.undo() && g.move(17, 24))
  assert.ok(g.score.connected[24] && g.score.detached.includes(24))
  assert.deepEqual(g.score.marks.bridges, [])
  const imported = transfer(g)
  assert.ok(imported.undo() && imported.score.routes)
  assert.deepEqual(imported.walkPaths(), [west, east])
})

test('a fountain with a diagonal escape can be a plaza but cannot complete a ring', () => {
  const g = parcel(6)
  assert.ok(g.stroke([27, 21, 20, 19, 15, 13, 9, 8, 7], 1))
  assert.ok(g.edit(14, 9))
  assert.deepEqual(g.score.marks.ring, [14])
  assert.ok(g.edit(7, 0))
  assert.deepEqual(g.score.marks.plaza, [14])
  assert.deepEqual(g.score.marks.ring, [])
  assert.ok(g.undo())
  assert.deepEqual(g.score.marks.ring, [14])
})

test('a lower-rated opening and an unfinished alternate request survive transfer without erasing a winner', () => {
  const g = new SeasonPark()
  finish(g, 0)
  const winner = g.frame.cells
  assert.ok(g.saved && g.score.stars === 3)
  for (const i of g.score.marks.beds) g.edit(i, 2)
  assert.ok(g.score.stars < 3 && g.open() && g.best(0) === 3 && g.canRecall)
  const draft = g.frame.cells
  assert.ok(g.restart() && g.undo())
  assert.ok(g.select(0, 1) && g.copy())
  assert.deepEqual(g.frame.cells, draft)
  const from = draft.findIndex((f) => f.kind === 1)
  const to = draft.findIndex((f, i) => !f.kind && g.level.terrain[i] === '.')
  assert.ok(g.move(from, to) && g.undo())
  g.active = false
  const restored = transfer(g)
  assert.ok(restored.redo())
  assert.equal(restored.cell(to).kind, 1)
  assert.ok(restored.select(0) && restored.redo() && !restored.hasWork)
  assert.ok(restored.recall() && restored.saved)
  assert.deepEqual(restored.frame.cells, winner)
  assert.ok(restored.undo() && !restored.hasWork && restored.redo())
  assert.ok(restored.select(0, 1) && restored.undo())
  assert.deepEqual(restored.frame.cells, draft)
  assert.ok(!g.active && g.canRedo && g.cell(from).kind === 1)
})

test('two wins in one parcel count once, and a locked page cannot pay for itself on import', () => {
  const g = new SeasonPark()
  assert.ok(!g.select(2) && !g.select(0, 2) && !g.select(0.5))
  finish(g, 1)
  finish(g, 1, 1)
  assert.equal(g.solved, 1)
  assert.ok(g.available(2) && !g.available(3))
  finish(g, 2)
  finish(g, 3)
  assert.ok(!g.available(4))
  const restored = transfer(g)
  finish(restored, 0)
  assert.ok(restored.available(4))
  const unlocked = parcel(5).snapshot()
  for (const index of [2, 4, 5]) {
    const fake = new SeasonPark().snapshot()
    const page = unlocked.pages[2 * index]!
    fake.pages[2 * index] = { ...page, earlier: [], later: [] }
    assert.throws(() => SeasonPark.restore(fake))
  }
})

test('malformed current, winning, undo, redo and inactive pages are rejected before any action', () => {
  const g = new SeasonPark()
  finish(g, 0)
  assert.ok(g.restart() && g.undo() && g.select(1))
  const reference = g.snapshot()
  const reject = (damage: (save: Album) => void) => {
    const bad = structuredClone(reference)
    damage(bad)
    assert.throws(() => SeasonPark.restore(bad))
  }
  for (const key of ['earlier', 'later'] as const) {
    reject((s) => (s.pages[0]![key] = new Array(1)))
    reject((s) => (s.pages[0]![key][0] = ''))
    reject((s) => (s.pages[0]![key] = Array(parkRules.history + 1).fill(s.pages[0]!.design)))
  }
  reject((s) => s.order.length++)
  reject((s) => s.order.push(0))
  reject((s) => s.order.push(2))
  reject((s) => (s.order = []))
  reject((s) => s.pages.pop())
  reject((s) => (s.pages[2] = null))
  reject((s) => (s.pages[0]!.best = s.pages[0]!.later[0]))
  reject((s) => (s.pages[0]!.earlier[0] = s.pages[2]!.design))
  reject((s) => (s.brief = 1))
  reject((s) => (s.index = parks.length))
  reject((s) => Object.assign(s, { active: 1 }))
  for (const [i, n] of [
    [0, 132],
    [0, 1],
    [0, 8 * 12],
    [0, 10 * 12],
    [2, 12],
    [22, 12],
  ]) {
    reject((s) => {
      const p = s.pages[0]!
      p.design = p.design.slice(0, i) + String.fromCharCode(256 + n) + p.design.slice(i + 1)
    })
  }
  const bad = structuredClone(reference)
  const imported = SeasonPark.restore({ ...bad, grades: [99], score: { stars: 99 } })
  bad.pages[0]!.earlier.length = 0
  bad.order.shift()
  assert.deepEqual(imported.snapshot(), reference)
  assert.equal(imported.total, 3)
  assert.equal(imported.score.stars, 0)
  assert.deepEqual(g.snapshot(), reference)
})

test('global history eviction truncates the furthest redo first while preserving drafts and best designs', () => {
  const g = new SeasonPark()
  const { history, archiveLimit } = parkRules
  const fill = (i: number, b: number) => {
    finish(g, i, b)
    const road = g.frame.cells.findIndex((f) => f.kind === 1)
    for (let n = 0; n < history + 3; n++) assert.ok(g.rotate(road))
  }
  fill(0, 0)
  for (let n = 0; n < history; n++) assert.ok(g.undo())
  assert.ok(!g.canUndo && g.canRedo)
  const oldest = g.snapshot().pages[0]!
  for (let k = 1; k < archiveLimit / history; k++) fill(Math.floor(k / 2), k % 2)
  const full = g.snapshot()
  const overflow = structuredClone(full)
  const extra = overflow.pages.findIndex((p) => p === null)
  assert.ok(g.select(Math.floor(extra / 2), extra % 2))
  const i = g.level.terrain.indexOf('.')
  assert.ok(g.edit(i, 1))
  const latest = g.snapshot()
  overflow.pages[extra] = latest.pages[extra]
  overflow.order.push(extra)
  assert.throws(() => SeasonPark.restore(overflow))
  const clipped = latest.pages[0]!
  assert.equal(clipped.design, oldest.design)
  assert.equal(clipped.best, oldest.best)
  assert.deepEqual(clipped.later, oldest.later.slice(1))
  const imported = transfer(g)
  assert.ok(imported.select(0))
  for (const expected of clipped.later.slice().reverse()) {
    assert.ok(imported.redo())
    assert.equal(imported.snapshot().pages[0]!.design, expected)
  }
  assert.ok(!imported.redo())
  for (let n = 0; n < history; n++) assert.ok(g.rotate(i))
  assert.ok(g.select(0) && !g.canRedo && !g.canUndo && g.best(0) === 3)
  assert.equal(g.snapshot().pages[0]!.design, oldest.design)
})

test('seeded mixed edits keep valid walks, costs, achievements and restorable undo branches', () => {
  let g = parcel(parks.length - 1)
  let seed = 19312
  const pick = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((n * seed) / 0x100000000)
  }
  for (let step = 0; step < 1500; step++) {
    const { w, entry, terrain } = g.level
    const a = pick(terrain.length),
      b = pick(terrain.length)
    const before = g.snapshot(),
      total = g.total
    const actions = [
      () => g.select(pick(parks.length), pick(2)),
      () => g.open(),
      () => g.restart(),
      () => g.edit(a, pick(11), pick(4), pick(3)),
      () => g.stroke([a, b], 1),
      () => g.rotate(a),
      () => g.move(a, b),
      () => g.undo(),
      () => g.redo(),
      () => g.recall(),
      () => g.copy(),
      () => g.edit(a, 0),
    ]
    const choice = pick(actions.length)
    const changed = actions[choice]()
    if (!changed) assert.deepEqual(g.snapshot(), before)
    assert.ok(g.total >= total)
    if (choice !== 0) {
      const cost = g.frame.cells.reduce((sum, c) => sum + parkRules.cost[c.kind], 0)
      assert.equal(g.score.cost, cost)
      for (const path of g.walkPaths()) {
        assert.equal(path[0], entry)
        assert.equal(new Set(path).size, path.length)
        for (let i = 1; i < path.length; i++) {
          const from = path[i - 1],
            to = path[i]
          const dx = Math.abs((from % w) - (to % w)),
            dy = Math.abs(Math.floor(from / w) - Math.floor(to / w))
          assert.equal(dx + dy, 1)
          for (const j of [from, to]) {
            const f = g.cell(j)
            assert.ok(g.score.connected[j])
            if (f.kind === 8) assert.equal(f.turn % 2, dx)
            else assert.ok(f.kind === 1 || terrain[j] === 'G' || terrain[j] === 'S')
          }
        }
      }
    }
    if (step % 43 === 0) g = transfer(g)
  }
  transfer(g)
})
