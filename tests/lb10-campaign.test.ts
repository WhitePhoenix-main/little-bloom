import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chapterStars, levelBase, sunFor, totalStars } from '../src/lb10/campaign'
import { campaign, economy, sum } from '../src/lb10/catalog'
import {
  buy,
  equipUnlocked,
  gearFor,
  newEquipment,
  offer,
  offers,
  validateEquipment,
} from '../src/lb10/equipment'
import { through } from '../src/lb10/fixtures'
import { planFor } from '../src/lb10/plan'
import { fresh } from '../src/lb10/profile'
import { playCampaign, purchase } from './lb10-pace'

test('E · 75 levels on a clean profile with no purchases, free extras, breeding, ad rewards or retries', () => {
  const { p, shifts, summary } = playCampaign(0.75, 'none')
  assert.equal(p.cleared, 75)
  assert.equal(p.attempts, 144)
  assert.equal(p.wins, 144)
  assert.equal(Object.keys(p.marks).length, 144)
  assert.equal(totalStars(p), 225)
  assert.equal(p.coins, 37800)
  assert.equal(p.sun, 130)
  assert.equal(p.garden.known.length, 9)
  assert.equal(p.garden.pots.length, 0)
  assert.equal(p.reputation, 0)
  assert.equal(summary.spent, 0)
  assert.equal(summary.served, 1788)
  assert.ok(summary.stockMinutes > 0 && summary.stockMinutes < 6)
  assert.ok(Math.abs(summary.counterMinutes - 241) < 3)
  assert.ok(summary.withMenus >= 240 && summary.withMenus <= 300)
  assert.equal(Math.max(...shifts.map((s) => s.peak)), 6)
  assert.ok(shifts.every((s) => s.peak <= 6 && s.lost === 0 && s.planned === s.served && !s.missed))
  assert.ok(shifts.every((s) => s.credit >= 0 && s.extra === 0 && s.bonus >= 0 && s.firstShift))
  assert.ok(shifts.every((s) => s.rewards.reduce((a, r) => a + r.amount, 0) === s.coins + s.sun))
  assert.equal(shifts.filter((s) => s.firstLevel).length, 75)
  for (const [i, target] of [66, 80, 95].entries()) {
    const rows = shifts.filter((r) => r.chapter === i + 1)
    assert.ok(Math.abs(sum(rows.map((r) => r.time)) / 60 - target) < 2)
    assert.equal(chapterStars(p, i), 75)
    assert.equal(sum(rows.map((r) => r.base + r.bonus)), [7000, 10500, 14000][i])
    assert.equal(sum(rows.map((r) => r.chest)), [1400, 2100, 2800][i])
    assert.equal(rows.filter((r) => r.chest).length, 10)
    assert.equal(sum(rows.map((r) => r.sun)), [25, 45, 60][i])
    const levels = campaign.filter((l) => l.chapter === i + 1)
    assert.equal(sum(levels.map((l) => sunFor(l.level).garden)), economy.gardenSun[i])
    assert.equal(sum(levels.map((l) => sunFor(l.level).final)), economy.bossSun[i])
    for (const l of levels)
      assert.equal(levelBase(p, l.level), sum(l.shifts.map((s) => s.firstWinTargetCoins)))
  }
})

test('E · 5,940 coins of upgrades before level 24, 99 paid transitions and zero debt after the final purchase', () => {
  const { p, summary, weddingGear, shifts } = playCampaign(0.75, 'wedding')
  assert.equal(summary.atWedding, 5940)
  assert.deepEqual(weddingGear.bucket.slice(0, 3), [5, 5, 5])
  assert.deepEqual(weddingGear.bed.slice(0, 3), [4, 4, 4])
  assert.deepEqual([weddingGear.paper[0], weddingGear.bow[0], weddingGear.estate[0]], [4, 4, 3])
  assert.equal(shifts.find((s) => s.id === 'L23-S3')!.credit, 944)
  assert.equal(summary.stars, 225)
  assert.equal(summary.paid, 99)
  assert.equal(summary.spent, 37800)
  assert.equal(summary.coins, 0)
  assert.equal(summary.losses, 0)
  assert.ok(summary.withMenus >= 240 && summary.withMenus <= 300)
  for (const [i, cost] of [8400, 12600, 16800].entries()) {
    const rows = shifts.filter((s) => s.chapter === i + 1)
    assert.equal(sum(rows.map((s) => s.spent)), cost)
    assert.equal(sum(rows.map((s) => s.paid)), [35, 32, 32][i])
    assert.ok(offers(p, i).every((o) => o.rank === o.max && !o.available && o.cost === 0))
    assert.ok(rows.every((r) => r.credit >= 0))
    assert.equal(rows.at(-1)!.credit, 0)
  }
  assert.deepEqual(p.gear.bucket, Array(9).fill(6))
  assert.deepEqual(p.gear.bed, Array(9).fill(5))
  assert.deepEqual(p.gear.estate, [3, 3, 3])
})

