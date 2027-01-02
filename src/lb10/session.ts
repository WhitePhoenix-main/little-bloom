import { campaign, cap, check, natural } from './catalog'
import { act, canActivate, createRun, outcome } from './counter'
import { settle, type Settlement } from './campaign'
import { actualScore, targetMet, wholeSeconds, withClock } from './goalProgress'
import { nextPart } from './plan'
import { syncFriends } from './friends'
import { grow, unlockBase } from './garden'
import { fountain } from './beds'
import { openShowcase } from './finale'
import { settleFree, productive, canStartFree } from './free'
import { isAdBooster } from './ads'
import { boosterReward, canEquip, canSpend, consume } from './boosters'
import type { Bloom } from './profile'
import type { Difficulty, Plan, Shop, Target } from './order'
import type { MailReward } from './daily'

export type Payout = Settlement & {
  gardenEnergy?: number
  post?: MailReward[]
  visitMilestones?: number[]
  milestones?: number[]
  albumChoices?: number
  doubled?: number
  targets?: Target[]
  // Old receipts contain just the targets and ticks, without counters.
  actual?: number[]
  minimum?: number
  difficulty?: Difficulty
  freeDay?: number
  capacity?: number
  mistakes?: number
  shop: Shop
  attempt: number
  served: number
  elapsed: number
  free: boolean
  success: boolean
  goalA: boolean
  goalB: boolean
  signatures: number
  reputation: number
  discovered: string[]
  ripe: string[]
  booster?: ReturnType<typeof boosterReward>
}
export function checkPayout(p: Bloom) {
  const r = p.payout
  if (!r) return
  if (r.doubled !== undefined)
    check(!r.free && r.firstLevel && natural(r.doubled, r.coins), 'Invalid video payment')
  if (r.minimum !== undefined)
    check(
      r.free && natural(r.minimum) && natural(r.capacity!) && natural(r.mistakes!) && natural(r.freeDay!),
      'Invalid free results',
    )
  if (r.targets)
    check(
      Array.isArray(r.targets) &&
        r.targets.length <= 2 &&
        r.targets.every(
          (t) =>
            [
              'time',
              'errors',
              'lost',
              'streak',
              'quick',
              'served',
              'sales',
              'guests',
              'charm',
              'shape',
            ].includes(t.kind) && natural(t.value),
        ),
      'Invalid goal results',
    )
  if (r.actual !== undefined)
    check(
      !r.free &&
        Array.isArray(r.actual) &&
        r.actual.length > 0 &&
        r.actual.length === r.targets?.length &&
        r.actual.every((n, i) => {
          const target = r.targets![i]
          return (
            natural(n) &&
            targetMet(target, n) === (i === 0 ? r.goalA : r.goalB) &&
            (target.kind !== 'time' || n === wholeSeconds(r.elapsed)) &&
            (target.kind !== 'served' || n === r.served) &&
            (!['shape', 'charm', 'quick', 'streak', 'guests'].includes(target.kind) || n <= r.served)
          )
        }),
      'Invalid goal progress',
    )
  check(
    !p.run &&
      p.lastSettlement === r.attempt &&
      p.attempts === r.attempt &&
      typeof r.free === 'boolean' &&
      typeof r.success === 'boolean',
    'Bad settlement',
  )
  check(
    natural(r.stars, 3) &&
      natural(r.gained, r.stars) &&
      natural(r.coins) &&
      natural(r.sun) &&
      natural(r.served) &&
      Number.isFinite(r.elapsed) &&
      r.elapsed >= 0,
    'Bad receipt',
  )
  check(
    ['forest', 'lake', 'east', 'own'].includes(r.shop) &&
      Array.isArray(r.rewards) &&
      r.rewards.every((x) => natural(x.amount)),
    'Bad rewards',
  )
  check(
    r.discovered.every((id) => p.garden.known.includes(id)) && Array.isArray(r.ripe),
    'Invalid discoveries',
  )
  if (!r.free) check(campaign[r.level - 1]?.shifts[r.part] && r.level <= cap(p.cleared), 'Unknown level')
}
export function startShift(p: Bloom, plan: Plan) {
  if (p.run) return false
  if (plan.free && !canStartFree(p, plan)) return false
  if (!plan.free) {
    const part = campaign[plan.level - 1]?.shifts[plan.part]
    if (
      !part ||
      part.id !== plan.id ||
      plan.level > cap(p.cleared) ||
      (!p.marks[plan.id] && plan.part !== nextPart(p, plan.level))
    )
      return false
  }
  if (plan.buckets.some((bucket) => !p.garden.known.includes(bucket.id))) return false
  const paidPrep = plan.prep && !isAdBooster(p, plan.id, p.attempts + 1, plan.prep) ? plan.prep : undefined
  if (!canEquip(p, plan)) return false
  const run = createRun(plan, p.attempts + 1)
  if (paidPrep && !consume(p, paidPrep)) return false
  delete p.payout
  p.attempts = run.attempt
  p.run = run
  return true
}
export function activateBooster(p: Bloom) {
  const run = p.run,
    key = run?.plan.active
  if (!run || !key || !canActivate(run)) return false
  const video = isAdBooster(p, run.plan.id, run.attempt, key)
  if (!video && !canSpend(p, key)) return false
  if (!act(run, { type: 'activate' }).ok) return false
  return video || consume(p, key)
}
// Commit the ledger, new seeds, growth and showcase revenue in the same journal write.
// Before this point the queue is a fully restorable pending transaction.
export function finishShift(p: Bloom) {
  const r = p.run
  if (!r || r.status !== 'won' || r.attempt !== p.attempts || r.attempt <= p.lastSettlement) return
  const { plan, score } = r
  const known = p.garden.known.length
  const sun = p.sun
  const reputation = p.reputation
  const payment = plan.free ? settleFree(p, r) : settle(p, r)
  if (!payment) return
  const success = !plan.free || productive(r)
  const ripe = success ? p.garden.pots.filter((pot) => pot.left === 1).map((pot) => pot.id) : []
  if (success) grow(p.garden, r.attempt)
  const generated = fountain(p, {
    attempt: r.attempt,
    firstLevel: payment.firstLevel,
    free: !!plan.free,
    success,
  })
  if (generated.sun) payment.rewards.push({ kind: 'fountain', amount: generated.sun })
  const booster = payment.firstLevel ? boosterReward(p, plan.level) : undefined
  const beforeAlbum = { sun: p.sun, choices: p.boosterChoices }
  unlockBase(p)
  const albumSun = p.sun - beforeAlbum.sun
  const albumChoices = p.boosterChoices - beforeAlbum.choices
  if (albumSun) payment.rewards.push({ kind: 'album', amount: albumSun })
  const milestones = syncFriends(p)
  let signatures = 0
  for (const sale of r.receipts) {
    if (!sale.signature) continue
    const entry = p.display.entries.find((e) => e.bouquet.id === sale.signature)
    if (entry) {
      entry.sales++
      entry.revenue += sale.paid
      signatures++
    }
  }
  const { a, b } = outcome(r)
  const summary: Payout = {
    ...payment,
    sun: p.sun - sun,
    shop: plan.shop,
    attempt: r.attempt,
    served: score.served,
    elapsed: r.elapsed,
    free: !!plan.free,
    success,
    goalA: a,
    goalB: b,
    signatures,
    reputation: p.reputation - reputation,
    discovered: p.garden.known.slice(known),
    ripe,
  }
  if (booster) summary.booster = booster
  if (milestones.length) summary.milestones = milestones
  if (r.visitMilestones) summary.visitMilestones = r.visitMilestones
  if (albumChoices) summary.albumChoices = albumChoices
  if (r.post?.length) summary.post = r.post
  if (generated.energy > 0) summary.gardenEnergy = generated.energy
  if (plan.day) {
    summary.minimum = plan.required
    summary.difficulty = plan.day.difficulty
    summary.capacity = plan.guests.reduce((n, g) => n + g.orders.length, 0)
    summary.mistakes = score.errors
    summary.freeDay = p.friends.freeDays
  }
  if (!plan.free) {
    summary.targets = plan.goals.flatMap((t) => (t ? [withClock(t, plan)] : []))
    summary.actual = summary.targets.map((t) => actualScore(r, t.kind))
  }
  p.payout = summary
  delete p.run
  if (payment.firstLevel && plan.level === campaign.length) openShowcase(p, plan)
  return summary
}
