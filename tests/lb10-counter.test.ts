import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actionKey, bouquet, contents, type Bouquet } from '../src/lb10/bouquet'
import { base } from '../src/lb10/catalog'
import {
  act,
  advance,
  allOrders,
  canActivate,
  canGive,
  createRun,
  outcome,
  preview,
  refillRate,
  validateRun,
  type Action,
  type GuestPlan,
  type OrderPlan,
  type Plan,
  type Run,
} from '../src/lb10/counter'

const [daisy, tulip, lavender] = [0, 1, 2].map(base)
const flower = (id = daisy) => bouquet([id])
const card = (b = flower(), price = 10): OrderPlan => ({ bouquet: b, price })
const guest = (...orders: OrderPlan[]): GuestPlan => ({ friend: 'lea', orders, at: 0, patience: 100 })
function plan(guests: GuestPlan[], extra: Partial<Plan> = {}): Plan {
  return {
    id: 'test-shift',
    level: 10,
    part: 0,
    shop: 'forest',
    guests,
    seats: 3,
    buckets: [daisy, tulip, lavender].map((id) => ({ id, capacity: 6, seconds: 4 })),
    paperSeconds: 1.5,
    bowSeconds: 1,
    helpers: [0, 0, 0],
    required: guests.reduce((n, g) => n + g.orders.length, 0),
    maxLost: 0,
    goals: [
      { kind: 'errors', value: 0 },
      { kind: 'quick', value: 1 },
    ],
    firstWinTargetCoins: 100,
    targetSeconds: 30,
    ...extra,
  }
}
function reload(r: Run): Run {
  return validateRun(JSON.parse(JSON.stringify(r)))
}
function perform(r: Run, a: Action) {
  const result = act(r, a)
  assert.ok(result.ok, JSON.stringify({ a, result }))
  validateRun(r)
  return result
}
function take(r: Run, ...ids: string[]) {
  for (const id of ids) perform(r, { type: 'stem', id })
}
function wrap(r: Run, b: Bouquet) {
  perform(r, { type: 'paper', id: b.paper })
  advance(r, r.tray.left)
  if (!r.tray.ribbon) {
    perform(r, { type: 'ribbon', id: b.ribbon })
    advance(r, r.tray.left)
  }
  if (b.charm !== r.tray.charm) perform(r, { type: 'charm', id: b.charm })
}
function sell(r: Run, id = r.guests[0].id, index = 0) {
  const target = r.guests.find((g) => g.id === id)!.orders[index]
  take(r, ...contents(target.bouquet).reverse())
  wrap(r, target.bouquet)
  assert.ok(canGive(r, id, target.id))
  return perform(r, { type: 'give', guest: id, order: target.id })
}
function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b)
}

test('C · 2+1+3 from the same table, out-of-order partial handoffs and a second tap', () => {
  const a = card(),
    b = card(flower(tulip)),
    c = card(flower(lavender))
  const r = createRun(plan([guest(a, b), guest(c), guest(b, c, a)]))
  assert.deepEqual(
    r.guests.map((g) => [g.lane, g.orders.length]),
    [
      [0, 2],
      [1, 1],
      [2, 3],
    ],
  )
  assert.equal(new Set(allOrders(r).map((o) => o.id)).size, 6)
  take(r, daisy)
  wrap(r, a.bouquet)
  assert.ok(canGive(r, 1))
  assert.ok(canGive(r, 3))
  const before = structuredClone(r.tray)
  assert.equal(act(r, { type: 'give', guest: 2 }).reason, 'wrong')
  assert.deepEqual(r.tray, before)
  assert.equal(r.score.sales, 0)
  const hand = { type: 'give', guest: 3, order: r.guests[2].orders[2].id } as const
  const sale = perform(r, hand)
  assert.equal(sale.sale?.price, 10)
  assert.equal(act(r, hand).ok, false)
  assert.equal(r.score.errors, 1)
  assert.equal(r.receipts.length, 1)
  assert.equal(r.guests[2].orders.length, 2)
  assert.equal(r.guests[2].left, 97.5)
  sell(r, 2)
  assert.deepEqual(
    r.guests.map((g) => g.lane),
    [0, 2],
  )
  sell(r, 1, 1)
  sell(r, 3, 1)
  sell(r, 3)
  sell(r, 1)
  assert.equal(r.status, 'won')
  assert.equal(r.score.served, 6)
  assert.equal(r.score.guests, 3)
  assert.equal(r.score.sales, 60)
  assert.equal(r.score.best, 6)
  assert.deepEqual(outcome(r), { a: false, b: true })
  const done = reload(r)
  advance(r, 999)
  assert.equal(act(r, hand).reason, 'finished')
  assert.deepEqual(r, done)
})

