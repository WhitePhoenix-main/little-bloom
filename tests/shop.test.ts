import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange } from '../src/layout'
import { Game, balance } from '../src/sim'
import type { Perk } from '../src/shop'

const budget =
  balance.speedCost +
  balance.hireCost +
  balance.autoCost +
  balance.beds.flatMap((b) => b.costs).reduce((a, b) => a + b, 0)
function funded() {
  const game = new Game(arrange(false))
  game.coins = 2 * budget
  return game
}

function until(game: Game, done: () => boolean) {
  const deadline = game.time + 60
  while (!done() && game.time < deadline) game.tick(1 / 60)
  assert.ok(done(), 'No progress for a minute')
}
function sell(game: Game, bed: number) {
  const { coins, sales } = game
  if (game.beds[bed].phase === 'empty') assert.ok(game.plant(bed))
  until(game, () => game.sales > sales)
  return game.coins - coins
}

test('daisies alone fund either opening, even without optional orders or dew', () => {
  for (const first of [0, 1]) {
    const game = new Game(arrange(false))
    assert.deepEqual(
      game.beds.map((b) => b.level),
      [1, 0, 0],
    )
    assert.equal(game.coins, 0)
    assert.ok(!game.plant(1) && !game.upgrade(first) && !game.accept(-1))
    const price = game.price(0),
      target = game.cost(first)
    assert.ok(price > 0 && target > 0 && Number.isFinite(target))
    for (let i = 0; i < Math.ceil(target / price); i++) assert.equal(sell(game, 0), price)
    const saved = game.coins
    assert.ok(game.upgrade(first))
    assert.equal(game.coins, saved - target)
    assert.equal(game.price(first), balance.beds[first].prices[first === 0 ? 1 : 0])
    assert.ok(first === 0 ? game.price(0) > price : game.beds[1].phase === 'growing')
  }
})

test('unlock order, backlog offer, one-time hiring and immediate auto-seeding', () => {
  const game = funded()
  assert.ok(!game.upgrade(2) && !game.buy('hire') && !game.buy('auto'))
  assert.ok(game.upgrade(1))
  assert.ok(!game.buy('hire'))
  game.tick(balance.beds[1].seconds - balance.beds[0].seconds)
  assert.ok(game.plant(0))
  until(game, () => game.backlog)
  const saved = game.coins
  assert.ok(game.buy('hire') && !game.buy('hire') && !game.buy('auto'))
  assert.equal(game.coins, saved - balance.hireCost)
  assert.ok(game.upgrade(2))
  until(game, () => game.beds.some((b) => b.phase === 'empty'))
  const before = game.coins
  assert.ok(game.buy('auto') && !game.buy('auto'))
  assert.ok(game.beds.every((b) => b.phase !== 'empty'))
  assert.equal(game.coins, before - balance.autoCost)
})

test('hiring also opens for a player who never creates a backlog', () => {
  const game = funded()
  game.upgrade(1)
  sell(game, 1)
  while (game.sales < balance.hireAfterSales) sell(game, 0)
  assert.ok(!game.backlog && game.buy('hire'))
})

test('switching orders preserves partial work and credits each bonus once', () => {
  const game = funded()
  assert.ok(!game.availableOrders.some((i) => balance.orders[i].need[1]))
  game.upgrade(1)
  sell(game, 1)
  const first = game.availableOrders.find((i) => balance.orders[i].need[0] > 1)!
  const second = game.availableOrders.find((i) => i !== first && balance.orders[i].need[1])!
  const order = balance.orders[first]
  assert.ok(game.accept(first) && !game.accept(first))
  assert.equal(sell(game, 0), game.price(0))
  const left = [...game.remaining[first]]
  assert.equal(left[0], order.need[0] - 1)
  assert.ok(game.accept(second))
  sell(game, 1)
  assert.equal(game.need(1), balance.orders[second].need[1] - 1)
  assert.deepEqual(game.remaining[first], left)
  assert.ok(game.accept(first))
  const before = game.coins
  let base = 0
  left.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      sell(game, i)
      base += game.price(i)
    }
  })
  assert.equal(game.coins - before, base + order.reward)
  assert.equal(game.order, null)
  assert.deepEqual(game.ordersDone, [first])
  assert.ok(!game.accept(first))
  assert.equal(sell(game, 0), game.price(0))
})

test('dew is capped, follows one stem through pickup and counts towards the active order', () => {
  const game = funded()
  assert.ok(game.plant(0) && !game.water(0))
  for (let i = 1; i <= balance.dew.every * (balance.dew.capacity + 1); i++) {
    sell(game, 0)
    assert.equal(game.dew, Math.min(balance.dew.capacity, Math.floor(i / balance.dew.every)))
  }
  assert.ok(!game.water(0) && !game.water(1))
  game.upgrade(1)
  const id = game.availableOrders.find((i) =>
    balance.orders[i].need.every((n, bed) => (bed === 1 ? n > balance.dew.multiplier : n === 0)),
  )!
  assert.ok(game.accept(id))
  assert.ok(game.water(1) && !game.water(1))
  assert.equal(game.dew, balance.dew.capacity - 1)
  assert.equal(sell(game, 1), game.price(1) * balance.dew.multiplier)
  assert.equal(game.need(1), balance.orders[id].need[1] - balance.dew.multiplier)
  assert.ok(!game.beds[1].dew)
  for (let i = game.need(1); i > 1; i--) assert.equal(sell(game, 1), game.price(1))
  assert.ok(game.plant(1) && game.water(1))
  assert.equal(sell(game, 1), game.price(1) * balance.dew.multiplier + balance.orders[id].reward)
  assert.equal(game.remaining[id][1], 0)
  assert.deepEqual(game.ordersDone, [id])
})

