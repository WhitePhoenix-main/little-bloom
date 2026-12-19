import { amounts, apply, craftRules, enough, orderCount, orderFor, plan, unique } from './craft-rules'
import { festivalRules as rules, indexIn } from './festival-acts'
import type { Exhibit } from './festival-types'

export type Commission = {
  supplies: number[]
  choice: number
  log: number[]
  built: boolean
}
export function commission(batch: Exhibit[]): Commission {
  return { supplies: batch.map((f) => f.decor), choice: -1, log: [], built: false }
}
const shops = orderFor(orderCount - 1, 0)
const list = craftRules.recipes.map(([product, qty, ...needs], id) => ({ id, product, qty, needs }))
export function workshop(program: number, act: number, order: Commission) {
  const { choice, log, supplies } = order
  if (
    !Array.isArray(supplies) ||
    supplies.length !== 3 ||
    !Array.from(supplies).every((n) => indexIn(n, 3)) ||
    !Array.isArray(log) ||
    log.length > rules.history ||
    typeof order.built !== 'boolean' ||
    (choice !== -1 && !indexIn(choice, 2))
  )
    throw Error('Invalid commission')
  const bag = amounts(supplies.map((n) => rules.supplies[n]))
  const offers = rules.props[program][act]
  const target = offers[choice] ?? []
  const allowed = new Set(unique(target))
  for (const item of allowed)
    for (const r of list) if (r.product === item) for (const part of r.needs) allowed.add(part)
  const recipes = list.filter((r) => allowed.has(r.product))
  for (const i of log) {
    if (!indexIn(i, list.length) || !allowed.has(list[i].product) || !apply(bag, list[i]))
      throw Error('Invalid crafting step')
  }
  const done = choice >= 0 && enough(bag, target)
  if (order.built && !done) throw Error('Incomplete stage')
  const next = () => plan({ ...shops, list, trades: [] }, bag, false, false, target).actions
  return { bag, offers, target, recipes, done, next }
}
