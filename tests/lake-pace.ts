import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Lake, lakeBalance, type Branch } from '../src/lake'
import { arrange } from '../src/layout'

const strategies = {
  quick: { interval: 2, first: 'wrap', approach: 'Send the first available bouquet.' },
  casual: {
    interval: 20,
    first: 'basket',
    approach: 'Check the shop every 20 s and send the best ready offer.',
  },
  premium: {
    interval: 5,
    first: 'basket',
    approach: 'Wait for large bouquets. Clear excess with small orders.',
  },
  trade: { interval: 10, first: 'retail', approach: 'Sell surplus flowers beyond the next large order.' },
  control: {
    interval: 6,
    first: 'retail',
    approach: 'Retail upgrades first, but always store all varieties.',
  },
  demand: {
    interval: 6,
    first: 'retail',
    approach: 'As in control, but sell new popular stems at 3 in stock and resume storage below 2.',
  },
  returning: { interval: 15, first: 'retail', approach: 'Five minutes of retail, then return to bouquets.' },
} as const
type Strategy = keyof typeof strategies
const limit = 3600
const round = (n: number) => Number(n.toFixed(2))

function play(portrait: boolean, style: Strategy) {
  const lake = new Lake(arrange(portrait))
  const { interval, first } = strategies[style]
  const branches: Branch[] = [...new Set<Branch>([first, 'wrap', 'basket', 'retail'])]
  const priority = (b: Branch) => lake.upgradeCost(b) * (b === first ? 0.65 : 1)
  let spent = 0,
    retailRevenue = 0,
    retailCount = 0,
    demandSales = 0,
    demandBonus = 0,
    toggles = 0,
    maxGap = 0,
    lastAction = 0
  const purchases: { at: number; branch: Branch; level: number; cost: number }[] = []
  const voyages: { at: number; stars: number; delivered: number; earned: number; sent: number }[] = []
  const bouquets: { at: number; id: number; stems: number; price: number }[] = []
  function action() {
    maxGap = Math.max(maxGap, lake.time - lastAction)
    lastAction = lake.time
    if (lake.stars > voyages.length)
      voyages.push({
        at: lake.time,
        stars: lake.stars,
        delivered: lake.delivered,
        earned: lake.earned,
        sent: lake.sent,
      })
  }
  while (lake.time < limit && !lake.finished) {
    const branch = branches.reduce((a, b) => (priority(a) <= priority(b) ? a : b))
    const cost = lake.upgradeCost(branch)
    if (lake.improve(branch)) {
      spent += cost
      purchases.push({ at: lake.time, branch, level: lake.levels[branch], cost })
      action()
    }
    if (lake.finished) break
    const options = lake.offers
      .filter((o) => Math.max(...o.need) <= lake.capacity)
      .sort((a, b) => b.reward - a.reward)
    assert.ok(options.length)
    const desired = options[0]
    const wait = style === 'returning' && lake.time < 300
    lake.keep.forEach((keep, i) => {
      const surplus = lake.stock[i] - desired.need[i]
      const market =
        style === 'demand' && i === lake.demand && lake.stock[i] >= (keep ? 3 : 2) && Number.isFinite(cost)
      const store =
        !wait && !market && !(style === 'trade' && desired.need[i] > 0 && surplus >= (keep ? 2 : 0))
      if (store !== keep) {
        assert.ok(lake.toggle(i))
        toggles++
        action()
      }
    })
    const next = options.find(
      (o) =>
        o.ready &&
        (style !== 'premium' ||
          o === desired ||
          o.need.every((n, i) => lake.stock[i] - n >= Math.min(desired.need[i], lake.stock[i]))),
    )
    if (next && !wait) {
      const prev = lake.delivered
      assert.ok(lake.send(next.id) >= next.reward)
      bouquets.push({ at: lake.time, id: next.id, stems: lake.delivered - prev, price: next.reward })
      action()
    }
    if (!lake.finished) {
      for (const e of lake.tick(interval)) {
        if (e.type === 'sale' && e.amount) {
          retailCount++
          retailRevenue += e.amount
          const base = lakeBalance.retail[lake.levels.retail][e.bed]
          if (e.amount > base) {
            assert.ok(!lake.keep[e.bed])
            assert.equal(e.amount, base * lakeBalance.demandMultiplier)
            demandSales++
            demandBonus += e.amount - base
          }
        }
      }
    }
  }
  const shipped = bouquets.reduce((n, b) => n + b.price, 0)
  const bonuses = lakeBalance.voyages.slice(0, lake.stars).reduce((n, v) => n + v.goal.bonus, 0)
  assert.equal(lake.earned, retailRevenue + shipped + bonuses)
  assert.equal(lake.earned + lakeBalance.bonus, spent + lake.coins)
  assert.equal(lake.sales, retailCount + lake.delivered + lake.stock.reduce((a, b) => a + b))
  const restored = new Lake(arrange(!portrait))
  restored.restore(lake.snapshot())
  restored.restoreExtra(lake.extra())
  assert.deepEqual(restored.extra(), lake.extra())
  assert.equal(restored.demand, lake.demand)
  assert.equal(
    restored
      .extra()
      .specials.flat()
      .reduce((a, b) => a + b),
    demandSales,
  )
  return {
    orientation: portrait ? 'portrait' : 'landscape',
    style,
    completed: lake.finished,
    timeSec: lake.time,
    firstBouquetSec: bouquets[0]?.at ?? null,
    maxActionGapSec: maxGap,
    sent: lake.sent,
    differentRecipes: new Set(bouquets.map((o) => o.id)).size,
    delivered: lake.delivered,
    retailCount,
    demandSales,
    demandBonus,
    flowersPerMinute: round((lake.sales * 60) / lake.time),
    toggles,
    spent,
    earned: lake.earned,
    retailRevenue,
    bouquetRevenue: shipped,
    bonuses,
    coins: lake.coins,
    voyages,
    purchases,
    bouquets,
  }
}

const scenarios = [false, true].flatMap((p) => (Object.keys(strategies) as Strategy[]).map((s) => play(p, s)))
console.table(
  scenarios.map((s) => ({
    view: s.orientation,
    style: s.style,
    min: round(s.timeSec / 60),
    first: s.firstBouquetSec,
    gap: s.maxActionGapSec,
    sent: s.sent,
    recipes: s.differentRecipes,
    stems: s.delivered,
    singles: s.retailCount,
    demandSales: s.demandSales,
    extraCoins: s.demandBonus,
    toggles: s.toggles,
    coins: s.coins,
    ranks: s.voyages.map((v) => v.at).join('/'),
    finalBuy: s.purchases.at(-1)?.at,
  })),
)
if (!process.argv.includes('--dry-run')) {
  await mkdir('qa/stage5', { recursive: true })
  await writeFile('qa/stage5/pace.json', JSON.stringify({ strategies, scenarios }, null, 2) + '\n')
}
assert.ok(
  scenarios.every((s) => s.completed),
  'A lake route failed to finish within an hour',
)
