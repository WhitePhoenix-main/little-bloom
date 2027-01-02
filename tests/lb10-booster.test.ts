import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campaign, config, people, sum, varieties } from '../src/lb10/catalog'
import {
  albumBoosterGift,
  availableBoosters,
  boosterKeys,
  canEquip,
  consume,
  quoteBoosters,
  usefulBooster,
} from '../src/lb10/boosters'
import { goalLines } from '../src/lb10/campaign'
import { act, advance, createRun, outcome, refillRate } from '../src/lb10/counter'
import { activeSeconds } from '../src/lb10/counter-helpers'
import { patienceFor, priceFor } from '../src/lb10/counter-orders'
import { through } from '../src/lb10/fixtures'
import { addVariety } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'
import { activateBooster, finishShift, startShift } from '../src/lb10/session'
import type { Active, Booster, Plan } from '../src/lb10/order'
import { serve } from './lb10-pace'
const restore = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))
const count = (p: Bloom) => sum(Object.values(p.boosters)) + p.boosterChoices
const win = (p: Bloom, plan = planFor(p)) => {
  assert.ok(startShift(p, plan))
  serve(p.run!, 0.5)
  const receipt = finishShift(p)
  assert.ok(receipt)
  return receipt
}
test('P6 · the authored 23 items come from first level completions only', () => {
  let p = fresh()
  const awards: Record<string, string> = {}
  for (const row of campaign) {
    for (const [part, shift] of row.shifts.entries()) {
      const receipt = win(p)
      if (receipt.booster) {
        assert.equal(part, row.shifts.length - 1)
        const { key, count, at } = receipt.booster
        awards[at] = key + ' ' + count
      }
      assert.equal(receipt.firstShift, true, shift.id)
      assert.equal(finishShift(p), undefined)
    }
    const before = count(p)
    const replay = win(p, planFor(p, row.level, row.shifts.length - 1))
    assert.equal(replay.booster, undefined)
    assert.equal(count(p), before)
    p = restore(p)
  }
  assert.deepEqual(awards, people.boostsByLevel)
  assert.equal(sum(Object.values(awards).map((s) => Number(s.split(' ')[1]))), 23)
  assert.equal(p.boosterChoices, 3, 'two level choices and the first album milestone')
})
test('P6 · album gifts at 5, 15, …, 105 and 117 are separate from sunshine and cannot be farmed', () => {
  const p = through(75),
    g = p.garden
  const checkpoints = Array.from({ length: varieties.length }, (_, i) => [
    i + 1,
    albumBoosterGift(i + 1),
  ]).filter((x) => x[1])
  assert.deepEqual(checkpoints, [
    [5, 1],
    [15, 1],
    [25, 1],
    [35, 1],
    [45, 1],
    [55, 1],
    [65, 1],
    [75, 1],
    [85, 1],
    [95, 1],
    [105, 1],
    [117, 3],
  ])
  for (const v of varieties) {
    const before = p.boosterChoices
    const fresh = addVariety(p, v.id)
    assert.ok(!addVariety(p, v.id))
    assert.equal(p.boosterChoices - before, fresh ? albumBoosterGift(g.known.length) : 0)
  }
  assert.equal(g.known.length, 117)
  assert.equal(p.boosterChoices, 14)
  assert.equal(restore(p).boosterChoices, 14)
})
test('P6 · six distinct unlocks, two categories and no useless clocks or baskets', () => {
  const order: [number, Booster][] = [
    [5, 'clock'],
    [8, 'cookie'],
    [10, 'bee'],
    [15, 'basket'],
    [35, 'dew'],
    [55, 'magic'],
  ]
  for (let level = 1; level <= 75; level++) {
    const p = through(level - 1)
    assert.deepEqual(
      availableBoosters(p).sort(),
      order
        .filter(([n]) => n <= level)
        .map(([, id]) => id)
        .sort(),
    )
  }
  const p = through(55)
  const replay = planFor(p, 16, 0)
  assert.equal(usefulBooster(p, replay, 'basket'), false)
  assert.equal(usefulBooster(p, replay, 'clock'), false)
  for (const prep of ['basket', 'clock'] as const) {
    const same = structuredClone(p)
    assert.ok(!startShift(p, { ...replay, prep }))
    assert.deepEqual(p, same)
  }
  const current = planFor(p)
  assert.ok(canEquip(p, { ...current, prep: 'basket', active: 'magic' }))
  assert.ok(canEquip(p, { ...replay, free: true, prep: 'basket' }))
  assert.ok(!canEquip(p, { ...current, prep: 'bee' } as unknown as Plan))
  assert.ok(!canEquip(p, { ...current, active: 'cookie' } as unknown as Plan))
  for (const id of boosterKeys) assert.equal(consume(fresh(), id), false)
})
test('P6 · inventory beats a gift, which beats sunshine. No debit for an invalid pair or unused active', () => {
  const p = through(15)
  p.sun = config.boosters.cost
  const plan = planFor(p, 16, 0, { prep: 'cookie', active: 'bee' })
  const before = structuredClone(p)
  assert.deepEqual(quoteBoosters(p, plan), { cookie: 'sun', bee: 'short' })
  assert.ok(!startShift(p, plan))
  assert.deepEqual(p, before)
  p.boosterChoices = 1
  assert.deepEqual(quoteBoosters(p, plan), { cookie: 'choice', bee: 'sun' })
  p.boosters.cookie = 1
  assert.deepEqual(quoteBoosters(p, plan), { cookie: 'stock', bee: 'choice' })
  win(p, plan)
  assert.equal(p.boosters.cookie, 0)
  assert.equal(p.boosterChoices, 1)
  assert.equal(p.sun, before.sun)
  const repeat = planFor(p, 16, 0, { prep: 'cookie', active: 'bee' })
  assert.ok(startShift(p, repeat))
  assert.equal(p.boosterChoices, 0)
  assert.equal(p.sun, before.sun)
  const loaded = restore(p)
  assert.ok(activateBooster(loaded))
  assert.equal(loaded.sun, 0)
  assert.ok(!activateBooster(loaded))
  assert.ok(!activateBooster(restore(loaded)))
  assert.equal(loaded.sun, 0)
})
test('P6 · an explicit clock extends both countdown and optional finish target separately', () => {
  const p = through(10)
  const race = planFor(p, 5, 0, { prep: 'clock' })
  assert.equal(createRun(race).limit, race.limit! + config.counter.clockSeconds)
  const untimed = planFor(p, 11, 0, { prep: 'clock' })
  const target = untimed.goals[1]!
  assert.equal(target.kind, 'time')
  const run = createRun(untimed)
  assert.equal(run.limit, null)
  run.elapsed = target.value + config.counter.clockSeconds
  assert.ok(outcome(run).b)
  assert.match(goalLines(untimed)[2], new RegExp(String(run.elapsed)))
  run.elapsed += 0.1
  assert.ok(!outcome(run).b)
})
test('P6 · cookie and basket are additive to friendly guests and never change star goals', () => {
  const p = through(55)
  const regular = planFor(p, 56)
  const cookie = planFor(p, 56, 0, { prep: 'cookie', patienceBonus: 5 })
  const basket = planFor(p, 56, 0, { prep: 'basket', bonus: 5 })
  assert.equal(patienceFor(cookie, 100), 130)
  assert.equal(priceFor(basket, { ...regular.guests[0].orders[0], price: 100, bonus: 3 }), 138)
  assert.deepEqual(cookie.goals, regular.goals)
  assert.deepEqual(basket.goals, regular.goals)
  assert.deepEqual(
    basket.guests.flatMap((g) => g.orders.map((o) => o.price)),
    regular.guests.flatMap((g) => g.orders.map((o) => o.price)),
  )
})
for (const active of ['bee', 'dew', 'magic'] as Active[])
  test('P6 · ' + active + ' follows helper ranks and preserves passive charge', () => {
    for (const rank of [1, 2, 3]) {
      const p = through(70)
      p.gear.estate = [rank, rank, rank]
      p.boosters[active] = 1
      const plan = planFor(p, 71, 0, { active })
      const duration = (active === 'dew' ? [0, 5, 10] : [10, 12, 15])[rank - 1]
      assert.equal(activeSeconds(plan), duration)
      assert.ok(startShift(p, plan))
      const r = p.run!
      if (active === 'dew') {
        assert.ok(!activateBooster(p))
        assert.equal(p.boosters.dew, 1)
        const stem = r.guests[0].orders[0].bouquet.stems[0]
        assert.ok(act(r, { type: 'stem', id: stem.id }).ok)
      }
      const charges = [...r.charges]
      assert.ok(activateBooster(p))
      assert.equal(r.effectLeft, duration)
      assert.equal(p.boosters[active], 0)
      assert.deepEqual(r.charges, charges)
      if (active === 'dew') {
        assert.ok(r.buckets.every((b) => b.stock === b.capacity))
        assert.equal(refillRate(r), rank === 1 ? 1 : 1.5)
      }
      const next = restore(p)
      assert.ok(!activateBooster(next))
      assert.equal(next.run!.effectLeft, duration)
      advance(next.run!, duration + 0.01)
      assert.equal(next.run!.effectLeft, 0)
      assert.equal(refillRate(next.run!), 1)
    }
  })
