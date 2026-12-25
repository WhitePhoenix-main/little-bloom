import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange } from '../src/layout'
import { Lake, lakeBalance, type Branch } from '../src/lake'

const { bonus, voyages, costs, capacity, retail, wrap, demandSeconds, demandMultiplier } = lakeBalance
const branches = Object.keys(costs) as Branch[]
function until(lake: Lake, condition: () => boolean) {
  const end = lake.time + 120
  while (!condition() && lake.time < end) lake.tick(0.25)
  assert.ok(condition(), 'Workshop stalled for two minutes')
}
function reopen(lake: Lake, portrait = false) {
  const copy = new Lake(arrange(portrait))
  const [base, extra] = JSON.parse(JSON.stringify([lake.snapshot(), lake.extra()]))
  copy.restore(base)
  copy.restoreExtra(extra)
  assert.deepEqual(copy.extra(), lake.extra())
  assert.deepEqual(copy.snapshot(), lake.snapshot())
  assert.equal(copy.sent, lake.sent)
  assert.equal(copy.delivered, lake.delivered)
  assert.equal(copy.stars, lake.stars)
  return copy
}

test('one travel bonus buys any first upgrade; the forest controls are disabled', () => {
  for (const branch of branches) {
    const lake = new Lake(arrange(false))
    assert.ok(lake.auto && lake.hired && lake.speed)
    assert.ok(lake.beds.every((b) => b.level === 1 && b.phase === 'growing'))
    assert.equal(lake.coins, bonus)
    assert.equal(lake.stars, 1)
    assert.equal(lake.earned, 0)
    assert.deepEqual(lake.availableOrders, [])
    assert.ok(!lake.accept(0) && !lake.water(1) && !lake.upgrade(0) && !lake.plant(1))
    assert.ok(!lake.buy('speed') && !lake.buy('auto') && !lake.buy('hire'))
    assert.equal(lake.upgradeCost(branch), bonus)
    assert.ok(lake.improve(branch))
    assert.equal(lake.improvements, 1)
    assert.equal(lake.coins, 0)
    assert.ok(!lake.improve(branch))
    assert.equal(reopen(lake).coins, 0)
  }
})

test('storage is capped per variety; overflow earns retail and never triggers forest bonuses', () => {
  const lake = new Lake(arrange(false))
  const stored = [0, 0, 0]
  let revenue = 0
  for (const e of lake.tick(180)) {
    if (e.type === 'pick') continue
    const full = stored[e.bed] === lake.capacity
    assert.equal(e.amount, full ? retail[0][e.bed] : 0)
    if (full) revenue += e.amount
    else stored[e.bed]++
  }
  assert.ok(lake.helperSales > 0 && lake.helperSales < lake.sales)
  assert.ok(stored.every((n) => n === lake.capacity))
  assert.deepEqual(lake.stock, stored)
  assert.ok(revenue > 0)
  assert.equal(lake.coins, revenue + bonus)
  assert.equal(lake.dew, 0)
  assert.equal(lake.sent, 0)
  assert.ok(lake.improve('basket'))
  assert.ok(lake.capacity > stored[0])
  until(lake, () => lake.stock.every((n) => n === lake.capacity))
  reopen(lake)
})

test('routing is decided at handoff; switching varieties does not sell accumulated stock', () => {
  const lake = new Lake(arrange(true))
  assert.ok(lake.improve('retail'))
  until(lake, () => lake.bear.flower !== null || lake.helper.flower !== null)
  const flower = (lake.bear.flower ?? lake.helper.flower)!
  assert.ok(lake.toggle(flower))
  const copy = reopen(lake, true)
  const price = lake.price(flower)
  const events = lake.tick(30)
  assert.deepEqual(copy.tick(30), events)
  assert.ok(events.some((e) => e.type === 'sale' && e.bed === flower && e.amount === price))
  assert.equal(lake.stock[flower], 0)
  assert.ok(lake.toggle(flower))
  until(lake, () => lake.stock[flower] === 1)
  assert.ok(lake.toggle(flower))
  const coins = lake.coins
  assert.ok(!lake.toggle(-1) && !lake.toggle(3) && !lake.toggle(0.5))
  assert.equal(lake.coins, coins)
  assert.equal(lake.stock[flower], 1)
})

