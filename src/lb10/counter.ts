import { contents } from './bouquet'
import { materialIds, rules } from './catalog'
import { activate, beginJob, finishJob, mill, refill, supply } from './counter-helpers'
import {
  admit,
  candidates,
  decision,
  emptyTray,
  epsilon,
  guestPlan,
  limitFor,
  nextArrival,
  orderId,
  outstanding,
  priceFor,
  recipient,
  settings,
  snapshot,
} from './counter-orders'
import { validatePlan } from './counter-validation'
import type { Action, Outcome, Plan, Run, Sale, Target } from './order'

export type * from './order'
export { canActivate, refillRate } from './counter-helpers'
export { allOrders, canGive, preview } from './counter-orders'
export { validateRun } from './counter-validation'

export function createRun(plan: Plan, attempt = 1): Run {
  validatePlan(plan, attempt)
  const run: Run = {
    plan: snapshot(plan),
    attempt,
    elapsed: 0,
    limit: limitFor(plan),
    maxLost: plan.maxLost,
    additional: [],
    status: 'playing',
    failure: null,
    continued: false,
    next: 0,
    guests: [],
    tray: emptyTray(),
    buckets: plan.buckets.map((b) => ({ ...b, stock: b.capacity, left: 0 })),
    score: {
      served: 0,
      guests: 0,
      lost: 0,
      errors: 0,
      quick: 0,
      streak: 0,
      best: 0,
      sales: 0,
      revenue: 0,
      charm: 0,
      shape: 0,
    },
    receipts: [],
    charges: plan.helpers.map(() => 0),
    activeUsed: false,
    effectLeft: 0,
    missed: [],
    special: plan.special ? 'pending' : 'none',
  }
  admit(run)
  return run
}

function reached(run: Run, goal?: Target) {
  if (!goal) return false
  const { kind, value } = goal
  switch (kind) {
    case 'time':
      return run.elapsed <= value + (run.plan.prep === 'clock' ? settings.clockSeconds : 0) + epsilon
    case 'errors':
    case 'lost':
      return run.score[kind] <= value
    case 'streak':
      return run.score.best >= value
    default:
      return run.score[kind] >= value
  }
}
export const outcome = (run: Run) => ({
  a: reached(run, run.plan.goals[0]),
  b: reached(run, run.plan.goals[1]),
})

function checkEnd(run: Run) {
  const result = decision(run)
  if (result === null) return
  if (result === 'won') run.status = 'won'
  else {
    run.status = 'failed'
    run.failure = result
  }
}

function resume(run: Run) {
  if (run.status !== 'failed' || !run.failure || run.continued) return false
  if (run.failure === 'time') run.limit = run.limit! + settings.continueSeconds
  else {
    const lost = run.failure === 'lost'
    if (lost) run.maxLost += settings.continueMisses
    // Re-offer only unfinished cards. A rescued departure that still leaves
    // enough customers to win doesn't extend the queue.
    let short = run.plan.required - run.score.served - outstanding(run)
    const paid = new Set(run.receipts.map((s) => s.order))
    const missed = run.missed.slice().reverse()
    const count = lost ? missed.length : settings.continueGuests
    for (let i = 0; i < count && (!lost || short > 0); i++) {
      const id = missed[i % missed.length]
      const guest = guestPlan(run, id - 1)
      const orders = guest.orders.filter((_o, index) => !paid.has(orderId(id, index)))
      run.additional.push({ ...guest, orders, at: run.elapsed })
      short -= orders.length
    }
  }
  run.continued = true
  run.status = 'playing'
  run.failure = null
  admit(run)
  checkEnd(run)
  return true
}

function work(run: Run, seconds: number) {
  const t = run.tray
  if (!t.job) return
  t.left -= seconds
  if (t.left <= epsilon) finishJob(run)
}
// Event boundaries make a slow frame, a replay and many short animation
// frames follow the same order of arrivals, expirations and stock refills.
export function advance(run: Run, seconds: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0 || run.status !== 'playing') return
  if (run.tray.special) {
    work(run, seconds)
    return
  }
  while (seconds > epsilon && run.status === 'playing') {
    const { guests, tray, limit, effectLeft } = run
    const dt = Math.min(
      seconds,
      nextArrival(run),
      limit === null ? Infinity : limit - run.elapsed,
      tray.job ? tray.left : Infinity,
      effectLeft || Infinity,
      ...guests.map((g) => (g.special ? Infinity : g.left)),
    )
    refill(run, dt)
    run.elapsed += dt
    seconds -= dt
    for (const g of guests) if (!g.special) g.left = Math.max(0, g.left - dt)
    work(run, dt)
    run.effectLeft = effectLeft > dt + epsilon ? effectLeft - dt : 0
    if (limit !== null && run.elapsed >= limit - epsilon) checkEnd(run)
    for (const g of guests) {
      if (g.special || g.left > epsilon) continue
      // Stop on the first failure. Visitors expiring in that same instant
      // keep their unfinished cards and a fresh clock for a continuation.
      if (run.status !== 'playing') {
        g.left = g.patience
        continue
      }
      run.missed.push(g.id)
      run.score.lost++
      run.score.streak = 0
      run.guests = run.guests.filter((other) => other !== g)
      checkEnd(run)
    }
    admit(run)
  }
}

