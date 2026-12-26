import { legacyLevelCount as levelCount } from './legacy-profile'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shopCount } from '../src/campaign'
import { charmStation, shopCharms } from '../src/florist-tools'
import { decode, encode } from '../src/journal'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import { basketOffer, expandBasket } from '../src/purchases'
import { balance } from '../src/shop'

const layout = arrange(false)
function open() {
  const p = new Profile(layout)
  p.shift.prepare()
  return p
}
function reload(p: Profile) {
  const value = decode(encode(p.snapshot()), (s) => Profile.restore(s, arrange(true))).value
  assert.deepEqual(value.snapshot(), p.snapshot())
  return value
}
function finish(p: Profile) {
  const { game, shift } = p
  assert.ok(shift.start(game))
  for (let i = 0; i < 1200 && !shift.done; i++) {
    p.tick(0.5)
    for (const t of [...shift.state.tickets]) {
      shift.pack(game, t)
      if (t.design.charm && !t.wrapping && t.arrangement?.finish === 'paper') {
        assert.ok(shift.tie(game, t, t.design.ribbon))
        assert.ok(shift.useTool(game, t, t.design.charm))
      }
      shift.serve(game, t, p.tipBoost)
    }
  }
  assert.ok(shift.done)
}

test('the task book derives progress from receipts, carries over old saves and awards each charge once', () => {
  let p = open()
  assert.ok(!p.collectAward('bouquets') && !p.collectAward('other'))
  assert.ok(!p.milestones().some((a) => a.ready))
  p.tendGardens(90, true)
  assert.equal(p.milestones().find((a) => a.id === 'bouquets')!.value, 0)
  const before = p.snapshot()
  for (let day = 0; day < levelCount(0); day++) {
    assert.ok(p.shift.goalFor(day) > 0 && p.shift.bonusFor(day) > 0)
  }
  assert.deepEqual(p.snapshot(), before)
  finish(p)
  p = reload(p)
  assert.equal(p.milestones().find((a) => a.id === 'bouquets')!.value, p.shift.goal)
  const coins = p.game.coins,
    charges = p.sunshine
  assert.ok(p.collectAward('bouquets'))
  assert.equal(p.sunshine, charges + balance.milestones.bouquets.sun)
  assert.equal(JSON.parse(encode(p.snapshot())).version, 14)
  assert.equal(p.game.coins, coins)
  p = reload(p)
  assert.ok(!p.collectAward('bouquets'))
  assert.ok(p.reward())
  assert.ok(!p.reward())
  assert.equal(p.sunshine, charges)
  assert.equal(reload(p).sunLeft, balance.sunshine.seconds)
  assert.ok(expandBasket(p.game, basketOffer(p.game)!.cost))
  assert.ok(p.collectAward('basket'))
  assert.ok(!reload(p).collectAward('basket'))
})

test('fabricated rewards, repeats, invalid IDs and spending unearned charges are rejected', () => {
  const p = open()
  for (const awards of [['stars'], ['toString'], [null], 'levels', {}, ['shops', 'basket']]) {
    assert.throws(() => Profile.restore({ ...p.snapshot(), awards }, layout))
  }
  finish(p)
  assert.throws(() => Profile.restore({ ...p.snapshot(), awards: ['bouquets', 'bouquets'] }, layout))
  assert.throws(() => Profile.restore({ ...p.snapshot(), claimed: p.sunshine + 1 }, layout))
})

test('the album uses the actual local equipment and campaign counts stay capped in free play', () => {
  const p = open()
  let guests = 0
  const sets = new Set()
  for (let i = 0; i < shopCount; i++) {
    if (i) assert.ok(p.go(i, layout, true))
    assert.equal(p.gameAt(i), p.game)
    const { choices } = shopCharms(i)
    choices.forEach((id) => sets.add(id))
    for (let day = 0; day <= levelCount(i); day++) {
      if (day) assert.ok(p.shift.next(p.game, true))
      const shift = p.shift
      assert.equal(shift.goal, shift.goalFor(day))
      assert.equal(shift.baseBonus, shift.bonusFor(day))
      guests += shift.goal
      finish(p)
      assert.equal(p.milestones().find((a) => a.id === 'bouquets')!.value, guests)
      if (day === 0) {
        if (!i) assert.ok(p.forest.upgrade(1))
        else if (i === 1) assert.ok(p.lake!.improve('retail'))
        else {
          const slot = shift.outlet!.spec.equipment.findIndex((e) => e.action === shopCharms(i).tool.action)
          if (shift.outlet!.spec.equipment[slot].cost <= p.game.coins) assert.ok(shift.outlet!.equip(slot))
        }
        if (charmStation(p.game)) assert.deepEqual(charmStation(p.game)!.choices, choices)
      }
    }
  }
  assert.equal(sets.size, Object.values(balance.counter.charmSets).flat().length)
  const end = p.milestones().find((a) => a.id === 'finale')!
  assert.equal(end.value, end.goal)
  assert.equal(p.milestones().find((a) => a.id === 'shops')!.value, shopCount)
  assert.ok(p.collectAward('finale'))
  assert.ok(p.collectAward('tools'))
  assert.ok(p.collectAward('decor'))
  reload(p)
})
