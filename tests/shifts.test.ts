import { legacyLevelCount as levelCount } from './legacy-profile'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Outlet } from '../src/campaign'
import { shops } from '../src/catalogue'
import { place, tie, wrap } from '../src/free-trays'
import { decode, encode } from '../src/journal'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import { basketOffer, expandBasket } from '../src/purchases'
import { packed, Shift, type Ticket } from '../src/shifts'
import { balance } from '../src/sim'
import { orderTask, stationTask } from '../src/service'

const layout = arrange(false)
const rules = balance.shifts

function reload(profile: Profile) {
  const saved = profile.snapshot()
  const copy = decode(encode(saved), (s) => Profile.restore(s, arrange(true))).value
  assert.deepEqual(copy.snapshot(), saved)
  return copy
}

function until(profile: Profile, ready: () => boolean) {
  for (let i = 0; i < 600 && !ready(); i++) profile.tick(0.25)
  assert.ok(ready(), 'no progress after 150 seconds')
}

function firstPick() {
  const p = new Profile(layout)
  const { shift, game } = p
  shift.refill(game)
  const [first, second] = shift.state.tickets
  assert.deepEqual(
    [first.need, second.need],
    [
      [1, 0, 0],
      [1, 0, 0],
    ],
  )
  assert.ok(!shift.next(game) && !shift.pack(game, first))
  assert.equal(shift.serve(game, first, 0), null)
  p.tick(balance.idle.sowSeconds / 2)
  assert.equal(first.patience, null)
  assert.ok(game.plant(0))
  until(p, () => shift.available(game, 0) > 0)
  assert.equal(game.sales, 0)
  assert.deepEqual(shift.state.stock, [rules.stemsAtHarvest, 0, 0])
  assert.equal(first.patience, shift.patience)
  return p
}

test('pot and guest shortcuts agree, pot taps never hand out or duplicate a bouquet', () => {
  const p = new Profile(layout)
  const { game, shift } = p
  shift.refill(game)
  const [first, second] = shift.state.tickets
  assert.deepEqual(stationTask(p, 1), { kind: 'unlock', bed: 1 })
  assert.deepEqual(stationTask(p, 0), orderTask(p, first))
  assert.ok(game.plant(0))
  assert.equal(stationTask(p, 0).kind, 'wait')
  assert.deepEqual(stationTask(p, 0, true), { kind: 'water', bed: 0 })
  until(p, () => shift.canCut(game, 0))
  assert.deepEqual(stationTask(p, 0), { kind: 'cut', bed: 0 })
  assert.ok(shift.cut(game, 0))
  assert.deepEqual(stationTask(p, 0), { kind: 'select', bed: 0 })
  assert.equal(orderTask(p, first).kind, 'choose')
  for (const t of [first, second]) {
    assert.deepEqual(orderTask(p, t, 0), { kind: 'place', bed: 0, ticket: t })
    assert.ok(shift.place(game, t, 0))
    assert.equal(orderTask(p, t).kind, 'fold')
    assert.ok(shift.wrap(game, t, t.design.paper))
    assert.equal(orderTask(p, t).kind, 'wrap')
  }
  assert.equal(stationTask(p, 0).kind, 'select')
  until(p, () => orderTask(p, first).kind === 'tie')
  assert.equal(shift.serve(game, first, 0), null)
  assert.ok(shift.tie(game, first, 'mint') && shift.tie(game, second, 'berry'))
  assert.equal(shift.state.served, 0)
  assert.ok(shift.serve(game, first, 0))
  assert.equal(orderTask(p, second).kind, 'give')
  assert.deepEqual(stationTask(p, 0), { kind: 'select', bed: 0 })
})

test('pot choice is independent of tip priority, placing a stem modifies only the chosen tray', () => {
  const p = firstPick()
  const [a, b] = p.shift.state.tickets
  b.patience = p.shift.patience / 2
  assert.deepEqual(stationTask(p, 0), { kind: 'select', bed: 0 })
  assert.equal(orderTask(p, a, 0).kind, 'place')
  assert.equal(orderTask(p, a, 1).kind, 'wrong')
  assert.ok(p.shift.place(p.game, a, 0))
  assert.equal(b.packed[0], 0)
  assert.equal(orderTask(p, b, 0).kind, 'place')
})

