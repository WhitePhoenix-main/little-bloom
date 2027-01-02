import { bloomVersion } from '../journal'
import { actionKey, newDisplay, validBouquet, type Showcase, type Bouquet } from './bouquet'
import { validFinale } from './finale'
import {
  base,
  campaign,
  cap,
  catalog,
  check,
  garden,
  hue,
  kind,
  natural,
  opens,
  people,
  rules,
  shapes,
  species,
  studio,
  supplies,
  tier,
  unique,
} from './catalog'
import { newGarden, recipeFor, slotsOpen, type Garden } from './garden'
import { validateBeds } from './beds'
import type { Booster, Run } from './order'
import { validateSession } from './counter-validation'
import { validateMarks } from './campaign'
import { boosterKeys, newBoosters, validateBoosters } from './boosters'
import type { Payout } from './session'
import { validatePost, validateReceipt, validateVisit } from './receipt-validation'
import { newFriends, syncFriends, validateFriends, type Friends } from './friends'
import { newMail, validateMail, type Mail } from './daily'
import { newAds, validateAds, type Ads } from './ads'
import { newPavilion, validatePavilion, type Pavilion } from './pavilion'
import { newEquipment, validateEquipment, type Equipment } from './equipment'

export type Mark = {
  a: boolean
  b: boolean
  paid: number
  seconds: number
  bonus?: number
  chest?: number
  doubled?: boolean
}
export type Bloom = {
  finale?: Bouquet
  pavilion: Pavilion
  ads: Ads
  giftDeferred?: boolean
  mail: Mail
  run?: Run
  friends: Friends
  payout?: Payout
  boosters: Record<Booster, number>
  boosterChoices: number
  gear: Equipment
  lastSettlement: number
  version: number
  coins: number
  sun: number
  cleared: number
  marks: Record<string, Mark>
  attempts: number
  wins: number
  garden: Garden
  display: Showcase
  reputation: number
  legacy?: { source: 'classic' | 'campaign5'; original: unknown }
}
export function fresh(): Bloom {
  return {
    version: bloomVersion,
    pavilion: newPavilion(),
    ads: newAds(),
    mail: newMail(),
    friends: newFriends(),
    boosters: newBoosters(),
    boosterChoices: 0,
    coins: 0,
    sun: 0,
    cleared: 0,
    attempts: 0,
    wins: 0,
    marks: {},
    garden: newGarden(),
    display: newDisplay(),
    reputation: 0,
    gear: newEquipment(),
    lastSettlement: 0,
  }
}
// Pre-release builds shared the v17 envelope. They introduced entire groups
// in order. Never fill isolated holes in a later save or mutate the source.
function upgradePreview(source: Bloom) {
  const missing = (key: keyof Bloom) => !Object.hasOwn(source, key)
  if (!missing('pavilion')) return source
  check(
    !source.reputation &&
      !source.display.rank &&
      !source.finale &&
      !source.run?.plan?.day &&
      source.payout?.minimum === undefined &&
      !source.friends?.freeDays,
    'Missing pavilion',
  )
  const p = { ...source, pavilion: newPavilion() }
  if (missing('mail') && missing('ads') && missing('giftDeferred')) {
    p.mail = newMail()
    p.ads = newAds()
    if (missing('friends') && missing('boosters') && missing('boosterChoices') && missing('payout')) {
      p.friends = newFriends()
      p.boosters = newBoosters()
      p.boosterChoices = 0
      syncFriends(p)
    }
  }
  return p
}

// Keep counters in the exact integer range after the next increment or payment.
const nextSafe = (n: number) => natural(n) && Number.isSafeInteger(n + 1)
const balanceSafe = (n: number) => nextSafe(n) && Number.isSafeInteger(n + n)
const validDate = (ms: number | null) => ms === null || Number.isFinite(new Date(ms).getTime())
function validateCalendar(p: Bloom) {
  for (const day of [p.mail.day, p.ads.day])
    check(day === null || validDate(day * 86400000), 'Invalid calendar date')
  check(
    validDate(p.ads.rewardAt) && nextSafe(p.ads.serial) && nextSafe(p.mail.activeDays),
    'Invalid calendar counters',
  )
}

