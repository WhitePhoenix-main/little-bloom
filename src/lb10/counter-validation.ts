import { actionKey, harmonyRate, ownBase, validBouquet } from './bouquet'
import {
  campaign,
  cap,
  catalog,
  check,
  config,
  kind,
  materialIds,
  natural,
  people,
  rules,
  sum,
  unique,
} from './catalog'
import { availableBoosters } from './boosters'
import { shops } from './equipment'
import { freeShops } from './pavilion'
import { basePrice, nextPart } from './plan'
import type { Bloom } from './profile'
import { activeSeconds, intervals } from './counter-helpers'
import {
  allOrders,
  alternateFace,
  compatible,
  decision,
  epsilon,
  guestPlan,
  limitFor,
  orderId,
  patienceFor,
  priceFor,
  regularCount,
  settings,
} from './counter-orders'
import { freeEvents, type GuestPlan, type OrderPlan, type Plan, type Run } from './order'

const finite = (n: number) => Number.isFinite(n) && n >= 0
const positive = (n: number) => finite(n) && n > epsilon
const label = (s: string) => typeof s === 'string' && s.length > 0
const bonus = (n?: number) => n === undefined || finite(n)
const targets = ['time', 'errors', 'lost', 'streak', 'quick', 'served', 'sales', 'guests', 'charm', 'shape']

function validateGuest(g: GuestPlan, ids: string[]) {
  check(label(g.friend) && finite(g.at) && positive(g.patience), 'Invalid arrival')
  check(
    Array.isArray(g.orders) && g.orders.length && g.orders.length <= settings.maxPerGuest,
    'Invalid order count',
  )
  for (const o of g.orders) {
    check(validBouquet(o.bouquet, ids) && natural(o.price) && bonus(o.bonus), 'Invalid order')
    check(o.signature === undefined || label(o.signature), 'Invalid signature')
  }
}
export function validatePlan(p: Plan, attempt: number) {
  check(
    natural(attempt) &&
      label(p?.id) &&
      natural(p.level) &&
      natural(p.part) &&
      ['forest', 'lake', 'east', 'own'].includes(p.shop),
    'Invalid shift',
  )
  check(
    natural(p.firstWinTargetCoins) &&
      positive(p.targetSeconds) &&
      positive(p.paperSeconds) &&
      positive(p.bowSeconds),
    'Invalid shift values',
  )
  check(
    Array.isArray(p.buckets) && p.buckets.length && p.buckets.length <= rules.maxTypes,
    'Invalid bucket count',
  )
  const ids = p.buckets.map((b) => b.id)
  check(
    unique(ids.map(kind)) &&
      p.buckets.every(
        (b) =>
          catalog.has(b.id) &&
          natural(b.capacity, settings.maxCapacity) &&
          b.capacity > 0 &&
          positive(b.seconds),
      ),
    'Invalid bucket',
  )
  check(
    Array.isArray(p.guests) && p.guests.length && natural(p.seats, settings.maxSeats) && p.seats > 0,
    'Invalid queue',
  )
  for (const g of p.guests) validateGuest(g, ids)
  const total = p.guests.reduce((n, g) => n + g.orders.length, 0)
  check(
    natural(p.required, total) && natural(p.maxLost) && (p.limit === undefined || positive(p.limit)),
    'Invalid objectives',
  )
  check(
    Array.isArray(p.goals) &&
      p.goals.length >= 1 &&
      p.goals.length <= 2 &&
      p.goals.every((g) => g && targets.includes(g.kind) && finite(g.value)),
    'Invalid targets',
  )
  check(
    Array.isArray(p.helpers) &&
      p.helpers.length === 3 &&
      p.helpers.every((x) => natural(x, settings.activeSeconds.length)),
    'Invalid helpers',
  )
  check(p.free === undefined || typeof p.free === 'boolean', 'Invalid free shift')
  check(!p.id.startsWith('free-') || !!p.day, 'Missing free day')
  if (p.day !== undefined) {
    const { index, difficulty: d, event } = p.day
    const free = config.free
    check(
      p.free &&
        p.id === ['free', p.shop, index, d, event ?? 'regular'].join('-') &&
        natural(index) &&
        index > 0 &&
        natural(d, free.seconds.length - 1) &&
        ((index - 1) % free.eventEvery === 0
          ? event !== undefined && freeEvents.includes(event)
          : event === undefined),
      'Invalid free day',
    )
    const [min, max] = free.bouquets[d]
    check(
      p.limit === free.seconds[d] &&
        p.seats === free.seats[d] &&
        p.required === free.minimum[d] &&
        total >= min &&
        total <= max &&
        p.buckets.length === rules.maxTypes &&
        !p.special &&
        !p.firstWinTargetCoins &&
        (event !== 'pairs' || p.guests.every((g) => g.orders.length === 2)),
      'Invalid free day parameters',
    )
  }
  if (p.special !== undefined)
    check(
      label(p.special.friend) &&
        finite(p.special.at) &&
        validBouquet(p.special.bouquet) &&
        typeof p.special.available === 'boolean',
      'Invalid visit',
    )
  check(p.prep === undefined || ['clock', 'cookie', 'basket'].includes(p.prep), 'Invalid preparation')
  check(p.active === undefined || ['bee', 'dew', 'magic'].includes(p.active), 'Invalid booster')
  check([p.bonus, p.refillBonus, p.speedBonus].every(bonus), 'Invalid bonus')
  // Festival mode intentionally shortens patience before the friendship boost.
  check(
    p.patienceBonus === undefined || (Number.isFinite(p.patienceBonus) && p.patienceBonus > -100),
    'Invalid patience multiplier',
  )
}

