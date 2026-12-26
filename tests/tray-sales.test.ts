import { legacyLevelCount as levelCount } from './legacy-profile'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shopCount } from '../src/campaign'
import { discard, emptyTray, place, tie, undo, wrap, type Tray } from '../src/free-trays'
import { decode, encode } from '../src/journal'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import type { Ticket } from '../src/shifts'
import { balance } from '../src/sim'

const layout = arrange(false)
const price = balance.counter.secondTrayPrice

function reopen(p: Profile) {
  const saved = p.snapshot()
  const restored = decode(encode(saved), (s) => Profile.restore(s, arrange(true))).value
  assert.deepEqual(restored.snapshot(), saved)
  return restored
}

function open() {
  const p = new Profile(layout)
  assert.ok(p.shift.prepare() && p.shift.start(p.game))
  return p
}

function make(p: Profile, tray: Tray, t: Ticket) {
  p.tendGardens(120, true)
  t.need.forEach((n, i) => {
    for (let k = 0; k < n; k++) assert.ok(place(p, tray, i))
  })
  assert.ok(wrap(p, tray, t.design.paper))
  p.shift.advance(p.game, p.shift.wrapTime(p.game), [])
  assert.ok(tie(p, tray, t.design.ribbon))
}

function playDay(p: Profile) {
  const { shift, game } = p
  if (shift.done) assert.ok(shift.next(game, true))
  if (shift.preparing) assert.ok(shift.start(game))
  assert.equal(shift.state.tickets.length, 4)
  for (let i = 0; i < shift.goal; i++) {
    const { tickets, trays } = shift.state
    const slot = i % trays.length
    const tray = trays[slot]
    const t = tickets[(i + 2) % tickets.length]
    make(p, tray, t)
    const coins = game.coins
    const receipt = shift.give(game, tray, t, p.tipBoost)
    assert.ok(receipt)
    assert.equal(game.coins, coins + receipt.amount)
    assert.equal(shift.soldFrom(t), slot)
    assert.deepEqual(t.packed, t.need)
    assert.deepEqual(t.arrangement, tray.arrangement)
    assert.notEqual(trays[slot], tray)
    assert.deepEqual(trays[slot], emptyTray())
    assert.equal(shift.give(game, tray, t, p.tipBoost), null)
    assert.equal(shift.state.served, i + 1)
  }
  assert.ok(shift.done)
}

function pier() {
  const p = open()
  for (let day = 0; day < levelCount(0); day++) playDay(p)
  assert.ok(p.go(1, layout, true) && p.shift.start(p.game))
  return p
}

test('four guests require the new journal even before the first stem is placed', () => {
  const p = open()
  assert.deepEqual(p.shift.state.trays, [emptyTray()])
  assert.equal(p.shift.state.tickets.length, 4)
  assert.equal(JSON.parse(encode(p.snapshot())).version, 14)
  reopen(p)
})

test('all shops start with one tray, sell the second once and serve four independent customers', () => {
  let p = open()
  assert.equal(p.shift.buyTray(p.game), false)
  for (let shop = 0; shop < shopCount; shop++) {
    if (shop) assert.ok(p.go(shop, layout, true))
    assert.equal(p.shift.state.trays.length, 1)
    playDay(p)
    const before = p.game.coins
    p.game.paused = true
    assert.ok(!p.shift.buyTray(p.game))
    p.game.paused = false
    assert.ok(p.shift.buyTray(p.game))
    assert.ok(!p.shift.buyTray(p.game))
    assert.equal(p.game.coins, before - price)
    assert.equal(JSON.parse(encode(p.snapshot())).version, 14)
    p = reopen(p)
    for (let day = 1; day < levelCount(shop); day++) {
      playDay(p)
      assert.equal(p.shift.state.trays.length, 2)
    }
    p = reopen(p)
  }
})

