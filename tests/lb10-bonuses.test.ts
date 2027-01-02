import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campaign, sum } from '../src/lb10/catalog'
import { totalStars } from '../src/lb10/campaign'
import { quoteBoosters } from '../src/lb10/boosters'
import { act, advance, refillRate, type Plan, type Run } from '../src/lb10/counter'
import { activeSeconds, intervals } from '../src/lb10/counter-helpers'
import { orderId } from '../src/lb10/counter-orders'
import { buy } from '../src/lb10/equipment'
import { through } from '../src/lb10/fixtures'
import { freePlan, freeShops } from '../src/lb10/free'
import { friendBonuses, heartTotal, syncFriends } from '../src/lb10/friends'
import { harvest, plant } from '../src/lb10/garden'
import { acceptLetter, claimVisit, deliverLetter, visitFor } from '../src/lb10/requests'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'
import { activateBooster, finishShift, startShift } from '../src/lb10/session'
import { openBloom } from '../src/lb10/storage'
import { shopTill } from '../src/lb10/shopSales'
import earned from './fixtures/lb10/earned-v17.json'
import { purchase, serve } from './lb10-pace'

// The two game saves were earned through the browser. Always read the current
// slot through the production journal, leaving the fixture itself untouched.
function earnedStore() {
  const local = new Map(earned.storage.origins[0].localStorage.map(({ name, value }) => [name, value]))
  return {
    getItem: (key: string) => local.get(key) ?? null,
    setItem: (key: string, value: string) => {
      local.set(key, value)
    },
  }
}
function reload(p: Bloom) {
  return restoreBloom(JSON.parse(JSON.stringify(p)))
}
function begin(p: Bloom, plan: Plan) {
  assert.ok(startShift(p, plan), plan.id)
  assert.ok(p.run)
  return p.run
}
function finish(p: Bloom) {
  const receipt = finishShift(p)
  assert.ok(receipt)
  assert.equal(finishShift(p), undefined)
  return receipt
}
const items = (p: Bloom) => sum(Object.values(p.boosters)) + p.boosterChoices
const wallet = (p: Bloom) => ({
  sun: p.sun,
  items: items(p),
  cookies: p.boosters.cookie,
  choices: p.boosterChoices,
  coins: p.coins,
})

