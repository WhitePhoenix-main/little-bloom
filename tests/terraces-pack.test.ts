import assert from 'node:assert/strict'
import { test } from 'node:test'
import balance from '../BALANCE.json' with { type: 'json' }
import pack from '../src/terraces.json' with { type: 'json' }
import proofs from '../qa/stage7/difficulty.json' with { type: 'json' }
import type { Terrace, Plan } from '../src/stream-types'
import { Terraces, options, release, risk, initial } from '../src/stream'

const fields = pack as Terrace[]
const { chapterSize, gateLimit, heat, rain } = balance.stream
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const count = (values: number[]) => values.filter(Boolean).length
const weather = { sun: [0], cloud: [1], heat: [0], fog: [1], rain: [0, 1] }

// Independent oracle. Enumerate every static pair of channels, then every
// gate setting (including spills and unused channels). Instead of adding
// water by rows, follow one drop until absorbed, blocked or drained.
function legalOrders(t: Terrace) {
  const bends = [
    [0, 0, 0],
    [1, 0, 0],
    [0, -1, 0],
    [0, 1, 0],
    [0, 0, -1],
  ]
  const plans: (Plan & { bit: number; opened: number; cost: number })[] = []
  const width = gateLimit + 1
  for (const [a, top] of bends.entries())
    for (const [b, bottom] of bends.entries()) {
      const turns = [...top, ...bottom]
      if (
        count(turns) > t.boards ||
        turns.some((dx, i) => dx && (t.flowers[i] === -2 || t.flowers[i + 3 + dx] === -2))
      )
        continue
      for (let n = 0; n < width ** 3; n++) {
        const pour = [n % width, Math.floor(n / width) % width, Math.floor(n / width ** 2)]
        const opened = pour.reduce((mask, v, i) => (v ? mask | (1 << i) : mask), 0)
        const cost = sum(pour)
        if (count(pour) > t.gates || cost > t.capacity || pour.some((x, i) => x && t.flowers[i] === -2))
          continue
        plans.push({ pour, turns, cost, opened, bit: 1 << (a * 5 + b) })
      }
    }
  return plans
}
type Outcome = { paid: number[]; cost: number; layouts: number; gates: number; boards: number }
function enumerate(t: Terrace) {
  const plans = legalOrders(t)
  const cache = new Map<number, Outcome[]>()
  return (ready: number, blocked: number) => {
    const key = ready * 8 + blocked
    if (cache.has(key)) return cache.get(key)!
    const distinct = new Map<number, Outcome>()
    for (const { pour, turns, cost, opened, bit } of plans) {
      if (opened & blocked) continue
      let thirsty = ready
      for (let c = 0; c < 3; c++)
        for (let drop = 0; drop < pour[c]; drop++) {
          let tile = c
          while (tile < 9 && t.flowers[tile] !== -2) {
            if (thirsty & (1 << tile)) {
              thirsty ^= 1 << tile
              break
            }
            tile += 3 + (turns[tile] ?? 0)
          }
        }
      let action = distinct.get(thirsty)
      if (!action) {
        const paid = t.needs.map((_, i) => ((ready ^ thirsty) >> i) & 1)
        action = { paid, cost: Infinity, layouts: 0, gates: Infinity, boards: Infinity }
        distinct.set(thirsty, action)
      }
      action.cost = Math.min(action.cost, cost)
      action.layouts |= bit
      action.gates = Math.min(action.gates, count(pour))
      action.boards = Math.min(action.boards, count(turns))
    }
    // Removing spills at a source preserves recipients. A fuller tank
    // can never make a subsequent pour illegal.
    const outcomes = [...distinct.values()]
    for (const action of outcomes) assert.equal(action.cost, sum(action.paid))
    cache.set(key, outcomes)
    return outcomes
  }
}

