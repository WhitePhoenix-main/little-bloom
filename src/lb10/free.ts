import { spaceSignatures } from './freeSupply'
import {
  actionKey,
  bouquet,
  copyDesign,
  fits,
  harmonyRate,
  ownBase,
  templateFor,
  type Bouquet,
} from './bouquet'
import type { Settlement } from './campaign'
import { campaign, check, config, natural, rules, shapes, studio, sum, supplies, tier } from './catalog'
import { gearFor, home, shops } from './equipment'
import { friendBonuses } from './friends'
import {
  freeEvents,
  type Difficulty,
  type FreeEvent,
  type GuestPlan,
  type OrderPlan,
  type Plan,
  type Run,
  type Shop,
} from './order'
import { freeShops, pavilionOpen, pavilionStock } from './pavilion'
import { basePrice } from './plan'
import type { Bloom } from './profile'
import { freeDay } from './requests'

export { freeEvents, freeShops, type Difficulty, type FreeEvent }
type Owner = Bloom
const { free: settings, service } = config

// The first day presents the four events. Three successful ordinary days
// follow it. Waiting through an empty shop cannot cycle the choices.
export function eventDay(p: Pick<Bloom, 'friends'>) {
  return p.friends.freeDays % settings.eventEvery === 0
}

function randomFor(seed: number) {
  let n = Math.imul(seed, 0x9e3779b9) || 1
  const index = (length: number) => {
    n ^= n << 13
    n ^= n >>> 17
    n ^= n << 5
    return Math.floor(((n >>> 0) / 4294967296) * length)
  }
  const pick = <T>(values: readonly T[]) => values[index(values.length)]
  return { index, pick }
}
export function freeStock(p: Owner, shop: Shop) {
  if (!freeShops(p).includes(shop)) return []
  return shop === 'own' ? pavilionStock(p) : p.garden.active.filter((_, i) => shops[home(i)] === shop)
}

// Reject an obsolete preview before charging the selected preparation.
// Once started, the run keeps a snapshot of its recipes and equipment.
export function canStartFree(p: Owner, plan: Plan) {
  if (!plan.free || !freeShops(p).includes(plan.shop)) return false
  if (!plan.day) return !plan.id.startsWith('free-')
  if (plan.day.index !== p.friends.freeDays + 1 || eventDay(p) !== !!plan.day.event) return false
  const gear = gearFor(p, plan.shop, freeStock(p, plan.shop))
  return (
    plan.paperSeconds === gear.paperSeconds &&
    plan.bowSeconds === gear.bowSeconds &&
    gear.helpers.every((rank, i) => plan.helpers[i] === rank) &&
    gear.buckets.every(
      (b, i) =>
        b.id === plan.buckets[i]?.id &&
        b.capacity === plan.buckets[i].capacity &&
        b.seconds === plan.buckets[i].seconds,
    )
  )
}

function palette(p: Owner, shop: Shop, level: number) {
  const rank = shop === 'own' ? tier(p.reputation) : 1
  const paper = supplies('paper', level, rank),
    ribbon = supplies('ribbon', level, rank),
    charm = supplies('charm', level, rank)
  const shape = shapes.filter((_, i) => studio.shapeAt[i] <= level)
  return { paper, ribbon, charm, shape }
}
export function matchingRecipes(p: Owner, ids = pavilionStock(p)) {
  if (!pavilionOpen(p)) return []
  const allowed = palette(p, 'own', campaign.length)
  return p.display.entries.filter(
    ({ bouquet: b }) =>
      fits(b, ids) &&
      allowed.paper.includes(b.paper) &&
      allowed.ribbon.includes(b.ribbon) &&
      (!b.charm || allowed.charm.includes(b.charm)),
  )
}

