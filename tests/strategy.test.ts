import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import { balance } from '../src/sim'

// Exercise the archived standalone shop for old-save compatibility.
// Earn the starting funds with a single free crop, then let both workers rest.
function hired(extra = 0) {
  const p = new Profile(arrange(false))
  const g = p.forest
  const cost = balance.beds[1].costs[0] + balance.hireCost + extra
  while (g.coins < cost || g.sales < balance.hireAfterSales) {
    assert.ok(g.time < 3600)
    if (g.beds[0].phase === 'empty') assert.ok(g.plant(0))
    p.game.tick(1)
  }
  assert.ok(g.upgrade(1) && g.buy('hire'))
  p.game.tick(30)
  assert.ok(g.beds.every((b) => b.phase === 'empty'))
  assert.equal(g.dew, balance.dew.capacity)
  return p
}
function reopen(p: Profile, portrait = true) {
  const restored = Profile.restore(JSON.parse(JSON.stringify(p.snapshot())), arrange(portrait))
  assert.deepEqual(restored.snapshot(), p.snapshot())
  return restored
}
function next(p: Profile, type: 'pick' | 'sale') {
  for (let n = 0; n < 60 * 120; n++) {
    const found = p.game.tick(1 / 120).find((e) => e.type === type)
    if (found) return found
  }
  throw Error('Timed out waiting for ' + type)
}
function sale(p: Profile) {
  const event = next(p, 'sale')
  assert.equal(event.type, 'sale')
  return event
}

test('order watering waits for two useful units and stays with the picked flower across reloads', () => {
  const p = hired()
  const g = p.forest
  g.dewMode = 'orders'
  assert.ok(g.plant(0))
  assert.equal(sale(p).amount, g.price(0))
  const id = g.availableOrders.find(
    (i) => balance.orders[i].need[0] > balance.dew.multiplier && balance.orders[i].need[1] === 1,
  )!
  assert.ok(g.accept(id) && g.plant(1))
  assert.equal(sale(p).amount, g.price(1))
  assert.equal(g.need(1), 0)
  assert.equal(g.dew, balance.dew.capacity)
  assert.ok(g.plant(0))
  next(p, 'pick')
  assert.equal(g.dew, balance.dew.capacity - 1)
  const copy = reopen(p)
  assert.equal(copy.forest.dewMode, 'orders')
  copy.forest.dewMode = 'manual'
  const reward = g.price(0) * balance.dew.multiplier
  assert.equal(sale(copy).amount, reward)
  assert.equal(copy.forest.need(0), g.need(0) - balance.dew.multiplier)
  const after = reopen(copy, false)
  assert.deepEqual(after.game.tick(30), [])
  assert.equal(after.forest.coins, g.coins + reward)
  assert.equal(after.forest.sales, g.sales + 1)
})

test('a stem already in transit counts against the order before a second drop is spent', () => {
  const p = hired()
  const g = p.forest
  // Lengthen the walk to force a second harvest of the same kind before checkout.
  const layout = arrange(false)
  layout.counter.x += 30
  g.setLayout(layout)
  g.dewMode = 'orders'
  const id = g.availableOrders.find((i) => balance.orders[i].need[0] === balance.dew.multiplier + 1)!
  assert.ok(g.accept(id))
  for (let i = 0; i < 2; i++) {
    assert.ok(g.plant(0))
    assert.equal(next(p, 'pick').bed, 0)
  }
  assert.equal(g.bear.flower, 0)
  assert.equal(g.helper.flower, 0)
  assert.equal(g.dew, balance.dew.capacity - 1)
  const copy = reopen(p)
  assert.equal(sale(copy).amount + sale(copy).amount, g.price(0) * (balance.dew.multiplier + 1))
  assert.equal(copy.forest.need(0), 0)
})

