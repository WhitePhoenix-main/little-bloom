import assert from 'node:assert/strict'
import { test } from 'node:test'
import { legacyLevelCount as levelCount, LegacyProfile } from './legacy-profile'
import { place, undo } from '../src/free-trays'
import { decode, encode } from '../src/journal'
import { arrange } from '../src/layout'
import { Profile } from '../src/profile'
import { balance } from '../src/shop'

const layout = arrange(false)
const { gift } = balance.welcome
const restore = (data: unknown) => Profile.restore(data, arrange(true))

function reopen(profile: Profile, version: number) {
  const file = encode(profile.snapshot())
  assert.equal(JSON.parse(file).version, version)
  const copy = decode(file, version === 16 ? restore : (data) => LegacyProfile.restore(data, layout)).value
  assert.deepEqual(copy.snapshot(), profile.snapshot())
  return copy
}

test('the welcome gift can be collected once while paused and does not start the shift or sunshine', () => {
  const p = new Profile(layout)
  assert.ok(p.shift.preparing)
  assert.ok(p.shift.prepare())
  const before = p.snapshot()
  p.game.paused = true
  assert.deepEqual(p.welcomeGift, gift)
  assert.deepEqual(p.snapshot(), before)
  assert.ok(p.claimWelcome())
  assert.equal(p.welcomeGift, null)
  assert.ok(!p.claimWelcome())
  assert.equal(p.game.coins, gift.coins)
  assert.equal(p.game.earned, gift.coins)
  assert.equal(p.game.dew, gift.dew)
  assert.equal(p.shift.preparation(p.game)[0].have, gift.daisies)
  assert.equal(p.sunshine, gift.sun)
  assert.equal(p.sunLeft, 0)
  assert.ok(p.game.paused && p.shift.preparing)
  assert.deepEqual(p.shift.state.tickets, [])
  assert.equal(p.game.crops, 0)
  assert.equal(p.shift.servedTotal, 0)

  const copy = reopen(p, 16)
  assert.ok(!copy.claimWelcome())
  assert.ok(copy.reward())
  const used = reopen(copy, 16)
  assert.equal(used.sunLeft, balance.sunshine.seconds)
  assert.equal(used.sunshine, gift.sun - 1)
  assert.ok(!used.claimWelcome())
})

test('a full dew supply and space reserved for undo reduce the gift before collection', () => {
  const p = new Profile(layout)
  p.shift.prepare()
  const { game, shift } = p
  game.dew = balance.dew.capacity
  shift.state.stock[0] = game.capacity - 1
  const [tray] = shift.state.trays
  tray.packed[0] = tray.need[0] = 1
  tray.arrangement = { order: [0], finish: 'loose' }
  const copy = reopen(p, 16)
  assert.deepEqual(copy.welcomeGift, { ...gift, daisies: 0, dew: 0 })
  assert.ok(copy.claimWelcome())
  assert.equal(copy.game.dew, balance.dew.capacity)
  assert.equal(copy.game.coins, gift.coins)
  assert.equal(copy.sunshine, gift.sun)
  const next = reopen(copy, 16)
  assert.ok(next.shift.start(next.game))
  assert.ok(undo(next, next.shift.state.trays[0]))
  assert.equal(next.shift.state.stock[0], game.capacity)
})

test('unclaimed older profiles keep their format and can collect on the next forest map only', () => {
  const first = new LegacyProfile(layout)
  first.shift.prepare()
  const p = reopen(first, 11)
  const { shift, game } = p
  for (let day = 0; day < levelCount(0); day++) {
    assert.ok(shift.start(game))
    assert.equal(p.welcomeGift, null)
    assert.ok(!p.claimWelcome())
    for (let i = 0; i < 1200 && !shift.done; i++) {
      p.tick(0.5)
      for (const ticket of [...shift.state.tickets]) {
        shift.pack(game, ticket)
        shift.serve(game, ticket, p.tipBoost)
      }
    }
    assert.ok(shift.done && !p.claimWelcome())
    assert.ok(shift.next(game, true))
    assert.ok(reopen(p, 14).welcomeGift)
  }
  assert.ok(p.go(1, layout, true))
  assert.ok(p.shift.preparing && !p.claimWelcome())
  assert.ok(p.go(0, layout, true))
  const copy = reopen(p, 14)
  const coins = copy.game.coins
  const sunshine = copy.sunshine
  assert.ok(copy.claimWelcome())
  assert.equal(copy.game.coins, coins + gift.coins)
  assert.equal(copy.sunshine, sunshine + gift.sun)
  assert.ok(!reopen(copy, 15).claimWelcome())
})

test('a gifted daisy can be used and put back without harvesting', () => {
  const p = new Profile(layout)
  p.shift.prepare()
  assert.ok(p.claimWelcome() && p.shift.start(p.game))
  assert.ok(place(p, p.shift.state.trays[0], 0))
  const copy = reopen(p, 16)
  assert.ok(undo(copy, copy.shift.state.trays[0]))
  assert.equal(copy.shift.state.stock[0], gift.daisies)
  assert.equal(copy.game.crops, 0)
})

test('imports reject invalid welcome charges, missing payment and spending unearned charges', () => {
  const p = new Profile(layout)
  p.shift.prepare()
  assert.throws(() => restore({ ...p.snapshot(), welcomeSun: gift.sun }))
  assert.ok(p.claimWelcome())
  for (const welcomeSun of [null, true, '1', -1, 0.5, gift.sun + 1]) {
    assert.throws(() => decode(encode({ ...p.snapshot(), welcomeSun }), restore))
  }
  assert.throws(() => restore({ ...p.snapshot(), claimed: gift.sun + 1 }))
  assert.throws(() => restore({ ...p.snapshot(), welcomeSun: undefined, claimed: gift.sun }))
})
