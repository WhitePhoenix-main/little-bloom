import { balance, type Bed } from './shop'
import type { Bear, Bee, Customer } from './sim'

// Coordinates, headings, ranks and decorations are derived when the scene opens.
export type Point = 'home' | 'counter' | 'first' | 'second' | 'entry' | 'exit' | number
export type MotionState = {
  part: 'rest' | 'turnOut' | 'walk' | 'turnIn'
  from: Point
  to: Point
  progress: number
  delay: number
  distance: number
}
type Worker<W extends Bear | Bee> = Pick<W, 'phase' | 'target' | 'flower' | 'progress'> & {
  enriched: boolean
}
export type GameState = {
  steps: number
  fraction: number
  coins: number
  earned: number
  sales: number
  harvests?: number
  basketLevel?: number
  bouquetStems?: number
  helperSales: number
  speed: boolean
  hired: boolean
  auto: boolean
  backlog: boolean
  dew: number
  beds: Bed[]
  order: number | null
  ordersDone: number[]
  remaining: number[][]
  bear: Worker<Bear> & { motion: MotionState }
  helper: Worker<Bee>
  customers: (Pick<Customer, 'id' | 'flower' | 'paidAt'> & { motion: MotionState })[]
}

function check(valid: unknown, field: string): asserts valid {
  if (!valid) throw new Error('Invalid game state: ' + field)
}
const range = (n: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  Number.isFinite(n) && n >= min && n <= max
const count = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max
const list = (a: unknown[], length: number) => Array.isArray(a) && a.length === length

function checkShop(s: GameState, time: number, durations: number[], extra: number) {
  check(
    count(s.coins) && count(s.earned) && count(s.sales, s.steps) && count(s.helperSales, s.sales),
    'ledger',
  )
  check(count(s.dew, balance.dew.capacity), 'dew')
  check(
    [s.auto, s.speed, s.hired, s.backlog].every((b) => typeof b === 'boolean'),
    'upgrades',
  )
  check(list(s.beds, balance.beds.length), 'beds')
  for (const [i, b] of s.beds.entries()) {
    const { prices } = balance.beds[i]
    const seconds = durations[i]
    check(count(b.level, prices.length), 'bed level')
    check(i === 0 ? b.level > 0 : !b.level || s.beds[i - 1].level > 0, 'bed unlock')
    check(typeof b.dew === 'boolean' && range(b.readyAt) && range(b.progress, 0, 1), 'plant')
    if (b.phase === 'empty') {
      check(!s.auto && !b.dew && !b.readyAt && b.remaining === 0 && !b.progress, 'empty bed')
      continue
    }
    check(b.level && b.readyAt > 0 && range(b.remaining, 0, seconds + 1e-8), 'growth timer')
    if (b.phase === 'ready') check(b.readyAt <= time + 1e-9 && !b.remaining && b.progress === 1, 'ready bed')
    else
      check(
        b.phase === 'growing' &&
          b.remaining > 0 &&
          Math.abs(b.readyAt - time - b.remaining) < 1e-8 &&
          Math.abs(b.progress - (1 - b.remaining / seconds)) < 1e-8,
        'growing bed',
      )
  }
  if (s.hired || s.backlog) check(s.beds[1].level > 0, 'hiring')
  if (s.auto) check(s.hired, 'automatic planting')

  const orders = balance.orders.length
  check(list(s.remaining, orders) && Array.isArray(s.ordersDone) && s.ordersDone.length <= orders, 'orders')
  const done = new Set(s.ordersDone)
  check(
    done.size === s.ordersDone.length && s.ordersDone.every((i) => count(i, orders - 1)),
    'completed orders',
  )
  check(s.order === null || (count(s.order, orders - 1) && !done.has(s.order)), 'active order')
  let minimumSales = 0
  for (const [id, { need }] of balance.orders.entries()) {
    const row = s.remaining[id]
    check(list(row, need.length) && need.every((n, i) => count(row[i], n)), 'order quantity')
    check(done.has(id) === !row.some(Boolean), 'order reward')
    for (const [i, n] of need.entries()) minimumSales += Math.ceil((n - row[i]) / balance.dew.multiplier)
    if (s.order === id || need.some((n, i) => n !== row[i]))
      check(
        need.every((n, i) => !n || s.beds[i].level),
        'order availability',
      )
  }
  const stems = s.bouquetStems === undefined ? 0 : s.bouquetStems
  check(s.harvests === undefined || count(s.harvests, s.steps - s.sales), 'harvests')
  const maxCuts = s.sales + (s.harvests ?? 0) + 2 + s.beds.filter((b) => b.phase === 'ready').length
  check(
    count(
      stems,
      maxCuts *
        Math.max(
          balance.shifts.basket,
          (balance.shifts.stemsAtHarvest + balance.shifts.handCutExtra + extra) *
            (s.basketLevel ? balance.dew.multiplier : 1),
        ),
    ),
    'bouquet stems',
  )
  check(minimumSales <= s.sales + stems, 'order history')
}

function checkMotion(m: MotionState) {
  check(['rest', 'turnOut', 'walk', 'turnIn'].includes(m.part) && range(m.distance), 'motion')
  check(range(m.progress, 0, 1) && m.progress < 1 && (m.part !== 'rest' || !m.progress), 'route progress')
  check(range(m.delay, 0, balance.queueDelay) && (!m.delay || (m.part === 'turnOut' && !m.progress)), 'delay')
  check(m.from !== m.to || m.part === 'rest', 'route')
}

const open = (s: GameState, i: Point | null): i is number =>
  typeof i === 'number' && count(i, s.beds.length - 1) && !!s.beds[i].level

// Walking and turning are parts of the same route. A completed route stays at
// its destination throughout picking, waiting or handing over the flower.
function checkRoute(s: GameState) {
  const { motion: m, phase, progress, target } = s.bear
  checkMotion(m)
  const home = m.to === 'home',
    till = m.to === 'counter'
  check(!m.delay, 'bear delay')
  if (home) check(m.from === 'home' || m.from === 'counter', 'return home')
  else if (till) check(open(s, m.from) && target === m.from, 'route to counter')
  else check(open(s, m.to) && target === m.to && (m.from === 'home' || m.from === 'counter'), 'route to bed')
  if (m.part === 'rest') {
    check(
      home ? phase === 'idle' : till ? phase === 'wait' || phase === 'give' : phase === 'pick',
      'bear action',
    )
  } else {
    const walking = home ? 'toHome' : till ? 'toCounter' : 'toBed'
    check(phase === (m.part === 'walk' ? walking : 'turn') && progress === m.progress, 'bear movement')
  }
  return home ? 'home' : till ? 'counter' : 'bed'
}

function checkWorkers(s: GameState) {
  const { bear, helper } = s
  const destination = checkRoute(s)
  check(
    ['idle', 'toBed', 'pick', 'return', 'wait', 'deliver', 'give', 'home'].includes(helper.phase),
    'bee action',
  )
  check(s.hired || (helper.phase === 'idle' && !s.helperSales), 'missing helper')
  const reservations = new Set<number>()
  for (const w of [bear, helper]) {
    const { phase, target, flower, progress, enriched } = w
    check(range(progress, 0, 1) && (progress < 1 || (w === bear && phase === 'pick')), 'worker progress')
    if (phase === 'idle' || phase === 'wait') check(!progress, 'stationary worker')
    check(typeof enriched === 'boolean' && (!enriched || flower !== null), 'enriched flower')
    if (w === bear ? destination === 'home' : phase === 'home' || phase === 'idle') {
      check(target === null && flower === null, 'worker at home')
      continue
    }
    check(open(s, target), 'worker target')
    const picking = w === bear ? destination === 'bed' : phase === 'toBed' || phase === 'pick'
    const contact = progress >= balance.contact
    const reserved = picking && !(phase === 'pick' && contact)
    if (reserved) {
      check(s.beds[target].phase === 'ready' && !reservations.has(target), 'reserved flower')
      reservations.add(target)
    }
    check(flower === (reserved || (phase === 'give' && contact) ? null : target), 'carried flower')
  }
  check(destination !== 'counter' || !['deliver', 'give'].includes(helper.phase), 'shared counter')
}

function checkCustomers(s: GameState, time: number) {
  const { customers, bear, helper } = s
  check(
    Array.isArray(customers) && customers.length >= 2 && customers.length <= Math.min(4, s.sales + 2),
    'queue',
  )
  const seller = [bear, helper].find((w) => w.phase === 'give')
  // An old handoff may resume on either side of payment. Putting flowers
  // away in the garden uses the same gesture, without a customer receipt.
  const paid = seller !== undefined && seller.progress >= balance.contact && customers[0].paidAt !== null
  const first = s.sales - Number(paid)
  // The scene has two models per species. Never admit a queue that cannot be drawn.
  for (const parity of [0, 1])
    check(customers.filter((c) => c.id % 2 === parity).length <= 2, 'queue capacity')
  for (const [i, { motion: m, id, paidAt, flower }] of customers.entries()) {
    checkMotion(m)
    check(
      count(id) && (i < 2 ? id === first + i : id < (i === 2 ? first : customers[i - 1].id)),
      'customer id',
    )
    const to = i === 0 ? 'first' : i === 1 ? 'second' : 'exit'
    const from = first === 0 ? to : i === 0 ? 'second' : i === 1 ? 'entry' : 'first'
    check(m.from === from && m.to === to, 'queue route')
    if (i >= 2) check(m.part !== 'rest' && !m.delay, 'departing customer')
    else if (seller || helper.phase === 'deliver') check(m.part === 'rest', 'moving buyer')
    if (i >= 2 || (i === 0 && paid)) {
      check(paidAt !== null && range(paidAt, 0, time) && open(s, flower), 'payment')
      if (i === 0) check(flower === seller?.target, 'handoff')
    } else check(paidAt === null && flower === null, 'unpaid buyer')
  }
}

export function validateGameState(
  raw: unknown,
  hz: number,
  durations = balance.beds.map((b) => b.seconds),
  extra = 0,
  basketLevels = balance.shifts.basketUpgrades.length,
): asserts raw is GameState {
  check(raw && typeof raw === 'object', 'snapshot')
  const s = raw as GameState
  check(s.basketLevel === undefined || count(s.basketLevel, basketLevels), 'basket level')
  // Rounding near a frame boundary can leave a tiny negative remainder.
  check(count(s.steps) && range(s.fraction, -1.01e-9, 1) && s.fraction < 1, 'clock')
  checkShop(s, s.steps / hz, durations, extra)
  checkWorkers(s)
  checkCustomers(s, s.steps / hz)
}