test('First unlocks, threshold gifts and equipment coexist on a paid-to-zero route from a fresh save', () => {
  let p: Bloom = fresh(),
    spent = 0,
    paid = 0,
    drops = 0
  const queue = ['daisy.yellow', 'tulip.pink', 'daisy.red', 'tulip.white', 'daisy.pink', 'lavender.pink']
  assert.equal(p.coins, 0)
  assert.equal(p.sun, 0)
  assert.ok(!buy(p, 'bucket', 0))
  for (const level of campaign)
    for (const [part, s] of level.shifts.entries()) {
      if (queue.length && plant(p, queue[0]) === 'planted') queue.shift()
      // The clock is already offered on level 5, but its first free copies
      // are not available until the second shift ends.
      if (s.id === 'L05-S1') {
        const bad = planFor(p, 5, 0, { prep: 'clock' })
        const original = JSON.stringify(p)
        assert.equal(quoteBoosters(p, bad).clock, 'short')
        assert.equal(startShift(p, bad), false)
        assert.equal(JSON.stringify(p), original)
      }
      const plan = planFor(p, level.level, part, friendBonuses(p))
      const before = wallet(p)
      const run = begin(p, plan)
      serve(run, 0.75)
      const awards = finish(p)
      assert.equal(p.coins - before.coins, awards.coins, s.id)
      assert.equal(p.sun - before.sun, awards.sun, s.id)
      assert.equal(awards.extra, 0)
      assert.equal(sum(awards.rewards.map((r) => r.amount)), awards.coins + awards.sun, s.id)
      assert.equal(
        awards.albumChoices ?? 0,
        p.boosterChoices - before.choices - (awards.booster?.key === 'choice' ? awards.booster.count : 0),
        s.id,
      )
      drops += awards.booster?.count ?? 0
      if (s.id === 'L25-S3') {
        // The new base species is the tenth album entry. Both sources pay.
        assert.deepEqual(awards.discovered, ['lily.white'])
        assert.equal(p.garden.known.length, 10)
        assert.equal(awards.sun, 18)
        assert.deepEqual(
          awards.rewards.filter((r) => r.kind === 'album'),
          [{ kind: 'album', amount: 3 }],
        )
        const invalid = structuredClone(p)
        invalid.payout!.rewards.find((r) => r.kind === 'album')!.amount = 2
        assert.throws(() => restoreBloom(invalid))
      }
      if (s.id === 'L50-S3') {
        assert.equal(heartTotal(p), 6)
        assert.deepEqual(awards.milestones, [6])
        const invalid = structuredClone(p)
        invalid.payout!.milestones = [6, 6]
        assert.throws(() => restoreBloom(invalid))
        assert.equal(p.boosters.cookie - before.cookies, 1)
        assert.equal(items(p) - before.items, 1)
      }
      if (s.id === 'L55-S3') {
        assert.deepEqual(awards.discovered, ['camellia.red'])
        assert.equal(p.garden.known.length, 15)
        assert.equal(p.boosterChoices - before.choices, 1)
        assert.equal(items(p) - before.items, 3)
        assert.equal(awards.albumChoices, 1)
        assert.deepEqual(awards.booster, { at: 55, key: 'magic', count: 2 })
        const invalid = structuredClone(p)
        invalid.payout!.albumChoices = 2
        assert.throws(() => restoreBloom(invalid))
      }
      for (const pot of p.garden.pots) if (!pot.left) assert.equal(harvest(p, pot.serial), pot.id)
      const upgrades = purchase(p, level.chapter - 1, 'all')
      spent += upgrades.spent
      paid += upgrades.paid
      p = reload(p)
      assert.deepEqual(syncFriends(p), [])
      assert.equal(finishShift(p), undefined)
    }
  assert.deepEqual(queue, [])
  assert.deepEqual([totalStars(p), p.coins, spent, paid], [225, 0, 37800, 99])
  assert.equal(drops, 23)
  assert.equal(items(p), 23 + 2 + 1)
  assert.deepEqual(p.gear.estate, [3, 3, 3])
})

test('A fifth variety awarded by the story keeps its original album number after harvesting from the result', () => {
  const p = through(25)
  assert.equal(p.garden.known.length, 4)
  assert.equal(plant(p, 'daisy.yellow'), 'planted')
  const run = begin(p, planFor(p, 26, 0))
  serve(run, 0.75)
  const receipt = finish(p)
  assert.deepEqual(receipt.discovered, ['iris.violet'])
  assert.deepEqual(receipt.ripe, ['daisy.yellow'])
  assert.equal(receipt.albumChoices, 1)
  assert.equal(harvest(p, p.garden.pots[0].serial), 'daisy.yellow')
  const q = reload(p)
  assert.equal(q.garden.known.length, 6)
  assert.equal(q.payout?.albumChoices, 1)
  serve(begin(q, planFor(q, 26, 0)), 0.75)
  assert.equal(finish(q).albumChoices, undefined)
  assert.equal(reload(q).boosterChoices, 1)
})