test('C · seventh card waits for capacity and a freed lane is reused without shifting guests', () => {
  const g = guest(card(), card(), card())
  const r = createRun(plan([g, g, guest(card()), guest(card(), card())]))
  assert.equal(allOrders(r).length, 6)
  assert.equal(r.next, 2)
  advance(r, 1)
  assert.equal(r.next, 2)
  sell(r, 2, 2)
  assert.equal(r.next, 3)
  assert.equal(allOrders(r).length, 6)
  sell(r, 2)
  sell(r, 2)
  assert.deepEqual(
    r.guests.map((g) => [g.id, g.lane]),
    [
      [1, 0],
      [3, 2],
      [4, 1],
    ],
  )
  assert.equal(allOrders(r).length, 6)
  assert.throws(() => createRun(plan([guest(card(), card(), card(), card())])))
})

test('C · shapes resolve by ribbon, then by charm or by the actual handoff', () => {
  const ids = [daisy, tulip, lavender]
  const cloud = bouquet(ids, { shape: 'cloud', ribbon: 'gold' })
  const crown = bouquet(ids, { shape: 'crown', ribbon: 'red', charm: 'heart', main: lavender })
  const waterfall = bouquet(ids, { shape: 'waterfall', ribbon: 'red', main: tulip })
  const r = createRun(plan([guest(card(cloud)), guest(card(crown)), guest(card(waterfall))]))
  take(r, lavender, daisy, tulip)
  assert.equal(preview(r)?.shape, 'classic')
  perform(r, { type: 'paper', id: 'cream' })
  advance(r, 1.5)
  assert.equal(preview(r)?.shape, 'classic')
  perform(r, { type: 'ribbon', id: 'gold' })
  assert.equal(preview(r)?.shape, 'cloud')
  assert.equal(canGive(r, 1), false)
  advance(r, 1)
  assert.equal(perform(r, { type: 'give', guest: 1 }).bouquet?.shape, 'cloud')
  take(r, daisy, tulip, lavender)
  wrap(r, waterfall)
  assert.equal(preview(r)?.shape, 'classic')
  assert.ok(canGive(r, 3))
  assert.ok(!canGive(r, 2))
  perform(r, { type: 'charm', id: 'heart' })
  assert.equal(preview(r)?.shape, 'crown')
  assert.equal(preview(r)?.main, lavender)
  assert.ok(canGive(r, 2))
  perform(r, { type: 'charm', id: null })
  assert.equal(preview(r)?.shape, 'classic')
  assert.deepEqual(perform(r, { type: 'give', guest: 3 }).bouquet, waterfall)
  assert.deepEqual(sell(r, 2).bouquet, crown)
  assert.equal(r.score.shape, 3)
  assert.equal(r.score.charm, 1)
})