function deliver(p: Profile, ticket: Ticket) {
  const { shift, game } = p
  if (ticket.design.charm) {
    assert.ok(shift.tie(game, ticket, ticket.design.ribbon))
    assert.ok(shift.useTool(game, ticket, ticket.design.charm))
  }
  const coins = game.coins
  const earned = game.earned
  const sales = game.sales
  const result = shift.serve(game, ticket, p.tipBoost)
  assert.ok(result)
  assert.ok(!shift.pack(game, ticket))
  assert.equal(shift.serve(game, ticket, p.tipBoost), null)
  assert.equal(game.coins, coins + result.amount)
  assert.equal(game.earned, earned + result.amount)
  assert.equal(game.sales, sales, 'serving a bouquet leaves the counter queue alone')
  return result
}

function legacyStart() {
  const saved = firstPick().snapshot()
  Reflect.deleteProperty(saved.shifts.forest, 'trays')
  Reflect.deleteProperty(saved.shifts.lake, 'trays')
  saved.shifts.forest.tickets.splice(2)
  const p = Profile.restore(saved, layout)
  assert.equal(p.shift.goal, 3)
  assert.equal(p.shift.state.tickets.length, 3)
  return p
}

function openingDay() {
  const p = legacyStart()
  const { shift, game } = p
  const [first, second] = shift.state.tickets
  assert.ok(shift.pack(game, first) && shift.pack(game, second))
  assert.equal(shift.available(game, 0), rules.stemsAtHarvest - 2)
  assert.ok(!shift.pack(game, first))
  assert.equal(shift.serve(game, first, 0), null)
  p.tick(rules.wrapSeconds)
  assert.equal(deliver(p, first).tip, rules.tip)
  assert.equal(shift.state.tickets[1], second)
  assert.equal(deliver(p, second).tip, 2 * rules.tip)
  const [third] = shift.state.tickets
  assert.ok(shift.pack(game, third))
  p.tick(rules.wrapSeconds)
  const final = deliver(p, third)
  assert.equal(final.tip, 3 * rules.tip)
  assert.equal(final.bonus, rules.bonus[0] + 2 * rules.extraStarCoins)
  assert.equal(shift.state.revenue, 3 * game.price(0) + 6 * rules.tip + final.bonus)
  assert.equal(game.bouquetStems, 3)
  assert.ok(shift.done)
  assert.deepEqual(shift.state.tickets, [])
  assert.equal(shift.state.stars, 3)
  assert.equal(p.shifts.completed, 1)
  return p
}

test('a legacy three-guest shift still pays one combo premium and one shift reward', () => {
  const p = reload(openingDay())
  const { game, shift } = p
  const coins = game.coins
  assert.ok(shift.next(game) && !shift.next(game))
  assert.equal(game.coins, coins)
  assert.equal(shift.state.revenue, 0)
  assert.equal(shift.state.stars, 3)
  assert.equal(shift.goal, rules.sizes[1])
  assert.equal(p.shifts.completed, 1)
  assert.equal(p.sunshine, Math.floor(shift.state.stars / rules.starsPerSunshine))
  assert.ok(p.reward())
  assert.equal(reload(p).sunshine, 0)
  reload(p)
})

test('completed legacy journals keep the shorter first shift, purchases and collected awards', () => {
  const p = openingDay()
  const legacy = () => {
    const data = p.snapshot()
    Reflect.deleteProperty(data.shifts.forest, 'trays')
    Reflect.deleteProperty(data.shifts.lake, 'trays')
    delete data.shifts.forest.shortIntro
    return encode(data)
  }
  assert.equal(JSON.parse(legacy()).version, 10)
  assert.ok(expandBasket(p.game, basketOffer(p.game)!.cost))
  assert.equal(JSON.parse(legacy()).version, 12)
  assert.ok(p.collectAward('bouquets'))
  const saved = legacy()
  assert.equal(JSON.parse(saved).version, 13)
  const loaded = decode(saved, (s) => Profile.restore(s, layout)).value
  assert.deepEqual(loaded.snapshot(), p.snapshot())
  assert.ok(loaded.shift.done && loaded.shift.next(loaded.game))
  assert.equal(loaded.shift.servedTotal, 3)
  assert.equal(loaded.shift.state.tickets.length, 4)
  assert.equal(JSON.parse(encode(loaded.snapshot())).version, 14)
})