test('a wrong handoff preserves the bouquet, basket and wallet until the correct guest arrives', () => {
  const p = open()
  const { shift, game } = p
  const [a, b] = shift.state.tickets
  const [tray] = shift.state.trays
  make(p, tray, b)
  shift.approach(b, game.time + 1)
  const before = p.snapshot()
  assert.equal(shift.give(game, tray, a, 0), null)
  assert.equal(shift.give(game, tray, b, 0), null)
  assert.deepEqual(p.snapshot(), before)
  assert.equal(shift.soldFrom(b), undefined)
  const copy = reopen(p)
  const [saved] = copy.shift.state.trays
  assert.ok(copy.shift.give(copy.game, saved, copy.shift.state.tickets[1], 0))
  p.tick(1)
  assert.ok(shift.give(game, tray, b, 0))
})

test('a spare bouquet carries across shifts until another guest requests the same design', () => {
  const p = open()
  playDay(p)
  const { game, shift } = p
  assert.ok(shift.buyTray(game))
  assert.ok(shift.next(game))
  const spare = shift.state.trays[1]
  // The next day starts two steps later in the paper and ribbon rotation.
  make(p, spare, { ...shift.state.tickets[2], need: [1, 0, 0] })
  assert.ok(!shift.give(game, spare, shift.state.tickets[2], 0))
  while (!shift.done) {
    const t = shift.state.tickets[0]
    const tray = shift.state.trays[0]
    make(p, tray, t)
    assert.ok(shift.give(game, tray, t, 0))
  }
  const q = reopen(p)
  assert.ok(q.shift.next(q.game, true) && q.shift.start(q.game))
  assert.deepEqual(q.shift.state.trays[1], spare)
  const ticket = q.shift.state.tickets[0]
  assert.ok(q.shift.give(q.game, q.shift.state.trays[1], ticket, 0))
  assert.equal(q.shift.soldFrom(ticket), 1)
  reopen(q)
})

test('the pier ships the correct repeated recipe without taking a second payment in flowers', () => {
  let p = pier()
  const missing = p.snapshot()
  missing.shifts.lake.tickets.pop()
  assert.throws(() => Profile.restore(missing, layout))
  const target = p.shift.state.tickets[3]
  assert.ok(p.shift.state.tickets.slice(0, 3).some((t) => t.recipe === target.recipe))
  make(p, p.shift.state.trays[0], target)
  p = reopen(p)
  const game = p.lake!
  const { shift } = p
  const ticket = shift.state.tickets[3]
  const offer = game.offers.find((o) => o.id === ticket.recipe)!
  assert.equal(shift.dispatchTicket(game, offer.id), ticket)
  assert.ok(shift.canDispatch(game, offer))
  const stock = [...game.stock]
  assert.ok(shift.dispatch(game, offer.id, 0))
  assert.equal(shift.dispatch(game, offer.id, 0), null)
  assert.deepEqual(game.stock, stock)
  assert.equal(game.sent, 1)
  assert.equal(shift.soldFrom(ticket), 0)
  assert.deepEqual(shift.state.trays, [emptyTray()])
  reopen(p)
})

test('loose stems keep their undo space and discarded pier stems cannot be duplicated on reload', () => {
  let p = pier()
  p.tendGardens(120, true)
  assert.ok(place(p, p.shift.state.trays[0], 0))
  p.tendGardens(120, true)
  p = reopen(p)
  const [tray] = p.shift.state.trays
  assert.ok(undo(p, tray))
  assert.equal(p.lake!.stock[0], p.game.capacity)
  assert.ok(place(p, tray, 0))
  assert.ok(discard(p, tray))
  assert.ok(!discard(p, tray))
  assert.equal(p.lake!.stock[0], p.game.capacity - 1)
  assert.equal(p.lake!.sent, 0)
  const bad = reopen(p).snapshot()
  bad.lake!.extra.discarded = 0
  assert.throws(() => Profile.restore(bad, layout))
})

