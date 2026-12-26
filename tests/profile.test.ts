import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LegacyProfile as Profile } from './legacy-profile'
import { encode, decode } from '../src/journal'
import { arrange } from '../src/layout'
import { lakeBalance } from '../src/lake'

function invited() {
  const profile = new Profile(arrange(false)),
    game = profile.forest
  assert.ok(!profile.travel(arrange(false)))
  for (let n = 0; n < 1200 && !game.auto; n++) {
    game.beds.forEach((_, i) => game.plant(i))
    if (game.order === null && game.availableOrders.length) game.accept(game.availableOrders[0])
    for (const item of [1, 'hire', 2, 'auto'] as const) {
      if (typeof item === 'number') {
        if (!game.beds[item].level) game.upgrade(item)
      } else game.buy(item)
    }
    game.tick(1)
  }
  assert.equal(game.auto, true)
  return profile
}
function reload(profile: Profile, portrait: boolean) {
  const before = profile.snapshot()
  const after = decode(encode(before), (s) => Profile.restore(s, arrange(portrait))).value
  assert.deepEqual(after.snapshot(), before)
  return after
}
test('travel freezes the inactive shop and grants one bonus per profile across reloads', () => {
  let p = invited()
  const forest = p.forest.snapshot()
  assert.ok(p.travel(arrange(false)))
  assert.equal(p.game.coins, lakeBalance.bonus)
  assert.ok(p.lake!.improve('basket'))
  p.game.tick(55.2)
  assert.ok(p.lake!.send(0))
  assert.ok(p.lake!.toggle(2))
  const lake = p.snapshot().lake
  assert.deepEqual(p.forest.snapshot(), forest)
  for (let j = 0; j < 20; j++) {
    p = reload(p, j % 2 === 0)
    assert.ok(p.travel(arrange(j % 2 === 0)))
    if (p.active === 'forest') p.game.tick(5)
    assert.deepEqual(p.snapshot().lake, lake)
  }
  assert.equal(p.active, 'lake')
  assert.equal(p.forest.time, forest.steps / 120 + 50)
  assert.ok(p.forest.coins > forest.coins)
})
test('restoring an invalid profile leaves both shops intact', () => {
  const p = invited()
  p.travel(arrange(true))
  p.game.tick(60)
  const before = p.snapshot()
  const invalid = (change: (s: typeof before) => void) => {
    const bad = structuredClone(before)
    change(bad)
    assert.throws(() => Profile.restore(bad, arrange(false)))
    assert.deepEqual(p.snapshot(), before)
  }
  invalid((s) => s.forest.coins++)
  invalid((s) => (s.lake!.game.coins += lakeBalance.bonus))
  invalid((s) => s.lake!.extra.stock[1]++)
  invalid((s) => (s.lake = null))
  invalid((s) => (s.forest = new Profile(arrange(false)).forest.snapshot()))
})
test('restore during every voyage, finish both gardens, and keep the last premium exactly once', () => {
  let p = invited()
  p.travel(arrange(false))
  let stars = 1,
    restores = 0
  while (!p.lake!.finished && p.game.time < 3600) {
    const game = p.lake!
    for (const key of ['wrap', 'basket', 'retail'] as const) game.improve(key)
    const best = game.offers.filter((o) => o.ready).sort((a, b) => b.reward - a.reward)[0]
    if (best) game.send(best.id)
    game.tick(7.25)
    p = reload(p, !!(restores++ % 2))
    if (p.lake!.stars > stars) stars++
  }
  assert.equal(stars, 5)
  const before = p.snapshot().lake
  p.travel(arrange(true))
  while (!p.forest.complete && p.game.time < 4000) {
    p.forest.buy('speed')
    p.game.beds.forEach((_, i) => p.forest.upgrade(i))
    p.game.tick(5.5)
  }
  assert.ok(p.forest.complete)
  p = reload(p, false)
  p.travel(arrange(false))
  assert.deepEqual(p.snapshot().lake, before)
  assert.ok(p.lake!.finished)
})
