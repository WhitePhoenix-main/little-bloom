import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IslandPost, archipelagos, passage, preview, score, voyages } from '../src/mail'
import { load, finished, next, start, tide, moves, mailRules, weight } from '../src/mail-rules'
import type { Voyage } from '../src/mail-types'

const v: Voyage = {
  lanes: [
    { a: 0, b: 6, cost: 1, rule: 3 },
    { a: 0, b: 1, cost: 1, rule: 2 },
    { a: 6, b: 1, cost: 2, rule: 1 },
  ],
  tides: [0, 1, 1, 0],
  cargo: [
    { from: 0, to: 1, kind: 2, via: true },
    { from: 0, to: 6, kind: 1, via: false },
  ],
  limit: 3,
  budget: 4,
  capacity: 2,
  crews: [0, 1, 2],
  crew: 0,
  solution: [],
}
const move = (to: number, take = 0) => ({ to, take })
test('fragile goods use arrival-independent tide, charge by weight and unload for sorting', () => {
  const s = start(v),
    both = move(6, 3)
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((t) => tide(v, t)),
    [0, 1, 1, 0, 0, 1],
  )
  assert.equal(load(v, s, 3), 3)
  assert.equal(next(v, s, 1, both), null)
  const risk = next(v, s, 0, both)!
  assert.deepEqual(risk, { turn: 1, cost: 2, damage: 2, at: 6, status: [2, 4] })
  const delayed = next(v, s, 0, move(0))!
  assert.deepEqual(delayed.status, s.status)
  const clean = next(v, delayed, 0, both)!
  assert.deepEqual(clean, { turn: 2, cost: 3, damage: 0, at: 6, status: [2, 4] })
  assert.equal(next(v, clean, 0, move(1, 1)), null)
  const slack = next(v, clean, 0, move(6))!
  assert.equal(next(v, slack, 0, move(1, 2)), null)
  const late = next(v, slack, 0, move(1, 1))!
  assert.ok(finished(late))
  assert.equal(late.cost, 6)
  assert.equal(score(v, late), 1)
  assert.equal(score({ ...v, budget: 6 }, late), 2)
  assert.equal(score({ ...v, limit: 4 }, late), 2)
  assert.equal(score({ ...v, budget: 6, limit: 4 }, late), 3)
  assert.equal(next(v, late, 0, move(1)), null)
  assert.deepEqual(moves(v, late, 0), [])
  assert.deepEqual(s, start(v))
})
test('the pilot can buy passage, the packer preserves the parcel, and a wait can be the best safe choice', () => {
  const s = start(v)
  assert.equal(next(v, s, 0, move(1)), null)
  assert.equal(next(v, s, 2, move(1))?.cost, 2)
  const leg = move(6, 1)
  assert.equal(next(v, s, 0, leg)?.damage, 1)
  assert.equal(next(v, s, 2, leg)?.damage, 1)
  assert.equal(next(v, s, 1, leg)?.damage, 0)
  assert.deepEqual(passage(v, s, 0, 1, 6, false), [leg])
  assert.deepEqual(passage(v, s, 0, 1, 6, true), [move(0), leg])
  assert.deepEqual(passage(v, s, 1, 1, 6, true), [leg])
  for (const bad of [move(0, 1), move(4), move(6, 4), move(6, 1.5), move(6, -1)])
    assert.equal(next(v, s, 0, bad), null)
  assert.equal(next(v, s, 3, leg), null)
})
test('a saved draft changes neither real position nor elapsed time and survives switching voyages', () => {
  let m = new IslandPost()
  const first = m.snapshot()
  assert.ok(!m.select(2) && !m.hire(1) && !m.choose(1) && !m.choose(-1) && !m.plot(3))
  assert.deepEqual(m.snapshot(), first)
  assert.ok(m.choose(0) && m.plot(1) && m.choose(1) && m.plot(2))
  assert.deepEqual(m.state, start(m.level))
  const future = m.forecast
  assert.equal(future.turn, 2)
  assert.deepEqual(future.status, [4, 3, 0])
  assert.ok(m.select(1) && m.choose(1))
  m = IslandPost.restore(m.snapshot())
  assert.equal(m.take, 2)
  assert.ok(m.select(0))
  assert.deepEqual(m.forecast, future)
  assert.ok(m.edit(1))
  assert.equal(m.take, 2)
  assert.ok(m.plot(6) && m.plot(3) && m.choose(2) && m.plot(4))
  assert.ok(!m.canAdd && !m.choose(2) && !m.plot(3))
  assert.equal(score(m.level, m.forecast), 3)
  assert.ok(m.sail() && !m.hire(0))
  assert.deepEqual(m.frame().load, [])
  while (m.plan.length) assert.ok(m.sail())
  assert.ok(m.won && !m.undo())
  assert.equal(m.total, 3)
  assert.ok(m.unlocked(2))
  m.restart()
  assert.equal(m.best(0), 3)
  assert.ok(m.append(Array.from({ length: mailRules.draftSize }, () => move(0))))
  assert.ok(!m.plot(0))
  while (m.plan.length) assert.ok(m.sail())
  assert.ok(m.append(m.level.solution))
  while (m.plan.length) assert.ok(m.sail())
  assert.equal(m.stars, 1)
  assert.equal(m.best(0), 3)
})
test('a player can plan each crossing with the actual pickup controls, reload, then execute a whole archipelago', () => {
  let m = new IslandPost(),
    turns = 0,
    parcels = 0,
    transfers = 0,
    expenses = 0
  const sets = new Set<string>()
  assert.equal(archipelagos, 4)
  assert.equal(voyages.length, 24)
  for (const [i, t] of voyages.entries()) {
    assert.ok(m.select(i) && m.hire(t.crew))
    sets.add(JSON.stringify([t.cargo, t.lanes, t.tides]))
    parcels += t.cargo.length
    assert.ok(t.cargo.every((p) => weight(p.kind) <= t.capacity))
    assert.ok(t.solution.length <= mailRules.draftSize)
    for (const [j, l] of t.solution.entries()) {
      assert.deepEqual(m.example(), l)
      for (const id of t.cargo.keys()) if (l.take & (1 << id)) assert.ok(m.choose(id))
      assert.ok(m.plot(l.to))
      assert.equal(m.forecast.turn, j + 1)
      assert.equal(m.state.turn, 0)
    }
    const states = preview(t, start(t), t.crew, t.solution)
    while (m.plan.length) {
      const before = m.state
      assert.ok(m.sail())
      const saved = m.snapshot()
      m = IslandPost.restore(JSON.parse(JSON.stringify(saved)))
      assert.deepEqual(m.snapshot(), saved)
      const after = m.state
      assert.deepEqual(after, states[after.turn])
      transfers += after.status.filter((x, k) => x === 2 && before.status[k] !== 2).length
      turns++
    }
    assert.equal(m.state.damage, 0)
    assert.equal(m.stars, 3)
    assert.equal(m.completed, Math.floor((i + 1) / 6))
    expenses += m.state.cost
  }
  assert.deepEqual(
    [sets.size, turns, expenses, parcels, transfers, m.total, m.next()],
    [24, 223, 285, 109, 40, 72, -1],
  )
})
test('all crews can deliver on every voyage even after forfeiting bonuses, with no route cost deducted from the hold', () => {
  let count = 0
  for (const t of voyages)
    for (const c of t.crews) {
      let s = start(t)
      for (let j = 0; j <= Math.max(t.limit, t.budget); j++) s = next(t, s, c, move(0))!
      for (const [i, p] of t.cargo.entries()) {
        if (s.at !== p.from) s = preview(t, s, c, passage(t, s, c, 0, p.from, true)!).at(-1)!
        for (const to of p.via ? [6, p.to] : [p.to])
          s = preview(t, s, c, passage(t, s, c, 1 << i, to, true)!).at(-1)!
        assert.equal(s.status[i], 4)
      }
      assert.equal(score(t, s), 1)
      assert.equal(s.damage, 0)
      count++
    }
  assert.equal(count, 61)
})
