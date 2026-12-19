import assert from 'node:assert/strict'
import { test } from 'node:test'
import { balance, Game, type GameEvent, type Layout } from '../src/sim'

const layout: Layout = {
  home: { x: 0, z: 0 },
  beds: [2, 0, -2].map((z) => ({ at: { x: -4, z }, stand: { x: -2, z } })),
  counter: { x: 1.5, z: 1 },
  queue: [
    { x: 3, z: 1 },
    { x: 4.5, z: 1.2 },
  ],
  entry: { x: 8, z: 2 },
  exit: { x: 4, z: 7 },
}

// These tests exercise movement and timed handoffs in a garden where all
// three beds are already unlocked. shop.test.ts follows the real economy.
function garden(start: Layout = layout) {
  const game = new Game(start)
  for (const bed of game.beds) bed.level = 1
  return game
}
function until(game: Game, done: () => boolean) {
  const events: GameEvent[] = []
  for (let n = 0; n < 60 * 120 && !done(); n++) {
    events.push(...game.tick(1 / 120))
  }
  assert.ok(done(), 'Condition did not occur within one simulated minute')
  return events
}

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`)
}

function plantAll(game: Game) {
  game.beds.forEach((_, i) => assert.equal(game.plant(i), true))
}

test('one free seed per empty bed, independent growth and no reset on repeat clicks', () => {
  const game = garden()
  assert.equal(game.coins, 0)
  assert.equal(game.buy('speed'), false)
  assert.equal(game.buy('auto'), false)
  assert.equal(game.plant(-1), false)
  assert.equal(game.plant(0), true)
  game.tick(1)
  assert.equal(game.plant(0), false)
  assert.equal(game.plant(1), true)
  game.tick(1)
  assert.deepEqual(
    game.beds.map((b) => b.remaining),
    [1, 4, 0],
  )
  near(game.beds[0].progress, 2 / 3)
  near(game.beds[1].progress, 1 / 5)
  game.tick(1)
  assert.equal(game.beds[0].phase, 'ready')
  assert.equal(game.beds[0].progress, 1)
  assert.equal(game.plant(0), false)
  assert.equal(game.coins, 0)
})

test('oldest first even after a long delivery, leftmost for a tie', () => {
  const beds = structuredClone(layout.beds)
  beds[2].at.x -= 1
  const game = garden({ ...layout, beds, home: { x: 20, z: 0 } })
  game.plant(2)
  game.tick(2)
  game.plant(1)
  game.tick(4.5)
  game.plant(0)
  game.tick(4)
  assert.equal(game.bear.target, 2)
  assert.ok(game.beds.every((b) => b.phase === 'ready'))
  const events = game.tick(30)
  assert.deepEqual(
    events.filter((e) => e.type === 'pick').map((e) => e.bed),
    [2, 1, 0],
  )
  assert.deepEqual(
    events.filter((e) => e.type === 'sale').map((e) => e.customerId),
    [0, 1, 2],
  )
})

test('the flower changes hands at contact, payment survives a pause exactly once', () => {
  const game = garden()
  const [buyer, next] = game.customers
  const bear = game.bear
  game.plant(1)
  until(game, () => bear.phase === 'pick')
  near(bear.yaw, -Math.PI / 2)
  assert.equal(bear.flower, null)
  assert.deepEqual(
    until(game, () => bear.flower !== null),
    [{ type: 'pick', bed: 1 }],
  )
  assert.ok(bear.progress >= balance.contact)
  assert.equal(game.beds[1].phase, 'empty')
  assert.equal(bear.flower, 1)

  until(game, () => bear.phase === 'give' && bear.progress > balance.contact - 0.02)
  near(bear.yaw, Math.PI / 2)
  near(buyer.yaw, -Math.PI / 2)
  assert.equal(buyer.flower, null)
  game.paused = true
  const before = [game.time, bear.progress]
  assert.deepEqual(game.tick(180), [])
  assert.deepEqual([game.time, bear.progress], before)
  assert.equal(game.coins, 0)
  game.paused = false
  assert.deepEqual(
    until(game, () => buyer.flower !== null),
    [{ type: 'sale', bed: 1, amount: game.price(1), customerId: buyer.id }],
  )
  assert.equal(buyer.flower, 1)
  assert.equal(bear.flower, null)
  assert.equal(game.coins, game.price(1))
  assert.equal(buyer.paidAt, game.time)
  game.paused = true
  game.tick(90)
  game.paused = false
  until(game, () => buyer.leaving)
  assert.equal(game.customers[0], next)
  assert.equal(game.customers[1].x, layout.entry.x)
  assert.deepEqual(game.tick(15), [])
  assert.equal(game.customers.length, 2)
  assert.equal(game.coins, game.price(1))
  near(next.x, layout.queue[0].x)
  near(next.z, layout.queue[0].z)
  assert.equal(bear.phase, 'idle')
  near(bear.yaw, balance.idleYaw)
})

test('walking speed changes immediately and a second purchase costs nothing', () => {
  const game = garden()
  game.coins = balance.speedCost * 2
  plantAll(game)
  until(game, () => game.bear.phase === 'toBed')
  assert.ok(game.buy('speed'))
  assert.ok(!game.buy('speed'))
  assert.equal(game.coins, balance.speedCost)
  const start = game.bear.distance
  game.tick(0.1)
  near(game.bear.distance - start, balance.speed * balance.boost * 0.1)
  game.tick(25)
  assert.equal(game.coins, balance.speedCost + game.beds.reduce((sum, _, i) => sum + game.price(i), 0))
})

test('a change of orientation remaps walking and handoff without losing progress', () => {
  const game = garden()
  const portrait = {
    ...layout,
    beds: layout.beds.map(({ at, stand }) => ({ at, stand: { x: -1, z: stand.z + 4 } })),
    counter: { x: 0, z: -2 },
    queue: [
      { x: 0, z: -4 },
      { x: 1, z: -4 },
    ],
  }
  game.plant(0)
  const bear = game.bear
  until(game, () => bear.phase === 'toCounter' && bear.progress > 0.4)
  const { progress, distance } = bear
  game.setLayout(portrait)
  near(bear.x, -1 + progress)
  near(bear.z, 6 - 8 * progress)
  near(bear.distance, distance)
  assert.equal(bear.flower, 0)
  until(game, () => bear.phase === 'give')
  near(bear.z, -2)
  near(game.customers[0].z, -4)
  game.setLayout(layout)
  near(bear.x, layout.counter.x)
  near(bear.z, layout.counter.z)
  const sales = game.tick(10).filter((e) => e.type === 'sale')
  assert.equal(sales.length, 1)
  assert.equal(game.coins, 5)
})

test('event order and final state are independent of frame duration', () => {
  const fast = garden()
  const slow = garden()
  plantAll(fast)
  plantAll(slow)
  const events = Array.from({ length: 30 * 144 }, () => fast.tick(1 / 144)).flat()
  assert.deepEqual(slow.tick(30), events)
  assert.deepEqual(slow.bear, fast.bear)
  assert.deepEqual(slow.customers, fast.customers)
  assert.deepEqual(slow.beds, fast.beds)
  assert.equal(slow.coins, fast.coins)
})
