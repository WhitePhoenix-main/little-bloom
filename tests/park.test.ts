import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SeasonPark } from '../src/park'
import { parks, parkRules } from '../src/park-levels'
import { keys, isRoad, evaluate, fits, maps, connects, required } from '../src/park-rules'
import { examples } from './park-plans'

test('A road stroke builds two independent crossings in a single undo step', () => {
  const g = new SeasonPark()
  for (let i = 0; i < 7; i++) {
    assert.ok(g.select(i))
    examples[i][0][0].forEach(({ kind, turn, style }, j) => {
      if (kind) assert.ok(g.edit(j, kind, turn, style))
    })
    assert.ok(g.open())
  }
  assert.ok(g.select(7))
  assert.ok(g.stroke([22, 23, 24, 25, 26, 27], 1, 0, 2))
  assert.deepEqual(g.score.marks.bridges, [23, 26])
  assert.equal(g.score.cost, 10)
  assert.ok(g.undo() && !g.hasWork && g.redo())
  assert.equal(g.cell(23).turn % 2, 1)
  assert.equal(g.cell(26).style, 2)
})

test('Four seasons, 32 different briefs, four distinct three-star paths for every brief', () => {
  const layouts = new Set(),
    requests = new Set(),
    metrics = new Set()
  const g = new SeasonPark()
  assert.equal(parks.length, 16)
  assert.equal(examples.length, parks.length)
  for (const [i, p] of parks.entries()) {
    assert.ok(p.w <= 7 && p.h <= 7 && p.terrain.length === p.w * p.h)
    layouts.add(p.terrain.join(''))
    assert.equal(p.terrain.filter((x) => x === 'S').length, 1)
    assert.ok(p.exits.length)
    for (const [b, r] of p.briefs.entries()) {
      assert.ok(g.select(i, b))
      requests.add(JSON.stringify([r.goals, r.special]))
      for (const [k, n] of [...required(r.goals), ...required(r.special)]) {
        metrics.add(k)
        assert.ok(n > 0)
      }
      const roads = new Set()
      for (const cells of examples[i][b]) {
        assert.equal(cells.length, p.terrain.length)
        assert.ok(cells.every((f, k) => fits(i, k, f)))
        const q = evaluate(i, b, cells)
        assert.equal(q.stars, 3)
        assert.ok(q.cost <= parkRules.budgets[i][b])
        roads.add(cells.flatMap((f, i) => (isRoad(f.kind) ? [i] : [])).join(','))
        g.restart()
        cells.forEach(({ kind, turn, style }, j) => {
          if (kind) assert.ok(g.edit(j, kind, turn, style))
        })
        assert.ok(g.open())
        const routes = g.walkPaths()
        assert.equal(routes.length, p.exits.length)
        for (const [j, route] of routes.entries()) {
          assert.equal(route[0], p.entry)
          assert.equal(route.at(-1), p.exits[j])
          for (let l = 1; l < route.length; l++) {
            const a = route[l - 1],
              dest = route[l]
            const d = maps[i].side[a].indexOf(dest)
            assert.ok(d >= 0 && connects(cells[a], cells[dest], d))
          }
        }
      }
      assert.ok(roads.size >= 4)
    }
  }
  assert.equal(layouts.size, 16)
  assert.equal(requests.size, 32)
  assert.deepEqual(metrics, new Set(keys))
  assert.equal(g.next(), -1)
  assert.equal(g.total, 96)
})

test('Overspending and colour never block opening, the saved three stars survive a redesign', () => {
  const g = new SeasonPark()
  assert.ok(g.stroke([17, 12, 7], 1) && g.stroke([6, 8, 11], 2) && g.edit(13, 4, 1))
  assert.equal(g.score.stars, 2)
  assert.ok(g.open())
  assert.ok(g.edit(6, 2, 0, 1) && g.edit(8, 2, 0, 2) && g.open())
  assert.equal(g.total, 3)
  const best = g.frame.cells
  assert.ok(g.stroke([0, 5, 10, 15], 3) && g.open())
  assert.equal(g.score.stars, 2)
  assert.ok(g.edit(6, 2) && g.edit(8, 2) && g.open())
  assert.equal(g.score.stars, 1)
  assert.equal(g.total, 3)
  assert.ok(g.recall())
  assert.deepEqual(g.frame.cells, best)
  assert.ok(g.undo() && g.redo())
  assert.ok(g.move(11, 13))
  assert.deepEqual(g.score.vacant, [11])
  assert.equal(g.score.ready, false)
  assert.ok(g.rotate(11) && g.rotate(11))
  assert.equal(g.score.stars, 3)
  assert.ok(g.edit(7, 0))
  assert.ok(!g.open())
  assert.deepEqual(g.score.missing, [2])
  assert.ok(g.undo() && g.open())
})
test('Start with either request, carry an independent editable copy and unlock the next choice', () => {
  const g = new SeasonPark()
  assert.ok(g.available(0) && g.available(1) && !g.available(2))
  assert.ok(g.select(1, 1))
  const board = examples[1][1][0]
  board.forEach(({ kind, turn, style }, i) => {
    if (kind) assert.ok(g.edit(i, kind, turn, style))
  })
  assert.ok(g.open() && g.available(2) && !g.available(3))
  assert.ok(g.select(1, 0) && !g.hasWork && g.copy())
  assert.deepEqual(g.frame.cells, board)
  assert.ok(g.restart() && g.select(1, 1))
  assert.deepEqual(g.frame.cells, board)
  assert.equal(g.designs, 1)
  assert.equal(g.solved, 1)
  assert.ok(g.select(1, 0) && g.undo())
  assert.deepEqual(g.frame.cells, board)
})
