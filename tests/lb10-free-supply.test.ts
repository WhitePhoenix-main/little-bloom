import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bouquet, saveBouquet } from '../src/lb10/bouquet'
import { base, config } from '../src/lb10/catalog'
import { createRun, validateRun, type Plan } from '../src/lb10/counter'
import { buy } from '../src/lb10/equipment'
import { through } from '../src/lb10/fixtures'
import { freePlan } from '../src/lb10/free'
import { stockRisk } from '../src/lb10/freeSupply'
import { setStock } from '../src/lb10/pavilion'
import { serve } from './lb10-pace'

function setup() {
  const p = through(75)
  const stock = [6, 7, 8].map(base)
  assert.ok(setStock(p, stock))
  const value = bouquet(Array(5).fill(stock[0]), { name: 'Peonies' })
  p.display.draft = { value, selected: 6, from: 'display' }
  assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
  return p
}
function original<T>(make: () => T) {
  // This node:test file runs in its own process. Restore even when the
  // generator throws, before playing or comparing either queue.
  const { supply } = config.free
  const { openingGoals } = supply
  try {
    supply.openingGoals = 0
    return make()
  } finally {
    supply.openingGoals = openingGoals
  }
}
function summary() {
  return { short: 0, min: Infinity, sold: 0, signatures: 0, paid: 0 }
}
function play(plan: Plan, attempt: number, row: ReturnType<typeof summary>) {
  const run = createRun(plan, attempt)
  serve(run, 0.75)
  validateRun(run)
  assert.equal(run.status, 'won')
  row.short += Number(run.score.served < plan.required)
  row.min = Math.min(row.min, run.score.served)
  row.sold += run.score.served
  row.signatures += run.receipts.filter((o) => o.signature).length
  row.paid += run.score.revenue
}

test('H · 768 five-peony queues at 750 ms per decision preserve every quote while protecting the daily minimum', (t) => {
  const p = setup()
  const recipe = p.display.entries[0].bouquet
  const initial = config.free.supply.openingGoals
  const results = []
  for (const d of [0, 1, 2] as const) {
    const before = summary(),
      after = summary()
    let moved = 0,
      orders = 0,
      signatures = 0
    for (let i = 0; i < 256; i++) {
      p.attempts = 144 + i
      const make = () => freePlan(p, 'own', d, 'flora')
      const first = original(make)
      const next = make()
      const risk = stockRisk(next, recipe)
      assert.ok(risk)
      assert.equal(risk.bucket.id, recipe.main)
      assert.equal(risk.wait, 18)
      const cards = (s: Plan) => s.guests.flatMap((g) => g.orders)
      const old = cards(first),
        current = cards(next)
      const phases = (s: Plan) =>
        s.guests.map(({ friend, at, patience, orders }) => [friend, at, patience, orders.length])
      assert.deepEqual(phases(first), phases(next))
      assert.deepEqual(
        current.filter((o) => o.signature),
        old.filter((o) => o.signature),
      )
      assert.deepEqual(
        current.filter((o) => !o.signature),
        old.filter((o) => !o.signature),
      )
      moved += Number(current.some((o, i) => o.signature !== old[i].signature))
      orders += current.length
      signatures += current.filter((o) => o.signature).length
      play(first, p.attempts + 1, before)
      play(next, p.attempts + 1, after)
    }
    assert.ok(moved && before.short && after.sold > before.sold)
    assert.equal(after.short, 0)
    assert.ok(after.min >= config.free.minimum[d])
    results.push({ d, moved, orders, signatures, before, after })
  }
  assert.equal(config.free.supply.openingGoals, initial)
  t.diagnostic(JSON.stringify(results))
})
test('H · matching bed and bucket upgrades clear a real stock warning without changing the saved bouquet', () => {
  const p = setup()
  const recipe = structuredClone(p.display.entries[0].bouquet)
  p.coins = 980
  assert.ok(stockRisk(freePlan(p, 'own', 2, 'flora'), recipe))
  for (let i = 0; i < 2; i++) {
    assert.ok(buy(p, 'bed', 6))
    assert.ok(buy(p, 'bucket', 6))
  }
  assert.equal(p.coins, 0)
  for (const d of [0, 1, 2] as const) {
    const make = () => freePlan(p, 'own', d, 'flora')
    assert.equal(stockRisk(make(), recipe), undefined)
    assert.deepEqual(make(), original(make))
  }
  assert.equal(stockRisk(freePlan(p, 'east', 2, 'flora'), recipe), undefined)
  assert.deepEqual(p.display.entries[0].bouquet, recipe)
})