function orderFactory(
  p: Owner,
  shop: Shop,
  level: number,
  d: Difficulty,
  event: FreeEvent | undefined,
  random: ReturnType<typeof randomFor>,
) {
  const { index, pick } = random
  const ids = freeStock(p, shop)
  const own = shop === 'own',
    origin = shops.indexOf(shop)
  const recipes = own ? matchingRecipes(p, ids) : []
  const featured = recipes.find((e) => e.bouquet.id === p.display.featured)
  const reserved = new Set(recipes.map((e) => actionKey(e.bouquet)))
  const ordinary = new Map<string, Bouquet>()
  const chance = event === 'flora' ? settings.floraChance : studio.chance[p.display.rank]
  const { paper, ribbon, charm, shape } = palette(p, shop, level)
  const codes = Array.from(settings.recipes[d])
  const pinEvery = service.charms[own ? d : origin]
  let first = true

  // Exclude the action keys of saved signatures from the ordinary pool even
  // before the first signature is drawn. Equal gestures always pay equally.
  function standard(b: Bouquet) {
    const start = ribbon.indexOf(b.ribbon)
    for (let i = 0; i < ribbon.length; i++) {
      b.ribbon = ribbon[(start + i) % ribbon.length]
      const key = actionKey(b)
      if (reserved.has(key)) continue
      if (!ordinary.has(key)) ordinary.set(key, b)
      return ordinary.get(key)!
    }
    throw Error('Showcase occupies every available ribbon')
  }
  return (position: number): OrderPlan => {
    if (recipes.length && index(100) < chance) {
      const entry = first && featured ? featured : pick(recipes)
      first = false
      const b = copyDesign(entry.bouquet)
      return { bouquet: b, signature: b.id, price: ownBase(b), bonus: harmonyRate(b) }
    }
    const cue = pick(codes) as keyof typeof service.recipes
    const ingredients =
      event === 'rainbow' ? ids.slice() : Array.from(service.recipes[cue], (k) => ids[Number(k)])
    const shapesHere = shape.filter((s) => templateFor(s, ingredients.length))
    const b = standard(
      bouquet(ingredients, {
        paper: event === 'rainbow' ? paper[position % paper.length] : pick(paper),
        ribbon: event === 'rainbow' ? ribbon[position % ribbon.length] : pick(ribbon),
        charm: event === 'flora' || position % pinEvery === 0 ? pick(charm) : null,
        shape: event === 'flora' ? shapesHere.at(-1)! : pick(shapesHere),
        main: pick(ingredients),
      }),
    )
    return own
      ? { bouquet: b, price: ownBase(b), bonus: harmonyRate(b) }
      : { bouquet: b, price: basePrice(origin, b) }
  }
}