test('All six friends and three estate ranks affect real queues in every shop, without altering a repeat payout', () => {
  const { profile: p } = openBloom(earnedStore())
  assert.equal(heartTotal(p), 18)
  assert.equal(items(p), 23 + 14 + 3)
  assert.deepEqual(syncFriends(p), [])
  const perks = friendBonuses(p)
  assert.deepEqual(perks, { patienceBonus: 5, bonus: 3, energyBonus: 5, refillBonus: 5, speedBonus: 5 })
  const shops = freeShops(p)
  assert.deepEqual(shops, ['forest', 'lake', 'east', 'own'])
  for (const i of [0, 1, 2]) {
    if (i) for (const index of [0, 1, 2]) assert.ok(buy(p, 'estate', index))
    for (const shop of shops) {
      const plan = freePlan(p, shop, 1, 'pairs', { prep: 'cookie' })
      assert.deepEqual(plan.helpers, [i + 1, i + 1, i + 1])
      assert.deepEqual(
        intervals(plan),
        [
          [6, 8, 8],
          [4, 6, 6],
          [3, 4, 4],
        ][i],
      )
      for (const active of ['bee', 'dew', 'magic'] as const) {
        const duration = activeSeconds({ ...plan, active })
        assert.equal(duration, (active === 'dew' ? [0, 5, 10] : [10, 12, 15])[i])
      }
      const copy = reload(p)
      const run = begin(copy, plan)
      assert.equal(run.guests[0].patience, (plan.guests[0].patience * 130) / 100)
      assert.equal(refillRate(run), 1.05)
      const b = run.guests[0].orders[0].bouquet
      for (const id of b.bySlot) {
        const bucket = run.buckets.find((item) => item.id === id)!
        if (!bucket.stock) advance(run, bucket.left / refillRate(run))
        assert.ok(act(run, { type: 'stem', id }).ok)
      }
      assert.ok(act(run, { type: 'paper', id: b.paper }).ok)
      assert.ok(Math.abs(run.tray.duration * 1.05 - plan.paperSeconds) < 1e-8)
      advance(run, run.tray.left)
      assert.ok(act(run, { type: 'ribbon', id: b.ribbon }).ok)
      assert.ok(Math.abs(run.tray.duration * 1.05 - plan.bowSeconds) < 1e-8)
      assert.equal(reload(copy).run?.plan.bonus, 8)
    }
  }
  const plan = planFor(p, 30, 1, perks)
  const run = begin(p, plan)
  const till = serveAtTill(p, run)
  const repeat = finish(p)
  assert.equal(till, repeat.coins)
  assert.equal(repeat.coins, Math.round(run.score.sales / 2))
  assert.equal(repeat.extra, 0)
  assert.equal(repeat.sun, 0)
  assert.equal(repeat.gardenEnergy, undefined)
  assert.equal(items(reload(p)), 40)
})

test('Actual orders stack friendship, basket, event, harmony and signature once, then round each sale', () => {
  const { profile } = openBloom(earnedStore())
  let signatures = 0
  for (const shop of freeShops(profile))
    for (const difficulty of [0, 1, 2] as const) {
      const p = reload(profile)
      const plan = freePlan(p, shop, difficulty, 'flora', { prep: 'basket' })
      const festival = shop === 'own' && difficulty === 2 ? 15 : 0
      const before = p.coins
      const run = begin(p, plan)
      serve(run, 0.4)
      for (const sale of run.receipts) {
        const order = run.plan.guests[sale.guest - 1].orders.find(
          (_o, index) => orderId(sale.guest, index) === sale.order,
        )
        assert.ok(order)
        const pct = 3 + 5 + festival + 30 + (order.signature ? 20 : 0) + (order.bonus ?? 0)
        assert.equal(sale.paid, Math.round((order.price * (100 + pct)) / 100))
        if (order.signature) signatures++
      }
      const sales = shopTill(run, p)
      assert.equal(sales.replay, false)
      const receipt = finish(p)
      assert.ok(receipt.success)
      assert.equal(sales.total(), receipt.coins)
      assert.equal(receipt.coins, sum(run.receipts.map((o) => o.paid)))
      assert.equal(p.coins - before, receipt.coins)
      assert.equal(receipt.gardenEnergy, (p.garden.record * 105) / 400)
      assert.equal(reload(p).boosters.basket, profile.boosters.basket - 1)
    }
  assert.ok(signatures > 0)
})

