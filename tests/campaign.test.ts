import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levelCount, shopCount } from '../src/campaign'
import { shops } from '../src/catalogue'
import { claimIdle } from '../src/idle'
import { decode, encode, Journal, slots } from '../src/journal'
import { arrange } from '../src/layout'
import { Profile } from '../src/profile'
import { packed } from '../src/shifts'
import { balance } from '../src/sim'

const wide = arrange(false)
const tall = arrange(true)
const rules = balance.shifts

function reload(p: Profile, layout = tall) {
  const snapshot = p.snapshot()
  const copy = decode(encode(snapshot), (s) => Profile.restore(s, layout)).value
  assert.deepEqual(copy.snapshot(), snapshot)
  return copy
}

// Use the normal actions, including a partial bouquet when only one flower is ready.
// The pier can do its harvesting without us.
function playLevel(p: Profile, late = false) {
  const { shift, game } = p
  if (shift.done) assert.ok(shift.next(game))
  shift.refill(game)
  const { state, outlet } = shift
  let revenue = 0
  for (let step = 0; step < 600 && !shift.done; step++) {
    if (!game.auto) {
      game.beds.forEach((bed, i) => {
        if (bed.level && bed.phase === 'empty') assert.ok(game.plant(i))
        if (shift.canCut(game, i)) assert.ok(shift.cut(game, i))
      })
    }
    for (const ticket of [...state.tickets]) {
      if (!packed(ticket)) {
        if (shift.pack(game, ticket) && packed(ticket)) assert.equal(ticket.wrapping, shift.wrapTime(game))
        continue
      }
      if (ticket.wrapping || (late && ticket.patience)) continue
      if (ticket.design.charm) {
        assert.ok(shift.tie(game, ticket, ticket.design.ribbon))
        assert.ok(shift.useTool(game, ticket, ticket.design.charm))
      }
      const coins = game.coins
      const price = shift.price(game, ticket)
      const tip = ticket.patience ? shift.tip(p.tipBoost) : 0
      if (outlet) {
        const recipe = outlet.spec.levels[state.day % outlet.spec.levels.length].orders[ticket.guest]
        assert.equal(ticket.recipe, recipe)
        assert.deepEqual(ticket.need, outlet.spec.recipes[recipe].need)
      }
      const sale = shift.serve(game, ticket, p.tipBoost)
      assert.ok(sale)
      assert.equal(sale.tip, tip + (ticket.design.charm ? balance.counter.charmCoins : 0))
      assert.equal(sale.bonus, shift.done ? shift.bonus : 0)
      assert.equal(sale.amount, price + sale.bonus + sale.tip)
      assert.equal(game.coins, coins + sale.amount)
      revenue += sale.amount
    }
    if (!shift.done) p.tick(0.5)
  }
  assert.ok(shift.done, `shop ${p.location}, level ${state.day} stalled`)
  assert.equal(state.revenue, revenue)
  assert.equal(state.tickets.length, 0)
  if (late) assert.equal(shift.rating, 1)
}

function reach(index: number) {
  const p = new Profile(wide)
  for (let i = 0; i < index; i++) {
    for (let n = 0; n < levelCount(i); n++) playLevel(p)
    assert.ok(p.go(i + 1, wide))
  }
  return p
}

test('a fresh player can open the entire route without purchases, tips, lives or boosting', () => {
  let p = new Profile(wide)
  assert.ok(!p.go(-1, wide) && !p.go(1.5, wide))
  let total = 0
  for (let i = 0; i < shopCount; i++) {
    assert.equal(p.location, i)
    assert.ok(p.unlocked(i) && !p.go(i, wide))
    assert.equal(p.shift.outlet?.spec, shops[i - 2])
    if (p.shift.outlet) assert.equal(p.game.coins, 0)
    for (let n = 0; n < levelCount(i); n++) {
      assert.ok(!p.unlocked(i + 1) && !p.go(i + 1, wide))
      assert.equal(p.cleared(i), n)
      playLevel(p, true)
      total++
      assert.equal(p.completed, total)
      assert.equal(p.cleared(i), n + 1)
      assert.equal(p.stars(i), n + 1)
      assert.equal(p.tipBoost, Math.max(i - 1, 0) * rules.chapterTip)
      assert.equal(p.sunshine, Math.floor(total / rules.starsPerSunshine))
      p = reload(p, total % 2 ? tall : wide)
    }
    assert.equal(p.go(i + 1, wide), i + 1 < shopCount)
  }
  assert.ok(!p.unlocked(shopCount))
  assert.equal(p.forest.auto, false)
  assert.equal(p.lake!.improvements, 0)
  assert.equal(total, 2 * balance.campaign.introLevels + shops.reduce((sum, s) => sum + s.levels.length, 0))
  assert.ok(!p.trail)
  playLevel(p)
  assert.equal(p.cleared(p.location), levelCount(p.location))
  assert.equal(p.tipBoost, shops.length * rules.chapterTip)
  reload(p)
})

