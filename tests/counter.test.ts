import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LegacyProfile as Profile } from './legacy-profile'
import { Lake } from '../src/lake'
import { Shift } from '../src/shifts'
import { arrange } from '../src/layout'
import { balance } from '../src/shop'
import { CounterQueue, counterFrame } from '../src/counter'
import { stationTask } from '../src/service'

const { walkIn, stagger, turnaround, handoff, walkOut } = balance.counter
function start(day = 0) {
  const p = new Profile(arrange(false))
  const { shift, game } = p
  shift.state.day = day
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
  assert.ok(Math.abs(a.patience! - (shift.patience - (game.time - q.visits[0].stop))) < 0.001)
  p.tick(stagger)
  assert.ok(shift.canPack(game, b))
})

test('all four guests enter individually and wait at different seats in the first shift', () => {
  const { p, q, shift, game } = start()
  assert.equal(q.visits.length, 4)
  assert.equal(new Set(q.visits.map((v) => v.kind)).size, 4)
  assert.deepEqual(
    q.visits.map((v) => v.lane),
    [0, 1, 2, 3],
  )
  for (const [i, v] of q.visits.entries()) {
    if (i) assert.ok(v.start >= q.visits[i - 1].stop)
    p.tick(v.start + walkIn / 2 - game.time)
    assert.equal(q.visits.filter((g) => g.start <= game.time && game.time < g.stop).length, 1)
    assert.equal(shift.state.tickets.filter((t) => shift.arrived(game, t)).length, i)
    q.sync(p, false)
  }
  p.tick(walkIn)
  assert.equal(shift.state.tickets.filter((t) => shift.arrived(game, t)).length, 4)
})

test('the free place gets the next guest and the last guest keeps their bouquet on the right', () => {
  const { p, q, shift, game } = start(2)
  const [a, b, c, d] = shift.state.tickets
  p.tick(walkIn + 3 * stagger + 0.1)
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
  assert.equal(new Set(q.visits.map((v) => v.kind)).size, 4)
  assert.equal(shift.pack(game, next), false)
  p.tick(Math.max(walkIn + turnaround, handoff + walkOut) + 0.1)
  q.sync(p, false)
  assert.equal(q.leaving.length, 0)
  assert.ok(shift.pack(game, next))
  p.tick(shift.wrapTime(game) + 0.1)
  assert.ok(shift.serve(game, next, 0))
  q.sync(p, false)
  for (const t of [c, d]) {
    shift.state.stock[0] = game.capacity
    assert.ok(shift.pack(game, t))
    p.tick(shift.wrapTime(game) + 0.1)
    assert.ok(shift.serve(game, t, 0))
    q.sync(p, false)
  }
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

test('two quick sales leave two independent empty seats and the replacements arrive one by one', () => {
  const { p, shift, game, q } = start(3)
  p.tick(walkIn + 3 * stagger + 0.1)
  const [a, b, c, d] = shift.state.tickets
  for (const t of [c, b]) assert.ok(shift.pack(game, t))
  p.tick(shift.wrapTime(game) + 0.1)
  for (const t of [c, b]) {
    assert.ok(shift.serve(game, t, 0))
    q.sync(p, false)
  }
  assert.equal(q.leaving.length, 2)
  assert.equal(q.visits.find((v) => v.ticket === a)?.lane, 0)
  assert.equal(q.visits.find((v) => v.ticket === d)?.lane, 3)
  const queue = q.visits.filter((v) => v.start >= game.time).sort((a, b) => a.start - b.start)
  assert.equal(queue.length, 2)
  assert.ok(queue[0].start >= game.time + handoff + walkOut)
  assert.ok(queue[1].start >= queue[0].stop)
  assert.equal(new Set(q.visits.map((v) => v.kind)).size, 4)
  assert.equal(new Set(q.visits.map((v) => v.lane)).size, 4)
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
        x: f.w / 2 + f.padX(i),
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

test('side cards stay closer to their owner than to the next guest without crowding the outer ears', () => {
  for (const [w, h] of [
    [880, 800],
    [1280, 1066],
    [1024, 768],
    [1280, 820],
    [1920, 1080],
    [2560, 1080],
  ]) {
    for (const equipped of [true, false]) {
      const f = counterFrame(w, h, equipped)
      assert.equal(f.sideOrders, true)
      const seats = [2, 0, 1, 3].map((i) => f.seats[i])
      assert.ok(seats[0].every(({ x }) => x + f.w / 2 > f.customer * 0.8))
      if (w === 1280 && h === 1066) {
        assert.ok(Math.abs((f.customer * w) / f.w - 145.92) < 0.01)
        assert.ok(Math.abs((seats[1][0].orderWidth * w) / f.w - 107) < 1)
      }
      for (const [i, variants] of seats.entries()) {
        for (const [kind, { x, orderOffset, orderWidth, tip }] of variants.entries()) {
          const own = orderOffset - orderWidth / 2
          const right = x + orderOffset + orderWidth / 2
          assert.ok(own > (kind === 0 ? 0.61 : 0.65) * f.customer)
          assert.ok(tip > 0 && tip < orderWidth * 0.16)
          assert.ok(orderWidth > 0.59 * f.customer && right < f.w / 2)
          for (const next of seats[i + 1] ?? []) {
            assert.ok(next.x - right > 0.72 * f.customer)
          }
        }
      }
    }
  }
  const phone = counterFrame(390, 844)
  assert.equal(phone.sideOrders, false)
  for (const variants of phone.seats) {
    assert.ok(variants.every((seat) => seat.orderOffset === 0 && seat.x === variants[0].x))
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
    assert.ok(f.padX(0) + f.plateW / 2 < 0 && f.padX(1) - f.plateW / 2 > 0)
    const seats = [2, 0, 1, 3].map((i) => f.seats[i][i].x)
    for (const [i, x] of seats.entries()) {
      assert.ok(Math.abs(x) < f.w / 2)
      if (i) assert.ok(x - seats[i - 1] > f.customer)
    }
    assert.ok(f.spacing + f.boxW / 2 < f.w / 2)
    assert.ok(f.edge < f.trayY && f.trayY < f.base)
    assert.ok(f.edge * f.h < f.scissors.y && f.scissors.y < f.base * f.h)
    assert.ok(Math.abs(f.edge + (Math.sin(f.angle) * f.z(f.base)) / f.h - f.base) < 1e-6)
  }
})