function completeForestShift(p: Profile, quick: number) {
  const { shift, game } = p
  for (let i = 0; i < shift.goal; i++) {
    const ticket = shift.state.tickets[0]
    until(p, () => ticket.need[0] <= shift.available(game, 0))
    assert.ok(shift.pack(game, ticket))
    p.tick(i < quick ? rules.wrapSeconds : shift.patience)
    deliver(p, ticket)
  }
  assert.ok(shift.done)
}

test('legacy forest level ratings survive a reload, a free shift and a trip to the pier', () => {
  let p = legacyStart()
  assert.equal(p.shift.levelStars(0), undefined)
  const ratings = () => [0, 1, 2, 3].map((i) => p.shift.levelStars(i))
  completeForestShift(p, 2)
  assert.deepEqual(ratings(), [2, undefined, undefined, undefined])
  p = reload(p)
  assert.ok(p.shift.next(p.game))
  completeForestShift(p, 0)
  assert.deepEqual(ratings(), [2, 1, undefined, undefined])
  assert.ok(p.shift.next(p.game))
  completeForestShift(p, p.shift.goal)
  p = reload(p)
  assert.deepEqual(ratings(), [2, 1, 3, undefined])
  assert.ok(p.shift.next(p.game))
  completeForestShift(p, 0)
  p = reload(p)
  assert.equal(p.shift.state.stars, 7)
  assert.deepEqual(ratings(), [2, 1, 3, undefined])
  assert.ok(p.go(1, layout))
  assert.equal(p.shift.levelStars(0), undefined)
  p = reload(p)
  assert.ok(p.go(0, layout))
  assert.deepEqual(ratings(), [2, 1, 3, undefined])
})

test('old totals preserve definite scores and leave ambiguous forest levels unknown', () => {
  const p = openingDay()
  const legacy = () => {
    const old = p.snapshot()
    delete old.shifts.forest.forestStars
    return decode(encode(old), (s) => Profile.restore(s, layout)).value
  }
  assert.ok(p.shift.next(p.game))
  assert.equal(legacy().shift.levelStars(0), 3)
  completeForestShift(p, 0)
  const end = legacy().shift
  assert.equal(end.levelStars(0), 3)
  assert.equal(end.levelStars(1), 1)
  assert.ok(p.shift.next(p.game))
  const copy = legacy()
  assert.equal(copy.shift.state.stars, 4)
  completeForestShift(copy, copy.shift.goal)
  const saved = reload(copy)
  assert.deepEqual(
    [0, 1, 2].map((i) => saved.shift.levelStars(i)),
    [undefined, undefined, 3],
  )
  assert.equal(saved.shift.state.stars, 7)
})

test('invalid forest scores, scores for unplayed levels and pier scores are rejected', () => {
  const p = openingDay()
  for (const scores of [[], [0], [4], [2.5], [2], [null], [3, 1], '3']) {
    const save = p.snapshot()
    Object.assign(save.shifts.forest, { forestStars: scores })
    assert.throws(() => Profile.restore(save, layout))
  }
  assert.ok(p.shift.next(p.game))
  const badTotal = p.snapshot()
  badTotal.shifts.forest.forestStars = [2]
  assert.throws(() => Profile.restore(badTotal, layout))
  const lake = pier().snapshot()
  lake.shifts.lake.forestStars = [3]
  assert.throws(() => Profile.restore(lake, layout))
})

test('cutting early yields one bonus and no extra stems or coins when the worker clears that crop', () => {
  const p = new Profile(layout)
  p.game.plant(0)
  assert.ok(!p.shift.cut(p.game, 0))
  p.tick(balance.beds[0].seconds)
  assert.ok(p.shift.cut(p.game, 0))
  const expected = rules.stemsAtHarvest + rules.handCutExtra
  assert.equal(p.shift.available(p.game, 0), expected)
  const copy = reload(p)
  assert.ok(!copy.shift.cut(copy.game, 0))
  until(copy, () => !copy.shift.state.cut[0])
  assert.equal(copy.shift.available(copy.game, 0), expected)
  assert.equal(copy.game.coins, 0)
  assert.equal(copy.shift.state.cut[0], false)
  reload(copy)
})