test('the pier keeps room to undo both trays during active and offline harvests', () => {
  let p = pier()
  assert.ok(p.shift.buyTray(p.game))
  p.tendGardens(120, true)
  const [a, b] = p.shift.state.trays
  for (const tray of [a, b]) assert.ok(place(p, tray, 0))
  const cap = p.game.capacity
  p.tick(120)
  assert.equal(p.lake!.stock[0], cap - 2)
  assert.ok(wrap(p, a, 'peach'))
  const staged = reopen(p)
  staged.tendGardens(120, true)
  p.acceptHarvest(staged)
  assert.equal(p.lake!.stock[0], cap - 1)
  p = reopen(p)
  assert.ok(undo(p, p.shift.state.trays[1]))
  assert.equal(p.lake!.stock[0], cap)
  reopen(p)
})

test('two legacy pier reservations leave the basket only once and can be discarded or undone', () => {
  const p = pier()
  p.tendGardens(120, true)
  for (const t of p.shift.state.tickets.slice(0, 2)) assert.ok(p.shift.place(p.game, t, 0))
  const saved = p.snapshot()
  const s = saved.shifts.lake
  Reflect.deleteProperty(s, 'trays')
  s.tickets.splice(2)
  saved.lake!.extra.manifest!.splice(3)
  const copy = Profile.restore(saved, layout)
  const cap = copy.game.capacity
  const shift = copy.shift
  assert.equal(shift.goal, 3)
  assert.equal(shift.available(copy.game, 0), cap - 2)
  shift.migrateTrays(copy.game)
  assert.equal(copy.lake!.stock[0], cap - 2)
  const q = reopen(copy)
  assert.ok(discard(q, q.shift.state.trays[0]))
  assert.ok(undo(q, q.shift.state.trays[0]))
  assert.equal(q.lake!.stock[0], cap - 1)
  reopen(q)
})

test('two legacy bouquets migrate once without granting an unpaid second tray', () => {
  const p = open()
  p.tendGardens(120, true)
  for (const t of p.shift.state.tickets.slice(0, 2)) {
    assert.ok(p.shift.place(p.game, t, 0))
    assert.ok(p.shift.wrap(p.game, t, t.design.paper))
  }
  const old = p.snapshot()
  const s = old.shifts.forest
  Reflect.deleteProperty(s, 'trays')
  s.tickets.splice(2)
  const copy = Profile.restore(old, layout)
  copy.shift.migrateTrays(copy.game)
  copy.shift.migrateTrays(copy.game)
  assert.equal(copy.shift.state.trays.length, 1)
  assert.ok(copy.shift.state.pendingTray)
  const q = reopen(copy)
  const { game, shift } = q
  shift.advance(game, shift.wrapTime(game), [])
  const [a, b] = shift.state.tickets
  for (const ticket of [a, b]) {
    const [tray] = shift.state.trays
    assert.ok(tie(q, tray, ticket.design.ribbon))
    assert.ok(shift.give(game, tray, ticket, 0))
  }
  assert.equal(shift.state.served, 2)
  assert.deepEqual(shift.state.trays, [emptyTray()])
  const forged = reopen(q).snapshot()
  forged.shifts.forest.trays.push(emptyTray())
  assert.throws(() => Profile.restore(forged, layout))
})

test('a later legacy shift with a replacement guest fills the remaining slots without repeating an order', () => {
  const p = open()
  playDay(p)
  playDay(p)
  assert.ok(p.shift.next(p.game, true) && p.shift.start(p.game))
  const t = p.shift.state.tickets[1]
  const tray = p.shift.state.trays[0]
  make(p, tray, t)
  assert.ok(p.shift.give(p.game, tray, t, 0))
  const old = p.snapshot()
  const s = old.shifts.forest
  Reflect.deleteProperty(s, 'trays')
  s.tickets = s.tickets.filter((t) => t.guest === 0 || t.guest === 2)
  const q = Profile.restore(old, layout)
  assert.deepEqual(
    q.shift.state.tickets.map((t) => t.guest),
    [0, 2, 3, 4],
  )
  assert.equal(q.shift.servedTotal, 3 + 4 + 1)
  reopen(q)
})
