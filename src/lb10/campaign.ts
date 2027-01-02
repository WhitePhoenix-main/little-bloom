import { tr } from '../i18n'
import { campaign, cap, check, config, economy, natural, rules, sum } from './catalog'
import { outcome } from './counter'
import { equipUnlocked } from './equipment'
import { nextPart, planFor } from './plan'
import type { Plan, Run, Target } from './order'
import type { Bloom } from './profile'

export { nextPart } from './plan'
type Progress = Pick<Bloom, 'marks'>
export type Reward = {
  kind: 'sales' | 'premium' | 'bonus' | 'chest' | 'garden' | 'final' | 'fountain' | 'days' | 'album'
  amount: number
}
export type Settlement = {
  level: number
  part: number
  firstShift: boolean
  firstLevel: boolean
  stars: number
  gained: number
  base: number
  bonus: number
  chest: number
  extra: number
  coins: number
  sun: number
  rewards: Reward[]
}

// Round once on the shift total. The amount of a replay sale on the
// counter is the change in this total, including any fractional carry.
export const replaySales = (total: number) => Math.round(total * config.service.replayShare)

// Both migration and the current game write a contiguous prefix of the 144
// shifts. The legacy journal may lack sale receipts and elapsed times.
export function validateMarks(p: Pick<Bloom, 'marks' | 'wins' | 'cleared'>) {
  const { marks } = p
  check(marks && typeof marks === 'object' && !Array.isArray(marks), 'Missing campaign records')
  let count = 0,
    ended = false,
    cleared = 0
  const byChapter = economy.starChest.map(() => 0)
  for (const l of campaign) {
    const index = l.chapter - 1
    for (const s of l.shifts) {
      if (!Object.hasOwn(marks, s.id)) {
        ended = true
        continue
      }
      const m = marks[s.id]
      check(!ended && m && typeof m.a === 'boolean' && typeof m.b === 'boolean', 'Invalid campaign sequence')
      check(Number.isFinite(m.seconds) && m.seconds >= 0, 'Invalid shift time')
      check(
        natural(m.paid, s.firstWinTargetCoins) &&
          (m.bonus === undefined || natural(m.bonus, s.firstWinTargetCoins - m.paid)),
        'Invalid campaign payment',
      )
      check(m.doubled === undefined || typeof m.doubled === 'boolean', 'Invalid reward flag')
      if (m.chest !== undefined) {
        check(natural(m.chest) && m.chest % economy.starChest[index] === 0, 'Invalid star reward')
        byChapter[index] += m.chest / economy.starChest[index]
      }
      count++
    }
    if (!ended) cleared++
  }
  check(
    cleared === p.cleared && count === Object.keys(marks).length && count <= p.wins,
    'Invalid campaign progress',
  )
  byChapter.forEach((awarded, i) => {
    const stars = chapterStars(p, i)
    check(awarded <= economy.chestThresholds.filter((t) => t <= stars).length, 'Duplicate star reward')
  })
}

export function levelStars(p: Progress, level: number) {
  const marks = campaign[level - 1].shifts.map((s) => p.marks[s.id])
  if (!marks.every(Boolean)) return 0
  if (marks.length === 1) return 1 + Number(marks[0].a) + Number(marks[0].b)
  const achieved = marks.filter((m) => m.a).length
  return 1 + Math.max(0, achieved - (marks.length - 2))
}

export function chapterStars(p: Progress, index: number) {
  return sum(campaign.filter((l) => l.chapter === index + 1).map((l) => levelStars(p, l.level)))
}

export function totalStars(p: Progress) {
  return sum(campaign.map((l) => levelStars(p, l.level)))
}

export function levelBase(p: Progress, level: number) {
  return sum(
    campaign[level - 1].shifts.map((s) => {
      const mark = p.marks[s.id]
      return mark ? mark.paid + (mark.bonus ?? 0) : 0
    }),
  )
}

export function sunFor(level: number) {
  const row = campaign[level - 1]
  const prizes: Record<number, number> = config.service.gardenPrizes
  const garden = prizes[level] ?? 0
  const final = level % rules.chapterSize === 0 ? economy.bossSun[row.chapter - 1] : 0
  return { garden, final }
}