test('pausing or reloading keeps both timers, late bouquets still pay and finish the day', () => {
  const p = firstPick()
  const { game, shift } = p
  const [first, second] = shift.state.tickets
  assert.ok(shift.pack(game, first))
  p.tick(rules.wrapSeconds / 2)
  game.paused = true
  const frozen = p.snapshot()
  p.tick(60)
  assert.ok(!shift.pack(game, second))
  assert.equal(shift.serve(game, first, 0), null)
  assert.deepEqual(p.snapshot(), frozen)
  const copy = reload(p)
  const day = copy.shift
  for (let i = 0; i < day.goal; i++) {
    const ticket = day.state.tickets[0]
    if (!packed(ticket)) assert.ok(day.pack(copy.game, ticket))
    copy.tick(day.patience)
    const sale = deliver(copy, ticket)
    assert.equal(sale.tip, 0)
    assert.equal(sale.amount, ticket.need[0] * copy.game.price(0) + (day.done ? rules.bonus[0] : 0))
  }
  assert.equal(day.state.stars, 1)
  assert.equal(day.state.best, 0)
  assert.equal(copy.game.sales, 0)
  reload(copy)
})

test('a timed-out streak starts over even if the second bouquet can still earn a tip', () => {
  const p = firstPick()
  const [a, b] = p.shift.state.tickets
  assert.ok(p.shift.pack(p.game, a) && p.shift.pack(p.game, b))
  p.tick(rules.wrapSeconds)
  deliver(p, a)
  p.tick(rules.comboSeconds)
  assert.equal(p.shift.combo, 0)
  assert.equal(deliver(p, b).tip, rules.tip)
  assert.equal(p.shift.state.best, 1)
})

test('a partial bouquet survives a reload, then contributes its stems to a neighbour exactly once', () => {
  let p = openingDay()
  if (p.game.beds[0].phase === 'empty') assert.ok(p.game.plant(0))
  assert.ok(p.game.upgrade(1))
  assert.ok(p.shift.next(p.game))
  until(p, () => p.shift.available(p.game, 0) > 0)
  const partial = p.shift.state.tickets.find((t) => t.need[0] && t.need[1])!
  assert.ok(p.shift.pack(p.game, partial))
  assert.deepEqual(partial.packed, [1, 0, 0])
  assert.equal(partial.wrapping, 0)
  assert.equal(p.shift.serve(p.game, partial, 0), null)
  p = reload(p)
  until(p, () => p.shift.available(p.game, 1) >= 2 && p.shift.available(p.game, 0) >= 2)
  assert.ok(p.game.accept(0))
  const { shift, game } = p
  const [single, mixed] = shift.state.tickets
  assert.ok(shift.pack(game, mixed) && shift.pack(game, single))
  p.tick(rules.wrapSeconds)
  deliver(p, mixed)
  assert.deepEqual(game.remaining[0], [2, 0, 0])
  deliver(p, single)
  const next = shift.state.tickets.find((t) => t.need[0] === 2)!
  assert.ok(shift.pack(game, next))
  p.tick(rules.wrapSeconds)
  const result = deliver(p, next)
  assert.equal(result.amount, shift.price(game, next) + result.tip + balance.orders[0].reward)
  assert.deepEqual(game.ordersDone, [0])
  assert.equal(game.order, null)
  reload(p)
})

function pier() {
  const p = new Profile(layout)
  const g = p.forest
  for (let i = 0; i < 1200 && !g.auto; i++) {
    g.beds.forEach((bed, i) => (bed.level ? g.plant(i) : g.upgrade(i)))
    g.buy('hire')
    g.buy('auto')
    g.tick(1)
  }
  p.tick(60)
  assert.ok(g.auto)
  assert.equal(p.shift.available(g, 0), rules.basket)
  assert.ok(p.shift.pack(g, p.shift.state.tickets[0]))
  assert.ok(p.travel(layout))
  p.shift.refill(p.game)
  return p
}