test('E · independent speeds and deterministic seeds finish all shifts without blocking on missed goals', () => {
  const brisk = playCampaign(0.5, 'all').summary
  const careful = playCampaign(0.9, 'none').summary
  const managed = playCampaign(0.9, 'wedding').summary
  assert.ok(brisk.counterMinutes < managed.counterMinutes && managed.counterMinutes < careful.counterMinutes)
  assert.ok(careful.stars < 225 && careful.stars >= 200)
  assert.ok(managed.withMenus >= 240 && managed.withMenus <= 300)
  assert.equal(managed.spent, 37800)
  for (const r of [brisk, careful, managed]) {
    assert.equal(r.shifts, 144)
    assert.equal(r.levels, 75)
    assert.equal(r.losses, 0)
  }
  for (const seed of [0, 77, 1234567]) {
    const { summary } = playCampaign(0.75, 'none', seed)
    assert.equal(summary.served, 1788)
    assert.equal(summary.stars, 225)
    assert.equal(summary.coins, 37800)
    assert.ok(summary.withMenus >= 240 && summary.withMenus <= 300)
  }
})

test('E · equipment is sequential, gated by story and species, never charged on rejection', () => {
  const p = fresh()
  p.coins = 30
  assert.deepEqual(p.gear.bucket, [1, 1, 1, 2, 2, 2, 2, 2, 2])
  assert.ok(!buy(p, 'bucket', 0))
  assert.equal(p.coins, 30)
  p.cleared = 1
  assert.ok(offer(p, 'bucket', 0).available)
  assert.ok(!buy(p, 'bucket', 1))
  assert.ok(buy(p, 'bucket', 0))
  assert.equal(p.gear.bucket[0], 2)
  assert.equal(p.coins, 0)
  assert.ok(!buy(p, 'bucket', 0))
  p.cleared = 3
  p.coins = 79
  assert.ok(!buy(p, 'bucket', 0))
  assert.equal(p.coins, 79)
  p.coins++
  assert.ok(buy(p, 'bucket', 0))
  assert.equal(p.gear.bucket[0], 3)
  assert.equal(p.coins, 0)
  validateEquipment(p)
  for (const bad of [0, 1.5, 4, 7, Infinity]) {
    const copy = structuredClone(p)
    copy.gear.bucket[0] = bad
    assert.throws(() => validateEquipment(copy))
  }
  const broken = structuredClone(p)
  broken.gear.bed.pop()
  assert.throws(() => validateEquipment(broken))
  assert.throws(() => offer(p, 'bow', 3))
  assert.throws(() => offers(p, -1))
})

test('E/H · every estate rank is permanent, and the owner shop reads original equipment and best stations', () => {
  const p = through(75)
  p.gear = newEquipment()
  p.coins = 37800
  assert.throws(() => validateEquipment(p))
  equipUnlocked(p)
  assert.deepEqual(p.gear.estate, [1, 1, 1])
  validateEquipment(p)
  assert.equal(purchase(p, 0, 'all').spent, 8400)
  equipUnlocked(p)
  assert.deepEqual(p.gear.estate, [3, 1, 1])
  const ids = [p.garden.active[0], p.garden.active[4], p.garden.active[7]]
  const own = gearFor(p, 'own', ids)
  assert.deepEqual(
    own.buckets.map((b) => b.capacity),
    [6, 2, 2],
  )
  assert.deepEqual(
    own.buckets.map((b) => b.seconds),
    [2, 5, 6],
  )
  assert.equal(own.bowSeconds, 0.4)
  assert.equal(own.paperSeconds, 0.6)
  assert.ok(buy(p, 'bucket', 4))
  assert.equal(gearFor(p, 'own', ids).buckets[1].capacity, 3)
  assert.equal(planFor(p, 31).buckets[1].capacity, 3)
  assert.deepEqual(planFor(p, 1).helpers, [3, 1, 1])
  assert.deepEqual(planFor(p, 51).helpers, [3, 1, 1])
  assert.equal(planFor(p, 51).paperSeconds, 1.5)
})