test('crossing the map freezes wrapping, then returning home pays forest income exactly once', () => {
  let p = reach(2)
  const { shift, game } = p
  const first = shift.state.tickets[0]
  first.need.forEach((n, i) => {
    if (n) assert.ok(game.plant(i))
  })
  p.tick(Math.max(...game.beds.map((b) => b.remaining)))
  game.beds.forEach((_, i) => {
    if (shift.canCut(game, i)) shift.cut(game, i)
  })
  assert.ok(shift.pack(game, first))
  p.tick(first.wrapping / 2)
  const pending = p.snapshot().campaign!.outlets[0]
  const home = p.forest.coins
  game.paused = true
  assert.ok(!p.go(0, wide))
  game.paused = false
  p.tendGardens(3600)
  assert.ok(p.go(1, tall))
  p.tick(30)
  p = reload(p)
  assert.equal(p.collected, 0)
  assert.equal(p.forest.coins, home)
  assert.ok(p.go(0, tall))
  assert.equal(p.forest.coins, home)
  assert.equal(p.collected, 0)
  assert.ok(p.go(2, tall))
  assert.deepEqual(p.shift.state.tickets, pending!.shift.tickets)
  assert.equal(p.game.coins, pending!.game.coins)
  assert.ok(p.shift.state.stock.every((n, i) => n >= pending!.shift.stock[i]))
  const waiting = p.shift.state.tickets[0]
  assert.equal(p.shift.serve(p.game, waiting, p.tipBoost), null)
  p.tick(waiting.wrapping)
  assert.ok(p.shift.serve(p.game, waiting, p.tipBoost))
  assert.ok(p.go(0, wide))
  assert.equal(p.forest.coins, home)
  reload(p)
})

test('local equipment changes crops, tips, price, wrapping and automatic planting without charging twice', () => {
  const p = reach(2)
  for (const shop of shops) {
    const { shift } = p
    const game = shift.outlet!
    assert.equal(game.coins, 0)
    assert.ok(game.installed.every((v) => !v))
    assert.ok(!game.equip(0))
    for (const _ of shop.levels) playLevel(p)
    for (let i = 0; i < 100 && game.beds[0].phase === 'ready'; i++) {
      shift.state.stock[0] = 0
      p.tick(0.25)
    }
    if (game.beds[0].phase === 'empty') assert.ok(game.plant(0))
    assert.equal(game.beds[0].phase, 'growing')
    assert.ok(!game.water(0))
    p.tick(game.beds[0].remaining / 2)
    const bed = game.beds[0]
    const remaining = bed.remaining
    const progress = bed.progress
    const baseTip = shift.tip(p.tipBoost)
    for (const [i, item] of shop.equipment.entries()) {
      const coins: number = game.coins
      assert.ok(game.equip(i) && !game.equip(i))
      assert.equal(game.coins, coins - item.cost)
      if (item.kind === 'grow') {
        assert.equal(bed.remaining, remaining * item.value)
        assert.equal(bed.progress, progress)
      }
      if (item.kind === 'tip') assert.equal(shift.tip(p.tipBoost), baseTip + item.value)
      if (item.kind === 'wrap') assert.equal(shift.wrapTime(game), rules.wrapSeconds * item.value)
      if (item.kind === 'price') assert.equal(game.price(0), shop.flowers[0].price + item.value)
      if (item.kind === 'yield') assert.equal(game.harvestExtra, item.value)
      if (item.kind === 'auto') assert.ok(game.auto && game.beds.every((b) => b.phase !== 'empty'))
      reload(p)
    }
    playLevel(p)
    if (p.location + 1 < shopCount) assert.ok(p.go(p.location + 1, wide))
  }
  reload(p)
})