test('pier tickets reserve a shared basket, credit one receipt per sale and freeze on travel', () => {
  const p = pier()
  const forest = p.snapshot().shifts.forest
  const lake = p.lake!
  const { shift } = p
  const missing = shift.state.tickets[0].recipe!
  const empty = p.snapshot()
  assert.equal(shift.shipped(lake, missing, lake.send(missing), 0), null)
  assert.deepEqual(p.snapshot(), empty)
  assert.ok(lake.improve('wrap'))
  until(p, () => lake.stock.every((n) => n === lake.capacity))
  const [a, b] = shift.state.tickets
  const before = [...lake.stock]
  assert.ok(shift.pack(lake, a) && shift.pack(lake, b))
  assert.equal(a.wrapping, rules.fastWrapSeconds)
  assert.deepEqual(lake.stock, before)
  before.forEach((n, i) => assert.equal(shift.available(lake, i), n - a.need[i] - b.need[i]))
  assert.deepEqual(p.snapshot().shifts.forest.tickets, forest.tickets)
  assert.ok(p.shifts.forest.state.stock.every((n, i) => n >= forest.stock[i]))
  const reserved = p.snapshot().shifts.lake
  assert.ok(p.travel(layout))
  p.tick(10)
  assert.deepEqual(p.snapshot().shifts.lake, reserved)
  assert.ok(p.travel(layout))
  const restored = reload(p)
  const game = restored.lake!
  const [first, second] = restored.shift.state.tickets
  restored.tick(rules.fastWrapSeconds)
  const price = restored.shift.price(game, second)
  const sale = deliver(restored, second)
  assert.equal(sale.amount, price + sale.tip)
  assert.equal(game.sent, 1)
  assert.deepEqual(
    game.stock,
    before.map((n, i) => n - b.need[i]),
  )
  deliver(restored, first)
  assert.equal(game.sent, 2)
  assert.equal(
    game.delivered,
    [...a.need, ...b.need].reduce((x, y) => x + y),
  )
  reload(restored)
})

test('pier always fills the shared basket, even with an old retail preference', () => {
  const p = pier()
  const { shift, game } = p
  const lake = p.lake!
  assert.ok(lake.toggle(0))
  assert.equal(stationTask(p, 0).kind, 'wait')
  until(p, () => shift.canCut(game, 0))
  assert.equal(stationTask(p, 0).kind, 'cut')
  assert.ok(shift.cut(game, 0))
  assert.equal(stationTask(p, 0).kind, 'select')
  const t = shift.state.tickets[0]
  assert.ok(shift.place(game, t, 0))
  assert.equal(shift.available(game, 0), lake.stock[0] - 1)
  assert.ok(!packed(t))
  assert.ok(shift.undo(game, t))
  assert.equal(shift.available(game, 0), lake.stock[0])
  assert.equal(shift.state.served, 0)
})

test('incomplete pier orders never reserve space that would deadlock the other guest', () => {
  const p = pier()
  const { shift, game } = p
  until(p, () => p.lake!.stock.some(Boolean))
  for (const ticket of shift.state.tickets) assert.ok(!shift.pack(game, ticket))
  until(p, () => p.lake!.stock.every((n) => n === p.lake!.capacity))
  assert.ok(shift.pack(game, shift.state.tickets[1]))
  reload(p)
})

test('pier hand cuts go straight into the basket, respect its capacity and survive a reload', () => {
  const p = pier()
  p.tick(balance.beds[0].seconds)
  assert.ok(p.shift.cut(p.game, 0))
  const copy = reload(p)
  assert.equal(copy.lake!.stock[0], copy.lake!.capacity)
  assert.equal(copy.lake!.sales, 0)
  assert.ok(!copy.shift.cut(copy.game, 0))
  copy.tick(12)
  assert.equal(copy.shift.state.cut[0], false)
  assert.equal(copy.lake!.stock[0], copy.lake!.capacity)
  reload(copy)
})

