import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actionKey, bouquet, ownBase, saveBouquet, summerMorning, type Bouquet } from '../src/lb10/bouquet'
import { base, config, economy, kind, species, studio, supplies, tier } from '../src/lb10/catalog'
import { createRun, validateRun } from '../src/lb10/counter'
import { buy, gearFor, home, shops } from '../src/lb10/equipment'
import { through } from '../src/lb10/fixtures'
import { eventDay, freeEvents, freePlan, freeShops, freeStock, matchingRecipes } from '../src/lb10/free'
import { addVariety, setWorking } from '../src/lb10/garden'
import {
  buyPavilion,
  pavilionLook,
  pavilionOffer,
  pavilionOpen,
  pavilionStock,
  pavilionUpgrades,
  rankRewards,
  removeSet,
  renamePavilion,
  saveSet,
  setStock,
  stockProposal,
  stylePavilion,
  useSet,
} from '../src/lb10/pavilion'
import { basePrice } from '../src/lb10/plan'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import { finishShift, startShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

const restore = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))
const positions = (...indices: number[]) => indices.map(base)
const modes = [0, 1, 2] as const
function signature(p: Bloom, b: Bouquet) {
  p.display.draft = { value: b, selected: 0, from: 'display' }
  assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
}

test('H · prior shops open only at 25, 50 and 75, with the original stock and price schedule', () => {
  for (const [level, count] of [
    [0, 0],
    [24, 0],
    [25, 1],
    [49, 1],
    [50, 2],
    [74, 2],
    [75, 4],
  ]) {
    const p = through(level)
    assert.equal(freeShops(p).length, count)
    for (const [i, shop] of shops.entries()) {
      if (i >= count) {
        assert.throws(() => freePlan(p, shop, 0))
        assert.deepEqual(freeStock(p, shop), [])
        continue
      }
      const plan = freePlan(p, shop, 2, 'pairs')
      assert.equal(plan.level, 25 * (i + 1))
      assert.deepEqual(
        plan.buckets.map((b) => b.id),
        positions(i * 3, i * 3 + 1, i * 3 + 2),
      )
      for (const order of plan.guests.flatMap((g) => g.orders)) {
        assert.equal(order.price, basePrice(i, order.bouquet))
        assert.ok(!order.signature)
      }
    }
    assert.equal(pavilionOpen(p), level === 75)
    if (level < 75) {
      assert.throws(() => freePlan(p, 'own', 1))
      assert.equal(renamePavilion(p, 'House'), false)
      assert.equal(saveSet(p), false)
      assert.equal(setStock(p, positions(0, 1, 2)), false)
      assert.ok(pavilionUpgrades.every((k) => !buyPavilion(p, k)))
    }
  }
})

test('H · every three-species selection inherits native beds and buckets with the best stations', () => {
  const p = through(75)
  p.coins = 20000
  assert.ok(buy(p, 'paper', 1))
  assert.ok(buy(p, 'bow', 2))
  assert.ok(buy(p, 'bucket', 0))
  assert.ok(buy(p, 'bed', 8))
  let count = 0
  for (let i = 0; i < species.length; i++)
    for (let j = i + 1; j < species.length; j++)
      for (let k = j + 1; k < species.length; k++) {
        const ids = positions(i, j, k)
        assert.ok(setStock(p, ids))
        assert.deepEqual(pavilionStock(p), ids)
        const plan = freePlan(p, 'own', modes[count % modes.length], freeEvents[count % freeEvents.length])
        validateRun(createRun(plan, p.attempts + 1))
        count++
        assert.deepEqual(plan.helpers, p.gear.estate)
        assert.equal(plan.paperSeconds, economy.paperSeconds[1])
        assert.equal(plan.bowSeconds, economy.bowSeconds[1])
        for (const bucket of plan.buckets) {
          const native = shops[home(kind(bucket.id))]
          assert.deepEqual(bucket, gearFor(p, native, [bucket.id]).buckets[0])
        }
      }
  assert.equal(count, 84)
  assert.ok(setStock(p, positions(0, 4, 8)))
  assert.ok(buy(p, 'bucket', p.pavilion.kinds[1]))
  assert.equal(freePlan(p, 'lake', 0).buckets[1].capacity, 3)
  assert.ok(buy(p, 'bucket', 4))
  assert.equal(freePlan(p, 'own', 0).buckets[1].capacity, 4)
  assert.deepEqual(pavilionStock(restore(p)), positions(0, 4, 8))
})

