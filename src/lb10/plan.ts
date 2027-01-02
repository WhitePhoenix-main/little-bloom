import { tr } from '../i18n'
import { actionKey, bouquet, copyDesign, total, validBouquet, type Bouquet } from './bouquet'
import {
  campaign,
  cap,
  check,
  config,
  garden,
  kind,
  natural,
  rules,
  shapes,
  studio,
  sum,
  supplies,
  type Shape,
} from './catalog'
import { gearFor, home, shops } from './equipment'
import type { GuestPlan, OrderPlan, Plan, Shop, Special, Target } from './order'
import type { Bloom } from './profile'

const { service, queues } = config
type Shift = (typeof campaign)[number]['shifts'][number]
const finalShifts = campaign[campaign.length - 1].shifts
const finale = finalShifts[finalShifts.length - 1]
export type PlanOptions = Pick<
  Plan,
  'prep' | 'active' | 'bonus' | 'patienceBonus' | 'refillBonus' | 'speedBonus'
> & {
  finale?: Bouquet
  specialVisit?: Special
  seed?: number
}

export function nextPart(p: Pick<Bloom, 'marks'>, level: number) {
  const part = campaign[level - 1].shifts.findIndex((s) => !p.marks[s.id])
  return part < 0 ? 0 : part
}

// Replays use the same authored queue. The seed varies cosmetics and the supporting cast.
function randomFor(seed: number) {
  // Spread neighbouring shift numbers across the first material and guest choices.
  let n = Math.imul(seed, 0x9e3779b9)
  return <T>(a: readonly T[]) => {
    n = (Math.imul(n, 1664525) + 1013904223) | 0
    return a[Math.floor(((n >>> 0) / 4294967296) * a.length)]
  }
}

function flowers(p: Bloom, shop: Shop, level: number) {
  return p.garden.active.filter((_, i) => shops[home(i)] === shop && garden.unlockAtLevel[i] <= level)
}

function featuredStyle(style: (typeof service.featured)[keyof typeof service.featured], ids: string[]) {
  const { main, ...materials } = style
  return { ...(materials as Pick<Bouquet, 'paper' | 'ribbon' | 'charm' | 'shape'>), main: ids[main] }
}

export function defaultFinale(p: Bloom) {
  const ids = flowers(p, 'east', campaign.length)
  const cue = queues[finale.id as keyof typeof queues].queue.at(-1)!
  const style = service.featured[finale.id as keyof typeof service.featured]
  return bouquet(stemsFor(cue, ids), {
    ...featuredStyle(style, ids),
    name: tr('Цветущий сад', 'Garden in Bloom'),
  })
}

function stemsFor(cue: string, ids: string[]) {
  const recipe = service.recipes[cue as keyof typeof service.recipes]
  check(recipe, 'Unknown campaign recipe')
  const stems = Array.from(recipe, (k) => ids[Number(k)])
  check(stems.every(Boolean), 'Unavailable campaign species')
  return stems
}

export function basePrice(index: number, b: Bouquet) {
  return service.prices[index][total(b) - 1] + (b.charm ? service.pin[index] : 0)
}

function calibrate(orders: OrderPlan[], budget: number) {
  // Retain original prices whenever they fit. Equal recipes in a shift always pay equally.
  const full = sum(orders.map((o) => o.price))
  const factor = full <= budget ? 1 : (budget * service.salesShare) / full
  for (const order of orders) order.price = Math.max(1, Math.floor(order.price * factor))
  check(sum(orders.map((o) => o.price)) <= budget, 'Sales exceed shift budget')
}

