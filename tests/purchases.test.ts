import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import { Lake } from '../src/lake'
import { balance } from '../src/sim'
import { pin, purchaseLevels, quote, validGoal } from '../src/purchases'

const map = arrange(false)
function saved(p: Profile) {
  return Profile.restore(JSON.parse(JSON.stringify(p.snapshot())), map)
}
function earn(p: Profile, amount: number) {
  while (p.game.coins < amount && p.game.time < 5000) {
    p.game.beds.forEach((_, i) => p.game.plant(i))
    p.game.tick(5)
  }
  assert.ok(p.game.coins >= amount)
}
test('bookmarks survive a reload, never spend automatically and respect prerequisites', () => {
  let p = new Profile(map)
  assert.ok(!pin(p.game, 2) && !pin(p.game, 'auto') && !pin(p.game, 'wrap'))
  for (const bad of [false, {}, -1, 4, 0.5, '1', 'constructor']) assert.ok(!validGoal(p.game, bad))
  assert.ok(pin(p.game, 1))
  earn(p, 30)
  p = saved(p)
  assert.equal(p.game.goal, 1)
  assert.equal(p.game.coins, 30)
  assert.ok(purchaseLevels(p.game, 0, 15))
  assert.equal(p.game.goal, 1)
  assert.ok(!purchaseLevels(p.game, 1, 30))
  assert.ok(pin(p.game, 1))
  assert.equal(p.game.goal, null)
  assert.ok(!saved(p).game.beds[1].level)
})
test('multi-level forest purchases charge the advertised total, plant new varieties and reconcile on reload', () => {
  const p = new Profile(map),
    g = p.game
  earn(p, 265)
  assert.ok(pin(g, 1))
  assert.deepEqual(quote(g, 1, true), { count: 2, next: 2, cost: 95 })
  const before = g.coins
  assert.ok(!purchaseLevels(g, 1, 94))
  g.paused = true
  assert.ok(!purchaseLevels(g, 1, 95))
  g.paused = false
  assert.ok(purchaseLevels(g, 1, 95))
  assert.equal(g.goal, null)
  assert.equal(g.coins, before - 95)
  assert.equal(g.beds[1].phase, 'growing')
  assert.equal(g.price(1), 15)
  assert.equal(g.rank, 2)
  assert.deepEqual(saved(p).snapshot(), p.snapshot())
  assert.ok(!purchaseLevels(g, 1, 95))
})
test('a changing quote cannot increase spending between press and release', () => {
  const p = new Profile(map)
  earn(p, 95)
  const q = quote(p.game, 1, true)
  earn(p, 545)
  const before = p.game.coins
  assert.equal(quote(p.game, 1, true).count, 3)
  assert.equal(purchaseLevels(p.game, 1, q.cost), false)
  assert.equal(p.game.coins, before)
  assert.ok(purchaseLevels(p.game, 1, 30))
  assert.equal(p.game.coins, before - 30)
})
test('multi-level lake upgrade pays one route bonus and ignores the other shop’s costs', () => {
  const l = new Lake(map)
  for (let n = 0; n < 200 && (l.delivered < 24 || l.coins < 450); n++) {
    l.tick(10)
    if (l.delivered < 24) l.send(0)
  }
  const before = l.coins
  assert.ok(pin(l, 'basket'))
  assert.ok(!pin(l, 'hire'))
  const q = quote(l, 'basket', true)
  assert.equal(q.cost, 450)
  assert.ok(purchaseLevels(l, 'basket', 450))
  assert.equal(l.levels.basket, 2)
  assert.equal(l.coins, before - 450 + balance.lake.voyages[1].goal.bonus)
  assert.equal(l.goal, null)
  const copy = new Lake(map)
  copy.restore(l.snapshot())
  copy.restoreExtra(l.extra())
  assert.equal(copy.coins, l.coins)
})
test('free sunshine is earned once per new star, paused and exactly split at expiry', () => {
  let p = new Profile(map)
  assert.ok(!p.reward())
  earn(p, 95)
  assert.ok(purchaseLevels(p.game, 1, 95))
  assert.equal(p.sunshine, 1)
  assert.ok(p.reward())
  assert.equal(p.sunshine, 0)
  assert.ok(!p.reward(true))
  const t = p.game.time
  p.tick(5)
  p.game.paused = true
  p.tick(35)
  assert.equal(p.sunLeft, 55)
  p = saved(p)
  p.tick(60)
  assert.equal(p.sunLeft, 0)
  assert.equal(p.game.time, t + 60 * balance.sunshine.multiplier + 5)
  assert.ok(!saved(p).reward())
  assert.ok(p.reward(true))
  assert.equal(p.claimed, 1)
})
test('legacy v1 profiles load without stage-four fields and impossible bonuses or goals are rejected', () => {
  const p = new Profile(map)
  const legacy = { active: 'forest', forest: p.forest.snapshot(), lake: null }
  assert.deepEqual(Profile.restore(legacy, map).snapshot(), p.snapshot())
  for (const fields of [
    { sunLeft: Infinity },
    { sunLeft: -1 },
    { claimed: 1 },
    { claimed: 0.5 },
    { goals: ['basket', null] },
    { goals: [null, 'wrap'] },
    { dewMode: 'orders' },
  ]) {
    assert.throws(() => Profile.restore({ ...legacy, ...fields }, map))
  }
})