test('travel grows flowers and freezes service without crediting the forest wallet', () => {
  const p = pier()
  const start = p.forest.coins
  const store = p.shifts.forest
  const frozen = structuredClone(store.state.tickets)
  store.state.stock[0] = 0
  p.game.paused = true
  p.tick(60)
  assert.equal(store.state.stock[0], 0)
  p.game.paused = false
  p.tick(60)
  assert.equal(store.state.stock[0], rules.basket)
  assert.deepEqual(store.state.tickets, frozen)
  assert.equal(p.collected, 0)
  const copy = reload(p)
  assert.ok(copy.travel(layout))
  assert.equal(copy.forest.coins, start)
  assert.ok(copy.travel(layout) && copy.travel(layout))
  assert.equal(copy.forest.coins, start)
  reload(copy)
})

test('a different pier recipe uses the same stock without counting a ticket or selling stems twice', () => {
  const p = pier()
  const lake = p.lake!
  const { shift } = p
  until(p, () => lake.stock.every((n) => n === lake.capacity))
  const [a, b] = shift.state.tickets
  assert.ok(shift.pack(lake, a) && shift.pack(lake, b))
  const other = lake.offers.find((o) => o.id !== a.recipe && o.id !== b.recipe)!
  const coins = lake.coins
  const sale = lake.send(other.id)
  assert.equal(sale, other.reward)
  assert.equal(shift.shipped(lake, other.id, sale, 0), null)
  assert.equal(shift.state.served, 0)
  assert.equal(lake.coins, coins + other.reward)
  assert.ok(lake.stock.every((_, i) => shift.available(lake, i) >= 0))
  p.tick(rules.fastWrapSeconds)
  assert.equal(shift.serve(lake, a, 0), null)
  assert.equal(lake.sent, 1)
  reload(p)
})

test('a newly sown bed starts at zero even with a fractional growth duration', () => {
  const game = new Outlet(layout, shops[0])
  game.coins = game.earned = shops[0].equipment[0].cost
  game.tick(27)
  assert.ok(game.equip(0))
  game.tick(balance.idle.sowSeconds, new Shift(game))
  assert.equal(game.beds[1].phase, 'growing')
  assert.equal(game.beds[1].progress, 0)
  new Outlet(layout, shops[0]).load(game.snapshot(), game.installed)
})

test('the pier menu advances open tickets and completing the next shop’s first level improves tips', () => {
  const p = pier()
  const lake = p.lake!
  const shift = p.shift
  assert.ok(lake.improve('basket'))
  assert.equal(p.tipBoost, 0)
  const orders = rules.sizes.slice(0, levelCount(1)).reduce((total, n) => total + n, 0)
  for (let i = 0; i < orders; i++) {
    if (shift.done) assert.ok(shift.next(lake))
    const ticket = shift.state.tickets[0]
    const id = ticket.recipe!
    until(p, () => lake.offers.some((o) => o.id === id && o.ready))
    assert.ok(shift.pack(lake, ticket))
    p.tick(shift.wrapTime(lake))
    const coins = lake.coins
    const sale = lake.send(id)
    assert.ok(sale > 0)
    const counted = shift.shipped(lake, id, sale, p.tipBoost)
    assert.ok(counted)
    assert.equal(lake.coins, coins + counted.amount)
    if (!lake.levels.wrap) lake.improve('wrap')
    shift.refill(lake)
    assert.ok(shift.state.tickets.every((t) => lake.offers.some((o) => o.id === t.recipe)))
  }
  assert.ok(p.go(2, layout, true) && p.shift.start(p.game))
  const garden = p.shift
  for (let i = 0; i < garden.goal; i++) {
    assert.equal(p.tipBoost, 0)
    const ticket = garden.state.tickets[0]
    const tray = garden.state.trays[0]
    p.tendGardens(120, true)
    ticket.need.forEach((count, bed) => {
      for (let n = 0; n < count; n++) assert.ok(place(p, tray, bed))
    })
    assert.ok(wrap(p, tray, ticket.design.paper))
    garden.advance(p.game, garden.wrapTime(p.game), [])
    assert.ok(tie(p, tray, ticket.design.ribbon))
    assert.ok(garden.give(p.game, tray, ticket, p.tipBoost))
  }
  assert.equal(p.tipBoost, rules.chapterTip)
  assert.ok(p.go(0, layout))
  const copy = reload(p)
  const waiting = copy.shift.state.tickets[0]
  copy.tick(rules.fastWrapSeconds)
  assert.equal(deliver(copy, waiting).tip, rules.tip + rules.chapterTip + balance.counter.charmCoins)
  const ticket = copy.shift.state.tickets.find((t) => t.design.charm)!
  assert.ok(copy.shift.pack(copy.game, ticket))
  copy.tick(rules.fastWrapSeconds)
  assert.equal(deliver(copy, ticket).tip, 2 * rules.tip + rules.chapterTip + balance.counter.charmCoins)
})

