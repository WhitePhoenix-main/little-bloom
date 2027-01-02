import { actionKey, amount, bouquet, contents, type Bouquet } from './bouquet'
import { campaign, config, studio } from './catalog'
import type { Failure, Guest, Order, OrderPlan, Plan, Run, Tray } from './order'

export const settings = config.counter
export const epsilon = 1e-8
export const emptyTray = (): Tray => ({
  stems: [],
  paper: null,
  ribbon: null,
  charm: null,
  job: null,
  left: 0,
  duration: 0,
  special: false,
})

export const allOrders = (run: Run) => run.guests.flatMap((g) => g.orders)
export const regularCount = (run: Run) => run.guests.reduce((n, g) => n + Number(!g.special), 0)
export const guestPlan = (run: Run, index: number) =>
  run.plan.guests[index] ?? run.additional[index - run.plan.guests.length]
export const patienceFor = (plan: Plan, base: number) =>
  (base * (100 + (plan.patienceBonus ?? 0) + (plan.prep === 'cookie' ? settings.cookiePercent : 0))) / 100
export const priceFor = (plan: Plan, order: OrderPlan) =>
  amount(
    order.price,
    plan.bonus ?? 0,
    order.bonus ?? 0,
    order.signature ? studio.price.signature : 0,
    plan.prep === 'basket' ? settings.basketPercent : 0,
  )
export const limitFor = (plan: Plan) =>
  plan.limit === undefined ? null : plan.limit + (plan.prep === 'clock' ? settings.clockSeconds : 0)
export const orderId = (guest: number, index: number) => (guest - 1) * settings.maxPerGuest + index + 1

export function outstanding(run: Run) {
  let total = run.guests.reduce((n, g) => n + (g.special ? 0 : g.orders.length), 0)
  for (let i = run.next; i < run.plan.guests.length + run.additional.length; i++)
    total += guestPlan(run, i).orders.length
  return total
}
// The same rule judges live events and a restored shift. The authored target
// duration is a pacing estimate. Only an explicit limit ends a timed shift.
export function decision(run: Run): 'won' | Failure | null {
  const { plan, score } = run
  const done = run.next === plan.guests.length + run.additional.length && !regularCount(run)
  const timeout = run.limit !== null && run.elapsed >= run.limit - epsilon
  if (!plan.free) {
    if (score.lost > run.maxLost) return 'lost'
    if (score.served + outstanding(run) < plan.required) return 'served'
    if (timeout && score.served < plan.required) return 'time'
  }
  return done || timeout ? 'won' : null
}

// Normalize once over the WHOLE queue, including future refills. If a
// signature collides with an ordinary order, show and pay for the displayed
// signature everywhere. Ties use the first entry in the supplied seed order.
export function snapshot(plan: Plan) {
  const copy = structuredClone(plan)
  const recipes = new Map<string, OrderPlan>()
  for (const g of copy.guests)
    for (const o of g.orders) {
      const key = actionKey(o.bouquet),
        seen = recipes.get(key)
      if (!seen || (!seen.signature && o.signature)) recipes.set(key, o)
    }
  for (const g of copy.guests) g.orders = g.orders.map((o) => recipes.get(actionKey(o.bouquet))!)
  return copy
}