function objective(
  label: string,
  orders: OrderPlan[],
  guests: number,
  seconds: number,
  required: number,
): Target {
  const rates = service.objectives
  const sales = sum(orders.map((o) => o.price))
  // It must be possible to miss this star without failing the shift.
  // If the player may skip M orders and K carry the motif, at least
  // K - M are guaranteed on any successful run.
  const allowed = orders.length - required
  const motif = (count: number, rate: number) =>
    Math.max(Math.ceil(count * rate), allowed > 0 ? count - allowed + 1 : 0)
  const values = {
    errors: 0,
    lost: 0,
    guests,
    served: orders.length,
    time: Math.ceil(seconds * rates.time),
    streak: Math.ceil(orders.length * rates.streak),
    quick: Math.ceil(orders.length * rates.quick),
    sales: Math.ceil(sales * rates.sales),
    charm: motif(orders.filter((o) => o.bouquet.charm).length, rates.charm),
    shape: motif(orders.filter((o) => o.bouquet.shape !== 'classic').length, rates.shape),
  }
  const kind = label as Target['kind']
  const value = values[kind]
  check(
    natural(value) && (value > 0 || kind === 'errors' || kind === 'lost'),
    'Impossible campaign objective ' + kind,
  )
  return { kind, value }
}

function design(p: Bloom, level: number, shift: Shift, opts: PlanOptions) {
  const shop = shift.shop as Shop
  const origin = shops.indexOf(shop)
  const script = queues[shift.id as keyof typeof queues]
  const groups = script.queue.split(' ')
  const count = sum(groups.map((g) => g.length))
  const creative =
    shift.id === finale.id ? copyDesign(opts.finale ?? p.finale ?? defaultFinale(p)) : undefined
  const standard = flowers(p, shop, level)
  const chosen = creative?.stems.map((s) => s.id) ?? []
  const spare = standard.filter((id) => !chosen.some((v) => kind(v) === kind(id)))
  const ids = [...chosen, ...spare].slice(0, rules.maxTypes)
  const papers = supplies('paper', level),
    ribbons = supplies('ribbon', level),
    charms = supplies('charm', level)
  if (creative)
    check(
      validBouquet(creative, p.garden.known) &&
        papers.includes(creative.paper) &&
        ribbons.includes(creative.ribbon) &&
        (!creative.charm || charms.includes(creative.charm)),
      'Unavailable finale bouquet',
    )
  const pick = randomFor((opts.seed ?? service.seed) + shift.sequence)
  const styles = shapes.filter((_, i) => studio.shapeAt[i] <= level)
  const special = service.featured[shift.id as keyof typeof service.featured]
  const known = new Map<string, Bouquet>()
  const make = (cue: string, n: number, pair?: Bouquet): Bouquet => {
    if (creative && n === count - 1) return creative
    if (pair && level === service.ribbonPairsAt) {
      const options = ribbons.filter(
        (ribbon) => ribbon !== pair.ribbon && !known.has(actionKey({ ...pair, ribbon })),
      )
      check(options.length, 'No distinct ribbon for paired order')
      const twin = { ...pair, ribbon: pick(options) }
      known.set(actionKey(twin), twin)
      return twin
    }
    const idsHere = stemsFor(cue, ids)
    const paper = n === 0 ? (papers.find((id) => studio.paper[id] === level) ?? pick(papers)) : pick(papers)
    const ribbon =
      n === 0
        ? (ribbons.find((id) => studio.ribbon[id] === level) ?? pick(ribbons))
        : ribbons.length === 2 && papers.length === 1
          ? ribbons[(n + 1) % ribbons.length]
          : pick(ribbons)
    const pin = n === 0 ? charms.find((id) => studio.charm[id] === level) : undefined
    const period = script.goals.includes('charm') ? Math.min(...service.charms) : service.charms[origin]
    const charm = pin ?? (charms.length && n % period === 0 ? pick(charms) : null)
    const shape: Shape = n % service.shapeEvery === 0 ? styles.at(-1)! : pick(styles)
    const style =
      special && n === count - 1
        ? featuredStyle(special, ids)
        : { paper, ribbon, charm, shape, main: pick(idsHere) }
    const made = bouquet(idsHere, style)
    if (creative && actionKey(made) === actionKey(creative))
      made.ribbon = pick(ribbons.filter((id) => id !== creative.ribbon))
    const key = actionKey(made)
    if (special && n === count - 1) return made
    if (!known.has(key)) known.set(key, made)
    return known.get(key)!
  }
  const rows: OrderPlan[][] = []
  let position = 0
  for (const group of groups) {
    const row: OrderPlan[] = []
    for (const cue of group) {
      const b = make(cue, position++, row[0]?.bouquet)
      row.push({ bouquet: b, price: basePrice(origin, b) })
    }
    rows.push(row)
  }
  const orders = rows.flat()
  if (special) {
    // The counter canonicalises identical gestures. Keep the rehearsed silhouette
    // even if an earlier guest happened to request exactly the same materials.
    const showpiece = orders.at(-1)!.bouquet
    const key = actionKey(showpiece)
    for (const order of orders) if (actionKey(order.bouquet) === key) order.bouquet = showpiece
  }
  calibrate(orders, shift.firstWinTargetCoins)
  return { rows, ids, script, shop, origin }
}

