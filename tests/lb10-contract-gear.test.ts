import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campaign, economy, kind, rules, species, studio, supplies } from '../src/lb10/catalog'
import { buy, gearFor, home, offer, offers, shops, type Equipment, type Upgrade } from '../src/lb10/equipment'
import { completeAlbum } from '../src/lb10/fixtures'
import { setWorking } from '../src/lb10/garden'
import { pavilionOffer, buyPavilion, pavilionUpgrades } from '../src/lb10/pavilion'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import { planFor } from '../src/lb10/plan'
import { freePlan, type Difficulty } from '../src/lb10/free'
import { createRun, type Plan } from '../src/lb10/counter'

function machine(gear: Equipment, ids: string[], index?: number) {
  const rank = (key: 'paper' | 'bow') => (index === undefined ? Math.max(...gear[key]) : gear[key][index])
  return {
    buckets: ids.map((id) => {
      const i = kind(id)
      return { id, capacity: gear.bucket[i], seconds: economy.bedSeconds[home(i)][gear.bed[i] - 1] }
    }),
    paperSeconds: economy.paperSeconds[rank('paper') - 1],
    bowSeconds: economy.bowSeconds[rank('bow') - 1],
    helpers: gear.estate,
  }
}

function expectedGate(k: Upgrade, i: number, rank: number) {
  const idx = k === 'bucket' || k === 'bed' ? Math.floor(i / rules.maxTypes) : i
  if (k === 'estate') return economy.estateAfter[idx][rank]
  const local = {
    bucket: economy.bucketAfterLocal,
    bed: economy.bedAfterLocalDraft,
    paper: economy.paperAfterLocalDraft,
    bow: economy.bowAfterLocalDraft,
  }[k][rank - 1]
  return Math.max(
    idx * rules.chapterSize + local,
    k === 'bucket' || k === 'bed' ? [0, 2, 10, 25, 26, 30, 50, 51, 55][i] : 0,
  )
}
const extract = (plan: Plan) => ({
  buckets: plan.buckets,
  paperSeconds: plan.paperSeconds,
  bowSeconds: plan.bowSeconds,
  helpers: plan.helpers,
})
function installed(p: Bloom) {
  for (const [i, shop] of shops.entries()) {
    const ids = p.garden.active.slice(i * rules.maxTypes, (i + 1) * rules.maxTypes)
    const expected = machine(p.gear, ids, i)
    assert.deepEqual(gearFor(p, shop, ids), expected)
    assert.deepEqual(extract(planFor(p, i * rules.chapterSize + 24, 0)), expected)
  }
  for (const shift of [0, 1, 2]) {
    const ids = [0, 1, 2].map((i) => p.garden.active[3 * i + shift])
    assert.deepEqual(gearFor(p, 'own', ids), machine(p.gear, ids))
  }
}

test('Contract · all 99 paid transitions have independent price, story and wallet gates, even across a colour change', () => {
  let p = completeAlbum()
  p.coins = 37800
  const sales = [0, 0, 0],
    cost = [0, 0, 0]
  assert.deepEqual(p.gear.bucket, [1, 1, 1, 2, 2, 2, 2, 2, 2])
  assert.deepEqual(p.gear.estate, [1, 1, 1])
  for (const [i, s] of species.entries()) {
    assert.ok(setWorking(p, s + '.legend'))
    assert.equal(p.garden.active[i], s + '.legend')
  }
  // Alternate shops in reverse progression. The best stations in the
  // pavilion can come from different chapters after each purchase.
  for (let turn = 0; turn < 6; turn++)
    for (const chapter of [2, 0, 1]) {
      for (const entry of offers(p, chapter)) {
        const { kind: k, index: i, rank, cost: price } = entry
        if (entry.rank === entry.max) {
          assert.equal(entry.available, false)
          assert.equal(buy(p, k, i), false)
          continue
        }
        const gate = expectedGate(k, i, rank)
        assert.equal(entry.after, gate)
        assert.equal(entry.available, true)
        assert.equal(price, economy.upgradeCosts[chapter][k][k === 'estate' ? rank : rank - 1])
        const before = structuredClone(p.gear)
        const locked = { gear: structuredClone(p.gear), cleared: gate - 1, coins: price }
        const short = { gear: structuredClone(p.gear), cleared: gate, coins: price - 1 }
        for (const simulation of [locked, short]) {
          const original = structuredClone(simulation)
          assert.equal(buy(simulation, k, i), false)
          assert.deepEqual(simulation, original)
        }
        const exact = { gear: structuredClone(p.gear), cleared: gate, coins: price }
        assert.equal(buy(exact, k, i), true)
        assert.equal(exact.coins, 0)
        const cash = p.coins
        assert.equal(buy(p, k, i), true)
        before[k][i]++
        assert.deepEqual(p.gear, before)
        assert.deepEqual(exact.gear, p.gear)
        assert.equal(offer(p, k, i).rank, rank + 1)
        assert.equal(p.coins, cash - price)
        p = restoreBloom(structuredClone(p))
        installed(p)
        sales[chapter]++
        cost[chapter] += price
      }
    }
  assert.deepEqual(sales, [35, 32, 32])
  assert.deepEqual(cost, [8400, 12600, 16800])
  assert.equal(p.coins, 0)
  assert.ok(p.garden.active.every((id) => id.endsWith('.legend')))
})

test('Contract · money and reputation gates are independent, every earned material appears in a playable palette', () => {
  const p = completeAlbum()
  let spent = 0
  for (const feature of pavilionUpgrades) {
    const costs = economy.ownShopCosts[feature]
    for (const [rank, cost] of costs.entries()) {
      p.coins = cost - 1
      assert.equal(buyPavilion(p, feature), false)
      assert.equal(pavilionOffer(p, feature).rank, rank)
      p.coins++
      assert.ok(buyPavilion(p, feature))
      assert.equal(p.coins, 0)
      assert.equal(pavilionOffer(p, feature).rank, rank + 1)
      spent += cost
      restoreBloom(structuredClone(p))
    }
    assert.equal(buyPavilion(p, feature), false)
  }
  assert.equal(spent, 4500)
  for (const [index, points] of economy.reputation.entries()) {
    p.reputation = points
    const rank = index + 1
    assert.equal(supplies('paper', campaign.length, rank).includes('signature'), rank >= 5)
    assert.equal(supplies('charm', campaign.length, rank).includes('emblem'), rank >= 10)
    for (const shop of [...shops, 'own' as const])
      for (let i = 0; i < 3; i++) {
        const plan = createRun(freePlan(p, shop, i as Difficulty, 'flora')).plan
        const available = shop === 'own' ? rank : 1
        const paper = supplies('paper', plan.level, available)
        const ribbon = supplies('ribbon', plan.level, available)
        const charm = supplies('charm', plan.level, available)
        for (const { bouquet: b } of plan.guests.flatMap((g) => g.orders)) {
          assert.ok(paper.includes(b.paper))
          assert.ok(ribbon.includes(b.ribbon))
          assert.ok(!b.charm || charm.includes(b.charm))
        }
      }
  }
  const level = campaign.length,
    max = economy.reputation.length
  for (const section of ['paper', 'ribbon', 'charm'] as const)
    assert.deepEqual(supplies(section, level, max), Object.keys(studio[section]))
})