test('C · a refill with the same action key shares the first signature, frozen appearance and price', () => {
  const ordinary = bouquet([daisy, tulip, daisy], { shape: 'waterfall' })
  const signature = bouquet([tulip, daisy, daisy], {
    id: 'bouquet-2',
    name: 'Signature',
    shape: 'cloud',
    main: tulip,
  })
  const duplicate = { ...signature, id: 'other', shape: 'crown' as const, name: 'Different' }
  const before = structuredClone(signature)
  const p = plan(
    [
      guest(card(ordinary)),
      guest({ ...card(signature, 25), signature: signature.id }),
      guest({ ...card(duplicate, 90), signature: 'other' }),
    ],
    { seats: 1 },
  )
  const r = createRun(p)
  signature.name = 'Changed'
  signature.bySlot.reverse()
  assert.equal(p.guests[0].orders[0].price, 10)
  for (let i = 1; i <= 3; i++) {
    const order = r.guests[0].orders[0]
    assert.equal(order.price, 25)
    assert.deepEqual(order.bouquet, before)
    const result = sell(r, i)
    assert.equal(result.sale?.paid, 30)
    assert.equal(result.sale?.signature, 'bouquet-2')
    assert.deepEqual(result.bouquet, before)
    result.bouquet!.name = 'Modified output'
    result.sale!.paid = 50
    assert.deepEqual(reload(r), r)
  }
  assert.equal(r.score.revenue, 90)
})

test('C · invalid materials, incomplete stems and an invalid recipient leave work and money intact', () => {
  const b = bouquet([daisy, daisy], { charm: 'heart' })
  const r = createRun(plan([guest(card(b))]))
  const reject = (a: Action, reason = 'wrong') => {
    const before = structuredClone(r)
    assert.equal(act(r, a).reason, reason)
    if (reason === 'wrong') before.score.errors++
    assert.deepEqual(r, before)
  }
  reject({ type: 'paper', id: 'cream' }, 'empty')
  reject({ type: 'stem', id: 'bogus' }, 'stock')
  reject({ type: 'stem', id: tulip })
  take(r, daisy)
  reject({ type: 'paper', id: 'cream' })
  reject({ type: 'ribbon', id: 'red' }, 'paper')
  take(r, daisy)
  reject({ type: 'stem', id: daisy })
  reject({ type: 'paper', id: 'sky' })
  perform(r, { type: 'paper', id: 'cream' })
  reject({ type: 'paper', id: 'cream' }, 'busy')
  reject({ type: 'give', guest: 1 }, 'busy')
  advance(r, 2)
  reject({ type: 'ribbon', id: 'gold' })
  perform(r, { type: 'ribbon', id: 'red' })
  advance(r, 1)
  reject({ type: 'charm', id: 'leaf' })
  reject({ type: 'give', guest: 1 })
  perform(r, { type: 'charm', id: 'heart' })
  reject({ type: 'give', guest: 9 }, 'unavailable')
  assert.equal(r.score.revenue, 0)
  assert.equal(r.score.errors, 7)
  perform(r, { type: 'give', guest: 1 })
  assert.equal(r.score.revenue, 10)
  assert.equal(r.score.best, 1)
})

test('Sequential growth within a bucket and parallel growth across buckets, undo and discard respect capacity', () => {
  const arrangement = bouquet([daisy, daisy, daisy, tulip, tulip])
  const p = plan([guest(card(arrangement))])
  p.buckets.forEach((b) => (b.capacity = 2))
  const r = createRun(p)
  take(r, daisy, daisy, tulip, tulip)
  assert.equal(act(r, { type: 'stem', id: daisy }).reason, 'stock')
  advance(r, 3)
  perform(r, { type: 'undo' })
  assert.deepEqual(
    r.buckets.map((b) => [b.stock, b.left]),
    [
      [0, 1],
      [1, 1],
      [2, 0],
    ],
  )
  advance(r, 1)
  assert.deepEqual(
    r.buckets.map((b) => [b.stock, b.left]),
    [
      [1, 4],
      [2, 0],
      [2, 0],
    ],
  )
  take(r, daisy, tulip)
  assert.equal(act(r, { type: 'stem', id: daisy }).reason, 'full')
  advance(r, 4.5)
  assert.deepEqual(
    r.buckets.map((b) => [b.stock, b.left]),
    [
      [1, 3.5],
      [2, 0],
      [2, 0],
    ],
  )
  perform(r, { type: 'discard' })
  assert.deepEqual(
    r.buckets.map((b) => [b.stock, b.left]),
    [
      [2, 0],
      [2, 0],
      [2, 0],
    ],
  )
  assert.equal(r.score.sales, 0)
})

