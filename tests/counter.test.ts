import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Profile } from '../src/profile'
import { Lake } from '../src/lake'
import { Shift } from '../src/shifts'
import { arrange } from '../src/layout'
import { balance } from '../src/shop'
import { CounterQueue, counterFrame } from '../src/counter'
import { stationTask } from '../src/service'

const { walkIn, stagger, turnaround, handoff, walkOut } = balance.counter
function start() {
  const p = new Profile(arrange(false))
  const { shift, game } = p
  shift.refill(game)
  const q = new CounterQueue()
  q.sync(p, false)
  shift.state.stock[0] = balance.shifts.basket
  shift.refill(game)
  return { p, q, shift, game }
}

test('arrival protects a tip and blocks invisible orders including pot shortcuts, pause stops the walk', () => {
  const { p, q, shift, game } = start()
  const [a, b] = shift.state.tickets
  p.tick(walkIn / 2)
  assert.equal(shift.pack(game, a), false)
  assert.notEqual(stationTask(p, 0).kind, 'pack')
  const before = game.time
  game.paused = true
  p.tick(walkIn * 2)
  q.sync(p, false)
  assert.equal(game.time, before)
  assert.equal(a.patience, shift.patience)
  game.paused = false
  p.tick((walkIn + stagger) / 2)
  assert.ok(shift.canPack(game, a))
  assert.equal(shift.canPack(game, b), false)
  assert.equal(b.patience, shift.patience)
  assert.ok(Math.abs(a.patience! - (shift.patience - stagger / 2)) < 0.001)
  p.tick(stagger)
  assert.ok(shift.canPack(game, b))
})

test('the free place gets the next guest and the last guest keeps their bouquet on the right', () => {
  const { p, q, shift, game } = start()
  const [a, b] = shift.state.tickets
  p.tick(walkIn + stagger + 0.1)
  assert.ok(shift.pack(game, b))
  assert.ok(shift.pack(game, a))
  p.tick(shift.wrapTime(game) + 0.1)
  assert.ok(shift.serve(game, a, 0))
  q.sync(p, false)
  const next = shift.state.tickets[0]
  assert.equal(q.leaving[0].ticket, a)
  assert.equal(q.visits[0].ticket, next)
  assert.equal(q.visits[0].start, game.time + turnaround)
  assert.equal(q.visits[1].ticket, b)
  assert.equal(shift.pack(game, next), false)
  p.tick(Math.max(walkIn + turnaround, handoff + walkOut) + 0.1)
  q.sync(p, false)
  assert.equal(q.leaving.length, 0)
  assert.ok(shift.pack(game, next))
  p.tick(shift.wrapTime(game) + 0.1)
  assert.ok(shift.serve(game, next, 0))
  q.sync(p, false)
  assert.equal(q.visits.length, 1)
  assert.equal(q.visits[0].lane, 1)
  assert.equal(q.visits[0].ticket, b)
  assert.ok(shift.serve(game, b, 0))
  q.sync(p, false)
  assert.equal(q.visits.length, 0)
  assert.ok(shift.next(game))
  q.sync(p, false)
  assert.equal(q.leaving.length, 0)
  assert.equal(shift.arrived(game, shift.state.tickets[0]), false)
})

test('switching views or enabling reduced motion completes the current walk without reset', () => {
  const { p, q, game, shift } = start()
  const [a, b] = shift.state.tickets
  q.sync(p, true)
  assert.ok(shift.pack(game, b))
  const before = structuredClone(shift.state)
  q.sync(p, false)
  assert.deepEqual(shift.state, before)
  assert.ok(shift.canPack(game, a))
  assert.equal(q.visits[1].ticket, b)
  assert.equal(q.visits[1].stop, game.time)
})

test('unlocking a new pier menu replaces both orders but only the paying guest gets a bouquet', () => {
  const game = new Lake(arrange(false))
  const shift = new Shift()
  const q = new CounterQueue()
  const goal = balance.lake.voyages[1].goal
  game.levels.basket = 1
  game.levels.wrap = goal.upgrades - 1
  game.delivered = goal.flowers - 1
  game.stock.fill(game.capacity)
  shift.refill(game)
  q.sync({ game, shift }, false)
  const [a, b] = shift.state.tickets
  assert.ok(shift.pack(game, b))
  const dt = shift.wrapTime(game) + 0.1
  shift.advance(game, dt, game.tick(dt))
  assert.ok(shift.serve(game, b, 0))
  assert.equal(game.stars, 2)
  assert.ok(!shift.state.tickets.includes(a))
  q.sync({ game, shift }, false)
  assert.deepEqual(
    q.leaving.map((v) => v.lane),
    [1],
  )
  assert.equal(q.leaving[0].ticket, b)
})

test('painted compartments, scissors, till and both trays have separate touch targets', () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [740, 640],
    [768, 1024],
    [900, 1000],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
  ]) {
    for (const equipped of [false, true]) {
      const f = counterFrame(width, height, equipped)
      const unit = height / f.h
      const plates = [0, 1].map((i) => ({
        x: f.w / 2 + f.x(i),
        y: f.trayY * f.h,
        width: f.plateW,
        height: f.plateH,
      }))
      assert.equal(f.supplies.length, 6)
      const targets = [...plates, ...f.supplies, f.scissors, f.register]
      for (const [i, a] of targets.entries()) {
        const label = `${width}×${height}, equipped=${equipped}, target=${i}`
        const min = equipped && height <= 320 ? 24 : 32
        assert.ok(a.width * unit >= min && a.height * unit >= min, 'item size ' + label)
        assert.ok(a.x - a.width / 2 >= 0 && a.x + a.width / 2 <= f.w, 'inside desk ' + label)
        assert.ok(a.y - a.height / 2 >= f.h * f.edge, 'below guests ' + label)
        assert.ok(a.y + a.height / 2 <= f.h * f.base - f.boxH, 'above stock ' + label)
        for (const b of targets.slice(0, i)) {
          assert.ok(
            Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
              Math.abs(a.y - b.y) >= (a.height + b.height) / 2,
            'overlap ' + label,
          )
        }
      }
    }
  }
})

test('trays, pots and scissors stay on the projected worktop on phones and wide displays', () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [740, 640],
    [568, 320],
    [1366, 768],
    [2560, 1080],
  ]) {
    const f = counterFrame(w, h)
    assert.ok(f.x(0) + f.plateW / 2 < 0 && f.x(1) - f.plateW / 2 > 0)
    assert.ok(f.spacing + f.boxW / 2 < f.w / 2)
    assert.ok(f.edge < f.trayY && f.trayY < f.base)
    assert.ok(f.edge * f.h < f.scissors.y && f.scissors.y < f.base * f.h)
    assert.ok(Math.abs(f.edge + (Math.sin(f.angle) * f.z(f.base)) / f.h - f.base) < 1e-6)
  }
})
