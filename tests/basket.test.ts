import { legacyLevelCount as levelCount } from './legacy-profile'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Outlet, shopCount } from '../src/campaign'
import { shops } from '../src/catalogue'
import { claimIdle } from '../src/idle'
import { decode, encode, Journal, slots } from '../src/journal'
import { Lake } from '../src/lake'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import { basketOffer, expandBasket, pin } from '../src/purchases'
import { stationTask } from '../src/service'
import { Shift } from '../src/shifts'
import { balance, Game } from '../src/sim'

const layout = arrange(false)

function reopen(p: Profile) {
  const snapshot = p.snapshot()
  const restored = decode(encode(snapshot), (data) => Profile.restore(data, arrange(true))).value
  assert.deepEqual(restored.snapshot(), snapshot)
  return restored
}

function prepared() {
  const p = new Profile(layout)
  assert.ok(p.shift.prepare())
  return p
}

// After opening only the counter clock advances. No new crops, cutting, tools
// that grant flowers or tips are needed to complete the ordered bouquets.
function serveFromStock(p: Profile) {
  const { shift, game } = p
  const requirements = shift.preparation(game)
  const harvests = game.harvests
  assert.ok(requirements.every(({ need, have }) => need <= have))
  assert.ok(shift.start(game))
  for (let guest = 0; guest < shift.goal; guest++) {
    const t = shift.state.tickets.at(-1)!
    assert.ok(t)
    for (const [i, n] of t.need.entries()) {
      for (let k = 0; k < n; k++) {
        assert.equal(stationTask(p, i).kind, 'select')
        assert.ok(shift.place(game, t, i))
      }
    }
    assert.ok(shift.wrap(game, t, t.design.paper))
    shift.advance(game, shift.wrapTime(game) + shift.patience, [])
    assert.ok(shift.tie(game, t, t.design.ribbon))
    if (t.design.charm) assert.ok(shift.useTool(game, t, t.design.charm))
    assert.ok(shift.serve(game, t, p.tipBoost))
  }
  assert.ok(shift.done)
  assert.equal(shift.state.fast, 0)
  assert.equal(game.harvests, harvests)
  for (const { i, need, have } of requirements) assert.equal(shift.available(game, i), have - need)
}

test('every shop can pay for a full shift before opening, even with no tips or mid-shift harvests', () => {
  let p = prepared()
  for (let shop = 0; shop < shopCount; shop++) {
    if (shop) assert.ok(p.go(shop, layout, true))
    const initial = p.game.capacity
    const days =
      shop < 2 ? balance.shifts.sizes.length + balance.shifts.recipes[0].length : levelCount(shop) + 1
    for (let day = 0; day < days; day++) {
      if (day) assert.ok(p.shift.next(p.game, true))
      const { game, shift } = p
      while (shift.preparation(game).some(({ later }) => later > 0)) {
        const offer = basketOffer(game)
        assert.ok(offer && offer.capacity > game.capacity, 'no room at ' + shop + '/' + day)
        assert.ok(expandBasket(game, offer.cost), 'cannot afford basket at ' + shop + '/' + day)
        assert.equal(game.capacity, offer.capacity)
        assert.equal(shift.state.tickets.length, 0)
      }
      p.tendGardens(1200, true)
      assert.ok(shift.preparation(game).every(({ have }) => have === game.capacity))
      p = reopen(p)
      serveFromStock(p)
      p = reopen(p)
    }
    assert.ok(p.game.capacity > initial)
    assert.equal(JSON.parse(encode(p.snapshot())).version, 14)
  }
  assert.ok(p.go(0, layout, true))
  assert.equal(p.forest.capacity, balance.shifts.basketUpgrades.at(-1)!.capacity)
  assert.ok(p.go(shopCount - 1, layout, true))
  assert.equal(p.game.capacity, shops.at(-1)!.basketUpgrades.at(-1)!.capacity)
})

test('all forest recipe rotations and pier priorities fit in the largest local basket', () => {
  const forest = new Game(layout)
  const shift = new Shift()
  const { sizes, recipes } = balance.shifts
  forest.basketLevel = forest.basketUpgrades.length
  for (const [tier, book] of recipes.entries()) {
    forest.beds[tier].level = 1
    for (let day = 0; day < sizes.length + book.length; day++) {
      shift.state.day = day
      assert.ok(shift.preparation(forest).every((row) => row.need <= forest.capacity))
    }
  }
  const pier = new Lake(layout)
  const { voyages, costs } = balance.lake
  pier.levels = { basket: costs.basket.length, wrap: costs.wrap.length, retail: costs.retail.length }
  let peak = 0
  for (const [stage, { goal }] of voyages.entries()) {
    pier.delivered = goal.flowers
    assert.equal(pier.stars, stage + 1)
    for (const id of [null, ...pier.offers.map((o) => o.id)]) {
      pier.reserve = id
      for (let day = 0; day < sizes.length; day++) {
        shift.state.day = day
        for (const row of shift.preparation(pier)) {
          peak = Math.max(peak, row.need)
          assert.equal(row.later, 0)
        }
      }
    }
  }
  assert.equal(peak, pier.capacity)
})