test('A stale tab or failed retry cannot refund a consumed preparation or active item', () => {
  const store = earnedStore()
  const a = openBloom(store),
    b = openBloom(store)
  const p = a.profile
  const before = structuredClone(p.boosters)
  const plan = planFor(p, 30, 1, { ...friendBonuses(p), prep: 'clock', active: 'dew' })
  const run = begin(p, plan)
  assert.equal(p.boosters.clock, before.clock - 1)
  assert.equal(activateBooster(p), false)
  assert.equal(p.boosters.dew, before.dew)
  assert.ok(act(run, { type: 'stem', id: run.guests[0].orders[0].bouquet.bySlot[0] }).ok)
  assert.ok(activateBooster(p))
  assert.equal(activateBooster(p), false)
  assert.equal(p.boosters.dew, before.dew - 1)
  assert.ok(a.journal.save(p))
  assert.equal(b.journal.save(b.profile), false)
  assert.equal(b.journal.status, 'conflict')
  const resumed = openBloom(store).profile
  assert.ok(resumed.run?.activeUsed)
  assert.equal(activateBooster(resumed), false)
  advance(resumed.run, resumed.run.limit!)
  assert.equal(resumed.run.status, 'failed')
  assert.equal(finishShift(resumed), undefined)
  assert.equal(resumed.coins, b.profile.coins)
  assert.equal(resumed.sun, b.profile.sun)
  const restart = reload(resumed)
  delete restart.run
  begin(restart, plan)
  assert.equal(restart.boosters.clock, before.clock - 2)
  assert.equal(restart.boosters.dew, before.dew - 1)
})

function serveAtTill(p: Bloom, run: Run) {
  const till = shopTill(run, p)
  let total = till.total()
  while (run.status === 'playing') {
    const next = run.guests.find((g) => !g.special)!.orders[0]
    const quote = till.quote(next)
    deliverOrdinary(run)
    total += quote
    assert.equal(till.total(), total)
    if (till.replay) assert.equal(total, Math.round(run.score.sales / 2))
  }
  assert.equal(run.status, 'won')
  return total
}

function continuedSale(saved: Bloom) {
  const p = reload(saved),
    r = p.run!
  const planned = sum(r.plan.guests.flatMap((g) => g.orders.map((o) => o.price)))
  while (r.status === 'playing') advance(r, Math.min(...r.guests.map((g) => g.left)))
  assert.equal(r.failure, 'served')
  assert.ok(act(r, { type: 'continue' }).ok)
  assert.equal(r.additional.length, 3)
  const till = serveAtTill(p, r)
  assert.ok(r.score.sales > planned)
  assert.ok(r.score.revenue > r.score.sales)
  assert.equal(till, planned + (r.score.revenue - r.score.sales))
  const receipt = finish(p)
  assert.equal(till, receipt.base + receipt.extra)
  assert.equal(receipt.coins, till + receipt.bonus + receipt.chest)
  assert.equal(reload(p).payout?.coins, receipt.coins)
}

function deliverOrdinary(run: Run) {
  const guest = run.guests.find((g) => !g.special)!
  const card = guest.orders[0],
    b = card.bouquet
  for (const id of b.bySlot) {
    const bucket = run.buckets.find((item) => item.id === id)!
    if (!bucket.stock) advance(run, bucket.left / refillRate(run))
    assert.ok(act(run, { type: 'stem', id }).ok)
  }
  assert.ok(act(run, { type: 'paper', id: b.paper }).ok)
  advance(run, run.tray.left)
  if (!run.tray.ribbon) {
    assert.ok(act(run, { type: 'ribbon', id: b.ribbon }).ok)
    advance(run, run.tray.left)
  }
  if (b.charm && !run.tray.charm) assert.ok(act(run, { type: 'charm', id: b.charm }).ok)
  assert.ok(act(run, { type: 'give', guest: guest.id, order: card.id }).ok)
}

