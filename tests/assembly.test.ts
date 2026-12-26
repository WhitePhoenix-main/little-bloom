import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LegacyProfile as Profile } from './legacy-profile'
import { arrange } from '../src/layout'
import { Lake } from '../src/lake'
import { balance } from '../src/shop'
import { Shift, readyToGive } from '../src/shifts'
import { bouquetKinds, orderDesign, paperColors, ribbonColors, stemOrigins } from '../src/packaging'
import { orderTask } from '../src/service'
import { encode, decode } from '../src/journal'

test('tray animation honours placement order, repeated stems and the display limit without affecting undo', () => {
  const placed = [2, 1, 0, 0, 0, 1, 2]
  assert.deepEqual(stemOrigins([0, 1, 2, 0, 2], placed), [2, 1, 0, 3, 4])
  assert.deepEqual(placed, [2, 1, 0, 0, 0, 1, 2])
  assert.deepEqual(stemOrigins([1, 2, 1]), [0, 1, 2])
})

function daisies() {
  const p = new Profile(arrange(false))
  const { shift, game } = p
  shift.refill(game)
  game.plant(0)
  p.tick(balance.beds[0].seconds + 0.02)
  assert.ok(shift.cut(game, 0))
  return p
}
function reload(p: Profile) {
  const copy = decode(encode(p.snapshot()), (s) => Profile.restore(s, arrange(true))).value
  assert.deepEqual(copy.snapshot(), p.snapshot())
  return copy
}
test('all paper and bow pairs are playable and keep their colours on the receipt', () => {
  const expected = new Set(paperColors.flatMap((p) => ribbonColors.map((r) => p + '/' + r)))
  for (let i = 0; i < balance.counter.packaging.length; i++) {
    const { game, shift } = daisies()
    const [t] = shift.state.tickets
    t.design = orderDesign(0, 0, i)
    const { paper, ribbon } = t.design
    assert.ok(expected.delete(paper + '/' + ribbon))
    assert.ok(shift.place(game, t, 0))
    assert.ok(shift.wrap(game, t, paper))
    shift.advance(game, t.wrapping, [])
    for (const other of ribbonColors) {
      if (other !== ribbon) assert.equal(shift.tie(game, t, other), false)
    }
    assert.ok(shift.tie(game, t, ribbon))
    assert.deepEqual(shift.serve(game, t, 0)?.design, { paper, ribbon })
  }
  assert.equal(expected.size, 0)
})

test('preview and wrapped stems keep every variety even in large arrangements', () => {
  assert.deepEqual(bouquetKinds([0, 1, 1]), [1, 2])
  assert.deepEqual(bouquetKinds([2, 1, 1]), [0, 1, 2, 0])
  const kinds = bouquetKinds([12, 3, 1])
  assert.equal(kinds.length, balance.counter.visibleStems)
  assert.deepEqual([...new Set(kinds)], [0, 1, 2])
})

test('paper, ribbon and sale each need their own action, including after reload', () => {
  let p = daisies()
  let t = p.shift.state.tickets[1]
  assert.ok(!p.shift.wrap(p.game, t, t.design.paper))
  assert.ok(!p.shift.place(p.game, t, 1))
  assert.ok(p.shift.place(p.game, t, 0))
  assert.ok(!p.shift.place(p.game, t, 0))
  assert.ok(!p.shift.tie(p.game, t, 'mint'))
  p.tick(3)
  p = reload(p)
  t = p.shift.state.tickets[1]
  assert.equal(orderTask(p, t).kind, 'fold')
  assert.equal(p.shift.serve(p.game, t, 0), null)
  assert.ok(p.shift.wrap(p.game, t, t.design.paper))
  assert.ok(!p.shift.wrap(p.game, t, t.design.paper))
  assert.ok(!p.shift.undo(p.game, t))
  assert.ok(!p.shift.tie(p.game, t, 'mint'))
  p.tick(t.wrapping / 2)
  p = reload(p)
  t = p.shift.state.tickets[1]
  p.tick(t.wrapping + 0.1)
  assert.equal(orderTask(p, t).kind, 'tie')
  assert.equal(p.shift.serve(p.game, t, 0), null)
  assert.equal(p.shift.state.served, 0)
  p = reload(p)
  t = p.shift.state.tickets[1]
  assert.ok(p.shift.tie(p.game, t, 'berry'))
  assert.ok(!p.shift.tie(p.game, t, 'mint'))
  p = reload(p)
  t = p.shift.state.tickets[1]
  assert.equal(t.arrangement?.finish, 'berry')
  assert.ok(readyToGive(t))
  const before = p.game.coins
  const paid = p.shift.serve(p.game, t, 0)
  assert.ok(paid)
  assert.equal(p.shift.serve(p.game, t, 0), null)
  assert.equal(p.game.coins, before + paid.amount)
  assert.equal(p.shift.state.served, 1)
  assert.ok(!p.shift.place(p.game, t, 0))
  reload(p)
})
test('identical flowers can need different paper and bows, retries never consume stock or pay', () => {
  const { shift, game } = daisies()
  const [a, b] = shift.state.tickets
  assert.deepEqual(a.need, b.need)
  assert.notEqual(a.design.paper, b.design.paper)
  assert.notEqual(a.design.ribbon, b.design.ribbon)
  for (const t of [a, b]) assert.ok(shift.place(game, t, 0))
  const before = structuredClone(shift.state)
  const coins = game.coins
  assert.equal(shift.wrap(game, a, b.design.paper), false)
  assert.equal(shift.tie(game, a, a.design.ribbon), false)
  assert.equal(shift.serve(game, a, 0), null)
  assert.deepEqual(shift.state, before)
  assert.ok(shift.wrap(game, a, a.design.paper))
  assert.equal(shift.tie(game, a, a.design.ribbon), false)
  shift.advance(game, a.wrapping, [])
  const wrapped = structuredClone(shift.state)
  assert.equal(shift.tie(game, a, b.design.ribbon), false)
  assert.equal(shift.serve(game, a, 0), null)
  assert.deepEqual(shift.state, wrapped)
  assert.equal(game.coins, coins)
  assert.ok(shift.tie(game, a, a.design.ribbon))
  assert.ok(readyToGive(a))
  assert.ok(!readyToGive(b))
  assert.equal(shift.serve(game, b, 0), null)
  assert.ok(shift.serve(game, a, 0))
  assert.deepEqual(b, wrapped.tickets[1])
})