function sameOrder(a: OrderPlan, b: OrderPlan) {
  const x = a.bouquet,
    y = b.bouquet
  return (
    a.price === b.price &&
    a.signature === b.signature &&
    a.bonus === b.bonus &&
    validBouquet(x) &&
    actionKey(x) === actionKey(y) &&
    x.name === y.name &&
    x.id === y.id &&
    x.main === y.main &&
    x.shape === y.shape
  )
}
function validateLedger(run: Run) {
  const { plan, guests, missed, receipts, score } = run
  check(
    Array.isArray(guests) &&
      guests.length <= settings.maxSeats &&
      regularCount(run) <= plan.seats &&
      allOrders(run).length <= settings.maxOrders,
    'Crowded counter',
  )
  check(
    unique(guests.map((g) => g.lane)) &&
      unique(guests.map((g) => g.id)) &&
      guests.every((g) => natural(g.lane, settings.maxSeats - 1) && g.orders.length),
    'Invalid seat',
  )
  check(
    Array.isArray(missed) && unique(missed) && missed.every((i) => natural(i, run.next) && i > 0),
    'Invalid departures',
  )
  check(Array.isArray(receipts) && unique(receipts.map((r) => r.order)), 'Duplicate receipt')
  check(
    guests.every(
      (g) =>
        typeof g.special === 'boolean' &&
        natural(g.id, run.next) &&
        g.special === (g.id === 0) &&
        !missed.includes(g.id),
    ),
    'Unknown guest',
  )
  const visit = guests.find((g) => g.special)
  check(
    (plan.special ? ['pending', 'waiting', 'declined', 'served'] : ['none']).includes(run.special) &&
      !!visit === (run.special === 'waiting'),
    'Invalid visit state',
  )
  if (visit)
    check(
      visit.friend === plan.special!.friend &&
        !visit.left &&
        !visit.patience &&
        visit.orders.length === 1 &&
        visit.orders[0].id === 0 &&
        sameOrder(visit.orders[0], { price: 0, bouquet: plan.special!.bouquet }),
      'Invalid special guest',
    )
  const sales = new Map(receipts.map((r) => [r.order, r]))
  let served = 0,
    complete = 0,
    base = 0,
    paid = 0,
    shape = 0,
    charm = 0
  for (let id = 1; id <= run.next; id++) {
    const source = guestPlan(run, id - 1)
    const guest = guests.find((g) => g.id === id)
    const patience = patienceFor(plan, source.patience)
    if (guest)
      check(
        (guest.friend === source.friend || alternateFace(run, id - 1, guest.friend)) &&
          guest.patience === patience &&
          positive(guest.left) &&
          guest.left <= patience,
        'Invalid patience',
      )
    let open = 0
    source.orders.forEach((order, i) => {
      const key = orderId(id, i)
      const sale = sales.get(key)
      if (!sale) {
        if (guest) {
          const card = guest.orders[open]
          check(card?.id === key && sameOrder(card, order), 'Invalid card')
        }
        open++
        return
      }
      check(
        sale.guest === id &&
          sale.signature === order.signature &&
          sale.price === order.price &&
          sale.paid === priceFor(plan, order),
        'Invalid receipt',
      )
      served++
      base += sale.price
      paid += sale.paid
      if (order.bouquet.charm) charm++
      if (order.bouquet.shape !== 'classic') shape++
    })
    if (!open) complete++
    check(guest ? open === guest.orders.length : missed.includes(id) === !!open, 'Missing guest')
  }
  check(
    receipts.length === served &&
      score.served === served &&
      score.guests === complete &&
      score.lost === missed.length,
    'Invalid counts',
  )
  check(
    natural(score.sales) && score.sales === base && natural(score.revenue) && score.revenue === paid,
    'Invalid sales',
  )
  check(
    natural(score.errors) &&
      natural(score.best, served) &&
      natural(score.streak, score.best) &&
      natural(score.quick, served) &&
      score.charm === charm &&
      score.shape === shape,
    'Invalid score',
  )
}
function validateTray(run: Run) {
  const t = run.tray
  check(
    typeof t.special === 'boolean' && Array.isArray(t.stems) && t.stems.length <= rules.maxStems,
    'Invalid tray',
  )
  check(t.paper === null || materialIds('paper').includes(t.paper), 'Invalid paper')
  check(t.ribbon === null || materialIds('ribbon').includes(t.ribbon), 'Invalid ribbon')
  check(t.charm === null || materialIds('charm').includes(t.charm), 'Invalid charm')
  check((!t.paper || t.stems.length) && ((!t.ribbon && !t.charm) || t.paper), 'Invalid assembly')
  check(
    t.job === null
      ? t.left === 0 && t.duration === 0
      : positive(t.left) &&
          t.left <= t.duration &&
          positive(t.duration) &&
          ((t.job === 'paper' && t.paper && !t.ribbon && !t.charm) || (t.job === 'ribbon' && t.ribbon)),
    'Invalid job',
  )
  if (t.special)
    check(
      run.special === 'waiting' && run.plan.special?.available && compatible(t, run.plan.special.bouquet),
      'Invalid reserve',
    )
  else if (t.stems.length) {
    // A guest may leave while we are wrapping. The work remains on the
    // table and can still be discarded, or given to another matching guest.
    check(
      run.plan.guests.some((g) => g.orders.some((o) => compatible(t, o.bouquet, !t.paper))),
      'Unknown bouquet',
    )
  }
}
export function validateRun(run: Run): Run {
  const { plan, attempt, buckets, additional } = run
  validatePlan(plan, attempt)
  check(typeof run.continued === 'boolean' && finite(run.elapsed), 'Invalid elapsed time')
  const limit = limitFor(plan)
  check(
    run.limit === limit ||
      (run.continued && limit !== null && run.limit === limit + settings.continueSeconds),
    'Invalid limit',
  )
  check(run.limit === null || run.elapsed <= run.limit + epsilon, 'Overtime')
  check(
    run.maxLost === plan.maxLost || (run.continued && run.maxLost === plan.maxLost + settings.continueMisses),
    'Invalid departure limit',
  )
  check(
    Array.isArray(additional) &&
      (run.continued
        ? run.limit !== limit
          ? !additional.length && run.maxLost === plan.maxLost
          : run.maxLost !== plan.maxLost
            ? additional.length <= run.missed.length
            : additional.length === settings.continueGuests
        : !additional.length),
    'Invalid extension',
  )
  for (const g of additional) {
    validateGuest(
      g,
      plan.buckets.map((b) => b.id),
    )
    check(
      run.missed.some((id) => {
        const source = plan.guests[id - 1]
        return (
          source?.friend === g.friend &&
          source.patience === g.patience &&
          g.orders.every((order) => source.orders.some((o) => sameOrder(order, o)))
        )
      }),
      'Invalid replacement',
    )
  }
  check(natural(run.next, plan.guests.length + additional.length) && run.next > 0, 'Invalid queue position')
  check(
    ['playing', 'failed', 'won'].includes(run.status) &&
      (run.status === 'failed'
        ? !plan.free && ['lost', 'time', 'served'].includes(run.failure!)
        : run.failure === null),
    'Invalid shift status',
  )
  check(Array.isArray(buckets) && buckets.length === plan.buckets.length, 'Missing buckets')
  buckets.forEach((b, i) => {
    const source = plan.buckets[i]
    check(
      b.id === source.id &&
        b.seconds === source.seconds &&
        b.capacity === source.capacity &&
        natural(b.stock, b.capacity),
      'Invalid stock',
    )
    check(
      b.stock === b.capacity ? b.left === 0 : positive(b.left) && b.left <= b.seconds + epsilon,
      'Invalid refill',
    )
  })
  check(
    Array.isArray(run.charges) &&
      run.charges.length === plan.helpers.length &&
      intervals(plan).every((n, i) => natural(run.charges[i], n)),
    'Invalid helper charge',
  )
  check(
    typeof run.activeUsed === 'boolean' &&
      (!run.activeUsed || plan.active) &&
      finite(run.effectLeft) &&
      run.effectLeft <= (run.activeUsed ? activeSeconds(plan) : 0),
    'Invalid active effect',
  )
  validateLedger(run)
  validateTray(run)
  const result = decision(run)
  check(
    run.status === 'failed'
      ? result === run.failure
      : run.status === 'won'
        ? result === 'won'
        : result === null && regularCount(run) > 0,
    'Unconfirmed shift result',
  )
  return run
}

