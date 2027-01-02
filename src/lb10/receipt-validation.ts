import { albumBoosterGift, boosterKeys } from './boosters'
import { levelBase, levelStars, type Reward } from './campaign'
import { campaign, catalog, check, config, natural, people, rules, sum, unique } from './catalog'
import { shops } from './equipment'
import type { MailReward } from './daily'
import { freeShops } from './pavilion'
import type { Bloom } from './profile'
import { checkPayout, type Payout } from './session'

const rewardKinds: Reward['kind'][] = [
  'sales',
  'premium',
  'bonus',
  'chest',
  'garden',
  'final',
  'days',
  'fountain',
  'album',
]

function paidHearts(p: Bloom, levels: number[]) {
  return Array.isArray(levels) && unique(levels) && levels.every((n) => p.friends.rewards.includes(n))
}

export function validateVisit(p: Bloom, level: number, part: number, free: boolean, granted?: number[]) {
  if (granted === undefined) return
  check(
    !free &&
      part === config.social.visitPart &&
      p.friends.visits.includes(level) &&
      people.visits.some((v) => v.level === level) &&
      paidHearts(p, granted),
    'Invalid visit receipt',
  )
}

function validPost(item: MailReward) {
  if (!natural(item.amount) || !item.amount) return false
  switch (item.kind) {
    case 'coins':
      return config.mail.taskCoins.includes(item.amount)
    case 'sun':
      return item.amount === config.mail.taskSun
    case 'stamp':
    case 'thanks':
      return item.amount === 1
    case 'booster':
      return item.amount === 1 && boosterKeys.includes(item.id)
    case 'decor':
      return item.amount === 1 && config.mail.parcels.includes(item.id)
    default:
      return false
  }
}

export function validatePost(post: MailReward[] | undefined) {
  if (post !== undefined) check(Array.isArray(post) && post.every(validPost), 'Invalid postal reward')
}

function validateAdditions(p: Bloom, r: Payout) {
  validatePost(r.post)
  validateVisit(p, r.level, r.part, r.free, r.visitMilestones)
  if (r.milestones !== undefined)
    check(
      paidHearts(p, r.milestones) && unique([...(r.visitMilestones ?? []), ...r.milestones]),
      'Invalid friendship receipt',
    )
  if (r.gardenEnergy !== undefined)
    check(Number.isFinite(r.gardenEnergy) && r.gardenEnergy >= 0, 'Invalid garden energy')
  if (r.booster !== undefined) {
    const prizes: Record<number, string> = people.boostsByLevel
    const gift = r.booster
    check(
      r.firstLevel &&
        gift.at === r.level &&
        (gift.key === 'choice' || boosterKeys.includes(gift.key)) &&
        natural(gift.count) &&
        gift.count > 0 &&
        prizes[r.level] === gift.key + ' ' + gift.count,
      'Invalid booster reward',
    )
  }
  check(
    Array.isArray(r.discovered) &&
      unique(r.discovered) &&
      r.discovered.every((id) => p.garden.known.includes(id)) &&
      unique(r.ripe) &&
      r.ripe.every(
        (id) =>
          catalog.has(id) &&
          (p.garden.known.includes(id) || p.garden.pots.some((x) => x.id === id && !x.left)),
      ),
    'Invalid ripe variety',
  )
  // Harvesting from the result can change the album size after settlement.
  const entries = r.discovered.map((id) => p.garden.known.indexOf(id) + 1)
  if (r.albumChoices !== undefined)
    check(r.albumChoices > 0 && r.albumChoices === sum(entries.map(albumBoosterGift)), 'Invalid album choice')
  const album = r.rewards.filter((x) => x.kind === 'album')
  if (album.length)
    check(
      album.length === 1 &&
        album[0].amount > 0 &&
        album[0].amount ===
          entries.filter((n) => n <= rules.albumCap && n % rules.albumStep === 0).length * rules.albumSun,
      'Invalid album reward',
    )
}

