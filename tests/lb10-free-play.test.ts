import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bloomSlots, Journal } from '../src/journal'
import { placeFlower } from '../src/lb10/beds'
import { actionKey, bouquet, contents, saveBouquet, summerMorning } from '../src/lb10/bouquet'
import { base, campaign, config, economy, tier } from '../src/lb10/catalog'
import { act, advance, validateRun, type Run } from '../src/lb10/counter'
import { buy } from '../src/lb10/equipment'
import { through } from '../src/lb10/fixtures'
import {
  canStartFree,
  eventDay,
  freeEvents,
  freePlan,
  freeShops,
  productive,
  reputationFor,
  settleFree,
} from '../src/lb10/free'
import { plant } from '../src/lb10/garden'
import { buyPavilion, pavilionOpen, pavilionStock, rankRewards, setStock } from '../src/lb10/pavilion'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'
import { finishShift, startShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

function disk() {
  const files = new Map<string, string>()
  const local = {
    getItem: (key: string) => files.get(key) ?? null,
    setItem: (key: string, value: string) => {
      files.set(key, value)
    },
  }
  function reopen(p: Bloom) {
    const j = new Journal(local, true)
    j.load(restoreBloom)
    assert.ok(j.save(p))
    const next = new Journal(local, true)
    const result = next.load(restoreBloom)
    assert.equal(next.status, 'ok')
    assert.ok(result)
    return result
  }
  return { files, reopen }
}
function serveOne(r: Run) {
  const g = r.guests[0]
  const order = g.orders[0],
    b = order.bouquet
  for (const id of contents(b)) {
    const bucket = r.buckets.find((x) => x.id === id)!
    if (!bucket.stock) advance(r, bucket.left)
    assert.ok(act(r, { type: 'stem', id }).ok)
  }
  assert.ok(act(r, { type: 'paper', id: b.paper }).ok)
  advance(r, r.tray.left)
  if (!r.tray.ribbon) {
    assert.ok(act(r, { type: 'ribbon', id: b.ribbon }).ok)
    advance(r, r.tray.left)
  }
  if (r.tray.charm !== b.charm) assert.ok(act(r, { type: 'charm', id: b.charm }).ok)
  assert.ok(act(r, { type: 'give', guest: g.id, order: order.id }).ok)
}

test('H · actual 144-shift journey, cross-chapter finale and five postgame days through both journal slots', () => {
  let p = fresh()
  const { files, reopen } = disk()
  const stock = [base(0), base(3), base(6)]
  const design = bouquet(stock, {
    name: 'Three gardens',
    shape: 'cloud',
    ribbon: 'violet',
    paper: 'mint',
    charm: 'heart',
  })
  for (const l of campaign)
    for (const [part, s] of l.shifts.entries()) {
      assert.equal(pavilionOpen(p), false)
      const plan = planFor(p, l.level, part, { finale: design })
      assert.equal(plan.id, s.id)
      assert.ok(startShift(p, plan))
      serve(p.run!, 0.5)
      assert.ok(finishShift(p)?.success)
      if (l.level % 25 === 0) p = reopen(p)
    }
  assert.ok(bloomSlots.every((k) => files.has(k)))
  assert.equal(p.cleared, 75)
  assert.equal(p.attempts, 144)
  assert.equal(p.coins, 37800)
  assert.ok(pavilionOpen(p))
  assert.equal(p.display.entries.length, 1)
  assert.equal(actionKey(p.display.entries[0].bouquet), actionKey(design))
  assert.deepEqual(pavilionStock(p), stock)
  assert.deepEqual(freeShops(p), ['forest', 'lake', 'east', 'own'])
  const marks = structuredClone(p.marks)
  for (const id of stock) assert.ok(placeFlower(p, 0, id))
  assert.equal(p.garden.record, 3)
  const initial = p.sun
  let signatureSales = 0,
    signatureCoins = 0
  for (const d of [0, 1, 2, 0, 1] as const) {
    const n = p.friends.freeDays + 1
    assert.equal(eventDay(p), n === 1 || n === 5)
    const plan = freePlan(p, 'own', d, eventDay(p) ? 'flora' : undefined)
    assert.equal(plan.day?.index, n)
    assert.ok(startShift(p, plan))
    serveOne(p.run!)
    p = reopen(p)
    assert.equal(p.run!.score.served, 1)
    serve(p.run!, 0.35)
    p = reopen(p)
    const run = p.run!
    const sales = run.receipts.filter((r) => r.signature)
    signatureSales += sales.length
    signatureCoins += sales.reduce((total, x) => total + x.paid, 0)
    const before = p.coins
    assert.equal(run.status, 'won')
    assert.ok(productive(run))
    const result = finishShift(p)
    assert.ok(result?.success)
    assert.equal(p.coins - before, run.score.revenue)
    assert.equal(result.signatures, sales.length)
    assert.equal(result.sun, n === 3 ? 2 : 0)
    assert.equal(result.reputation, reputationFor(run))
    assert.equal(p.garden.energy, n * 0.75)
    assert.equal(p.sun, initial + (n >= 3 ? 2 : 0))
    assert.equal(p.friends.freeDays, n)
    assert.equal(p.wins, 144 + n)
    assert.equal(p.display.entries[0].sales, signatureSales)
    assert.equal(p.display.entries[0].revenue, signatureCoins)
    p = reopen(p)
    const saved = structuredClone(p)
    assert.equal(finishShift(p), undefined)
    assert.equal(settleFree(p, run), null)
    assert.deepEqual(p, saved)
  }
  assert.ok(signatureSales >= 3)
  assert.equal(p.friends.repeat?.day, 5)
  assert.deepEqual(p.marks, marks)
})

test('H · 48 playable shop, mode and event combinations, weathering lapses without failure', () => {
  const journey = through(75)
  for (const shop of freeShops(journey))
    for (const d of [0, 1, 2] as const)
      for (const event of freeEvents) {
        const p = structuredClone(journey)
        const plan = freePlan(p, shop, d, event)
        const before = p.coins
        assert.ok(startShift(p, plan))
        const r = p.run!
        serve(r, 0.5)
        validateRun(r)
        assert.ok(productive(r), plan.id)
        assert.equal(r.status, 'won')
        const summary = finishShift(p)
        assert.ok(summary?.success)
        assert.equal(summary.coins, r.score.revenue)
        assert.equal(p.coins, before + r.score.revenue)
        assert.equal(p.friends.freeDays, 1)
        const expected =
          shop === 'own'
            ? [10, 15, 20][d] +
              5 * Number(!r.score.errors) +
              5 * Number(r.score.served >= plan.goals[0].value)
            : 0
        assert.equal(p.reputation, expected)
        restoreBloom(JSON.parse(JSON.stringify(p)))
      }
})

test('H · idle attempts and one sale below minimum cannot farm days, reputation, growth or energy', () => {
  for (const d of [0, 1, 2] as const)
    for (const count of [0, 1, config.free.minimum[d] - 1, config.free.minimum[d]]) {
      const p = through(75)
      assert.equal(plant(p, 'daisy.pink'), 'planted')
      const growth = p.garden.pots[0].duration
      assert.ok(placeFlower(p, 0, base(0)))
      const { sun, wins, coins } = p
      const plan = freePlan(p, 'own', d, 'rainbow')
      assert.ok(startShift(p, plan))
      const r = p.run!
      for (let i = 0; i < count; i++) serveOne(r)
      advance(r, 1000)
      validateRun(r)
      assert.equal(r.status, 'won')
      assert.equal(r.score.served, count)
      const success = count >= plan.required
      assert.equal(productive(r), success)
      const result = finishShift(p)
      assert.equal(result?.success, success)
      assert.equal(p.sun, sun)
      assert.equal(p.wins, wins + Number(success))
      assert.equal(p.friends.freeDays, Number(success))
      assert.equal(p.reputation, success ? [10, 15, 20][d] + 5 : 0)
      assert.equal(p.garden.energy, success ? 0.25 : 0)
      assert.equal(p.garden.pots[0].left, growth - Number(success))
      assert.equal(p.coins, coins + r.score.revenue)
      assert.equal(p.coins > coins, count > 0)
      restoreBloom(JSON.parse(JSON.stringify(p)))
    }
})

test('H · three productive old-shop days before 75 still earn the sun pair and grow the plant, never earn reputation or energy', () => {
  const p = through(25)
  const sun = p.sun
  assert.ok(placeFlower(p, 0, base(0)))
  assert.equal(plant(p, 'daisy.pink'), 'planted')
  for (let i = 1; i <= 3; i++) {
    assert.ok(startShift(p, freePlan(p, 'forest', 0)))
    serve(p.run!, 0.5)
    assert.ok(finishShift(p)?.success)
    assert.equal(p.garden.pots[0].left, Math.max(0, 2 - i))
    assert.equal(p.garden.energy, 0)
    assert.equal(p.reputation, 0)
    assert.equal(p.sun, sun + (i === 3 ? 2 : 0))
    assert.equal(p.friends.freeDays, i)
    assert.throws(() => freePlan(p, 'forest', 0, 'pairs'))
  }
})

test('H · signature snapshot, real revenue, mixed bonuses and all nine permanent reputation rewards through 1600', (t) => {
  let p = through(75)
  p.display.draft = { value: summerMorning(), from: 'display', selected: 0 }
  assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
  p.coins = 2500
  assert.ok(buyPavilion(p, 'display') && buyPavilion(p, 'display'))
  p.boosters.basket = 1
  const plan = freePlan(p, 'own', 2, 'flora', { prep: 'basket' })
  assert.ok(startShift(p, plan))
  const first = p.run!
  const signature = first.plan.guests.flatMap((g) => g.orders).find((o) => o.signature)!
  assert.ok(signature)
  const saved = structuredClone(signature)
  p.display.entries[0].bouquet.name = 'After the shift'
  assert.deepEqual(signature, saved)
  serve(first, 0.2)
  const receipts = first.receipts.filter((s) => s.signature)
  assert.ok(receipts.length >= 3)
  for (const s of receipts) {
    assert.equal(s.price, 28)
    assert.equal(s.paid, Math.round((28 * (100 + 5 + 20 + 15 + 30)) / 100))
  }
  const payout = finishShift(p)!
  assert.equal(payout.signatures, receipts.length)
  assert.equal(
    p.display.entries[0].revenue,
    receipts.reduce((v, r) => v + r.paid, 0),
  )
  assert.equal(payout.reputation, 20 + 5 + 5 + 5 * Number(first.score.served >= plan.goals[0].value))
  const milestones = new Set<number>([1])
  while (p.reputation < 1600) {
    assert.ok(startShift(p, freePlan(p, 'own', 1)))
    serve(p.run!, 0.25, tier(p.reputation))
    assert.ok(finishShift(p)?.success)
    p = restoreBloom(JSON.parse(JSON.stringify(p)))
    milestones.add(tier(p.reputation))
    assert.ok(p.friends.freeDays <= 110)
  }
  assert.equal(tier(1599), 9)
  assert.equal(tier(1600), 10)
  assert.equal(milestones.size, economy.reputation.length)
  t.diagnostic(
    p.friends.freeDays + ' active days · ' + p.reputation + ' reputation · ' + tier(p.reputation) + ' ranks',
  )
  assert.deepEqual(rankRewards(p), [
    'sign',
    'boxes',
    'lanterns',
    'signature',
    'gold',
    'arch',
    'canopy',
    'counter',
    'emblem',
  ])
})

test('H · earlier previews cannot start after an assortment, equipment or day change', () => {
  const p = through(75)
  const plan = freePlan(p, 'own', 0)
  assert.ok(canStartFree(p, plan))
  assert.equal(canStartFree(through(74), plan), false)
  assert.ok(setStock(p, [base(3), base(4), base(5)]))
  assert.equal(canStartFree(p, plan), false)
  assert.equal(startShift(p, plan), false)
  const second = freePlan(p, 'own', 0)
  assert.ok(buy(p, 'bucket', 3))
  assert.equal(canStartFree(p, second), false)
  assert.equal(startShift(p, second), false)
  const last = freePlan(p, 'own', 0)
  assert.ok(startShift(p, last))
  serve(p.run!, 0.4)
  assert.ok(finishShift(p)?.success)
  assert.equal(canStartFree(p, last), false)
  assert.equal(startShift(p, last), false)
})