test('invalid active shops, skipped levels, contradictory menus and unpaid equipment cannot load', () => {
  const saved = reach(2).snapshot()
  function invalid(change: (save: typeof saved) => void) {
    const bad = structuredClone(saved)
    change(bad)
    assert.throws(() => decode(encode(bad), (s) => Profile.restore(s, wide)))
  }
  invalid((s) => (s.active = 'forest'))
  invalid((s) => (s.campaign!.selected = 1))
  invalid((s) => s.campaign!.outlets.pop())
  invalid((s) => (s.campaign!.outlets[1] = s.campaign!.outlets[0]))
  invalid((s) => (s.campaign!.outlets[0]!.gear[0] = true))
  invalid((s) => s.campaign!.outlets[0]!.game.coins++)
  invalid((s) => s.campaign!.outlets[0]!.shift.tickets.pop())
  invalid((s) => (s.campaign!.outlets[0]!.shift.tickets[0].recipe = null))
  invalid((s) => s.campaign!.outlets[0]!.shift.day++)
  const file = JSON.parse(encode(saved))
  assert.equal(file.version, 14)
  assert.throws(() => decode(JSON.stringify({ ...file, version: 8 }), () => null), /Invalid header/)
  assert.throws(() => decode(JSON.stringify({ ...file, snapshot: {} }), () => null), /Invalid header/)
})

test('a legacy garden save resumes at its stall and retains its earned benefit', () => {
  const old = new Profile(wide)
  const forest = old.forest
  for (let i = 0; i < 1200 && !forest.auto; i++) {
    forest.beds.forEach((bed, n) => (bed.level ? forest.plant(n) : forest.upgrade(n)))
    forest.buy('hire')
    forest.buy('auto')
    forest.tick(1)
  }
  assert.ok(old.travel(wide))
  const lake = old.lake!
  for (let i = 0; i < 20 && lake.stars < balance.trails.pierStars; i++) {
    lake.tick(45)
    if (!lake.levels.basket) lake.improve('basket')
    if (!lake.levels.wrap) lake.improve('wrap')
    lake.send(0)
  }
  assert.ok(old.garden())
  const trail = old.trail!
  for (const tile of trail.level.solution.slice(1)) trail.move(tile)
  assert.ok(trail.won)
  assert.equal(JSON.parse(encode(old.snapshot())).version, 2)
  const p = reload(old)
  p.resumeCampaign(tall)
  assert.equal(p.location, 2)
  assert.ok(!p.trail!.active && p.trail!.won)
  assert.equal(p.cleared(1), 0)
  assert.equal(p.tipBoost, rules.chapterTip)
  assert.ok(p.shift.preparing && p.shift.start(p.game))
  playLevel(p)
  assert.equal(p.tipBoost, rules.chapterTip)
  assert.equal(p.forest.earned, old.forest.earned)
  assert.equal(p.lake!.earned, lake.earned)
  assert.equal(p.lake!.sent, lake.sent)
  assert.equal(JSON.parse(encode(p.snapshot())).version, 14)
  reload(p)
})

test('after closing the game each automated outlet receives its own flowers once', () => {
  const p = reach(3)
  for (const i of [1, 0]) {
    if (i === 0) assert.ok(p.go(2, wide))
    const { outlet } = p.shift
    assert.ok(outlet)
    if (i === 1) for (const _ of outlet.spec.levels) playLevel(p)
    assert.ok(!outlet.auto)
    assert.ok(outlet.equip(outlet.spec.equipment.findIndex((e) => e.kind === 'auto')))
    assert.ok(outlet.auto)
    p.shift.state.stock.fill(0)
  }
  assert.ok(p.go(1, wide))
  const records = new Map([[String(slots[0]), encode(p.snapshot(), 1, Date.now() - 24 * 3600000)]])
  const journal = new Journal({
    getItem: (key) => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
  })
  const copy = journal.load((s) => Profile.restore(s, tall))!
  const before = copy.snapshot()
  const count = claimIdle(copy, journal)
  assert.ok(count >= 2 * balance.shifts.basket * balance.beds.length)
  assert.equal(claimIdle(copy, journal), 0)
  const after = reload(copy).snapshot()
  for (const i of [0, 1]) {
    const current = after.campaign!.outlets[i]!
    assert.ok(current.shift.stock.every((n) => n === balance.shifts.basket))
    assert.equal(current.game.coins, before.campaign!.outlets[i]!.game.coins)
    assert.deepEqual(current.shift.tickets, before.campaign!.outlets[i]!.shift.tickets)
  }
  assert.equal(after.forest.coins, before.forest.coins)
  assert.equal(after.lake!.game.coins, before.lake!.game.coins)
})