test('Deterministic arrival, expiry, wrap and effect boundaries across one step or repeated frames', () => {
  const p = plan(
    [
      { ...guest(card()), patience: 12 },
      { ...guest(card()), patience: 10, at: 3 },
      { ...guest(card()), patience: 30, at: 7 },
      { ...guest(card()), patience: 30, at: 45 },
    ],
    { seats: 2, required: 1, maxLost: 3, helpers: [0, 2, 0], active: 'dew' },
  )
  const one = createRun(p)
  take(one, daisy)
  perform(one, { type: 'activate' })
  perform(one, { type: 'paper', id: 'cream' })
  const frames = reload(one)
  advance(one, 16)
  for (let i = 0; i < 16 * 8; i++) advance(frames, 0.125)
  assert.deepEqual(one, frames)
  assert.deepEqual(one.missed, [1, 2])
  assert.deepEqual(
    one.guests.map((g) => [g.id, g.left]),
    [[3, 26]],
  )
  assert.equal(one.effectLeft, 0)
  assert.equal(one.tray.paper, 'cream')
  perform(one, { type: 'ribbon', id: 'red' })
  advance(one, 1)
  perform(one, { type: 'give', guest: 3 })
  assert.equal(one.guests[0].id, 4)
  assert.equal(one.guests[0].left, 30)
  advance(one, 14)
  assert.equal(one.status, 'playing')
  assert.equal(one.elapsed, 31)
  for (const dt of [-1, 0, NaN, Infinity]) advance(one, dt)
  assert.equal(one.elapsed, 31)
})

test('Paper, ribbon and receipt restore exactly across reloads, tampered saves are rejected', () => {
  let r = createRun(plan([guest(card()), guest(card())]), 14)
  take(r, daisy)
  perform(r, { type: 'paper', id: 'cream' })
  advance(r, 0.75)
  r = reload(r)
  assert.equal(r.tray.left, 0.75)
  advance(r, 0.75)
  perform(r, { type: 'ribbon', id: 'red' })
  advance(r, 0.25)
  r = reload(r)
  assert.equal(r.tray.left, 0.75)
  advance(r, 0.75)
  perform(r, { type: 'give', guest: 2 })
  assert.equal(reload(r).attempt, 14)
  const rejects: Array<(r: Run) => void> = [
    (r) => (r.status = 'won'),
    (r) => {
      r.status = 'failed'
      r.failure = 'time'
    },
    (r) => (r.continued = true),
    (r) => r.score.revenue++,
    (r) => r.receipts[0].paid++,
    (r) => r.receipts.push({ ...r.receipts[0] }),
    (r) => r.guests[0].orders[0].id++,
    (r) => r.guests[0].orders[0].price++,
    (r) => (r.guests[0].lane = 4),
    (r) => (r.guests[0].left = -1),
    (r) => r.guests.push(r.guests[0]),
    (r) => r.charges[0]++,
    (r) => (r.buckets[0].stock = 8),
    (r) => (r.effectLeft = 100),
    (r) => (r.tray.stems = ['unknown']),
    (r) => (r.tray.left = 1),
    (r) => (r.limit = 50),
    (r) => (r.plan.goals[0].kind = 'bogus' as never),
    (r) => (r.plan.buckets[0].seconds = 0),
  ]
  for (const change of rejects) {
    const altered = reload(r)
    change(altered)
    assert.throws(() => validateRun(altered), String(change))
  }
})