test('H · setting a recipe proposes a full stock without applying it, book restores real garden colors', () => {
  const p = through(75)
  const before = structuredClone(p)
  const b = bouquet(positions(4, 8), { name: 'Iris and camellia' })
  assert.deepEqual(stockProposal(p, b), {
    ids: positions(4, 8, 0),
    missing: positions(4, 8),
    suggested: positions(0),
    fits: false,
  })
  assert.deepEqual(p, before)
  assert.ok(setStock(p, stockProposal(p, b).ids))
  assert.ok(stockProposal(p, b).fits)
  assert.equal(p.coins, before.coins)
  assert.ok(saveSet(p))
  assert.ok(addVariety(p, 'daisy.pink'))
  assert.ok(setWorking(p, 'daisy.pink'))
  assert.equal(pavilionStock(p)[2], 'daisy.pink')
  assert.equal(freeStock(p, 'forest')[0], 'daisy.pink')
  assert.equal(p.pavilion.sets[0][2], base(0))
  assert.ok(useSet(p, 0))
  assert.equal(p.garden.active[0], base(0))
  const prior = structuredClone(p)
  for (const ids of [
    [base(0)],
    positions(0, 0, 1),
    [base(0), 'daisy.pink', base(2)],
    [base(0), base(1), 'iris.legend'],
  ]) {
    assert.equal(setStock(p, ids), false)
    assert.deepEqual(p, prior)
  }
  assert.equal(removeSet(p, 1), false)
  assert.ok(removeSet(p, 0))
  assert.equal(useSet(p, 0), false)
})

test('H · purchase six upgrades for 4500, independently change each surface, fill 1/3/6 sets and 1/3/5 display slots', () => {
  let p = through(75)
  assert.equal(renamePavilion(p, '  '), false)
  assert.equal(renamePavilion(p, 'a'.repeat(25)), false)
  assert.ok(renamePavilion(p, '   Летний   сад   '))
  assert.equal(stylePavilion(p, 'east'), false)
  p.coins = 0
  assert.ok(pavilionUpgrades.every((k) => !buyPavilion(p, k)))
  p.coins = 4500
  for (let rank = 0; rank < 3; rank++) {
    if (rank)
      for (const key of pavilionUpgrades) {
        assert.deepEqual(pavilionOffer(p, key), {
          key,
          rank: rank - 1,
          max: 2,
          cost: economy.ownShopCosts[key][rank - 1],
          available: true,
        })
        assert.ok(buyPavilion(p, key))
      }
    assert.equal(p.display.rank, rank)
    if (rank === 1) {
      assert.ok(stylePavilion(p, 'lake'))
      assert.equal(stylePavilion(p, 'east', 'trim'), false)
    }
    if (rank === 2) {
      assert.ok(stylePavilion(p, 'east', 'trim'))
      assert.ok(stylePavilion(p, 'forest', 'cloth'))
    }
    while (p.pavilion.sets.length < studio.sets[rank]) {
      const slot = p.pavilion.sets.length
      assert.ok(setStock(p, positions(slot, 7, 8)))
      assert.ok(saveSet(p))
    }
    assert.ok(setStock(p, positions(0, 1, 2)))
    assert.equal(saveSet(p), false)
    while (p.display.entries.length < studio.display[rank]) {
      const i = p.display.entries.length
      signature(p, bouquet(positions(i), { name: 'Recipe ' + i }))
    }
    p.display.draft = { value: summerMorning(), from: 'display', selected: 0 }
    assert.equal(saveBouquet(p.display, p.garden.known), 'full')
    delete p.display.draft
    p = restore(p)
  }
  assert.deepEqual(pavilionLook(p), { view: 'lake', cloth: 'forest', trim: 'east', sign: 'Летний сад' })
  assert.equal(p.coins, 0)
  p.coins = 5000
  assert.ok(pavilionUpgrades.every((k) => !buyPavilion(p, k)))
  assert.equal(p.coins, 5000)
  assert.ok(startShift(p, freePlan(p, 'own', 1)))
  assert.equal(setStock(p, positions(0, 1, 2)), false)
  assert.equal(renamePavilion(p, 'New'), false)
  assert.equal(removeSet(p, 0), false)
  assert.equal(stylePavilion(p, 'own'), false)
  assert.equal(useSet(p, 0), false)
})