function validatePayments(r: Payout) {
  const tally = (kind: Reward['kind']) => sum(r.rewards.filter((x) => x.kind === kind).map((x) => x.amount))
  check(
    [r.base, r.bonus, r.extra, r.chest].every((n) => natural(n, r.coins)) &&
      r.coins === r.base + r.bonus + r.extra + r.chest + (r.doubled ?? 0) &&
      r.rewards.every((x) => rewardKinds.includes(x.kind)) &&
      tally('sales') === (r.free ? r.coins : r.base) &&
      tally('premium') === r.bonus &&
      tally('bonus') === (r.free ? 0 : r.extra) &&
      tally('chest') === r.chest &&
      (!tally('days') ||
        (r.free &&
          r.success &&
          r.freeDay! % config.free.sunEvery === 0 &&
          tally('days') === config.free.sun)) &&
      tally('garden') + tally('final') + tally('fountain') + tally('days') + tally('album') <= r.sun,
    'Invalid payment breakdown',
  )
}

function validateFree(p: Bloom, r: Payout) {
  const expected = r.shop === 'own' ? campaign.length : (shops.indexOf(r.shop) + 1) * rules.chapterSize
  check(
    freeShops(p).includes(r.shop) &&
      r.level === expected &&
      r.part === 0 &&
      !r.firstLevel &&
      !r.firstShift &&
      !r.stars &&
      !r.gained &&
      !r.chest &&
      !r.bonus &&
      !r.targets &&
      (!r.reputation || (r.shop === 'own' && r.success)),
    'Invalid free receipt',
  )
  if (r.minimum === undefined) {
    // Early preview queues predate numbered free days.
    check(
      r.capacity === undefined &&
        r.mistakes === undefined &&
        r.freeDay === undefined &&
        r.success === !!r.served,
      'Invalid short shift',
    )
    return
  }
  const limits = config.free.bouquets[config.free.minimum.indexOf(r.minimum)]
  check(
    limits &&
      (r.difficulty === undefined ||
        (natural(r.difficulty, config.free.minimum.length - 1) &&
          config.free.minimum[r.difficulty] === r.minimum)) &&
      r.freeDay === p.friends.freeDays &&
      natural(r.capacity!, limits[1]) &&
      r.capacity! >= limits[0] &&
      r.served <= r.capacity! &&
      r.success === r.served >= r.minimum,
    'Invalid free day totals',
  )
}

function validateCampaign(p: Bloom, r: Payout) {
  const row = campaign[r.level - 1]
  const shift = row.shifts[r.part]
  const mark = p.marks[shift.id]
  check(
    mark &&
      r.success &&
      r.shop === shift.shop &&
      r.stars === levelStars(p, r.level) &&
      !r.reputation &&
      !r.signatures &&
      r.minimum === undefined &&
      r.capacity === undefined &&
      r.freeDay === undefined &&
      r.mistakes === undefined,
    'Invalid story receipt',
  )
  const last = r.part === row.shifts.length - 1
  check(
    r.firstLevel === (r.firstShift && last) &&
      (!r.firstLevel || r.level === p.cleared) &&
      (!r.firstShift ||
        (r.base === mark.paid &&
          r.bonus === (mark.bonus ?? 0) &&
          r.goalA === mark.a &&
          r.goalB === mark.b)) &&
      (r.firstShift || (!r.bonus && !r.extra)) &&
      r.base + r.bonus <= shift.firstWinTargetCoins &&
      r.chest <= (mark.chest ?? 0),
    'Invalid campaign awards',
  )
  if (r.firstLevel) check(!!mark.doubled === (r.doubled !== undefined), 'Missing doubled payment')
  if (r.doubled !== undefined)
    check(mark.doubled && r.doubled > 0 && r.doubled === levelBase(p, r.level), 'Invalid doubled payment')
}

// Validate the visible result against the committed campaign record. It is
// informational after settlement and must never be replayed as a new reward.
export function validateReceipt(p: Bloom, r: Payout) {
  check(r, 'Missing receipt')
  checkPayout(p)
  check(
    [r.firstShift, r.firstLevel, r.goalA, r.goalB].every((b) => typeof b === 'boolean') &&
      natural(r.level, campaign.length) &&
      r.level > 0 &&
      natural(r.part) &&
      r.attempt > 0 &&
      natural(r.signatures, r.served) &&
      natural(r.reputation, p.reputation) &&
      (r.targets === undefined || Array.isArray(r.targets)),
    'Invalid result fields',
  )
  validateAdditions(p, r)
  validatePayments(r)
  if (r.free) validateFree(p, r)
  else validateCampaign(p, r)
}