test('Cookies, clock and prices apply once and revenue goals ignore sale bonuses', () => {
  const one = { ...card(flower(), 500), signature: 'bouquet-1', bonus: 5 }
  const p = plan([guest(one)], { prep: 'basket', bonus: 100, goals: [{ kind: 'sales', value: 501 }] })
  const r = createRun(p)
  const sale = sell(r)
  assert.equal(sale.sale?.paid, 1275)
  assert.equal(r.score.sales, 500)
  assert.deepEqual(outcome(r), { a: false, b: false })
  const video = createRun(plan([guest(card(flower(), 500))], { prep: 'basket', bonus: 100 }))
  assert.equal(sell(video).sale?.paid, 1150)
  const cookie = createRun({ ...p, prep: 'cookie', patienceBonus: 5, speedBonus: 25 })
  assert.equal(cookie.guests[0].left, 130)
  sell(cookie)
  close(cookie.elapsed, 2)
  const timed = createRun({
    ...p,
    prep: 'clock',
    limit: 1,
    goals: [
      { kind: 'time', value: 1 },
      { kind: 'streak', value: 1 },
    ],
  })
  assert.equal(timed.limit, 16)
  advance(timed, 13.5)
  assert.deepEqual(outcome(timed), { a: true, b: false })
  advance(timed, 2.5)
  assert.deepEqual(outcome(timed), { a: true, b: false })
  assert.equal(timed.failure, 'time')
})

test('Bee passive rank intervals and active duration never spend the same passive charge twice', () => {
  for (const [rank, every] of [6, 4, 3].entries()) {
    const guests = Array.from({ length: every + 2 }, () => guest(card()))
    const r = createRun(plan(guests, { active: 'bee', helpers: [rank + 1, 0, 0] }))
    for (let i = 1; i < every; i++) sell(r)
    assert.equal(r.charges[0], every - 1)
    perform(r, { type: 'activate' })
    assert.equal(r.effectLeft, [10, 12, 15][rank])
    assert.equal(canActivate(r), false)
    assert.equal(act(r, { type: 'activate' }).ok, false)
    take(r, daisy)
    perform(r, { type: 'paper', id: 'cream' })
    assert.equal(r.tray.job, null)
    assert.equal(r.charges[0], every - 1)
    perform(r, { type: 'ribbon', id: 'red' })
    advance(r, 1)
    perform(r, { type: 'give', guest: r.guests[0].id })
    advance(r, r.effectLeft)
    take(r, daisy)
    perform(r, { type: 'paper', id: 'cream' })
    assert.equal(r.tray.left, 0.15)
    assert.equal(r.charges[0], 0)
  }
  const r = createRun(plan([guest(card())], { active: 'bee', helpers: [1, 0, 0] }))
  take(r, daisy)
  perform(r, { type: 'paper', id: 'cream' })
  advance(r, 0.2)
  perform(r, { type: 'activate' })
  assert.equal(r.tray.job, null)
  assert.equal(r.charges[0], 1)
})

test('Watermill refills one stem per incomplete bucket, preserves growth and banks one use when full', () => {
  for (const [rank, every] of [8, 6, 4].entries()) {
    const guests = Array.from({ length: every + 2 }, () => guest(card()))
    const p = plan(guests, { helpers: [0, rank + 1, 0] })
    for (const b of p.buckets) b.seconds = 1
    const r = createRun(p)
    for (let i = 0; i < every; i++) sell(r)
    assert.equal(r.charges[1], every)
    assert.equal(r.buckets[0].stock, r.buckets[0].capacity)
    take(r, daisy)
    assert.equal(r.buckets[0].stock, r.buckets[0].capacity)
    assert.equal(r.charges[1], 0)
    perform(r, { type: 'discard' })
    assert.equal(r.buckets[0].stock, r.buckets[0].capacity)
  }
  const both = card(bouquet([daisy, tulip]))
  const p = plan(
    Array.from({ length: 4 }, () => guest(both)),
    { helpers: [0, 3, 0] },
  )
  for (const b of p.buckets) b.seconds = 100
  const r = createRun(p)
  for (let i = 0; i < 4; i++) sell(r)
  assert.deepEqual(
    r.buckets.map((b) => [b.stock, b.left]),
    [
      [3, 90],
      [3, 90],
      [6, 0],
    ],
  )
})