test('A personal handoff survives restart before and after payment, including a mid-shift friendship gift', () => {
  let p: Bloom = fresh()
  const queue = ['daisy.yellow', 'daisy.orange', 'tulip.pink', 'lavender.lilac', 'daisy.lilac']
  const paid: number[] = []
  for (const row of campaign.slice(0, 30))
    for (const [part, s] of row.shifts.entries()) {
      if (queue.length && plant(p, queue[0]) === 'planted') queue.shift()
      const special = visitFor(p, row.level, part)
      const run = begin(p, planFor(p, row.level, part, { ...friendBonuses(p), specialVisit: special }))
      const visiting = ['L08-S1', 'L22-S1', 'L28-S1'].includes(s.id)
      if (visiting) {
        assert.ok(special?.available)
        advance(run, special.at)
        while (run.special === 'pending' && run.status === 'playing') deliverOrdinary(run)
        assert.equal(run.special, 'waiting')
        assert.ok(act(run, { type: 'reserve' }).ok)
        assert.ok(act(run, { type: 'paper', id: special.bouquet.paper }).ok)
        const elapsed = run.elapsed,
          stock = structuredClone(run.buckets)
        p = reload(p)
        const live = p.run!
        advance(live, live.tray.left)
        assert.ok(act(live, { type: 'ribbon', id: special.bouquet.ribbon }).ok)
        advance(live, live.tray.left)
        assert.ok(act(live, { type: 'give', guest: 0 }).special)
        assert.equal(live.elapsed, elapsed)
        assert.deepEqual(live.buckets, stock)
        const sun: number = p.sun,
          cookies: number = p.boosters.cookie
        const gift = claimVisit(p, live)
        assert.ok(gift)
        paid.push(row.level)
        const gained = row.level === 22 ? [6] : row.level === 28 ? [9] : []
        assert.deepEqual(gift.milestones, gained)
        assert.equal(p.sun, sun + 1)
        assert.equal(p.boosters.cookie, cookies + Number(gained.includes(6)))
        p = reload(p)
        assert.deepEqual(p.run?.visitMilestones, gained)
        assert.equal(claimVisit(p, p.run!), undefined)
        assert.equal(p.sun, sun + 1)
        assert.equal(p.boosters.cookie, cookies + Number(gained.includes(6)))
        const invalid = structuredClone(p)
        invalid.run!.visitMilestones = [18]
        assert.throws(() => restoreBloom(invalid))
      }
      // When the third heart arrives during a sale, the active plan stays
      // frozen. The next part picks up Marta's rate, rounded per bouquet.
      const active: Run = p.run!
      if (s.id === 'L28-S1') {
        assert.equal(friendBonuses(p).bonus, 3)
        assert.deepEqual(active.visitMilestones, [9])
      }
      const rate = p.friends.visits.includes(28) && s.id !== 'L28-S1' ? 3 : 0
      assert.equal(active.plan.bonus, rate, s.id)
      if (s.id === 'L30-S2') continuedSale(p)
      serve(active, 0.5)
      const receipt = finish(p)
      const extra = sum(active.receipts.map((o) => Math.round((o.price * (100 + rate)) / 100) - o.price))
      assert.equal(receipt.extra, extra, s.id)
      if (s.id === 'L08-S1') {
        assert.deepEqual(receipt.visitMilestones, [])
        assert.deepEqual(receipt.milestones, [3])
      }
      if (s.id === 'L22-S1') {
        assert.deepEqual(receipt.visitMilestones, [6])
        assert.equal(receipt.milestones, undefined)
        const duplicate = structuredClone(p)
        duplicate.payout!.milestones = [6]
        assert.throws(() => restoreBloom(duplicate))
      }
      p = reload(p)
      assert.deepEqual(p.payout?.visitMilestones, receipt.visitMilestones)
      assert.deepEqual(p.friends.visits, paid)
      for (const pot of p.garden.pots) if (!pot.left) assert.equal(harvest(p, pot.serial), pot.id)
      if (receipt.firstLevel && p.cleared === 27) {
        assert.ok(acceptLetter(p, 'letter-27'))
        assert.ok(deliverLetter(p, 'letter-27'))
      }
    }
  assert.deepEqual(paid, [8, 22, 28])
  assert.deepEqual(p.friends.rewards, [3, 6, 9])
  for (const level of paid) assert.equal(visitFor(p, level, 0), undefined)
})