test('a full regatta basket survives reload and serves the largest priority shift without growing more', () => {
  let p = prepared()
  for (let day = 0; day < levelCount(0); day++) {
    if (day) assert.ok(p.shift.next(p.game, true))
    if (p.shift.preparation(p.game).some((row) => row.later))
      assert.ok(expandBasket(p.game, basketOffer(p.game)!.cost))
    p.tendGardens(120, true)
    serveFromStock(p)
  }
  assert.ok(p.go(1, layout, true))
  const lake = p.lake!
  for (let day = 0; day < 40; day++) {
    if (day) assert.ok(p.shift.next(lake, true))
    while (basketOffer(lake) && lake.coins >= basketOffer(lake)!.cost)
      assert.ok(expandBasket(lake, basketOffer(lake)!.cost))
    if (!basketOffer(lake))
      for (const branch of ['wrap', 'retail'] as const)
        while (lake.coins >= lake.upgradeCost(branch)) assert.ok(lake.improve(branch))
    if (lake.finished) break
    p.tendGardens(1200, true)
    serveFromStock(p)
  }
  assert.ok(lake.finished)
  assert.ok(lake.selectRecipe(lake.offers.at(-1)!.id))
  assert.equal(Math.max(...p.shift.preparation(lake).map((row) => row.need)), lake.capacity)
  p.tendGardens(1200, true)
  assert.ok(lake.stock.every((n) => n === lake.capacity))
  p = reopen(p)
  serveFromStock(p)
  assert.ok(p.lake!.stock.includes(0))
  reopen(p)
})

test('a basket purchase is local, persistent, pause-safe, price checked and capped', () => {
  const game = new Outlet(layout, shops.at(-1)!)
  const other = new Outlet(layout, shops.at(-2)!)
  const first = basketOffer(game)!
  assert.equal(first.cost, 0)
  game.paused = true
  assert.ok(!expandBasket(game, 0))
  game.paused = false
  assert.ok(expandBasket(game, 0))
  assert.equal(game.capacity, first.capacity)
  assert.equal(game.coins, 0)
  assert.equal(other.capacity, balance.shifts.basket)
  assert.equal(game.upgrades, 0)
  assert.ok(!expandBasket(game, 0))
  assert.ok(!expandBasket(game, basketOffer(game)!.cost))
  const total = game.basketUpgrades.reduce((sum, step) => sum + step.cost, 0)
  game.coins = game.earned = total
  assert.ok(!expandBasket(game, total))
  for (const step of game.basketUpgrades.slice(1)) {
    assert.ok(expandBasket(game, step.cost))
    assert.ok(!expandBasket(game, step.cost))
  }
  assert.equal(game.coins, 0)
  assert.equal(game.basketSpent, total)
  assert.equal(basketOffer(game), undefined)
  assert.ok(!expandBasket(game, 0))
  const loaded = new Outlet(layout, game.spec)
  loaded.load(game.snapshot(), game.installed)
  assert.equal(loaded.capacity, game.capacity)
  assert.throws(() => loaded.load({ ...game.snapshot(), coins: 1 }, game.installed))
  const lake = new Lake(layout)
  assert.ok(pin(lake, 'basket'))
  assert.ok(expandBasket(lake, basketOffer(lake)!.cost))
  assert.equal(lake.goal, null)
  assert.equal(lake.improvements, 1)
  assert.equal(lake.capacity, balance.lake.capacity[1])
  assert.throws(() => lake.restore({ ...lake.snapshot(), basketLevel: 1 }))
})

test('old saves keep the base cap, impossible levels, unpaid capacity and overfull stock are rejected', () => {
  const p = prepared()
  const save = p.snapshot()
  assert.equal(JSON.parse(encode(save)).version, 11)
  assert.equal(reopen(p).game.capacity, balance.shifts.basket)
  for (const basketLevel of [-1, 0.5, 1, p.game.basketUpgrades.length + 1]) {
    const forest = { ...save.forest, basketLevel }
    assert.throws(() => Profile.restore({ ...save, forest }, layout))
  }
  save.shifts.forest.stock[0] = balance.shifts.basket + 1
  assert.throws(() => Profile.restore(save, layout))
})

test('idle harvest uses newly purchased space and preserves the exact space for undo on a loose tray', () => {
  let p = prepared()
  p.tendGardens(120, true)
  serveFromStock(p)
  assert.ok(p.shift.next(p.game, true))
  assert.ok(expandBasket(p.game, basketOffer(p.game)!.cost))
  const data = new Map([[String(slots[0]), encode(p.snapshot(), 1, Date.now() - 3600000)]])
  const journal = new Journal({
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  })
  p = journal.load((data) => Profile.restore(data, layout))!
  const before = p.shift.available(p.game, 0)
  assert.equal(claimIdle(p, journal), p.game.capacity - before)
  assert.equal(claimIdle(p, journal), 0)
  assert.ok(p.shift.start(p.game))
  assert.ok(p.shift.place(p.game, p.shift.state.tickets[0], 0))
  assert.equal(p.tendGardens(300, true), 0)
  p = reopen(p)
  assert.ok(p.shift.undo(p.game, p.shift.state.tickets[0]))
  assert.equal(p.shift.available(p.game, 0), p.game.capacity)
})