test('Dew is unavailable on full stock, fills all buckets once, speed is split at effect expiry', () => {
  for (const [rank, seconds] of [0, 5, 10].entries()) {
    const p = plan([guest(card(bouquet([daisy, daisy, tulip])))], {
      active: 'dew',
      helpers: [0, rank + 1, 0],
      refillBonus: 10,
    })
    for (const b of p.buckets) b.seconds = 20
    const r = createRun(p)
    assert.equal(canActivate(r), false)
    assert.equal(act(r, { type: 'activate' }).ok, false)
    assert.equal(r.activeUsed, false)
    take(r, daisy, tulip)
    assert.ok(canActivate(r))
    perform(r, { type: 'activate' })
    assert.equal(r.effectLeft, seconds)
    assert.ok(r.buckets.every((b) => b.stock === b.capacity && !b.left))
    take(r, daisy)
    assert.equal(canActivate(r), false)
    close(refillRate(r), seconds ? 1.6 : 1.1)
    advance(r, seconds + 1)
    assert.equal(r.effectLeft, 0)
    close(r.buckets[0].left, 20 - 1.6 * seconds - 1.1)
    close(refillRate(r), 1.1)
    assert.equal(reload(r).activeUsed, true)
  }
})

test('C · workshop and magic preserve charge on ambiguity, never select a customer or auto-sell', () => {
  const red = card(bouquet([daisy], { charm: 'heart' }))
  const gold = card(bouquet([daisy], { ribbon: 'gold' }))
  assert.notEqual(actionKey(red.bouquet), actionKey(gold.bouquet))
  for (const [rank, every] of [8, 6, 4].entries()) {
    const queue = Array.from({ length: every - 1 }, () => guest(card(flower(lavender))))
    const r = createRun(plan([...queue, guest(gold), guest(red), guest(red)], { helpers: [0, 0, rank + 1] }))
    for (let i = 1; i < every; i++) sell(r)
    take(r, daisy)
    perform(r, { type: 'paper', id: 'cream' })
    advance(r, r.tray.left)
    assert.equal(r.tray.ribbon, null)
    assert.equal(r.charges[2], every)
    perform(r, { type: 'ribbon', id: 'gold' })
    advance(r, r.tray.left)
    perform(r, { type: 'give', guest: every })
    take(r, daisy)
    perform(r, { type: 'paper', id: 'cream' })
    advance(r, r.tray.left)
    assert.equal(r.tray.ribbon, 'red')
    assert.equal(r.tray.charm, 'heart')
    assert.equal(r.charges[2], 0)
    assert.ok(canGive(r, every + 1) && canGive(r, every + 2))
    assert.equal(r.score.served, every)
    perform(r, { type: 'give', guest: every + 2 })
  }
  const r = createRun(plan([guest(gold), guest(red), guest(red)], { helpers: [0, 0, 2], active: 'magic' }))
  take(r, daisy)
  perform(r, { type: 'paper', id: 'cream' })
  advance(r, 1.5)
  assert.equal(r.charges[2], 1)
  perform(r, { type: 'activate' })
  assert.equal(r.tray.ribbon, null)
  assert.equal(r.effectLeft, 12)
  perform(r, { type: 'ribbon', id: 'gold' })
  advance(r, 1)
  perform(r, { type: 'give', guest: 1 })
  take(r, daisy)
  perform(r, { type: 'paper', id: 'cream' })
  advance(r, 1.5)
  assert.equal(r.tray.charm, 'heart')
  assert.equal(r.tray.ribbon, 'red')
  assert.equal(r.charges[2], 1)
  assert.deepEqual(
    r.receipts.map((s) => s.guest),
    [1],
  )
  assert.ok(canGive(r, 2) && canGive(r, 3))
})