function oracle(t: Terrace) {
  const lookup = enumerate(t)
  const days = t.weather.map((w) => ({
    income: Math.max(0, t.base + (w === 'rain' ? rain : w === 'heat' ? heat : 0)),
    suitable: t.flowers.map((id) => id >= 0 && weather[w].includes(id % 2)),
    fog: w === 'fog',
  }))
  const opportunities = days.map((_, d) =>
    t.flowers.map((_, i) => days.slice(d).filter((x) => x.suitable[i]).length),
  )
  const budget = days.map((_, d) =>
    sum(days.slice(d).map((x) => x.income + (x.fog ? count(x.suitable.slice(6).map(Number)) : 0))),
  )
  function actions(d: number, left: number, rem: number[]) {
    const { income, suitable, fog } = days[d]
    const afterMist = rem.map((n, i) => (n && fog && i >= 6 && suitable[i] ? n - 1 : n))
    const ready = afterMist.reduce(
      (mask, n, i) => (n && suitable[i] && n === rem[i] ? mask | (1 << i) : mask),
      0,
    )
    const tank = Math.min(t.capacity, left + income)
    return lookup(ready, t.blocked[d])
      .filter((x) => x.cost <= tank)
      .map((x) => ({
        ...x,
        left: tank - x.cost,
        rem: afterMist.map((n, i) => n - x.paid[i]),
      }))
  }
  const finish = {
    ways: 1,
    optimal: 1,
    cost: 0,
    length: 0,
    fixed: -1,
    boards: 0,
    gates: 0,
    carry: 0,
    idle: 0,
  }
  const dead = {
    ways: 0,
    optimal: 0,
    cost: Infinity,
    length: Infinity,
    fixed: 0,
    boards: Infinity,
    gates: Infinity,
    carry: Infinity,
    idle: Infinity,
  }
  const cache = new Map<string, typeof finish>()
  function visit(d: number, left: number, rem: number[]): typeof finish {
    if (!rem.some(Boolean)) return finish
    if (d === days.length || sum(rem) > budget[d] + left || rem.some((v, i) => v > opportunities[d][i]))
      return dead
    const key = [d, left, ...rem].join()
    if (cache.has(key)) return cache.get(key)!
    const result = { ...dead }
    for (const action of actions(d, left, rem)) {
      const next = visit(d + 1, action.left, action.rem)
      if (!next.ways) continue
      const cost = next.cost + action.cost
      if (cost < result.cost) result.optimal = 0
      if (cost <= result.cost) result.optimal += next.optimal
      result.cost = Math.min(result.cost, cost)
      result.ways += next.ways
      result.length = Math.min(result.length, next.length + 1)
      result.fixed |= next.fixed & action.layouts
      result.boards = Math.min(result.boards, Math.max(next.boards, action.boards))
      result.gates = Math.min(result.gates, Math.max(next.gates, action.gates))
      result.carry = Math.min(
        result.carry,
        next.carry + Number(action.cost > days[d].income + (d ? 0 : t.start)),
      )
      result.idle = Math.min(result.idle, next.idle + Number(!action.cost))
    }
    if (result.ways) {
      const state = { day: d, left, spent: 0, grown: t.needs.map((n, i) => n - rem[i]) }
      assert.equal(risk(t, state), -1, 'False warning for a playable forecast')
    }
    cache.set(key, result)
    return result
  }
  return { actions, visit }
}

test('Six different regions exercise all cultivars, teaching one new tool at a time', () => {
  assert.equal(fields.length, chapterSize * 6)
  assert.equal(proofs.length, fields.length)
  assert.equal(new Set(fields.flatMap((t) => t.flowers)).size, 26)
  const seen = new Set<string>()
  for (const [i, t] of fields.entries()) {
    assert.equal(t.flowers.length, 9)
    assert.equal(t.needs.length, 9)
    assert.ok(
      t.flowers.every(
        (f, k) =>
          Number.isInteger(f) &&
          f >= -2 &&
          f < 24 &&
          Number.isInteger(t.needs[k]) &&
          (f < 0 ? t.needs[k] === 0 : t.needs[k] > 0),
      ),
    )
    assert.ok(t.weather.length >= (i ? 4 : 2) && t.weather.length <= (i ? 10 : 3))
    assert.equal(t.weather.length, t.solution.length)
    assert.equal(t.weather.length, t.blocked.length)
    assert.ok(t.blocked.every((m) => Number.isInteger(m) && m >= 0 && m < 7))
    assert.ok(t.start >= 0 && t.start <= t.capacity && t.base > 0)
    assert.ok([1, 2, 3].includes(t.gates) && [0, 1, 2].includes(t.boards))
    assert.equal(proofs[i].id, i + 1)
    assert.equal(proofs[i].chapter, Math.floor(i / chapterSize) + 1)
    const tiles = t.flowers.map((f, k) => (f < 0 ? f : 2 * t.needs[k] + (f % 2)))
    assert.ok(!seen.has(tiles.join()))
    seen.add(tiles.join())
    seen.add(tiles.map((_, k) => tiles[k + 2 - 2 * (k % 3)]).join())
  }
  assert.deepEqual(
    fields[0].solution.map((p) => p.pour),
    [
      [3, 0, 0],
      [0, 3, 0],
      [0, 0, 3],
    ],
  )
  assert.equal(
    fields.findIndex((t) => !!t.boards),
    5,
  )
  assert.equal(
    fields.findIndex((t) => t.flowers.includes(-2)),
    6,
  )
  assert.equal(
    fields.findIndex((t) => t.gates === 2),
    10,
  )
  assert.equal(
    fields.findIndex((t) => t.boards === 2),
    11,
  )
  assert.equal(
    fields.findIndex((t) => t.weather.includes('heat')),
    12,
  )
  assert.equal(
    fields.findIndex((t) => t.weather.includes('fog')),
    15,
  )
  assert.equal(
    fields.findIndex((t) => t.gates === 3),
    17,
  )
  assert.equal(
    fields.findIndex((t) => t.blocked.some(Boolean)),
    20,
  )
  assert.ok(proofs[4].idle && proofs[4].carry && proofs[5].change)
  assert.equal(proofs[11].boards, 2)
  assert.equal(proofs[17].gates, 3)
  assert.ok(proofs[29].gates === 3 && proofs[29].boards === 2 && proofs[29].carry)
})