test('old hand-wrapped orders keep their progress and chosen ribbon, even after another reload', () => {
  const p = daisies()
  p.shift.state.tickets.splice(2)
  for (const t of p.shift.state.tickets) {
    assert.ok(p.shift.place(p.game, t, 0))
    assert.ok(p.shift.wrap(p.game, t, t.design.paper))
  }
  const old = p.snapshot()
  Reflect.deleteProperty(old.shifts.forest, 'trays')
  const [folding, tied] = old.shifts.forest.tickets
  tied.wrapping = 0
  tied.arrangement!.finish = 'mint'
  for (const t of [folding, tied]) {
    Reflect.deleteProperty(t, 'design')
    delete t.arrangement!.paper
  }
  const copy = reload(Profile.restore(old, arrange(false)))
  const [a, b] = copy.shift.state.tickets
  assert.equal(a.wrapping, folding.wrapping)
  assert.equal(a.arrangement?.paper, a.design.paper)
  assert.equal(b.design.ribbon, 'mint')
  assert.ok(readyToGive(b))
  copy.tick(a.wrapping)
  assert.equal(orderTask(copy, a).kind, 'tie')
  assert.ok(copy.shift.tie(copy.game, a, a.design.ribbon))
  assert.ok(copy.shift.serve(copy.game, b, 0))
  assert.ok(copy.shift.serve(copy.game, a, 0))
})

test('invalid saved paper or ribbon cannot be handed out as the requested bouquet', () => {
  const p = daisies()
  const [a, b] = p.shift.state.tickets
  assert.ok(p.shift.place(p.game, a, 0))
  assert.ok(p.shift.wrap(p.game, a, a.design.paper))
  p.tick(a.wrapping)
  assert.ok(p.shift.tie(p.game, a, a.design.ribbon))
  for (const change of [{ paper: b.design.paper }, { paper: undefined }, { finish: b.design.ribbon }]) {
    const s = p.snapshot()
    const t = s.shifts.forest.tickets[0]
    Object.assign(t.arrangement!, change)
    assert.ok(!readyToGive(t))
    assert.throws(() => Profile.restore(s, arrange(false)))
  }
  for (const change of [{ paper: 'blue' }, { ribbon: 'red' }]) {
    const s = p.snapshot()
    Object.assign(s.shifts.forest.tickets[1].design, change)
    assert.throws(() => Profile.restore(s, arrange(false)))
  }
})