function validateGarden(p: Bloom) {
  const g = p.garden
  const allowed = (id: string) => catalog.has(id) && opens(id) <= cap(p.cleared)
  const known = (id: string) => g.known.includes(id)
  check(
    Array.isArray(g.known) && unique(g.known) && g.known.every(allowed) && catalog.size >= g.known.length,
    'Invalid album',
  )
  check(
    garden.unlockAtLevel.every((n, i) => n > cap(p.cleared) || known(species[i] + '.' + garden.base[i])),
    'Missing species',
  )
  check(
    Array.isArray(g.wishes) &&
      unique(g.wishes) &&
      g.wishes.every(
        (id) =>
          !known(id) &&
          catalog.has(id) &&
          people.visits.some((v) => v.request === id && v.level <= cap(p.cleared)),
      ),
    'Invalid garden wishes',
  )
  check(
    Array.isArray(g.active) &&
      g.active.length === species.length &&
      g.active.every(
        (id, i) =>
          catalog.has(id) &&
          kind(id) === i &&
          (garden.unlockAtLevel[i] > cap(p.cleared) ? id === base(i) : known(id)),
      ),
    'Invalid beds',
  )
  check(
    nextSafe(g.serial) &&
      natural(g.lastGrowth, p.attempts) &&
      Array.isArray(g.pots) &&
      g.pots.length <= slotsOpen(p) &&
      unique(g.pots.filter((s) => s.discovery).map((s) => hue(s.id))) &&
      unique(g.pots.map((s) => s.id)) &&
      unique(g.pots.map((s) => s.serial)) &&
      unique(g.pots.map((s) => s.slot)),
    'Invalid pots',
  )
  for (const s of g.pots) {
    const r = recipeFor(p, s.id)
    // A pigment can become available through a story unlock while a mix
    // is growing. Its original discovery duration must still be retained.
    const durations: Record<string, number> = garden.mixShifts
    const duration = s.discovery ? durations[hue(s.id)] : r.duration
    check(
      allowed(s.id) &&
        !known(s.id) &&
        r.after <= p.cleared &&
        (s.discovery ? r.type === 'mix' || r.type === 'transfer' : r.type !== 'mix') &&
        natural(s.slot, slotsOpen(p) - 1) &&
        natural(s.serial, g.serial) &&
        s.serial > 0 &&
        natural(s.duration) &&
        s.duration > 0 &&
        s.duration === duration &&
        natural(s.left, s.duration) &&
        natural(s.spent, rules.maxSpeedCost) &&
        typeof s.video === 'boolean' &&
        typeof s.discovery === 'boolean',
      'Invalid plant',
    )
  }
  validateBeds(p)
}

function validateDisplay(p: Bloom) {
  const g = p.garden,
    d = p.display
  check(
    natural(d.rank, studio.display.length - 1) &&
      nextSafe(d.serial) &&
      Array.isArray(d.entries) &&
      d.entries.length <= studio.display[d.rank],
    'Invalid display',
  )
  check(
    unique(d.entries.map((e) => e.bouquet.id)) &&
      unique(d.entries.map((e) => actionKey(e.bouquet))) &&
      d.entries.every(
        (e) =>
          validBouquet(e.bouquet, g.known) &&
          !!e.bouquet.name.trim() &&
          /^bouquet-[1-9]\d*$/.test(e.bouquet.id) &&
          natural(Number(e.bouquet.id.slice('bouquet-'.length)), d.serial) &&
          nextSafe(e.sales) &&
          balanceSafe(e.revenue),
      ),
    'Invalid recipes',
  )
  check(
    d.entries.length ? d.entries.some((e) => e.bouquet.id === d.featured) : d.featured === '',
    'Invalid featured recipe',
  )
  const draft = d.draft
  if (p.finale !== undefined) check(validFinale(p, p.finale), 'Invalid finale')
  if (draft !== undefined) {
    const b = draft.value
    const old = d.entries.find((e) => e.bouquet.id === b.id)?.bouquet
    const level = cap(p.cleared),
      finale = draft.from === 'finale'
    const rank = finale ? 1 : tier(p.reputation)
    check(
      validBouquet(b, g.known, true) &&
        typeof b.main === 'string' &&
        (!b.id || old) &&
        (!finale || (!b.id && level === campaign.length)) &&
        studio.shapeAt[shapes.indexOf(b.shape)] <= level &&
        (old?.paper === b.paper || supplies('paper', level, rank).includes(b.paper)) &&
        (old?.ribbon === b.ribbon || supplies('ribbon', level, rank).includes(b.ribbon)) &&
        (!b.charm || old?.charm === b.charm || supplies('charm', level, rank).includes(b.charm)) &&
        ['display', 'finale'].includes(draft.from) &&
        natural(draft.selected, species.length - 1) &&
        (draft.pending === undefined || catalog.has(draft.pending)) &&
        (draft.waiting === undefined ||
          (draft.pending !== undefined &&
            Array.isArray(draft.waiting) &&
            draft.waiting.length < catalog.size &&
            unique(draft.waiting) &&
            draft.waiting.every((id) => id !== draft.pending && catalog.has(id)))) &&
        (draft.target === undefined || catalog.has(draft.target)),
      'Invalid draft',
    )
  }
}

export function restoreBloom(raw: unknown) {
  const source = raw as Bloom
  check(
    source?.version === bloomVersion &&
      natural(source.cleared, campaign.length) &&
      balanceSafe(source.coins) &&
      balanceSafe(source.sun) &&
      balanceSafe(source.reputation),
    'Invalid wallet',
  )
  const p = upgradePreview(source)
  check(
    nextSafe(p.attempts) && natural(p.wins, p.attempts) && natural(p.lastSettlement, p.attempts),
    'Invalid progress',
  )
  validateEquipment(p)
  validateBoosters(p)
  check(
    nextSafe(p.boosterChoices) &&
      Object.keys(p.boosters).length === boosterKeys.length &&
      Object.values(p.boosters).every(nextSafe),
    'Invalid booster count',
  )
  validateMarks(p)
  validateGarden(p)
  validateDisplay(p)
  validateFriends(p)
  validateMail(p)
  validateAds(p)
  validateCalendar(p)
  validatePavilion(p)
  check(p.giftDeferred === undefined || typeof p.giftDeferred === 'boolean', 'Invalid gift')
  if (p.run !== undefined) {
    validateSession(p, p.run)
    validatePost(p.run.post)
    if (p.run.visitMilestones !== undefined) {
      const { level, part, free } = p.run.plan
      check(p.run.special === 'served' && p.run.plan.special?.available, 'Unpaid visit receipt')
      validateVisit(p, level, part, !!free, p.run.visitMilestones)
    }
  }
  if (p.payout !== undefined) validateReceipt(p, p.payout)
  return p
}
