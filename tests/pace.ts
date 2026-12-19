import { mkdir, writeFile } from 'node:fs/promises'
import { arrange } from '../src/layout'
import { Game } from '../src/sim'

// Keep player assumptions separate from the game's balance. In every scenario
// the only way to earn coins is to play the same simulation the browser runs.
const settings = {
  deadlineSec: 60 * 60,
  sampleSec: 0.5,
  styles: {
    active: { checkSec: 0.5, bonusesSec: 0.5 },
    casual: { checkSec: 3, bonusesSec: 30 },
    passive: { checkSec: 8, bonusesSec: null },
  },
}
const routes = ['daisies-first', 'tulips-first'] as const
type Route = (typeof routes)[number]
type Style = keyof typeof settings.styles
type Item = number | 'speed' | 'hire' | 'auto'
type Purchase = { at: number; gapSec: number; item: Item; level?: number; cost: number; rank: number }
const round = (n: number) => Math.round(n * 10) / 10

// Pick a savings target before checking the wallet. Otherwise a cheaper option
// would always win and the two intended opening choices could collapse into one.
function nextItem(game: Game, route: Route): Item | undefined {
  if (!game.beds[1].level) {
    if (route === 'daisies-first' && game.beds[0].level === 1) return 0
    return 1
  }
  const beds = game.beds.map((_, i) => i).sort((a, b) => game.cost(a) - game.cost(b))
  const early = beds.filter((i) => game.beds[i].level === 1)
  const plan: Item[] = [...early, 'speed', 'hire', ...(game.beds[2].level ? [] : [2]), 'auto', ...beds]
  return plan.find((item) => Number.isFinite(game.cost(item)))
}

