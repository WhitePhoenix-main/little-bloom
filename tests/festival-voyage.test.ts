import test from 'node:test'
import assert from 'node:assert/strict'
import type { Shipment } from '../src/festival-types'
import { chart, fares, hop, route, start, SWAP, voyage, voyagePlan, WAIT } from '../src/festival-voyage-rules'

const base: Shipment = {
  program: 0,
  round: 0,
  flower: 0,
  grower: 0,
  courier: 0,
  known: [],
  targets: [0, 1],
  gardenGold: false,
  blooms: 1,
  terraces: 1,
  islands: 1,
  shops: 1,
}

test('Both gates and all three decorations remain reachable on every voyage', () => {
  let cheaperBear = 0,
    cheaperRaccoon = 0,
    scentMatters = 0,
    within = 0
  for (const program of [0, 1, 2])
    for (let round = 0; round < 9; round++) {
      const prices: number[] = []
      for (const flower of [0, 1]) {
        for (const courier of [0, 1]) {
          const t = { ...base, program, round, flower, courier }
          const best = voyage(t, voyagePlan(t, -1, -1))
          assert.ok(best.gold)
          prices.push(best.cost)
          const costs = []
          for (const decor of [0, 1, 2])
            for (const port of [0, 1]) {
              const moves = voyagePlan(t, decor, port)
              const trip = voyage(t, moves)
              assert.equal(trip.done, true)
              assert.deepEqual([trip.decor, trip.port], [decor, port])
              assert.equal(trip.stamps, (1 << trip.map.stops.length) - 1)
              assert.ok(moves.length < fares.history)
              costs.push(trip.cost)
              if (trip.gold) within++
            }
          assert.equal(best.cost, Math.min(...costs))
        }
        const [a, b] = prices.slice(-2)
        if (a < b) cheaperBear++
        if (a > b) cheaperRaccoon++
      }
      if (prices[0] !== prices[2] || prices[1] !== prices[3]) scentMatters++
    }
  assert.ok(cheaperBear > 0 && cheaperRaccoon > 0 && scentMatters > 0)
  assert.ok(within > 108 && within < 648)
})

test('Loading is automatic once. Trading later takes no time or fuel. An expensive detour can still finish', () => {
  const path = [4, 1, 2]
  const atShop = voyage(base, path)
  assert.deepEqual([atShop.decor, atShop.port, atShop.cargo], [-1, -1, 0])
  const traded = voyage(base, [...path, SWAP])
  assert.equal(traded.cargo, 1)
  assert.equal(traded.cost, atShop.cost)
  assert.equal(traded.turn, atShop.turn)
  const delay = [...path, SWAP, ...Array(12).fill(WAIT)]
  const paused = voyage(base, delay)
  const tail = route(base, paused.map, paused, -1, 1)
  const trip = voyage(base, [...delay, ...tail])
  assert.ok(trip.done && !trip.gold)
  assert.equal(trip.decor, 1)
  assert.equal(trip.port, 1)
})

test('Pearls require the tide on arrival. Waiting works. A crossing checks the tide on departure', () => {
  const t = { ...base, program: 1 }
  const prefix = [WAIT, 4, 2, 7]
  assert.equal(voyage(t, prefix).stamps, 0)
  assert.equal(voyage(t, [...prefix, WAIT, WAIT]).stamps, 1)
  const later = { ...t, round: 3 }
  const map = chart(later)
  const link = map.edges.find((e) => e.gate >= 0)!
  const step = (turn: number) =>
    hop(
      later,
      map,
      { ...start(later), at: link.a, turn, stamps: (1 << map.stops.length) - 1, cargo: 0 },
      link.b,
    )
  assert.equal(step(map.phase.indexOf(1 - link.gate)), null)
  assert.ok(step(map.phase.indexOf(link.gate)))
})

test('Parade flags can be taken out of order. Constellations must start at the first star', () => {
  for (const program of [0, 2]) {
    const t = { ...base, program, round: 2 }
    const map = chart(t)
    const s = { ...start(t), at: map.stops[1] }
    assert.equal(hop(t, map, s, WAIT)!.stamps, program === 0 ? 2 : 0)
    assert.equal(hop(t, map, { ...s, stamps: 1 }, WAIT)!.stamps, 3)
  }
})

test('Garden and workshop bonuses add to the budget. The post grants free waits, not free crossings', () => {
  const t = { ...base, round: 5 }
  const full = { ...t, gardenGold: true, islands: 4, shops: 6 }
  const a = voyage(t, [WAIT])
  const b = voyage(full, [WAIT])
  assert.equal(b.par - a.par, fares.gardenBonus + Math.floor(full.shops / fares.shopsPerBonus))
  assert.equal(a.cost, fares.wait)
  assert.equal(b.cost, 0)
  assert.equal(b.free, 3 * fares.freeWaitPerIsland - 1)
  assert.equal(a.turn, b.turn)
  assert.equal(voyage(t, [4]).cost, voyage(full, [4]).cost)
})

// Independent price check for the last, most constrained trips. Expand in
// action order, revisiting any state whose fare improves. Unlike the game's
// solver, enumerate all exchanges and all destinations in one search.
test('On final maps every requested pair has the cheapest reachable fare', () => {
  for (const program of [0, 1, 2])
    for (const islands of [1, 4])
      for (const courier of [0, 1])
        for (const flower of [0, 1]) {
          const task = { ...base, round: 8, program, islands, courier, flower }
          const map = chart(task)
          let frontier = [start(task)]
          const best = new Map<string, number>()
          const prices = Array(6).fill(Infinity)
          for (let turn = 0; turn < fares.history && frontier.length; turn++) {
            const next = []
            for (const s of frontier) {
              for (const id of [...map.near[s.at], WAIT, SWAP]) {
                const state = hop(task, map, s, id)
                if (!state) continue
                if (id === 9 || id === 10) {
                  const key = 2 * state.cargo + id - 9
                  prices[key] = Math.min(state.cost, prices[key])
                  continue
                }
                const key = [
                  state.at,
                  state.free,
                  state.stamps,
                  state.cargo,
                  state.turn % map.phase.length,
                ].join('/')
                if (state.cost >= (best.get(key) ?? Infinity)) continue
                best.set(key, state.cost)
                next.push(state)
              }
            }
            frontier = next
          }
          for (const [i, cost] of prices.entries()) {
            const plan = voyagePlan(task, Math.floor(i / 2), i % 2)
            assert.equal(voyage(task, plan).cost, cost)
          }
        }
})

test('Reject invalid histories, shortcuts, moves after arrival and oversized hints', () => {
  for (const log of [
    [SWAP],
    [10],
    [4, 1, 2, 7, 9],
    [4, 1, 6, 9, WAIT],
    [NaN],
    [3.5],
    new Array(1),
    Array(fares.history + 1).fill(WAIT),
  ]) {
    assert.throws(() => voyage(base, log))
  }
  assert.throws(() => voyagePlan(base, 3, 1))
  assert.throws(() => voyagePlan(base, 1, -2))
})
