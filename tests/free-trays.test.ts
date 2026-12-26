import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LegacyProfile as Profile } from './legacy-profile'
import { arrange } from '../src/layout'
import {
  compatible,
  discard,
  emptyTray,
  matches,
  place,
  previewTicket,
  tie,
  undo,
  useTool,
  validTray,
  wrap,
} from '../src/free-trays'
import { balance } from '../src/shop'

function counter() {
  const p = new Profile(arrange(false))
  const { shift, game } = p
  shift.refill(game)
  const { trays, tickets, stock } = shift.state
  stock[0] = game.capacity
  return { p, shift, game, tray: trays[0], tickets, stock }
}

test('loose stems can exceed every order, undo refunds one, discard never refunds', () => {
  const { p, game, stock, shift, tray, tickets } = counter()
  const before = stock[0]
  assert.equal(shift.state.trays.length, 1)
  assert.ok(!place(p, tray, 1))
  assert.ok(!place(p, tray, 0.5))
  for (let n = 0; n < 3; n++) assert.ok(place(p, tray, 0))
  assert.equal(stock[0], before - 3)
  assert.ok(!tickets.some((t) => compatible(tray, t)))
  assert.equal(previewTicket(tray, tickets), undefined)
  assert.ok(undo(p, tray))
  assert.equal(stock[0], before - 2)
  assert.equal(previewTicket(tray, tickets), tickets[3])
  assert.ok(tickets.every((t) => t.packed.every((n) => n === 0)))
  game.paused = true
  assert.ok(!undo(p, tray) && !discard(p, tray) && !wrap(p, tray, 'peach'))
  game.paused = false
  assert.ok(discard(p, tray))
  assert.deepEqual(shift.state.trays[0], emptyTray())
  assert.equal(stock[0], before - 2)
  assert.ok(!discard(p, tray) && !place(p, tray, 0))
})

test('paper fixes the recipe and a wrong ribbon can be kept and reloaded', () => {
  const { p, game, stock, shift, tray, tickets } = counter()
  assert.ok(!wrap(p, tray, 'lilac'))
  assert.ok(place(p, tray, 0))
  assert.ok(wrap(p, tray, 'sky'))
  assert.ok(!undo(p, tray) && !place(p, tray, 0) && !wrap(p, tray, 'peach'))
  assert.ok(!tie(p, tray, 'gold'))
  shift.advance(game, shift.wrapTime(game), [])
  assert.ok(tie(p, tray, 'gold'))
  assert.ok(!tie(p, tray, 'mint'))
  assert.ok(!tickets.some((t) => matches(tray, t)))
  const same = { ...tickets[0], design: { ...tray.design } }
  assert.ok(matches(tray, same))
  assert.ok(!matches(tray, { ...same, need: [2, 0, 0] }))
  assert.ok(!matches(tray, { ...same, design: { ...same.design, charm: 'leaf' } }))
  const copy = Profile.restore(p.snapshot(), arrange(true))
  assert.deepEqual(copy.shift.state.trays[0], tray)
  assert.equal(copy.shift.state.stock[0], stock[0])
  assert.ok(discard(p, tray))
  assert.equal(stock[0], game.capacity - 1)
})

test('saved bouquets reject mismatched counts, hidden extra flowers, impossible tools and packaging', () => {
  const { p, game, tray } = counter()
  const valid = (t: typeof tray) => validTray(t, game, balance.shifts.wrapSeconds)
  assert.ok(valid(tray))
  assert.ok(place(p, tray, 0))
  assert.ok(valid(tray))
  assert.ok(!valid({ ...tray, need: [0, 0, 0] }))
  assert.ok(!valid({ ...tray, arrangement: { order: [1], finish: 'loose' } }))
  assert.ok(!valid({ ...tray, arrangement: { order: [0], finish: 'loose', sprigs: true } }))
  assert.ok(!useTool(p, tray, 'leaf'))
  assert.ok(wrap(p, tray, 'sky'))
  assert.ok(valid(tray))
  assert.ok(!valid({ ...tray, wrapping: NaN }))
  assert.ok(!valid({ ...tray, design: { paper: 'peach', ribbon: 'gold' } }))
  assert.ok(!valid({ ...tray, arrangement: { ...tray.arrangement!, charm: 'leaf' } }))
})