test('automated harvests sustain repeat shifts past the last configured day with capped combo tips', () => {
  let p = pier()
  assert.ok(p.travel(layout))
  let longest = 0
  for (let day = 0; day <= rules.sizes.length; day++) {
    const { game, shift } = p
    assert.equal(shift.goal, rules.sizes[day] ?? rules.sizes.at(-1))
    for (let i = 0; i < shift.goal; i++) {
      const ticket = shift.state.tickets[0]
      if (!packed(ticket)) {
        until(p, () => ticket.need.every((n, k) => n <= shift.available(game, k)))
        assert.ok(shift.pack(game, ticket))
      }
      p.tick(rules.fastWrapSeconds)
      const sale = deliver(p, ticket)
      longest = Math.max(longest, shift.combo)
      assert.equal(
        sale.tip,
        rules.tip * Math.min(shift.combo, rules.maxCombo) +
          (ticket.design.charm ? balance.counter.charmCoins : 0),
      )
    }
    assert.equal(p.shifts.completed, day + 1)
    until(p, () => shift.state.stock.every((n) => n === rules.basket))
    const stock = [...shift.state.stock]
    assert.ok(shift.next(game))
    assert.deepEqual(shift.state.stock, stock)
    assert.equal(shift.combo, 0)
    p = reload(p)
  }
  assert.ok(longest > rules.maxCombo)
})

test('a pre-shift profile migrates without bonus, stock or loss of the existing shop', () => {
  const p = new Profile(layout)
  p.game.plant(0)
  p.game.tick(15)
  const old = p.snapshot()
  Reflect.deleteProperty(old, 'shifts')
  delete old.forest.bouquetStems
  const restored = Profile.restore(old, layout)
  restored.shift.refill(restored.game)
  assert.deepEqual(restored.game.snapshot(), p.game.snapshot())
  assert.equal(restored.shifts.completed, 0)
  assert.equal(restored.shift.state.tickets.length, Math.min(restored.shift.goal, rules.tickets))
  assert.deepEqual(restored.shift.state.stock, [0, 0, 0])
  reload(restored)
})

test('invalid tickets, locked flowers, overfilled baskets and tampered tips are rejected', () => {
  const fresh = firstPick().snapshot()
  const invalid = (change: (s: typeof fresh) => void, source = fresh) => {
    const value = structuredClone(source)
    change(value)
    assert.throws(() => Profile.restore(value, layout))
  }
  invalid((s) => s.shifts.forest.served++)
  invalid((s) => s.shifts.forest.stock[1]++)
  invalid((s) => (s.shifts.forest.stock[0] = rules.basket + 1))
  invalid((s) => (s.shifts.forest.tickets[0].need = [0, 1, 0]))
  invalid((s) => (s.shifts.forest.tickets[1].packed[0] = 2))
  invalid((s) => (s.shifts.forest.tickets[1].wrapping = rules.wrapSeconds))
  invalid((s) => (s.shifts.forest.tickets[0].guest = s.shifts.forest.tickets[1].guest))
  invalid((s) => (s.shifts.forest.tickets[0].patience = Infinity))
  invalid((s) => s.shifts.lake.day++)
  invalid((s) => (s.forest.bouquetStems = -1))
  const lake = pier().snapshot()
  invalid((s) => s.lake!.extra.tips++, lake)
  invalid((s) => s.shifts.lake.tickets[0].packed[0]++, lake)
  invalid((s) => (s.shifts.lake.tickets[0].recipe = -1), lake)
})