test('demand rotates on game time, surviving a pause, save and change of orientation', () => {
  let lake = new Lake(arrange(false))
  for (let turn = 0; turn < 4; turn++) {
    const target = turn % lake.beds.length
    assert.equal(lake.demand, target)
    assert.equal(lake.demandLeft, demandSeconds)
    lake.beds.forEach((_, i) =>
      assert.equal(lake.price(i), retail[0][i] * (i === target ? demandMultiplier : 1)),
    )
    lake.tick(demandSeconds - 0.25)
    assert.equal(lake.demandLeft, 1)
    lake.paused = true
    assert.deepEqual(lake.tick(demandSeconds), [])
    assert.equal(lake.demand, target)
    lake = reopen(lake, turn % 2 === 0)
    assert.equal(lake.demandLeft, 1)
    lake.tick(0.25)
  }
})

test('only explicit retail earns the premium, with no change to accumulated stock or overflow', () => {
  const store = new Lake(arrange(false))
  assert.ok(store.improve('retail'))
  store.tick(demandSeconds)
  assert.ok(store.stock.every((n) => n === store.capacity))
  const sell = reopen(store)
  const saved = [...sell.stock]
  const target = sell.demand
  assert.ok(sell.toggle(target))
  const duration = demandSeconds - 1
  const events = store.tick(duration)
  let count = 0
  const expected = events.map((e) => {
    if (e.type === 'pick' || e.bed !== target) return e
    assert.equal(e.amount, retail[1][target])
    count++
    return { ...e, amount: e.amount * demandMultiplier }
  })
  assert.ok(count > 0)
  assert.deepEqual(sell.tick(duration), expected)
  assert.deepEqual(sell.stock, saved)
  assert.equal(sell.earned - store.earned, count * retail[1][target] * (demandMultiplier - 1))
  const copy = reopen(sell)
  assert.equal(copy.extra().specials[1][target], count)
  copy.tick(1)
  assert.equal(copy.price(target), retail[1][target])
  const malformed = copy.extra()
  malformed.specials[1][target] = malformed.singles[1][target] + 1
  assert.throws(() => copy.restoreExtra(malformed))
  const old = store.extra()
  const legacy = {
    keep: old.keep,
    stock: old.stock,
    levels: old.levels,
    bouquets: old.bouquets,
    singles: old.singles,
  }
  store.restoreExtra(legacy)
  assert.deepEqual(store.extra(), old)
  assert.throws(() => sell.restoreExtra(legacy))
})

test('bouquets are manual and atomic, honor wrapping and cannot be sent during pause', () => {
  const lake = new Lake(arrange(false))
  const first = lake.offers[0]
  assert.equal(lake.send(first.id), 0)
  assert.ok(lake.improve('wrap'))
  until(lake, () => lake.offers[0].ready)
  const stock = [...lake.stock]
  lake.paused = true
  assert.ok(!lake.improve('retail') && !lake.toggle(0))
  assert.equal(lake.send(first.id), 0)
  assert.deepEqual(lake.tick(60), [])
  lake.paused = false
  assert.equal(lake.send(-1), 0)
  assert.deepEqual(lake.stock, stock)
  const price = Math.round((first.reward * (100 + wrap[1])) / 100)
  assert.equal(lake.offers[0].reward, price)
  assert.equal(lake.send(first.id), price)
  assert.equal(lake.send(first.id), 0)
  assert.equal(lake.earned, price)
  assert.deepEqual(
    lake.stock,
    stock.map((n, i) => n - first.need[i]),
  )
  assert.equal(lake.sent, 1)
  assert.equal(
    lake.delivered,
    first.need.reduce((a, b) => a + b),
  )
  reopen(lake)
})