export function freePlan(
  p: Owner,
  shop: Shop,
  difficulty: Difficulty,
  event?: FreeEvent,
  options: Pick<Plan, 'prep' | 'active'> = {},
): Plan {
  check(freeShops(p).includes(shop), 'Free shop is locked')
  check(natural(difficulty, settings.seconds.length - 1), 'Invalid free difficulty')
  check(event === undefined || (freeEvents.includes(event) && eventDay(p)), 'Unavailable free event')
  const own = shop === 'own'
  const origin = own ? shops.length : shops.indexOf(shop)
  const level = own ? campaign.length : (origin + 1) * rules.chapterSize
  const ordinal = p.friends.freeDays + 1
  const seed =
    service.seed + ((p.attempts + 1) * (shops.length + 1) + origin) * settings.seconds.length + difficulty
  const random = randomFor(seed)
  const { pick } = random
  // Previewing the suggested event and tapping it must consume exactly the
  // same queue draws. Keep suggestions separate from the bouquet count.
  const theme = event ?? (eventDay(p) ? randomFor(~seed).pick(freeEvents) : undefined)
  const make = orderFactory(p, shop, level, difficulty, theme, random)
  const [min, max] = settings.bouquets[difficulty]
  const candidates = Array.from({ length: max - min + 1 }, (_, i) => min + i).filter(
    (n) => theme !== 'pairs' || n % 2 === 0,
  )
  const total = pick(candidates),
    limit = settings.seconds[difficulty],
    seats = settings.seats[difficulty]
  const groups: OrderPlan[][] = []
  for (let n = 0; n < total;) {
    const count = theme === 'pairs' ? 2 : Math.min(total - n, pick(settings.groups[difficulty]))
    groups.push(Array.from({ length: count }, () => make(n++)))
  }
  const cast = Object.entries(service.meet)
    .filter(([, at]) => at <= level)
    .map(([id]) => id)
  const guests: GuestPlan[] = []
  const unseen = new Set(cast)
  for (const [i, orders] of groups.entries()) {
    const last = guests.slice(-(seats - 1))
    const available = cast.filter((friend) => !last.some((g) => g.friend === friend))
    const fresh = available.filter((friend) => unseen.has(friend))
    const friend = pick(fresh.length ? fresh : available)
    unseen.delete(friend)
    const workload = Math.min(config.counter.maxOrders, orders.length + sum(last.map((g) => g.orders.length)))
    const patience =
      service.pace.fair.base +
      workload * service.orderPatience +
      pick([-service.variation, 0, service.variation])
    const at = (i * settings.pacing * limit) / Math.max(1, groups.length - 1)
    guests.push({ at, orders, friend, patience })
  }
  const friends = friendBonuses(p, true)
  const ratio = Math.ceil((total * settings.coverage) / 100)
  const id = ['free', shop, ordinal, difficulty, theme ?? 'regular'].join('-')
  const day = { index: ordinal, difficulty, ...(theme ? { event: theme } : {}) }
  const plan: Plan = {
    id,
    free: true,
    day,
    level,
    part: 0,
    shop,
    guests,
    seats,
    required: settings.minimum[difficulty],
    maxLost: guests.length,
    limit,
    goals: [
      { kind: 'served', value: ratio },
      { kind: 'errors', value: 0 },
    ],
    firstWinTargetCoins: 0,
    targetSeconds: limit,
    ...gearFor(p, shop, freeStock(p, shop)),
    prep: options.prep,
    active: options.active,
    patienceBonus: friends.patienceBonus + settings.patience[difficulty],
    bonus: friends.bonus + (own && difficulty === settings.seconds.length - 1 ? studio.price.festival : 0),
    speedBonus: friends.speedBonus + (theme === 'busya' ? settings.beeSpeed : 0),
    refillBonus: friends.refillBonus,
  }
  spaceSignatures(plan)
  return plan
}

export function productive(r: Run) {
  return (
    !!r.plan.free &&
    r.status === 'won' &&
    r.score.served > 0 &&
    (!r.plan.day || r.score.served >= r.plan.required)
  )
}
export function reputationFor(r: Run) {
  const { day, shop, guests } = r.plan
  if (!day || shop !== 'own' || !productive(r)) return 0
  const total = sum(guests.map((g) => g.orders.length))
  const bonuses = [
    r.score.served * 100 >= settings.coverage * total,
    r.score.errors === 0,
    r.receipts.filter((s) => s.signature).length >= settings.signatures,
  ]
  return settings.points[day.difficulty] + settings.bonus * bonuses.filter(Boolean).length
}

// The common finishShift transaction handles harvest, fountain production
// and per-recipe receipts. This function owns only the free-mode payment.
export function settleFree(p: Owner, r: Run): Settlement | null {
  const { plan, score, attempt } = r
  if (
    !plan.free ||
    r.status !== 'won' ||
    attempt !== p.attempts ||
    attempt <= p.lastSettlement ||
    !natural(score.sales) ||
    !natural(score.revenue)
  )
    return null
  const active = productive(r)
  let sun = 0
  if (plan.day) {
    if (!freeShops(p).includes(plan.shop) || plan.day.index !== p.friends.freeDays + 1) return null
    if (active) {
      if (!freeDay(p, r)) return null
      p.reputation += reputationFor(r)
      if (p.friends.freeDays % settings.sunEvery === 0) sun = settings.sun
    }
  }
  p.lastSettlement = attempt
  if (active) p.wins++
  const coins = score.revenue
  p.coins += coins
  p.sun += sun
  const rewards: Settlement['rewards'] = []
  if (coins) rewards.push({ kind: 'sales', amount: coins })
  if (sun) rewards.push({ kind: 'days', amount: sun })
  return {
    level: plan.level,
    part: 0,
    firstShift: false,
    firstLevel: false,
    stars: 0,
    gained: 0,
    base: score.sales,
    bonus: 0,
    extra: coins - score.sales,
    coins,
    chest: 0,
    sun,
    rewards,
  }
}