function automated() {
  const game = funded()
  game.upgrade(1)
  game.upgrade(2)
  game.plant(0)
  until(game, () => game.backlog)
  assert.ok(game.buy('hire') && game.buy('auto'))
  return game
}

test('rotating in flight and pausing at the till cannot duplicate a helper payment', () => {
  const game = automated()
  const bee = game.helper
  game.dew = 1
  until(game, () => bee.phase === 'pick')
  assert.ok(game.water(bee.target!))
  until(game, () => bee.phase === 'return')
  const { flower, progress, x } = bee
  assert.ok(!game.beds[flower!].dew)
  game.setLayout(arrange(true))
  assert.notEqual(bee.x, x)
  assert.equal(bee.flower, flower)
  assert.equal(bee.progress, progress)
  until(game, () => bee.phase === 'give')
  const buyer = game.customers[0]
  game.paused = true
  const { time, coins, helperSales } = game
  assert.ok(!game.buy('speed') && !game.upgrade(0) && !game.accept(game.availableOrders[0]))
  assert.deepEqual(game.tick(120), [])
  assert.equal(game.time, time)
  assert.equal(game.coins, coins)
  game.setLayout(arrange(false))
  game.paused = false
  until(game, () => buyer.leaving)
  assert.equal(buyer.flower, flower)
  assert.equal(game.helperSales, helperSales + 1)
  assert.equal(game.coins, coins + game.price(flower!) * balance.dew.multiplier)
})

test('both workers share one queue over a long unsupervised session', () => {
  const game = automated()
  const carried = game.beds.map((_, i) => Number(game.bear.flower === i))
  const initial = game.sales
  let customer = initial
  for (let minute = 0; minute < 30; minute++) {
    if (minute === 1) game.buy('speed')
    game.setLayout(arrange(Boolean(minute % 2)))
    const last = game.sales,
      helperBefore = game.helperSales
    for (const event of game.tick(60)) {
      if (event.type === 'pick') carried[event.bed]++
      else {
        assert.ok(--carried[event.bed] >= 0, 'a sale needs a harvested flower')
        assert.equal(event.customerId, customer++)
        assert.equal(event.amount, game.price(event.bed))
      }
    }
    const beeSales = game.helperSales - helperBefore
    assert.ok(beeSales > 0 && beeSales < game.sales - last)
    assert.equal(game.sales, customer)
    assert.deepEqual(
      carried,
      game.beds.map((_, i) => Number(game.bear.flower === i) + Number(game.helper.flower === i)),
    )
  }
})

test('all orders and gifts are reachable in reverse offer order, even after five stars', () => {
  const game = automated()
  game.buy('speed')
  game.beds.forEach((bed, i) => {
    for (let n = bed.level; n < balance.beds[i].prices.length; n++) assert.ok(game.upgrade(i))
  })
  assert.equal(game.complete, true)
  assert.equal(game.gifts, 0)
  for (let n = 1; n <= balance.orders.length; n++) {
    const id = game.availableOrders.at(-1)!
    assert.ok(game.accept(id))
    for (let step = 0; game.order !== null && step < 300; step++) game.tick(1)
    assert.equal(game.order, null)
    assert.equal(game.ordersDone.length, n)
    assert.equal(game.gifts, balance.gifts.filter((g) => g.orders <= n).length)
  }
  assert.equal(game.gifts, balance.gifts.length)
  assert.deepEqual(game.availableOrders, [])
})

test('every reachable purchase combination has a path to completion with ordinary sales', () => {
  // Each affordable purchase strictly increases upgrades. Explore combinations once;
  // the fallback sales threshold removes any need to force a particular crop order.
  const items: (number | Perk)[] = [...balance.beds.keys(), 'speed', 'hire', 'auto']
  const visited = new Set<string>()
  function visit(path: (number | Perk)[]) {
    const game = funded()
    game.sales = balance.hireAfterSales
    for (const item of path) assert.ok(typeof item === 'number' ? game.upgrade(item) : game.buy(item))
    const key = [...game.beds.map((b) => b.level), game.auto, game.hired, game.speed].join()
    if (visited.has(key)) return
    visited.add(key)
    assert.equal(game.upgrades, path.length)
    assert.equal(game.rank, balance.rankSteps.filter((step) => step <= path.length).length)
    assert.ok(game.price(0) > 0)
    const next = items.filter((i) => Number.isFinite(game.cost(i)))
    if (!next.length) assert.ok(game.complete, key)
    for (const item of next) visit([...path, item])
  }
  visit([])
  assert.equal(visited.size, 860)
})