const ok: Outcome = { ok: true }
const reject = (reason: string): Outcome => ({ ok: false, reason })
function error(run: Run, reason: string): Outcome {
  if (!run.tray.special) {
    run.score.errors++
    run.score.streak = 0
  }
  return reject(reason)
}
function release(run: Run, one: boolean) {
  const t = run.tray
  if (!t.stems.length) return reject('empty')
  if (one && (t.special || t.paper)) return reject('locked')
  if (!t.special)
    do {
      const id = t.stems.pop()
      supply(
        run.buckets.find((b) => b.id === id)!,
        1,
      )
    } while (t.stems.length && !one)
  if (!one || !t.stems.length) run.tray = emptyTray()
  return ok
}
function closeVisit(run: Run, served: boolean) {
  run.guests = run.guests.filter((g) => !g.special)
  run.special = served ? 'served' : 'declined'
  if (run.tray.special) run.tray = emptyTray()
  admit(run)
}
function give(run: Run, id: number, card?: number): Outcome {
  const { tray: t, score } = run
  if (!t.stems.length) return reject('empty')
  const target = run.guests.find((g) => g.id === id)
  if (!target || (card !== undefined && !target.orders.some((o) => o.id === card)))
    return reject('unavailable')
  if (target.special !== t.special) return reject('reserve')
  if (!t.paper) return reject('paper')
  if (!t.ribbon) return reject('ribbon')
  const match = recipient(run, id, card)
  if (!match) return error(run, 'wrong')
  const { guest, order } = match
  const bouquet = structuredClone(order.bouquet)
  if (guest.special) {
    closeVisit(run, true)
    return { ok: true, special: true, guest: id, bouquet }
  }
  const sale: Sale = {
    guest: id,
    order: order.id,
    price: order.price,
    paid: priceFor(run.plan, order),
    ...(order.signature ? { signature: order.signature } : {}),
  }
  run.receipts.push(sale)
  score.served++
  score.best = Math.max(score.best, ++score.streak)
  score.sales += sale.price
  score.revenue += sale.paid
  if (bouquet.charm) score.charm++
  if (bouquet.shape !== 'classic') score.shape++
  if (guest.left + epsilon >= guest.patience * settings.quickFraction) score.quick++
  guest.orders = guest.orders.filter((o) => o.id !== order.id)
  if (!guest.orders.length) {
    score.guests++
    run.guests = run.guests.filter((g) => g.id !== id)
  }
  mill(run, true)
  run.tray = emptyTray()
  checkEnd(run)
  admit(run)
  return { ok: true, guest: id, bouquet, sale: { ...sale } }
}

export function act(run: Run, action: Action): Outcome {
  if (action.type === 'continue') return resume(run) ? ok : reject('unavailable')
  if (run.status !== 'playing') return reject('finished')
  const t = run.tray
  if (action.type === 'decline') {
    if (run.special !== 'waiting') return reject('unavailable')
    closeVisit(run, false)
    return ok
  }
  if (action.type === 'activate') return activate(run) ? ok : reject('unavailable')
  if (t.job) return reject('busy')
  switch (action.type) {
    case 'reserve': {
      if (run.special !== 'waiting' || !run.plan.special?.available) return reject('unavailable')
      if (t.stems.length) return reject('busy')
      t.stems = contents(run.plan.special.bouquet)
      t.special = true
      return ok
    }
    case 'discard':
    case 'undo':
      return release(run, action.type === 'undo')
    case 'stem': {
      if (t.special || t.paper) return reject('locked')
      if (t.stems.length >= rules.maxStems) return reject('full')
      const b = run.buckets.find((item) => item.id === action.id)
      if (!b || !b.stock) return reject('stock')
      const stems = [...t.stems, action.id]
      if (!candidates(run, { ...t, stems }, true).length) return error(run, 'wrong')
      t.stems = stems
      if (b.stock === b.capacity) b.left = b.seconds
      b.stock--
      mill(run, false)
      return ok
    }
    case 'paper': {
      if (!t.stems.length) return reject('empty')
      if (t.paper || !materialIds('paper').includes(action.id)) return reject('locked')
      if (!candidates(run, { ...t, paper: action.id }).length) return error(run, 'wrong')
      t.paper = action.id
      beginJob(run, 'paper')
      return ok
    }
    case 'ribbon': {
      if (!t.paper) return reject('paper')
      if (t.ribbon || !materialIds('ribbon').includes(action.id)) return reject('locked')
      if (!candidates(run, { ...t, ribbon: action.id }).length) return error(run, 'wrong')
      t.ribbon = action.id
      beginJob(run, 'ribbon')
      return ok
    }
    case 'charm': {
      if (!t.paper) return reject('paper')
      if (action.id !== null) {
        if (!materialIds('charm').includes(action.id)) return reject('locked')
        if (!candidates(run, { ...t, charm: action.id }).length) return error(run, 'wrong')
      }
      t.charm = action.id
      return ok
    }
    case 'give':
      return give(run, action.guest, action.order)
    default:
      return reject('unavailable')
  }
}