// Serving a later ticket can leave the same character at the counter when
// their next order arrives. Cast only the arriving visitor, never a seated
// one. The plan and the ledger of replacement orders stay unchanged.
const { meet, reunions } = config.service
function scripted(plan: Plan, index: number) {
  if (!index) return true
  if (plan.free || index >= plan.guests.length) return false
  const chapter = campaign[plan.level - 1]
  return (
    !!reunions[plan.id as keyof typeof reunions]?.[index] ||
    (chapter?.shifts[plan.part]?.id === plan.id && !!chapter.event && index === plan.guests.length - 1)
  )
}
function reserved(run: Run, friend: string) {
  return run.plan.guests.some((g, i) => i >= run.next && g.friend === friend && scripted(run.plan, i))
}
function availableFace(run: Run, index: number, friend: string) {
  return (
    !run.guests.some((g) => g.id !== index + 1 && g.friend === friend) &&
    !(run.special === 'pending' && run.plan.special?.friend === friend) &&
    !reserved(run, friend)
  )
}
export function alternateFace(run: Run, index: number, friend: string) {
  return (
    !scripted(run.plan, index) &&
    Object.hasOwn(meet, friend) &&
    meet[friend as keyof typeof meet] <= run.plan.level &&
    availableFace(run, index, friend)
  )
}
function incomingFace(run: Run, friend: string) {
  const { plan, next, guests } = run
  if (scripted(plan, next)) {
    // At ceremonies the lead returns for the last order. Wait only for an
    // unfinished regular order, never for a personal visit left unattended.
    return guests.some((g) => !g.special && g.friend === friend) ? undefined : friend
  }
  if (availableFace(run, next, friend)) return friend
  const candidates = Object.keys(meet).filter((id) => alternateFace(run, next, id))
  const near = plan.guests.slice(Math.max(0, next - plan.seats), next + plan.seats)
  const fresh = candidates.filter((id) => !near.some((g) => g.friend === id))
  const pool = fresh.length ? fresh : candidates
  // Custom queues may have fewer known characters than seats.
  return pool.length ? pool[(run.attempt + next) % pool.length] : friend
}
function seat(run: Run, special: boolean) {
  const { plan } = run
  const lane = Array.from({ length: settings.maxSeats }, (_, i) => i).find(
    (i) => !run.guests.some((g) => g.lane === i),
  )
  if (lane === undefined) return false
  if (special) {
    const visit = plan.special!
    // A personal visit can arrive during the lead's first order or before
    // that character's scripted reunion. Only the visit waits its turn.
    if (run.guests.some((g) => g.friend === visit.friend) || reserved(run, visit.friend)) return false
    run.special = 'waiting'
    run.guests.push({
      id: 0,
      lane,
      friend: visit.friend,
      orders: [{ id: 0, bouquet: visit.bouquet, price: 0 }],
      patience: 0,
      left: 0,
      special: true,
    })
    return true
  }
  const guest = guestPlan(run, run.next)
  if (!guest || allOrders(run).length + guest.orders.length > settings.maxOrders) return false
  const friend = incomingFace(run, guest.friend)
  if (!friend) return false
  const id = ++run.next
  const patience = patienceFor(plan, guest.patience)
  const orders = guest.orders.map((o, i) => ({ ...o, id: orderId(id, i) }))
  run.guests.push({ id, lane, friend, orders, patience, left: patience, special: false })
  return true
}
export function admit(run: Run) {
  if (run.status !== 'playing' || run.tray.special) return
  const { plan } = run
  if (
    run.special === 'pending' &&
    plan.special!.at <= run.elapsed + epsilon &&
    allOrders(run).length < settings.maxOrders
  )
    seat(run, true)
  while (regularCount(run) < plan.seats) {
    const incoming = guestPlan(run, run.next)
    if (!incoming || (incoming.at > run.elapsed + epsilon && regularCount(run) > 0) || !seat(run, false))
      break
  }
}
export function nextArrival(run: Run) {
  const { plan, elapsed } = run
  if (run.guests.length === settings.maxSeats) return Infinity
  let next = Infinity
  const incoming = guestPlan(run, run.next)
  const space = settings.maxOrders - allOrders(run).length
  // A deferred visit already due must not mask a later regular arrival.
  if (
    incoming &&
    incoming.at > elapsed + epsilon &&
    incoming.orders.length <= space &&
    regularCount(run) < plan.seats
  )
    next = incoming.at - elapsed
  if (space > 0 && run.special === 'pending' && plan.special!.at > elapsed + epsilon)
    next = Math.min(next, plan.special!.at - elapsed)
  return next
}

// No guest or order ID is bound to the tray. The same multiset predicate is
// used for every intermediate choice, including the automatic workshop.
export function compatible(tray: Tray, b: Bouquet, partial = false) {
  if (tray.stems.length > b.bySlot.length || (!partial && tray.stems.length !== b.bySlot.length)) return false
  if (
    (tray.paper && tray.paper !== b.paper) ||
    (tray.ribbon && tray.ribbon !== b.ribbon) ||
    (tray.charm && tray.charm !== b.charm)
  )
    return false
  const remaining = contents(b)
  for (const id of tray.stems) {
    const i = remaining.indexOf(id)
    if (i < 0) return false
    remaining.splice(i, 1)
  }
  return true
}
export function candidates(run: Run, tray = run.tray, partial = false) {
  return run.guests
    .filter((g) => g.special === tray.special)
    .flatMap((g) => g.orders)
    .filter((o) => compatible(tray, o.bouquet, partial))
}
export function preview(run: Run): Bouquet | null {
  const t = run.tray
  if (!t.stems.length) return null
  const matches = candidates(run)
  const first = matches[0]?.bouquet
  const common = first && matches.every(({ bouquet: b }) => b.shape === first.shape)
  // Neutral interim form until the paper, ribbon, pin or handoff actually
  // distinguishes different compositions. Never reveal an unchosen pin.
  const resolved = common && matches.every(({ bouquet: b }) => actionKey(b) === actionKey(first))
  const neutral = bouquet([...t.stems].sort(), {
    ...(common && { shape: first.shape }),
    ...(common && matches.every(({ bouquet: b }) => b.main === first.main) && { main: first.main }),
    ...(resolved && { id: first.id, name: first.name }),
  })
  return { ...neutral, paper: t.paper ?? neutral.paper, ribbon: t.ribbon ?? neutral.ribbon, charm: t.charm }
}
export function recipient(
  run: Run,
  guestId: number,
  orderId?: number,
): { guest: Guest; order: Order } | undefined {
  const t = run.tray
  if (run.status !== 'playing' || t.job || !t.paper || !t.ribbon) return
  const guest = run.guests.find((g) => g.id === guestId && g.special === t.special)
  const order = guest?.orders.find(
    (o) =>
      (orderId === undefined || o.id === orderId) && o.bouquet.charm === t.charm && compatible(t, o.bouquet),
  )
  if (guest && order) return { guest, order }
}
export const canGive = (run: Run, guestId: number, orderId?: number) => !!recipient(run, guestId, orderId)