export function planFor(
  p: Bloom,
  level = cap(p.cleared),
  part = nextPart(p, level),
  opts: PlanOptions = {},
): Plan {
  const chapter = campaign[level - 1]
  const shift = chapter?.shifts[part]
  check(shift && level <= cap(p.cleared), 'Locked campaign shift')
  const { rows, ids, script, shop, origin } = design(p, level, shift, opts)
  const { id, targetSeconds, firstWinTargetCoins } = shift
  const pace = service.pace[script.pace as keyof typeof service.pace]
  const seats = Math.min(pace.seats, service.seatsAt.filter((at) => level >= at).length)
  const pick = randomFor((opts.seed ?? service.seed) - shift.sequence)
  const cast = Object.entries(service.meet)
    .filter(([, at]) => level >= at)
    .map(([id]) => id)
  const reunion = service.reunions[id as keyof typeof service.reunions]
  const orders = rows.flat()
  const guests: GuestPlan[] = []
  let at = 0
  for (const [i, row] of rows.entries()) {
    const ahead = rows.slice(Math.max(0, i - seats + 1), i)
    const workload = Math.min(config.counter.maxOrders, row.length + sum(ahead.map((g) => g.length)))
    const patience =
      Math.ceil((pace.base + workload * service.orderPatience) * service.chapterPatience[origin]) +
      pick([-service.variation, 0, service.variation])
    const ceremony = i === rows.length - 1 && chapter.event
    const taken = guests.slice(-Math.max(1, seats - 1)).map((g) => g.friend)
    const options = cast.filter(
      (f) => !taken.includes(f) && (!chapter.event || i + seats < rows.length || f !== script.lead),
    )
    const friend = i === 0 || ceremony ? script.lead : (reunion?.[i] ?? pick(options.length ? options : cast))
    guests.push({ at: Math.round(at * 10) / 10, friend, patience, orders: row })
    at += (pace.gaps[i % pace.gaps.length] * targetSeconds) / rows.length
  }
  const ceremony = level % rules.chapterSize === 0 && part === chapter.shifts.length - 1
  const maxLost = ceremony ? 0 : service.missAt.filter((at) => level >= at).length
  const required = orders.length - Math.min(maxLost, Math.floor(orders.length * service.maxSkipShare))
  const goals = script.goals.map((key) =>
    objective(key, orders, guests.length, targetSeconds, required),
  ) as Plan['goals']
  const limit = script.pace === 'race' ? Math.ceil(targetSeconds * service.timedScale) : undefined
  const { prep, active, bonus, patienceBonus, refillBonus, speedBonus, specialVisit: special } = opts
  return {
    id,
    level,
    part,
    shop,
    seats,
    guests,
    required,
    maxLost,
    limit,
    goals,
    firstWinTargetCoins,
    targetSeconds,
    ...gearFor(p, shop, ids),
    prep,
    active,
    bonus,
    patienceBonus,
    refillBonus,
    speedBonus,
    special,
  }
}
