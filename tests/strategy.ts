import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { arrange } from '../src/layout'
import { Profile } from '../src/profile'
import { balance, type Game } from '../src/sim'
import type { Branch } from '../src/lake'
import type { Perk } from '../src/shop'

// Decision intervals use player time, even while the clock in the shop runs faster.
const settings = {
  tickSeconds: 1,
  shipEverySeconds: 5,
  maxSecondsPerLocation: 3600,
  purchases: 'One cheapest unlocked upgrade per tick. Buy retail first at the lake.',
  forest: 'Replant empty beds and take the first available order. No hand watering. Set mode at hire.',
  manual: 'Send the most valuable ready bouquet at each check.',
  reserve: 'Reserve the highest reward that fits the basket. Ship only that recipe when ready.',
  sunshine: 'Claim earned star rewards as soon as possible. No ads. Control runs claim none.',
}
const forestItems: (number | Perk)[] = [...balance.beds.keys(), 'speed', 'hire', 'auto']
const branches: Branch[] = ['wrap', 'basket', 'retail']
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
const dt = settings.tickSeconds

function play(portrait: boolean, mode: Game['dewMode'], reserve: boolean, stars: boolean) {
  const layout = arrange(portrait)
  const profile = new Profile(layout)
  const g = profile.forest
  function advance() {
    if (stars && profile.sunshine && !profile.sunLeft) assert.ok(profile.reward())
    return profile.tick(dt)
  }

  let elapsed = 0,
    paid = 0,
    doubled = 0,
    dewCoins = 0,
    spent = 0
  const rankSec = [0]
  while (!g.complete) {
    assert.ok(elapsed < settings.maxSecondsPerLocation, 'forest stalled')
    const item = forestItems.reduce((a, b) => (g.cost(a) <= g.cost(b) ? a : b))
    if (g.coins >= g.cost(item)) {
      spent += g.cost(item)
      assert.ok(typeof item === 'number' ? g.upgrade(item) : g.buy(item))
      if (item === 'hire') g.dewMode = mode
      if (g.rank > rankSec.length) rankSec.push(elapsed)
    }
    if (g.complete) break
    g.beds.forEach((b, i) => {
      if (b.level && b.phase === 'empty') assert.ok(g.plant(i))
    })
    if (g.order === null && g.availableOrders.length) assert.ok(g.accept(g.availableOrders[0]))
    const done = g.ordersDone.length
    const sales = advance().filter((e) => e.type === 'sale')
    elapsed += dt
    // At most one payment per sample. Separate the last-stem reward from dew.
    assert.ok(sales.length <= 1)
    for (const e of sales) {
      assert.equal(e.customerId, paid++)
      const bonus = g.ordersDone.length > done ? balance.orders[g.ordersDone[done]].reward : 0
      const extra = e.amount - bonus - g.price(e.bed)
      if (extra) {
        assert.equal(extra, g.price(e.bed) * (balance.dew.multiplier - 1))
        doubled++
        dewCoins += extra
      }
    }
  }
  assert.equal(paid, g.sales)
  assert.equal(g.coins + spent, g.earned)
  const state = g.snapshot()
  const drops = doubled + Number(state.bear.enriched) + Number(state.helper.enriched)
  assert.ok(drops <= Math.floor(g.sales / balance.dew.every))
  assert.equal(drops === 0, mode === 'manual')
  const forest = {
    seconds: elapsed,
    gameSeconds: g.time,
    rankSec,
    claims: profile.claimed,
    sales: g.sales,
    helperSales: g.helperSales,
    orders: g.ordersDone.length,
    orderBonuses: sum(g.ordersDone.map((i) => balance.orders[i].reward)),
    drops,
    doubled,
    dewCoins,
    earned: g.earned,
    coins: g.coins,
  }

  assert.ok(profile.travel(layout))
  const lake = profile.lake!
  const routeSec = [0]
  elapsed = paid = 0
  let retailCoins = 0,
    retailSales = 0,
    shipIncome = 0,
    reservations = 0
  while (!lake.finished) {
    assert.ok(elapsed < settings.maxSecondsPerLocation, 'lake stalled')
    const item =
      elapsed === 0
        ? 'retail'
        : branches.reduce((a, b) => (lake.upgradeCost(a) <= lake.upgradeCost(b) ? a : b))
    if (lake.coins >= lake.upgradeCost(item)) assert.ok(lake.improve(item))
    if (!lake.finished && elapsed % settings.shipEverySeconds === 0) {
      const options = lake.offers.sort((a, b) => b.reward - a.reward)
      const offer = reserve
        ? options.find((o) => Math.max(...o.need) <= lake.capacity)
        : options.find((o) => o.ready)
      if (reserve && offer && lake.reserve !== offer.id) {
        assert.ok(lake.selectRecipe(offer.id))
        reservations++
      }
      if (offer?.ready) {
        assert.ok(lake.send(offer.id) >= offer.reward)
        shipIncome += offer.reward
      }
    }
    if (lake.stars > routeSec.length) routeSec.push(elapsed)
    if (lake.finished) break
    for (const e of advance()) {
      if (e.type !== 'sale') continue
      assert.equal(e.customerId, paid++)
      if (e.amount) {
        retailSales++
        retailCoins += e.amount
      }
    }
    elapsed += dt
  }
  const bonuses = sum(balance.lake.voyages.map((v) => v.goal.bonus))
  assert.equal(lake.earned, retailCoins + shipIncome + bonuses)
  assert.equal(paid, lake.sales)
  assert.equal(paid, retailSales + lake.delivered + sum(lake.stock))
  assert.deepEqual(Profile.restore(profile.snapshot(), layout).snapshot(), profile.snapshot())
  return {
    view: portrait ? 'portrait' : 'landscape',
    mode,
    workshop: reserve ? 'reserve' : 'manual',
    stars,
    forest,
    lake: {
      seconds: elapsed,
      gameSeconds: lake.time,
      routeSec,
      claims: profile.claimed - forest.claims,
      sales: lake.sales,
      helperSales: lake.helperSales,
      reservations,
      sent: lake.sent,
      delivered: lake.delivered,
      retailSales,
      retailCoins,
      shipIncome,
      bonuses,
      earned: lake.earned,
      coins: lake.coins,
    },
    seconds: forest.seconds + elapsed,
    sales: forest.sales + lake.sales,
  }
}

const scenarios = []
for (const stars of [true, false])
  for (const portrait of [false, true])
    for (const mode of ['manual', 'orders', 'value'] as const)
      for (const reserve of [false, true]) scenarios.push(play(portrait, mode, reserve, stars))

console.table(
  scenarios.map(({ view, mode, workshop, stars, forest, lake, seconds, sales }) => ({
    view,
    mode,
    workshop,
    stars,
    forestSec: forest.seconds,
    drops: forest.drops,
    orders: forest.orders,
    lakeSec: lake.seconds,
    sent: lake.sent,
    seconds,
    sales,
  })),
)
if (!process.argv.includes('--dry-run')) {
  await mkdir('qa/stage5', { recursive: true })
  await writeFile('qa/stage5/strategy.json', JSON.stringify({ settings, scenarios }, null, 2) + '\n')
}
