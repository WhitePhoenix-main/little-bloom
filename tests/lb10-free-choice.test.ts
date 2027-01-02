import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { encodeBloom } from '../src/journal'
import { bouquet } from '../src/lb10/bouquet'
import type { Charm, Paper, Ribbon, Shape } from '../src/lb10/catalog'
import { act, advance, type Action, type Difficulty, type Plan } from '../src/lb10/counter'
import { through } from '../src/lb10/fixtures'
import { freeEvents, freePlan } from '../src/lb10/free'
import { startShift, finishShift } from '../src/lb10/session'
import { importProfile } from '../src/lb10/storage'
import { serve } from './lb10-pace'

// Captured before separating the automatic theme. Each fingerprint covers
// the four explicitly selected events in order, including all guests, arrival
// times, card positions, ingredients and prices. No sorting or normalization.
const fingerprint = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const levels: Difficulty[] = [0, 1, 2]
const samples = [
  [
    'forest',
    25,
    [
      '56cf7b834673c96f5750009f9cdc44d9fd9e9dc10e46aa4d9e9f410d332b7379',
      '58e8d20b6db61e117f8b045224886b2968dbebb01b9756171568d0a334fc4eb8',
      'd50cc7c2d4b9882a61e17ca911a0534c98b258861d7db88936e173af2aa8cca6',
    ],
  ],
  [
    'lake',
    50,
    [
      'bcb1ceba58643840df41f980aee2178413d0d87a45d366fae68a85b6636b7849',
      '2adf7f771f0f118c770981540fe274cf3c1de55910f31a99b619f26e61d0122c',
      'addec286fd50d759618ced26a682c3166322fd12e52cc448fc7e47cc0db0912a',
    ],
  ],
  [
    'east',
    75,
    [
      'cc128ab31d1e34ba00acb4b707c440e3418159f371be53841e37bec6d4966586',
      'd6ba67e85eccf85311dbda32cfb7a484c9b4c45aac160b731b17a3e7f8959e60',
      '9f0aa45ba45e0f0d4896e76777ec7a6f93f716bb7fe6c880d9b64a744d2ec0a9',
    ],
  ],
  [
    'own',
    75,
    [
      'b9cc8a4f2520e2eaa3cc9adec5276004ff848f48fff4c66dfed00599fba2c3d2',
      'cd363a6d153902ddb218b224dd417c197139b55661d033b23ed4ce2744f97557',
      '61aaeb7f7183fc97bf7d7debbc869307f7964743efddcae826a2209048dd3829',
    ],
  ],
] as const

test('H · all 48 explicit shop, difficulty and theme queues keep the original ordered cards', () => {
  for (const [shop, level, digests] of samples) {
    const p = through(level)
    for (const mode of levels) {
      const explicit = freeEvents.map((event) => freePlan(p, shop, mode, event).guests)
      assert.equal(fingerprint(explicit), digests[mode], shop + ' ' + mode)
    }
  }
})

test('H · reselecting the displayed event, shop or difficulty cannot generate a different queue', () => {
  const changes: string[] = []
  for (const [shop, level] of samples) {
    const p = through(level)
    const saved = JSON.stringify(p)
    for (const mode of levels) {
      const initial = freePlan(p, shop, mode)
      const event = initial.day!.event
      assert(event)
      const picked = freePlan(p, shop, mode, event)
      if (fingerprint(initial) !== fingerprint(picked)) {
        const size = (q: Plan) => q.guests.flatMap((g) => g.orders).length
        changes.push([shop, mode, event, size(initial), size(picked)].join('/'))
      }
      freePlan(p, shop, levels[(mode + 1) % levels.length], event)
      freePlan(p, 'forest', mode, event)
      assert.deepEqual(freePlan(p, shop, mode, event), picked)
      assert.deepEqual(freePlan(p, shop, mode), initial)
    }
    assert.equal(JSON.stringify(p), saved)
  }
  assert.deepEqual(changes, [])
})