function play(portrait: boolean, route: Route, style: Style) {
  const game = new Game(arrange(portrait))
  const { checkSec, bonusesSec } = settings.styles[style]
  const purchases: Purchase[] = []
  const salesByBed = game.beds.map(() => 0)
  const ranks = [{ rank: game.rank, at: game.time }]
  const customers = new Set<number>()
  let plantings = 0,
    waterings = 0,
    accepted = 0,
    lastActionSec = 0,
    maxActionGapSec = 0,
    spent = 0
  const fulfilled: { order: number; at: number }[] = []
  let firstSaleSec: number | null = null,
    lastSaleSec = 0,
    maxSaleGapSec = 0
  let salesBeforeHire = 0

  while (game.time < settings.deadlineSec && !game.complete) {
    if (game.time % checkSec === 0) {
      const actions = purchases.length + plantings + waterings + accepted
      const item = nextItem(game, route)
      if (item !== undefined && game.coins >= game.cost(item)) {
        const cost = game.cost(item)
        const ok = typeof item === 'number' ? game.upgrade(item) : game.buy(item)
        if (!ok) throw new Error('Rejected an available purchase: ' + item)
        spent += cost
        purchases.push({
          at: game.time,
          gapSec: game.time - (purchases.at(-1)?.at ?? 0),
          item,
          level: typeof item === 'number' ? game.beds[item].level : undefined,
          cost,
          rank: game.rank,
        })
      }
      if (game.rank !== ranks.at(-1)!.rank) ranks.push({ rank: game.rank, at: game.time })
      if (!game.complete && !game.auto) {
        game.beds.forEach((bed, i) => {
          if (bed.level && bed.phase === 'empty' && game.plant(i)) plantings++
        })
      }
      if (!game.complete && bonusesSec && game.time % bonusesSec === 0) {
        if (game.order === null) {
          const offer = game.availableOrders[0]
          if (offer !== undefined && game.accept(offer)) accepted++
        }
        if (game.dew > 0) {
          const crops = game.beds
            .map((_, i) => i)
            .filter((i) => game.beds[i].phase !== 'empty' && !game.beds[i].dew)
            .sort((a, b) => game.need(b) - game.need(a) || game.price(b) - game.price(a))
          if (crops.some((i) => game.water(i))) waterings++
        }
      }
      if (actions !== purchases.length + plantings + waterings + accepted) {
        maxActionGapSec = Math.max(maxActionGapSec, game.time - lastActionSec)
        lastActionSec = game.time
      }
      if (game.complete) break
    }

    for (const event of game.tick(settings.sampleSec)) {
      if (event.type !== 'sale') continue
      if (customers.has(event.customerId)) throw new Error('Duplicate payment: ' + event.customerId)
      customers.add(event.customerId)
      salesByBed[event.bed]++
      if (!game.hired) salesBeforeHire++
      const paid = game.customers.find((c) => c.id === event.customerId)?.paidAt ?? game.time
      firstSaleSec ??= round(paid)
      maxSaleGapSec = Math.max(maxSaleGapSec, paid - lastSaleSec)
      lastSaleSec = paid
    }
    if (game.ordersDone.length > fulfilled.length)
      fulfilled.push({ order: game.ordersDone[fulfilled.length], at: round(lastSaleSec) })
  }

  if (game.earned !== game.coins + spent || game.sales !== customers.size)
    throw new Error('Ledger mismatch in ' + route + '/' + style)
  const when = (item: Item) => purchases.find((p) => p.item === item)?.at ?? null
  const hireSec = when('hire')
  const sales = customers.size
  return {
    orientation: portrait ? 'portrait' : 'landscape',
    route,
    style,
    completed: game.complete,
    timeSec: game.time,
    firstSaleSec,
    firstPurchaseSec: purchases[0]?.at ?? null,
    tulipsSec: when(1),
    lavenderSec: when(2),
    hireSec,
    autoSec: when('auto'),
    maxPurchaseGapSec: Math.max(
      0,
      ...purchases.map((p) => p.gapSec),
      game.time - (purchases.at(-1)?.at ?? 0),
    ),
    maxSaleGapSec: round(Math.max(maxSaleGapSec, game.time - lastSaleSec)),
    maxActionGapSec: Math.max(maxActionGapSec, game.time - lastActionSec),
    sales,
    helperSales: game.helperSales,
    salesByBed,
    salesPerMinute: round((60 * sales) / game.time),
    beforeHirePerMinute: hireSec ? round((60 * salesBeforeHire) / hireSec) : null,
    afterHirePerMinute:
      hireSec && hireSec < game.time ? round((60 * (sales - salesBeforeHire)) / (game.time - hireSec)) : null,
    orders: game.ordersDone.length,
    lastOrderSec: fulfilled.at(-1)?.at ?? null,
    fulfilled,
    accepted,
    waterings,
    plantings,
    spent,
    earned: game.earned,
    coins: game.coins,
    ranks,
    purchases,
  }
}

const scenarios = [false, true].flatMap((portrait) =>
  routes.flatMap((route) =>
    (Object.keys(settings.styles) as Style[]).map((style) => play(portrait, route, style)),
  ),
)
console.table(
  scenarios.map((s) => ({
    view: s.orientation,
    route: s.route,
    style: s.style,
    complete: s.completed,
    minutes: round(s.timeSec / 60),
    tulips: s.tulipsSec,
    lavender: s.lavenderSec,
    hire: s.hireSec,
    auto: s.autoSec,
    maxGap: s.maxPurchaseGapSec,
    salesPerMin: s.salesPerMinute,
    orders: s.orders,
    lastOrder: s.lastOrderSec,
    endGap: s.lastOrderSec ? round(s.timeSec - s.lastOrderSec) : null,
    dew: s.waterings,
    plants: s.plantings,
  })),
)
if (!process.argv.includes('--dry-run')) {
  await mkdir('qa/stage5/forest', { recursive: true })
  await writeFile('qa/stage5/forest/pace.json', JSON.stringify({ settings, scenarios }, null, 2) + '\n')
}
if (scenarios.some((s) => !s.completed)) {
  throw new Error('A simulated route failed to finish within one hour')
}