test('H · every difficulty and event generates a deterministic, bounded, playable order queue', () => {
  const p = through(75)
  const cast = new Set<string>()
  for (const shop of freeShops(p))
    for (const d of modes)
      for (const event of freeEvents) {
        const plan = freePlan(p, shop, d, event)
        const orders = plan.guests.flatMap((g) => g.orders)
        assert.deepEqual(freePlan(restore(p), shop, d, event), plan)
        assert.equal(plan.day?.difficulty, d)
        assert.equal(plan.day?.event, event)
        assert.equal(plan.limit, [120, 150, 180][d])
        assert.equal(plan.seats, [2, 3, 3][d])
        assert.equal(plan.patienceBonus, [50, 0, -15][d])
        assert.equal(plan.required, [4, 6, 8][d])
        assert.ok(orders.length >= [10, 16, 24][d] && orders.length <= [14, 22, 32][d])
        assert.equal(plan.speedBonus, event === 'busya' ? 20 : 0)
        assert.equal(plan.bonus, shop === 'own' && d === 2 ? 15 : 0)
        assert.ok(plan.guests.every((g) => g.orders.length >= 1 && g.orders.length <= 3))
        if (event === 'pairs') assert.ok(plan.guests.every((g) => g.orders.length === 2))
        if (event === 'rainbow') assert.ok(orders.every((o) => o.bouquet.stems.length === 3))
        if (event === 'flora') assert.ok(orders.every((o) => o.bouquet.charm))
        for (const guest of plan.guests) {
          if (shop === 'own') cast.add(guest.friend)
          assert.ok(guest.at < plan.limit!)
        }
        for (const { bouquet: b, price } of orders) {
          assert.ok(supplies('paper', plan.level).includes(b.paper))
          assert.ok(supplies('ribbon', plan.level).includes(b.ribbon))
          if (b.charm) assert.ok(supplies('charm', plan.level).includes(b.charm))
          if (shop === 'own') assert.equal(price, ownBase(b))
        }
        validateRun(createRun(plan, p.attempts + 1))
      }
  assert.deepEqual(cast, new Set(Object.keys(config.service.meet)))
  assert.ok(eventDay(p))
})

test('H · compatible signatures use 10/20/30 percent, incompatible and locked recipes stay out', (t) => {
  const p = through(75)
  p.coins = 2000
  signature(p, summerMorning())
  assert.equal(matchingRecipes(p).length, 1)
  assert.ok(setStock(p, positions(3, 4, 5)))
  assert.equal(matchingRecipes(p).length, 0)
  assert.ok(setStock(p, positions(0, 1, 2)))
  const signatureKey = actionKey(summerMorning())
  assert.ok(startShift(p, freePlan(p, 'forest', 0, 'pairs')))
  serve(p.run!, 0.5)
  assert.ok(finishShift(p)?.success)
  assert.equal(p.friends.freeDays, 1)
  for (const chance of [10, 20, 30]) {
    if (chance > 10) assert.ok(buyPavilion(p, 'display'))
    let hits = 0,
      all = 0
    for (let i = 0; i < 200; i++) {
      p.attempts++
      const plan = freePlan(p, 'own', 1)
      const canonical = new Map<string, Bouquet>()
      for (const order of plan.guests.flatMap((g) => g.orders)) {
        const key = actionKey(order.bouquet)
        if (canonical.has(key)) assert.deepEqual(order.bouquet, canonical.get(key))
        canonical.set(key, order.bouquet)
        assert.equal(!!order.signature, key === signatureKey)
        if (order.signature) hits++
        all++
      }
    }
    assert.ok(Math.abs((100 * hits) / all - chance) < 2, 'observed ' + hits + '/' + all + ' for ' + chance)
    t.diagnostic('display ' + chance + '% · ' + hits + '/' + all + ' signatures')
  }
  signature(p, bouquet(positions(1), { name: 'Golden seal', charm: 'emblem' }))
  assert.equal(matchingRecipes(p).length, 1)
  p.reputation = 1600
  assert.equal(matchingRecipes(p).length, 2)
  assert.equal(tier(p.reputation), 10)
  assert.equal(rankRewards(p).length, 9)
})

test('H · invalid set capacity, locked upgrades and malformed free-day history are rejected', () => {
  const p = through(75)
  assert.ok(saveSet(p))
  for (const mutate of [
    (x: Bloom) => {
      x.pavilion.kinds = [0, 1, 1]
    },
    (x: Bloom) => {
      x.pavilion.sets.push(positions(3, 5, 7))
    },
    (x: Bloom) => {
      x.pavilion.sets[0] = [base(0), 'daisy.legend', base(2)]
    },
    (x: Bloom) => {
      x.pavilion.decor = 3
    },
    (x: Bloom) => {
      x.pavilion.look.view = 'lake'
    },
    (x: Bloom) => {
      x.pavilion.name = ''
    },
  ]) {
    const bad = structuredClone(p)
    mutate(bad)
    assert.throws(() => restore(bad))
  }
  const early = through(74)
  early.pavilion.setsRank = 1
  assert.throws(() => restore(early))
  assert.ok(startShift(p, freePlan(p, 'own', 0, 'pairs')))
  for (const change of [{ index: 0 }, { index: 2 }, { difficulty: 1 }, { event: 'unknown' }]) {
    const bad = structuredClone(p)
    Object.assign(bad.run!.plan.day!, change)
    assert.throws(() => restore(bad))
  }
})