// Recreate the actual v17 in-progress Lake shift recorded before this fix.
// Digits identify the original bucket positions of the stems. The lead stem
// is first. Arrival times, materials, shapes, prices and queue order are data,
// independent of the current event generator.
type Ticket = [string, Paper, Ribbon, Charm, Shape, number]
const visits: [number, string, number, ...Ticket[]][] = [
  [0, 'duck', 26.4, ['221', 'pearl', 'green', 'leaf', 'waterfall', 33]],
  [
    11.18181818181818,
    'squirrel',
    47.2,
    ['020', 'cream', 'white', 'leaf', 'waterfall', 33],
    ['021', 'mint', 'green', 'leaf', 'waterfall', 33],
  ],
  [22.36363636363636, 'rik', 63.6, ['121', 'sky', 'violet', 'heart', 'waterfall', 33]],
  [
    33.54545454545455,
    'oli',
    71,
    ['120', 'pink', 'white', 'leaf', 'waterfall', 33],
    ['221', 'cream', 'white', 'butterfly', 'waterfall', 33],
  ],
  [44.72727272727272, 'marta', 60.6, ['01', 'mint', 'violet', 'pearl', 'classic', 20]],
  [
    55.90909090909091,
    'lea',
    74,
    ['122', 'pearl', 'green', 'heart', 'waterfall', 33],
    ['2110', 'mint', 'red', 'pearl', 'waterfall', 41],
  ],
  [
    67.0909090909091,
    'flora',
    68,
    ['01', 'mint', 'violet', 'pearl', 'classic', 20],
    ['221', 'mint', 'violet', 'pearl', 'waterfall', 33],
  ],
  [
    78.27272727272727,
    'rik',
    78.4,
    ['1001', 'mint', 'pink', 'heart', 'waterfall', 41],
    ['21', 'cream', 'white', 'heart', 'classic', 20],
  ],
  [89.45454545454544, 'duck', 68, ['010', 'cream', 'red', 'butterfly', 'waterfall', 33]],
  [100.63636363636364, 'oli', 57.6, ['21', 'lilac', 'pink', 'leaf', 'classic', 20]],
  [111.81818181818181, 'flora', 53.2, ['110', 'pearl', 'pink', 'leaf', 'waterfall', 33]],
  [123, 'squirrel', 50.2, ['0110', 'cream', 'red', 'leaf', 'waterfall', 41]],
]
function oldLakePlan(): Plan {
  const stock = ['lily.white', 'iris.violet', 'forgetmenot.blue']
  return {
    id: 'free-lake-1-1-flora',
    free: true,
    day: { index: 1, difficulty: 1, event: 'flora' },
    level: 50,
    part: 0,
    shop: 'lake',
    guests: visits.map(([at, friend, patience, ...tickets]) => ({
      at,
      orders: tickets.map(([ids, paper, ribbon, charm, shape, price]) => ({
        bouquet: bouquet(
          Array.from(ids, (c) => stock[Number(c)]),
          { paper, ribbon, charm, shape },
        ),
        price,
      })),
      friend,
      patience,
    })),
    seats: 3,
    required: 6,
    maxLost: 12,
    limit: 150,
    goals: [
      { kind: 'served', value: 16 },
      { kind: 'errors', value: 0 },
    ],
    firstWinTargetCoins: 0,
    targetSeconds: 150,
    buckets: [
      { id: 'lily.white', capacity: 2, seconds: 5 },
      { id: 'iris.violet', capacity: 2, seconds: 5 },
      { id: 'forgetmenot.blue', capacity: 2, seconds: 5 },
    ],
    paperSeconds: 1.5,
    bowSeconds: 1,
    helpers: [1, 1, 0],
    patienceBonus: 0,
    bonus: 0,
    speedBonus: 0,
    refillBonus: 0,
  }
}
test('H · a v17 automatic day resumes its original queue and the paid order is never replayed', () => {
  const p = through(50)
  assert.equal(p.version, 17)
  const legacy = oldLakePlan()
  assert(startShift(p, legacy))
  const run = p.run!
  const guest = run.guests[0]
  const order = guest.orders[0],
    b = order.bouquet
  const tap = (action: Action) => {
    advance(run, 0.5)
    assert(act(run, action).ok)
    advance(run, run.tray.left)
  }
  for (const id of b.bySlot) tap({ type: 'stem', id })
  tap({ type: 'paper', id: b.paper })
  tap({ type: 'ribbon', id: b.ribbon })
  if (b.charm) tap({ type: 'charm', id: b.charm })
  tap({ type: 'give', guest: guest.id, order: order.id })
  assert.equal(run.attempt, 93)
  assert.equal(run.score.served, 1)
  // Fingerprint of the full run at the original six-second checkpoint.
  assert.equal(fingerprint(run), '843d86b84d30a085490b22c4d2b57492157af419cd23fe4aa43a0e4cc9923575')
  const saved = encodeBloom(p)
  const restored = importProfile(saved)
  const resumed = restored.run!
  assert.equal(fingerprint(resumed), fingerprint(run))
  assert.equal(resumed.plan.day?.event, 'flora')
  assert.deepEqual(resumed.plan.guests, legacy.guests)
  const coins = restored.coins
  serve(resumed, 0.5)
  assert.deepEqual(resumed.score, {
    served: 17,
    guests: 12,
    lost: 0,
    errors: 0,
    quick: 17,
    streak: 17,
    best: 17,
    sales: 533,
    revenue: 533,
    charm: 17,
    shape: 13,
  })
  assert.equal(new Set(resumed.receipts.map((o) => o.order)).size, 17)
  assert.equal(finishShift(restored)?.coins, 533)
  assert.equal(finishShift(restored), undefined)
  const paid = importProfile(encodeBloom(restored))
  assert.equal(paid.coins, coins + 533)
  assert.equal(paid.friends.freeDays, 1)
})