test('A special visitor waits for space and an empty table, reserve assembly pauses every ordinary clock', () => {
  const special = {
    friend: 'flora',
    at: 23,
    bouquet: bouquet([base(8)], { paper: 'peach', ribbon: 'gold', charm: 'leaf' }),
    available: true,
  }
  const p = plan([guest(card()), guest(card()), guest(card())], {
    special,
    limit: 30,
    active: 'magic',
    helpers: [2, 2, 2],
  })
  const r = createRun(p)
  advance(r, 22)
  assert.equal(r.special, 'pending')
  sell(r, 2)
  assert.equal(r.special, 'waiting')
  assert.equal(r.guests.find((g) => g.id === 0)?.lane, 1)
  take(r, daisy)
  assert.equal(act(r, { type: 'reserve' }).reason, 'busy')
  perform(r, { type: 'undo' })
  perform(r, { type: 'activate' })
  const before = reload(r)
  perform(r, { type: 'reserve' })
  assert.equal(act(r, { type: 'paper', id: 'cream' }).reason, 'wrong')
  assert.equal(r.score.errors, 0)
  perform(r, { type: 'paper', id: 'peach' })
  advance(r, 500)
  assert.equal(r.tray.ribbon, null)
  perform(r, { type: 'ribbon', id: 'gold' })
  advance(r, 500)
  perform(r, { type: 'charm', id: 'leaf' })
  assert.equal(act(r, { type: 'give', guest: 1 }).reason, 'reserve')
  assert.ok(canGive(r, 0, 0))
  const result = perform(r, { type: 'give', guest: 0 })
  assert.equal(result.special, true)
  assert.equal(result.sale, undefined)
  assert.equal(r.special, 'served')
  assert.equal(r.status, 'playing')
  assert.equal(r.elapsed, before.elapsed)
  assert.equal(r.effectLeft, before.effectLeft)
  assert.deepEqual(
    r.guests,
    before.guests.filter((g) => !g.special),
  )
  assert.deepEqual(r.receipts, before.receipts)
  assert.deepEqual(r.score, before.score)
  assert.deepEqual(r.charges, before.charges)
  assert.deepEqual(r.buckets, before.buckets)
  assert.equal(act(r, { type: 'reserve' }).ok, false)
  sell(r, 3)
  sell(r, 1)
  assert.equal(r.status, 'won')
})

test('Visitors can be declined while wrapping, ignored when locked, or retried after releasing the reserve', () => {
  const special = { friend: 'flora', at: 20, bouquet: flower(base(7)), available: true }
  const p = plan([guest(card())], { special })
  const r = createRun(p)
  advance(r, 20)
  perform(r, { type: 'reserve' })
  perform(r, { type: 'discard' })
  assert.equal(r.special, 'waiting')
  perform(r, { type: 'reserve' })
  perform(r, { type: 'paper', id: 'cream' })
  assert.equal(r.tray.job, 'paper')
  perform(r, { type: 'decline' })
  assert.equal(r.special, 'declined')
  assert.deepEqual(r.tray.stems, [])
  assert.equal(r.tray.job, null)
  sell(r)
  assert.equal(r.status, 'won')
  const locked = createRun({ ...p, special: { ...special, available: false } })
  advance(locked, 20)
  assert.equal(act(locked, { type: 'reserve' }).ok, false)
  sell(locked, 1)
  assert.equal(locked.status, 'won')
  assert.equal(locked.score.guests, 1)
  const whileBusy = createRun(p)
  advance(whileBusy, 20)
  take(whileBusy, daisy)
  perform(whileBusy, { type: 'decline' })
  assert.deepEqual(whileBusy.tray.stems, [daisy])
})

test('Time continuation finishes the existing job once and cannot be claimed after a second failure', () => {
  const p = plan([guest(card())], { limit: 1 })
  let r = createRun(p)
  take(r, daisy)
  perform(r, { type: 'paper', id: 'cream' })
  advance(r, 12)
  assert.equal(r.failure, 'time')
  assert.equal(r.elapsed, 1)
  assert.equal(r.tray.left, 0.5)
  r = reload(r)
  perform(r, { type: 'continue' })
  assert.equal(r.limit, 21)
  assert.equal(act(r, { type: 'continue' }).ok, false)
  advance(r, 0.5)
  perform(r, { type: 'ribbon', id: 'red' })
  advance(r, 1)
  perform(r, { type: 'give', guest: 1 })
  assert.equal(r.status, 'won')
  const again = createRun(p)
  advance(again, 30)
  perform(again, { type: 'continue' })
  advance(again, 30)
  assert.equal(again.failure, 'time')
  assert.equal(act(again, { type: 'continue' }).ok, false)
})