test('Individual droplets independently prove budgets, alternatives, equipment, storage and deadlines', () => {
  for (const [i, t] of fields.entries()) {
    const stats = proofs[i]
    const { visit, actions } = oracle(t)
    const { cost, ways, optimal, length, boards, gates, carry, idle, fixed } = visit(0, t.start, t.needs)
    assert.ok(ways >= 2 && optimal >= 2)
    assert.equal(length, t.weather.length)
    assert.equal(stats.days, length)
    assert.equal(stats.demand, sum(t.needs))
    assert.deepEqual(
      { cost, ways, optimal, boards, gates, carry, idle, change: !fixed },
      {
        cost: stats.cost,
        ways: stats.ways,
        optimal: stats.optimal,
        boards: stats.boards,
        gates: stats.gates,
        carry: stats.carry,
        idle: stats.idle,
        change: stats.change,
      },
      'Field ' + (i + 1),
    )
    let s = initial(t)
    for (const [day, p] of t.solution.entries()) {
      const choices = actions(
        day,
        s.left,
        t.needs.map((n, j) => n - s.grown[j]),
      )
      const expected = choices.map((x) => [x.left, ...x.rem].join()).sort()
      const actual = options(t, s)
        .map((plan) => {
          const { state } = release(t, s, plan)
          return [state.left, ...t.needs.map((n, j) => n - state.grown[j])].join()
        })
        .sort()
      assert.deepEqual(actual, expected)
      assert.equal(choices.length, stats.decisions[day])
      assert.equal(choices.filter((x) => visit(day + 1, x.left, x.rem).ways).length, stats.safe[day])
      const r = release(t, s, p)
      assert.equal(r.lost, 0)
      s = r.state
    }
    assert.equal(s.spent, cost)
    s = initial(t)
    for (const [day, p] of stats.alternate.entries()) {
      const all = actions(
        day,
        s.left,
        t.needs.map((n, j) => n - s.grown[j]),
      )
      assert.equal(all.filter((x) => visit(day + 1, x.left, x.rem).ways).length, stats.alternateSafe[day])
      s = release(t, s, p).state
    }
  }
})

test('Both distinct routes work with forecast, daily plank return, undo and save restoration', () => {
  let game = new Terraces()
  for (const [i, t] of fields.entries()) {
    assert.ok(game.select(i))
    const signatures = new Set<string>()
    for (const moves of [proofs[i].alternate, t.solution]) {
      assert.ok(game.restart())
      for (const [day, p] of moves.entries()) {
        assert.ok(game.visit(day) && game.choose(p))
        assert.equal(risk(t, game.forecast), -1)
        assert.equal(game.preview.lost, 0)
      }
      assert.ok(game.visit(0))
      game = Terraces.restore(game.snapshot())
      const days: string[] = []
      for (const [day, p] of moves.entries()) {
        const { state } = game
        const { hits, won } = game.preview
        assert.deepEqual(game.plan, p)
        days.push(hits.join(''))
        assert.ok(game.pour())
        assert.equal(won, day === moves.length - 1)
        if (!won) {
          assert.ok(game.undo())
          assert.deepEqual(game.state, state)
          assert.deepEqual(game.plan, p)
          assert.ok(game.pour())
          assert.deepEqual(game.plan, moves[day + 1])
        }
      }
      signatures.add(days.join())
      assert.ok(game.won && game.stars === 3)
    }
    assert.equal(signatures.size, 2)
    assert.equal(game.best(i), 3)
  }
  assert.equal(Terraces.restore(game.snapshot()).completed, 6)
})

test('Fog, daily closures and extra gates change what can be achieved', () => {
  const fogRequired: number[] = []
  const affectedByClosure: number[] = []
  for (const [i, t] of fields.entries()) {
    if (t.weather.includes('fog')) {
      // Clouds keep the same light and inflow rules, removing only the dew.
      const noDew = oracle({ ...t, weather: t.weather.map((w) => (w === 'fog' ? 'cloud' : w)) })
      if (!noDew.visit(0, t.start, t.needs).ways) fogRequired.push(i + 1)
    }
    if (t.blocked.some(Boolean)) {
      const open = oracle({ ...t, blocked: t.blocked.map(() => 0) })
      if (open.visit(0, t.start, t.needs).ways > proofs[i].ways) affectedByClosure.push(i + 1)
    }
  }
  assert.deepEqual(fogRequired, [17, 18, 19, 20, 22, 23, 24, 25, 27, 28, 29, 30])
  assert.deepEqual(affectedByClosure, [21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
  // Keep the finale's ten-day rhythm. Every winning path must open all
  // three springs on the last day, even with access to both planks.
  const t = fields.at(-1)!
  for (const mask of [1, 2, 4]) {
    const blocked = t.blocked.slice()
    blocked[blocked.length - 1] = mask
    assert.equal(oracle({ ...t, blocked }).visit(0, t.start, t.needs).ways, 0)
  }
})