test('the last prerequisite grants the star once, whether it is an upgrade or a bouquet', () => {
  for (const upgradeLast of [true, false]) {
    const lake = new Lake(arrange(false))
    const goal = lake.nextGoal!
    const id = lake.offers[0].id
    assert.ok(lake.improve('basket'))
    let reward = 0
    while (lake.delivered < goal.flowers) {
      until(lake, () => lake.offers[0].ready)
      if (!upgradeLast && lake.improvements < goal.upgrades && lake.coins >= lake.upgradeCost('wrap'))
        assert.ok(lake.improve('wrap'))
      const { reward: price } = lake.offers[0]
      const before = lake.earned
      reward = lake.send(id) - price
      assert.equal(lake.earned - before, price + reward)
    }
    if (upgradeLast) {
      assert.equal(lake.stars, 1)
      assert.equal(reward, 0)
      const before = lake.earned
      assert.ok(lake.improve('wrap'))
      reward = lake.earned - before
    }
    assert.equal(reward, goal.bonus)
    assert.equal(lake.stars, 2)
    assert.equal(lake.send(id), 0)
    const copy = reopen(lake, true)
    assert.equal(copy.voyage, voyages[1].name)
    assert.equal(copy.earned, lake.earned)
  }
})

test('every route offers a basic bouquet; complementary orders reward a larger basket', () => {
  assert.equal(costs.basket.length + 1, capacity.length)
  assert.equal(costs.retail.length + 1, retail.length)
  assert.equal(costs.wrap.length + 1, wrap.length)
  assert.equal(
    voyages.at(-1)!.goal.upgrades,
    branches.reduce((total, k) => total + costs[k].length, 0),
  )
  for (const [stage, { recipes }] of voyages.entries()) {
    assert.ok(recipes.some((o) => Math.max(...o.need) <= capacity[0]))
    assert.ok(recipes.every((o) => Math.max(...o.need) <= capacity.at(-1)!))
    if (stage === voyages.length - 1) continue
    const [small, middle, large] = recipes
    const pair = large.need.map((n, i) => n + middle.need[i])
    assert.ok(pair.every((n) => n === pair[0] && n <= capacity[stage]))
    const unitPrice = (r: typeof small) => r.reward / r.need.reduce((a, b) => a + b)
    assert.ok(unitPrice(large) > unitPrice(middle) && unitPrice(middle) > unitPrice(small))
  }
})

test('reopening at every star preserves commissions, upgrades and continuing play at the regatta', () => {
  let lake = new Lake(arrange(false))
  while (!lake.finished && lake.time < 3600) {
    const stars = lake.stars
    const branch = branches.reduce((a, b) => (lake.upgradeCost(a) <= lake.upgradeCost(b) ? a : b))
    lake.improve(branch)
    const next = lake.offers.filter((o) => o.ready).at(-1)
    if (next) assert.ok(lake.send(next.id))
    if (stars !== lake.stars) lake = reopen(lake)
    lake.tick(10)
  }
  assert.ok(lake.finished)
  assert.equal(lake.stars, 5)
  assert.equal(lake.nextGoal, null)
  for (const branch of branches) {
    assert.equal(lake.upgradeCost(branch), Infinity)
    assert.ok(!lake.improve(branch))
  }
  until(lake, () => lake.offers.every((o) => o.ready))
  const largest = lake.offers.at(-1)!
  assert.equal(lake.send(largest.id), largest.reward)
  assert.ok(lake.finished)
  const copy = reopen(lake)
  assert.deepEqual(copy.tick(30), lake.tick(30))
})

test('invalid stock, receipts, prices and replayed bonus are rejected before applying extras', () => {
  const lake = new Lake(arrange(false))
  lake.tick(100)
  assert.ok(lake.send(lake.offers[0].id))
  const original = lake.extra()
  const malformed: unknown[] = [
    null,
    {},
    { ...original, keep: [true, true, 1] },
    { ...original, levels: { ...original.levels, wrap: wrap.length } },
    { ...original, stock: [lake.capacity + 1, 0, 0] },
    { ...original, stock: [1, 0.5, 0] },
    { ...original, stock: [1, 1, -1] },
    { ...original, bouquets: [] },
    { ...original, singles: null },
  ]
  const forged = lake.extra()
  forged.bouquets[0][1]++
  malformed.push(forged)
  for (const data of malformed) {
    assert.throws(() => lake.restoreExtra(data))
    assert.deepEqual(lake.extra(), original)
  }
  for (const changes of [
    { coins: lake.coins + bonus },
    { earned: lake.earned + 1 },
    { dew: 1 },
    { speed: false },
  ]) {
    const copy = new Lake(arrange(false))
    copy.restore({ ...lake.snapshot(), ...changes })
    assert.throws(() => copy.restoreExtra(original))
  }
})