test('undo frees exactly one stem after an intervening harvest, including when paused', () => {
  const p = daisies()
  const { game, shift } = p
  const [a, b] = shift.state.tickets
  game.paused = true
  assert.ok(!shift.place(game, a, 0))
  game.paused = false
  assert.ok(shift.place(game, a, 0))
  assert.ok(shift.place(game, b, 0))
  game.paused = true
  assert.ok(!shift.undo(game, a))
  assert.ok(!shift.wrap(game, b, b.design.paper))
  game.paused = false
  p.tick(16)
  assert.equal(shift.canCut(game, 0), false)
  assert.equal(game.coins, 0)
  assert.equal(shift.available(game, 0), balance.shifts.basket - 2)
  assert.ok(shift.undo(game, b))
  assert.ok(!shift.undo(game, b))
  assert.equal(shift.available(game, 0), balance.shifts.basket - 1)
  assert.equal(a.packed[0], 1)
  assert.ok(shift.undo(game, a))
  assert.equal(shift.available(game, 0), balance.shifts.basket)
  reload(p)
})
test('a mixed pier bouquet remembers the stem order and keeps workshop shipments out of its stock', () => {
  const game = new Lake(arrange(false))
  game.stock.fill(game.capacity)
  const shift = new Shift()
  shift.refill(game)
  const [a, b] = shift.state.tickets
  const [offer, other, spare] = game.offers
  assert.ok(!shift.canDispatch(game, offer))
  assert.ok(shift.place(game, a, 2))
  assert.ok(shift.place(game, a, 1))
  assert.ok(!shift.place(game, b, 2))
  assert.ok(!shift.pack(game, a))
  assert.ok(!shift.wrap(game, a, a.design.paper))
  assert.ok(!shift.canDispatch(game, spare))
  const saved = new Shift()
  saved.restore(game, shift.state)
  const t = saved.state.tickets[0]
  assert.deepEqual(t.arrangement?.order, [2, 1])
  assert.ok(saved.undo(game, t))
  assert.deepEqual(t.packed, [0, 0, 1])
  assert.ok(saved.place(game, t, 0) && saved.place(game, t, 1))
  assert.deepEqual(t.arrangement?.order, [2, 0, 1])
  assert.ok(saved.wrap(game, t, t.design.paper))
  saved.advance(game, t.wrapping, [])
  assert.ok(!saved.canDispatch(game, offer))
  assert.ok(saved.tie(game, t, t.design.ribbon))
  assert.ok(saved.canDispatch(game, offer))
  assert.ok(!saved.canDispatch(game, other))
  const before = [...game.stock]
  assert.ok(saved.serve(game, t, 0))
  assert.deepEqual(
    game.stock,
    before.map((n) => n - 1),
  )
})
test('invalid saved order, wrapping state, colour or undo room cannot mint stems or skip steps', () => {
  const p = daisies()
  const [a] = p.shift.state.tickets
  assert.ok(p.shift.place(p.game, a, 0))
  for (const field of [{ order: [0, 0] }, { order: [1] }, { order: [] }, { finish: 'blue' }]) {
    const s = p.snapshot()
    Object.assign(s.shifts.forest.tickets[0].arrangement!, field)
    assert.throws(() => Profile.restore(s, arrange(false)))
  }
  const s = p.snapshot()
  s.shifts.forest.tickets[0].wrapping = 0.1
  assert.throws(() => Profile.restore(s, arrange(false)))
  s.shifts.forest.tickets[0].wrapping = 0
  s.shifts.forest.stock[0] = balance.shifts.basket
  assert.throws(() => Profile.restore(s, arrange(false)))
})
test('bouquets already being wrapped in older saves keep their original delivery rules', () => {
  const p = daisies()
  assert.ok(p.shift.pack(p.game, p.shift.state.tickets[0]))
  const restored = reload(p)
  const t = restored.shift.state.tickets[0]
  assert.equal(t.arrangement, undefined)
  restored.tick(t.wrapping)
  assert.ok(restored.shift.serve(restored.game, t, 0))
})

test('a shared basket always has a path to at least one finished recipe', () => {
  const game = new Lake(arrange(false))
  const shift = new Shift()
  shift.refill(game)
  game.stock.fill(game.capacity)
  const [a, b] = shift.state.tickets
  // Each tray needs all of the same colour. Spending the second stem on
  // the other tray would leave both orders one short with a full basket.
  a.need = b.need = [game.capacity, 0, 0]
  assert.ok(shift.place(game, a, 0))
  assert.equal(shift.place(game, b, 0), false)
  assert.ok(shift.undo(game, a))
  for (let n = 0; n < game.capacity; n++) assert.ok(shift.place(game, b, 0))
  assert.ok(shift.wrap(game, b, b.design.paper))
})

test('reservations in later slots cannot lock every customer out of a shared pier basket', () => {
  const game = new Lake(arrange(false))
  const shift = new Shift()
  shift.refill(game)
  game.stock.fill(game.capacity)
  const [, a, b, c] = shift.state.tickets
  a.need = b.need = c.need = [game.capacity - 1, 0, 0]
  assert.ok(shift.place(game, a, 0))
  assert.ok(shift.place(game, b, 0))
  assert.ok(!shift.place(game, c, 0))
  assert.ok(shift.place(game, a, 0))
})

test('continuing an old half-filled tray with a full basket keeps the prior stems on reload', () => {
  const p = daisies()
  const t = p.shift.state.tickets[0]
  t.need = [3, 0, 0]
  t.packed = [1, 0, 0]
  p.shift.state.stock[0] = balance.shifts.basket
  const loaded = reload(p)
  assert.ok(loaded.shift.place(loaded.game, loaded.shift.state.tickets[0], 0))
  const copy = reload(loaded)
  const order = copy.shift.state.tickets[0]
  assert.ok(copy.shift.undo(copy.game, order))
  assert.equal(copy.shift.undo(copy.game, order), false)
  assert.deepEqual(order.packed, [1, 0, 0])
  assert.equal(copy.shift.state.stock[0], balance.shifts.basket)
  reload(copy)
})
