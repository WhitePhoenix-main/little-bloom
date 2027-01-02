import { cap, check, config, keys, natural, people, rules, varieties } from './catalog'
import type { Active, Booster, Plan, Preparation } from './order'
import type { Bloom } from './profile'
export function isAdBooster(
  p: Pick<Bloom, 'ads' | 'attempts'>,
  shiftId: string,
  attempt: number,
  id: Booster,
) {
  const earned = p.ads.boost
  return (
    !!earned &&
    attempt >= p.attempts &&
    earned.attempt === attempt &&
    earned.shift === shiftId &&
    earned.id === id
  )
}

export const preparations: Preparation[] = ['clock', 'cookie', 'basket']
export const powers: Active[] = ['bee', 'dew', 'magic']
export const newBoosters = (): Record<Booster, number> => ({
  clock: 0,
  cookie: 0,
  basket: 0,
  bee: 0,
  dew: 0,
  magic: 0,
})
export const boosterKeys = keys(newBoosters())
// This is called after a unique variety is added, so even a reloaded harvest
// cannot credit a milestone twice. The last, incomplete decade has one prize.
export function albumBoosterGift(count: number) {
  const { albumFirst, albumStep, albumFull } = config.boosters
  if (count === varieties.length) return albumFull
  return count >= albumFirst && count <= rules.albumCap && (count - albumFirst) % albumStep === 0 ? 1 : 0
}
export function validateBoosters(p: Bloom) {
  check(
    boosterKeys.every((id) => natural(p.boosters[id])) && natural(p.boosterChoices),
    'Invalid booster inventory',
  )
}
const rewards = Object.entries(people.boostsByLevel).map(([at, prize]) => {
  const [key, count] = prize.split(' ')
  return { at: Number(at), key: key as Booster | 'choice', count: Number(count) }
})
export function availableBoosters(p: Pick<Bloom, 'cleared'>): Booster[] {
  return boosterKeys.filter((id) => rewards.some((r) => r.key === id && r.at <= cap(p.cleared)))
}
export const boosterLevel = (id: Booster) => rewards.find((r) => r.key === id)!.at
export function usefulBooster(p: Pick<Bloom, 'marks'>, plan: Selection, id: Booster) {
  if (id === 'basket' && !plan.free && p.marks[plan.id]) return false
  return id !== 'clock' || !!plan.limit || plan.goals.some((g) => g?.kind === 'time')
}
export function boosterReward(p: Bloom, level: number) {
  const item = rewards.find((x) => x.at === level)
  if (item) {
    if (item.key === 'choice') p.boosterChoices += item.count
    else p.boosters[item.key] += item.count
  }
  return item
}
export type BoosterPayment = 'video' | 'stock' | 'choice' | 'sun' | 'locked' | 'useless' | 'short'
export type Loadout = Pick<Plan, 'prep' | 'active'>
type Selection = Loadout & Pick<Plan, 'id' | 'limit' | 'goals' | 'free'>
function payment(p: Bloom, id: Booster, choices: number, sun: number): BoosterPayment {
  if (!availableBoosters(p).includes(id)) return 'locked'
  if (p.boosters[id] > 0) return 'stock'
  if (choices > 0) return 'choice'
  return sun >= config.boosters.cost ? 'sun' : 'short'
}
export function quoteBoosters(p: Bloom, plan: Selection) {
  let choices = p.boosterChoices,
    sun = p.sun
  const payments: Partial<Record<Booster, BoosterPayment>> = {}
  for (const id of [plan.prep, plan.active]) {
    if (!id) continue
    const source = !usefulBooster(p, plan, id)
      ? 'useless'
      : isAdBooster(p, plan.id, p.attempts + 1, id)
        ? 'video'
        : payment(p, id, choices, sun)
    if (source === 'choice') choices--
    if (source === 'sun') sun -= config.boosters.cost
    payments[id] = source
  }
  return payments
}
// Reserve the active item in the preview only. No inventory or currency changes
// until startShift (preparation) or a successful activateBooster (active).
export function canEquip(p: Bloom, plan: Selection) {
  if (plan.prep !== undefined && !preparations.includes(plan.prep)) return false
  if (plan.active !== undefined && !powers.includes(plan.active)) return false
  return Object.values(quoteBoosters(p, plan)).every(
    (m) => m !== 'locked' && m !== 'useless' && m !== 'short',
  )
}
export function canSpend(p: Bloom, id: Booster) {
  const method = payment(p, id, p.boosterChoices, p.sun)
  return method !== 'locked' && method !== 'short'
}
export function consume(p: Bloom, id: Booster) {
  const method = payment(p, id, p.boosterChoices, p.sun)
  if (method === 'stock') p.boosters[id]--
  else if (method === 'choice') p.boosterChoices--
  else if (method === 'sun') p.sun -= config.boosters.cost
  else return false
  return true
}