// The standalone counter can also run short arbitrary queues. A persisted
// attempt must be payable in the profile that owns it after the last sale.
export function validateSession(p: Bloom, run: Run) {
  validateRun(run)
  const { plan, attempt } = run
  const { level, part, shop, guests, firstWinTargetCoins, special } = plan
  check(attempt === p.attempts && attempt > p.lastSettlement, 'Invalid attempt')
  check(
    plan.buckets.every((b) => p.garden.known.includes(b.id)),
    'Locked bucket',
  )
  const available = availableBoosters(p)
  check(
    (!plan.prep || available.includes(plan.prep)) && (!plan.active || available.includes(plan.active)),
    'Locked booster',
  )
  check(
    guests.every((g) => Object.hasOwn(config.service.meet, g.friend)),
    'Unknown friend',
  )
  if (special)
    check(
      !plan.free &&
        part === config.social.visitPart &&
        people.visits.some(
          (v) =>
            v.level === level &&
            v.friend === special.friend &&
            special.bouquet.bySlot.length === 1 &&
            special.bouquet.main === v.request &&
            special.available === p.garden.known.includes(v.request),
        ),
      'Unknown visit',
    )
  const orders = guests.flatMap((g) => g.orders)
  check(
    plan.goals.every((g) => g && natural(g.value)),
    'Invalid goal amount',
  )
  check(
    orders.every(
      (o) =>
        !o.signature ||
        (plan.free &&
          shop === 'own' &&
          o.signature === o.bouquet.id &&
          p.display.entries.some((e) => e.bouquet.id === o.signature)),
    ),
    'Invalid signature reference',
  )
  const total = sum(orders.map((o) => o.price))
  const paid = sum(orders.map((o) => priceFor(plan, o)))
  check(
    natural(total) && natural(paid) && paid >= total && Number.isSafeInteger(paid + p.coins),
    'Invalid plan payment',
  )
  if (plan.free) {
    const expected = shop === 'own' ? campaign.length : (shops.indexOf(shop) + 1) * rules.chapterSize
    check(
      freeShops(p).includes(shop) &&
        level === expected &&
        part === 0 &&
        !firstWinTargetCoins &&
        !run.continued &&
        !campaign.some((l) => l.shifts.some((s) => s.id === plan.id)),
      'Locked free shop',
    )
    if (plan.day)
      check(
        orders.every((o) =>
          shop === 'own'
            ? o.price === ownBase(o.bouquet) && o.bonus === harmonyRate(o.bouquet)
            : o.price === basePrice(shops.indexOf(shop), o.bouquet) && !o.bonus,
        ),
        'Invalid free prices',
      )
    return
  }
  const shift = campaign[level - 1]?.shifts[part]
  check(
    shift &&
      natural(level, cap(p.cleared)) &&
      natural(part) &&
      shift.id === plan.id &&
      shift.shop === shop &&
      (p.marks[plan.id] || part === nextPart(p, level)) &&
      firstWinTargetCoins === shift.firstWinTargetCoins &&
      plan.targetSeconds === shift.targetSeconds &&
      total <= firstWinTargetCoins,
    'Locked shift',
  )
}