test('A lost visitor grants one extra departure, a shortfall adds three visitors without replaying fulfilled cards', () => {
  const g = { ...guest(card(), card(flower(tulip))), patience: 5 }
  for (const lost of [true, false]) {
    let r = createRun(plan([g], { seats: 1, maxLost: lost ? 0 : 1 }))
    sell(r, 1)
    advance(r, 3)
    assert.equal(r.failure, lost ? 'lost' : 'served')
    assert.equal(r.score.guests, 0)
    assert.equal(r.score.sales, 10)
    r = reload(r)
    perform(r, { type: 'continue' })
    assert.equal(r.maxLost, 1)
    assert.equal(r.additional.length, lost ? 1 : 3)
    assert.equal(r.plan.guests.length, 1)
    assert.ok(r.additional.every((v) => v.orders.length === 1 && v.orders[0].bouquet.main === tulip))
    assert.equal(r.status, 'playing')
    for (let i = 0; i < (lost ? 1 : 3); i++) sell(r)
    assert.equal(r.status, 'won')
    assert.equal(r.receipts.length, lost ? 2 : 4)
    assert.equal(new Set(r.receipts.map((s) => s.order)).size, r.receipts.length)
    assert.equal(act(r, { type: 'continue' }).ok, false)
  }
  const enough = createRun(plan([g, guest(card())], { required: 1 }))
  advance(enough, 5)
  assert.equal(enough.failure, 'lost')
  perform(enough, { type: 'continue' })
  assert.equal(enough.additional.length, 0)
  sell(enough)
  assert.equal(enough.status, 'won')
})

test('Free shifts neither fail on missed customers nor turn idle time into real service', () => {
  const g = { ...guest(card()), patience: 4 }
  const idle = createRun(plan([g, g, g, g], { free: true, limit: 6, required: 2 }))
  advance(idle, 100)
  assert.equal(idle.status, 'won')
  assert.equal(idle.elapsed, 6)
  assert.equal(idle.score.lost, 3)
  assert.equal(idle.score.served, 0)
  assert.equal(idle.score.revenue, 0)
  assert.equal(idle.receipts.length, 0)
  assert.equal(act(idle, { type: 'continue' }).ok, false)
  const real = createRun(plan([g, g, g, g], { free: true, limit: 12, required: 2 }))
  sell(real, 2)
  advance(real, 1)
  sell(real, 4)
  assert.equal(real.status, 'won')
  assert.equal(real.score.served, 2)
  assert.equal(real.score.lost, 2)
  assert.equal(real.score.revenue, 20)
})

test('Simultaneous departures stop at the first failure, and continuation never consumes an instantly lost attempt', () => {
  const g = { ...guest(card()), patience: 10 }
  const simultaneous = createRun(plan([g, g, g]))
  advance(simultaneous, 30)
  assert.equal(simultaneous.failure, 'lost')
  assert.equal(simultaneous.score.lost, 1)
  perform(simultaneous, { type: 'continue' })
  assert.equal(simultaneous.status, 'playing')
  for (let i = 0; i < 3; i++) sell(simultaneous)
  assert.equal(simultaneous.status, 'won')
  const expiry = createRun(plan([g, g], { limit: 10 }))
  advance(expiry, 30)
  assert.equal(expiry.failure, 'time')
  assert.equal(expiry.score.lost, 0)
  perform(expiry, { type: 'continue' })
  sell(expiry)
  sell(expiry)
  assert.equal(expiry.status, 'won')
})

test('All accepted golden daisies are real garden stock and never silently substituted', () => {
  const golden = 'daisy.yellow'
  const f = card(flower(golden))
  const p = plan([guest(f)])
  assert.throws(() => createRun(p))
  p.buckets[0].id = golden
  const r = createRun(p)
  assert.equal(act(r, { type: 'stem', id: daisy }).ok, false)
  take(r, golden)
  assert.deepEqual(preview(r)?.bySlot, [golden])
  wrap(r, f.bouquet)
  assert.deepEqual(perform(r, { type: 'give', guest: 1 }).bouquet, f.bouquet)
  assert.equal(r.status, 'won')
})
