import type { Bouquet } from './bouquet'
import type { Plan } from './order'
import { config } from './catalog'

const { supply, pacing } = config.free
// Guide only. Extra growth from friends, the mill or a booster may help.
// Compare a full bucket with one actual recipe, before charging a booster.
export function stockRisk(plan: Plan, b: Bouquet) {
  if (plan.shop !== 'own' || !plan.day || !plan.limit) return
  const load = plan.buckets
    .map((bucket) => {
      const count = b.stems.find((s) => s.id === bucket.id)?.count ?? 0
      const wait = Math.max(0, count - bucket.capacity) * bucket.seconds
      return { bucket, count, wait, recipe: b }
    })
    .sort((a, b) => b.wait - a.wait)[0]
  if (!load?.wait) return
  // Read ticket, choose stems and materials, then hand the bouquet over.
  const taps = 1 + b.bySlot.length + 2 + Number(!!b.charm) + 1
  const work = taps * supply.secondsPerAction + plan.paperSeconds + plan.bowSeconds
  if (load.wait + work > (plan.limit * pacing) / plan.required) return load
}

// Move an existing ordinary order forward to give a slow bed time to refill.
// Preserve groups, material keys, prices, all signatures and their relative order.
export function spaceSignatures(plan: Plan) {
  if (plan.shop !== 'own' || !plan.day) return
  const count = supply.regularBeforeHeavy[plan.day.difficulty]
  if (!count) return
  const orders = plan.guests.flatMap((g) => g.orders)
  const window = Math.min(Math.ceil(plan.required * supply.openingGoals), orders.length)
  let served = 0,
    changed = false
  for (let i = 0; i < window; i++) {
    const o = orders[i]
    if (!o.signature || !stockRisk(plan, o.bouquet)) {
      served++
      continue
    }
    if (served < count) {
      const later = orders.findIndex((other, k) => k > i && !other.signature)
      if (later < 0) break
      const [ordinary] = orders.splice(later, 1)
      orders.splice(i, 0, ordinary)
      changed = true
      served++
    } else served = 0
  }
  if (changed) {
    let n = 0
    for (const g of plan.guests) g.orders = g.orders.map(() => orders[n++])
  }
}
