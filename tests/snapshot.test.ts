import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange } from '../src/layout'
import { balance, Game, type GameState } from '../src/sim'

const dt = 1 / 120
function resume(game: Game, portrait = false) {
  const copy = new Game(arrange(portrait))
  copy.restore(JSON.parse(JSON.stringify(game.snapshot())))
  return copy
}
function same(a: Game, b: Game) {
  assert.deepEqual(a.snapshot(), b.snapshot())
  assert.deepEqual(a.bear, b.bear)
  assert.deepEqual(a.helper, b.helper)
  assert.deepEqual(a.customers, b.customers)
}
function until(game: Game, done: () => boolean) {
  const end = game.time + 90
  while (!done() && game.time < end) game.tick(dt)
  assert.ok(done())
}
function automated() {
  const game = new Game(arrange(false))
  game.coins =
    balance.speedCost +
    balance.hireCost +
    balance.autoCost +
    balance.beds.reduce((sum, b) => sum + b.costs[0] + b.costs[1], 0)
  assert.ok(game.plant(0) && game.upgrade(0) && game.upgrade(1) && game.upgrade(2))
  until(game, () => game.backlog)
  assert.ok(game.buy('hire') && game.buy('speed') && game.buy('auto'))
  return game
}

test('a save owns its data, including fractional time and watered shoots, but not the pause flag', () => {
  const game = new Game(arrange(false))
  same(resume(game), game)
  game.dew = 1
  assert.ok(game.plant(0) && game.water(0))
  game.tick(balance.beds[0].seconds / 2 + dt / 2)
  game.paused = true
  const state = game.snapshot()
  assert.ok(!('paused' in state))
  const copy = new Game(arrange(false))
  copy.restore(state)
  assert.equal(copy.paused, false)
  same(copy, game)
  copy.tick(dt / 2)
  assert.equal(copy.time, game.time + dt)
  assert.deepEqual(state, game.snapshot())
  game.paused = false
  game.tick(dt / 2)
  same(copy, game)
  game.tick(20)
  assert.notDeepEqual(state.beds, game.beds)
  assert.equal(copy.beds[0].dew, true)
  assert.equal(state.beds[0].dew, true)
  assert.deepEqual(copy.tick(20), [
    { type: 'pick', bed: 0 },
    { type: 'sale', bed: 0, customerId: 0, amount: copy.price(0) * balance.dew.multiplier },
  ])
  same(copy, game)
})

test('reloading on every step preserves routes, enriched stems and exact payment events in both layouts', () => {
  const game = automated()
  game.dew = balance.dew.capacity
  game.beds.forEach((_, i) => game.water(i))
  let portrait = false,
    copy = resume(game)
  const phases = new Set<string>()
  const sales = new Set<number>()
  for (let i = 0; i < 60 / dt; i++) {
    if (i % 503 === 0) game.setLayout(arrange((portrait = !portrait)))
    copy = resume(copy, portrait)
    for (const key of ['bear', 'helper'] as const) {
      const { phase, progress } = copy[key]
      phases.add(
        key + ' ' + phase + (phase === 'give' || phase === 'pick' ? ' ' + (progress >= balance.contact) : ''),
      )
      if (copy[key].flower !== null && copy.snapshot()[key].enriched) phases.add(key + ' enriched')
    }
    const expected = game.tick(dt)
    const actual = copy.tick(dt)
    assert.deepEqual(actual, expected)
    for (const event of actual)
      if (event.type === 'sale') {
        assert.ok(!sales.has(event.customerId))
        sales.add(event.customerId)
      }
    if (i % 29 === 0 || actual.length) same(copy, game)
  }
  same(copy, game)
  for (const key of ['bear', 'helper']) {
    for (const phase of ['enriched', 'pick false', 'pick true', 'give false', 'give true'])
      assert.ok(phases.has(key + ' ' + phase), key + ' ' + phase)
  }
  assert.ok(sales.size > 1)
  assert.equal(copy.sales, sales.size)
})

test('switching orders, then reloading at the reward, never resets progress or pays twice', () => {
  const game = automated()
  const [first, second] = game.availableOrders
  assert.ok(game.accept(first))
  until(game, () => game.remaining[first].some((n, i) => n < balance.orders[first].need[i]))
  const remaining = [...game.remaining[first]]
  assert.ok(game.accept(second))
  until(game, () => game.remaining[second].some((n, i) => n < balance.orders[second].need[i]))
  const copy = resume(game)
  assert.deepEqual(copy.remaining[first], remaining)
  assert.ok(copy.accept(first))
  until(copy, () => copy.ordersDone.includes(first))
  const paid = resume(copy, true)
  const buyer = paid.customers[0]
  assert.ok(buyer.paidAt !== null && !buyer.leaving)
  assert.ok(!paid.accept(first))
  const { coins, sales } = paid
  until(paid, () => buyer.leaving)
  assert.equal(paid.coins, coins)
  assert.equal(paid.sales, sales)
  assert.deepEqual(paid.ordersDone, [first])
  assert.deepEqual(paid.remaining[second], game.remaining[second])
})

test('bad timers, impossible purchases, invalid routes or inconsistent transfers fail before restore', () => {
  const game = automated()
  until(game, () => game.helper.phase === 'give' && game.helper.progress >= balance.contact)
  const clean = new Game(arrange(false))
  const initial = clean.snapshot()
  const corrupt: ((s: GameState) => void)[] = [
    (s) => (s.steps = -1),
    (s) => (s.fraction = NaN),
    (s) => (s.coins = Infinity),
    (s) => (s.hired = false),
    (s) => (s.beds[0].level = 0),
    (s) => (s.beds[1].remaining = -1),
    (s) => (s.dew = balance.dew.capacity + 1),
    (s) => s.ordersDone.push(0),
    (s) => s.remaining[0][0]++,
    (s) => (s.bear.motion.to = 'entry'),
    (s) => (s.bear.motion.progress = 2),
    (s) => (s.helper.progress = 0),
    (s) => (s.helper.enriched = true),
    (s) => (s.customers[0].paidAt = null),
    (s) => (s.customers[1].id = s.customers[0].id),
    (s) => (s.customers[1].motion.delay = -1),
  ]
  for (const mutate of corrupt) {
    const state = game.snapshot()
    mutate(state)
    assert.throws(() => clean.restore(state), Error, String(mutate))
  }
  for (const invalid of [null, {}, [], false, undefined]) assert.throws(() => clean.restore(invalid), Error)
  assert.deepEqual(clean.snapshot(), initial)
})