// Attempt is the same persisted nonce that created the counter. Only the winning
// event may write the wallet. A failed attempt can still be continued.
export function settle(p: Bloom, run: Run): Settlement | null {
  const { plan, score, attempt } = run
  const { level, part, id } = plan
  if (plan.free || run.status !== 'won' || attempt !== p.attempts || attempt <= p.lastSettlement) return null
  const row = campaign[level - 1]
  const shift = row?.shifts[part]
  if (!shift || shift.id !== id || level > cap(p.cleared) || !natural(score.sales) || !natural(score.revenue))
    return null
  const previous = p.marks[id]
  if (!previous && part !== nextPart(p, level)) return null
  const index = row.chapter - 1
  const before = chapterStars(p, index)
  const old = levelStars(p, level)
  const firstShift = !previous
  const planned = sum(plan.guests.flatMap((g) => g.orders.map((o) => o.price)))
  const sales = Math.min(planned, score.sales)
  if (planned > shift.firstWinTargetCoins || score.revenue < score.sales) return null
  const base = firstShift ? sales : replaySales(sales)
  const bonus = firstShift ? shift.firstWinTargetCoins - planned : 0
  const extra = firstShift ? score.revenue - score.sales : 0
  const { a, b } = outcome(run)
  p.lastSettlement = attempt
  p.wins++
  if (!previous) p.marks[id] = { a, b, paid: base, seconds: run.elapsed, bonus }
  else {
    previous.a ||= a
    previous.b ||= b
    previous.seconds = Math.min(previous.seconds, run.elapsed)
  }
  const stars = levelStars(p, level)
  const gained = stars - old
  const firstLevel = level === p.cleared + 1 && stars > 0
  if (firstLevel) {
    p.cleared = level
    equipUnlocked(p)
  }
  const prizes = economy.chestThresholds.filter((t) => before < t && t <= before + gained)
  const chest = prizes.length * economy.starChest[index]
  if (chest) p.marks[id].chest = (p.marks[id].chest ?? 0) + chest
  const { garden, final } = firstLevel ? sunFor(level) : { garden: 0, final: 0 }
  const sun = garden + final
  const coins = base + bonus + extra + chest
  p.coins += coins
  p.sun += sun
  const rewards: Reward[] = []
  const add = (kind: Reward['kind'], amount: number) => {
    if (amount) rewards.push({ kind, amount })
  }
  add('sales', base)
  add('premium', bonus)
  add('bonus', extra)
  for (const _ of prizes) add('chest', economy.starChest[index])
  add('garden', garden)
  add('final', final)
  return {
    level,
    part,
    firstShift,
    firstLevel,
    stars,
    gained,
    base,
    bonus,
    extra,
    chest,
    coins,
    sun,
    rewards,
  }
}

export function goalText({ kind, value: n }: Target): string {
  switch (kind) {
    case 'time':
      return tr('Успеть за ' + n + ' с', 'Finish in ' + n + ' s')
    case 'errors':
      return n
        ? tr('Ошибок до ' + n, 'At most ' + n + ' mistakes')
        : tr('Вся смена без ошибок', 'No mistakes all shift')
    case 'lost':
      return n ? tr('Уходов до ' + n, 'At most ' + n + ' departures') : tr('Никто не ушёл', 'No departures')
    case 'streak':
      return tr('Серия без ошибок · ' + n, 'Perfect streak · ' + n)
    case 'quick':
      return tr('Быстрые выдачи · ' + n, 'Fast deliveries · ' + n)
    case 'served':
      return tr('Выдать все букеты · ' + n, 'Deliver all bouquets · ' + n)
    case 'sales':
      return tr('Продажи без бонусов · ' + n, 'Base sales · ' + n)
    case 'guests':
      return tr('Обслужить гостей · ' + n, 'Serve guests · ' + n)
    case 'charm':
      return tr('С брошью · ' + n, 'With a charm · ' + n)
    case 'shape':
      return tr('Особые формы · ' + n, 'Special shapes · ' + n)
  }
}

export function goalLines(plan: Plan): string[] {
  const required = tr('Букеты', 'Bouquets') + ' · ' + plan.required
  const misses = tr('Уходы', 'Departures') + ' ≤ ' + plan.maxLost
  const grace = plan.prep === 'clock' ? config.counter.clockSeconds : 0
  const time = plan.limit ? ' · ' + (plan.limit + grace) + tr(' с', ' s') : ''
  return [
    required + ' · ' + misses + time,
    ...plan.goals.flatMap((g) =>
      g ? [goalText(g.kind === 'time' ? { ...g, value: g.value + grace } : g)] : [],
    ),
  ]
}

export function levelGoalLines(p: Bloom, level: number): string[] {
  const count = campaign[level - 1].shifts.length
  if (count === 1) return goalLines(planFor(p, level, 0))
  const win = tr('Завершить все смены', 'Complete every shift')
  if (count === 2)
    return [
      win,
      ...[0, 1].map(
        (i) =>
          tr(['Утро', 'Вечер'][i], ['Morning', 'Evening'][i]) +
          ' · ' +
          goalText(planFor(p, level, i).goals[0]),
      ),
    ]
  return [
    win,
    tr('Доп. цели в двух сменах', 'Meet goals in two shifts'),
    tr('Доп. цели во всех трёх', 'Meet goals in all three shifts'),
  ]
}