test('value mode skips cheaper stems and never waters a hand-watered bed again', () => {
  const p = hired()
  p.forest.dewMode = 'value'
  const copy = reopen(p)
  const g = copy.forest
  assert.equal(g.dewMode, 'value')
  assert.ok(g.price(1) > g.price(0) && g.plant(0))
  assert.equal(sale(copy).amount, g.price(0))
  for (const manual of [true, false]) {
    const drops = g.dew
    assert.ok(g.plant(1))
    if (manual) assert.ok(g.water(1))
    next(copy, 'pick')
    assert.equal(g.dew, drops - 1)
    assert.equal(sale(copy).amount, g.price(1) * balance.dew.multiplier)
    assert.equal(g.dew, drops - 1 + Number(g.sales % balance.dew.every === 0))
  }
})

function visit() {
  const p = hired(balance.beds[2].costs[0] + balance.autoCost)
  p.forest.dewMode = 'value'
  assert.ok(p.forest.upgrade(2) && p.forest.buy('auto') && p.travel(arrange(false)))
  return p
}

test('a reserved bouquet keeps only what it needs, pays retail once and still requires dispatch', () => {
  const p = visit()
  const lake = p.lake!
  const offer = lake.offers.find((o) => o.need.includes(0))!
  assert.ok(!lake.selectRecipe(offer.id))
  assert.ok(lake.improve('retail') && lake.selectRecipe(offer.id))
  const stock = offer.need.map(() => 0)
  let retail = 0
  for (let n = 0; n < 12; n++) {
    const { bed, amount } = sale(p)
    if (stock[bed] < offer.need[bed]) {
      stock[bed]++
      assert.equal(amount, 0)
    } else {
      assert.equal(amount, lake.price(bed))
      retail += amount
    }
    assert.deepEqual(lake.stock, stock)
  }
  assert.ok(retail > 0 && lake.earned === retail && !lake.sent)
  assert.deepEqual(lake.stock, offer.need)
  const copy = reopen(p)
  const shop = copy.lake!
  assert.equal(copy.forest.dewMode, 'value')
  assert.equal(shop.reserve, offer.id)
  assert.equal(shop.send(offer.id), offer.reward)
  assert.equal(shop.send(offer.id), 0)
  assert.equal(shop.reserve, offer.id)
  const final = reopen(copy, false).lake!
  assert.equal(final.earned, retail + offer.reward)
  assert.equal(final.sent, 1)
  assert.equal(final.send(offer.id), 0)
  assert.ok(final.toggle(0))
  assert.equal(final.reserve, null)
  assert.equal(final.storing(0), false)
})

test('a new route releases the reserve, and oversized recipes cannot be selected', () => {
  const p = visit()
  const g = p.lake!
  const id = g.offers[0].id
  assert.ok(g.improve('retail') && g.selectRecipe(id))
  g.paused = true
  assert.ok(!g.selectRecipe(id))
  g.paused = false
  while (g.stars === 1 && g.time < 600) {
    p.game.tick(1)
    if (!g.levels.wrap) g.improve('wrap')
    if (g.stars === 1 && g.offers[0].ready) assert.ok(g.send(id))
  }
  assert.equal(g.stars, 2)
  assert.equal(g.reserve, null)
  const large = g.offers.find((o) => Math.max(...o.need) > g.capacity)!
  assert.ok(!g.selectRecipe(large.id) && !g.selectRecipe(id))
  const bad = p.snapshot()
  bad.lake!.extra.reserve = id
  assert.throws(() => Profile.restore(bad, arrange(false)))
})

test('invalid or locked strategies are rejected, older saves default to manual choices', () => {
  const layout = arrange(false)
  const fresh = new Profile(layout).snapshot()
  assert.throws(() => Profile.restore({ ...fresh, dewMode: 'orders' }, layout))
  const data = visit().snapshot()
  assert.throws(() => Profile.restore({ ...data, dewMode: 'other' }, layout))
  data.lake!.extra.reserve = 0
  assert.throws(() => Profile.restore(data, layout))
  const old = JSON.parse(JSON.stringify(data))
  delete old.dewMode
  delete old.lake.extra.reserve
  const recovered = Profile.restore(old, layout)
  assert.equal(recovered.forest.dewMode, 'manual')
  assert.equal(recovered.lake!.reserve, null)
})
