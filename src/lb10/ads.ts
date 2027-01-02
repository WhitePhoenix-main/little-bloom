import { availableBoosters } from './boosters'
import { campaign, cap, check, config, keys, natural, rules } from './catalog'
import { levelBase, nextPart } from './campaign'
import { mailDay } from './daily'
import { act } from './counter'
import { disabledAds, type AdDriver, type AdKind, type AdSignal } from './adsPlatform'
import type { Booster, Plan, Run } from './order'
import type { Bloom } from './profile'

const settings = config.ads
type Daily = keyof typeof settings.daily
export type AdOffer =
  | { place: 'fountain' | 'double' | 'continue' | 'interstitial' }
  | { place: 'greenhouse'; serial: number }
  | { place: 'boost'; shift: Plan; id: Booster }
export type AdPlace = AdOffer['place']
export type Ads = {
  serial: number
  credited: number
  day: number | null
  used: Record<Daily, number>
  boost?: { attempt: number; shift: string; id: Booster }
  active: number
  cursor: { attempt: number; elapsed: number }
  rewardAt: number | null
  prompt: number
  breaks: number
  lastBreak: { wins: number; active: number }
}

const emptyCounts = () => ({ fountain: 0, greenhouse: 0, double: 0, boost: 0 })
export function newAds(): Ads {
  return {
    serial: 0,
    credited: 0,
    day: null,
    used: emptyCounts(),
    active: 0,
    cursor: { attempt: 0, elapsed: 0 },
    rewardAt: null,
    prompt: 0,
    breaks: 0,
    lastBreak: { wins: 0, active: 0 },
  }
}

type Owner = Pick<Bloom, 'wins' | 'attempts' | 'cleared'> & { ads: Ads }
export function validateAds(p: Owner) {
  const a = p.ads
  check(
    a &&
      natural(a.serial) &&
      natural(a.credited, a.serial) &&
      natural(a.breaks, a.serial) &&
      natural(a.prompt, p.attempts),
    'Invalid ad receipt',
  )
  check(
    (a.day === null || Number.isSafeInteger(a.day)) &&
      (a.rewardAt === null || Number.isSafeInteger(a.rewardAt)) &&
      keys(settings.daily).every(
        (k) => natural(a.used[k], settings.daily[k]) && (!a.used[k] || (a.day !== null && a.credited > 0)),
      ),
    'Invalid ad allowance',
  )
  check(
    Number.isFinite(a.active) &&
      a.active >= 0 &&
      natural(a.lastBreak.wins, p.wins) &&
      Number.isFinite(a.lastBreak.active) &&
      a.lastBreak.active >= 0 &&
      a.lastBreak.active <= a.active &&
      natural(a.cursor.attempt, p.attempts) &&
      Number.isFinite(a.cursor.elapsed) &&
      a.cursor.elapsed >= 0 &&
      a.cursor.elapsed <= a.active,
    'Invalid ad intervals',
  )
  if (a.boost !== undefined) {
    check(
      a.credited > 0 &&
        natural(a.boost.attempt, p.attempts + 1) &&
        a.boost.attempt > 0 &&
        typeof a.boost.shift === 'string' &&
        a.boost.shift.length > 0 &&
        availableBoosters(p).includes(a.boost.id),
      'Invalid ad booster',
    )
  }
}

// Only count simulation time. A second save or resuming a serialized attempt
// with the same elapsed value must never advance the advertising clock.
export function countAdTime(p: Owner, run: Run) {
  const a = p.ads,
    cursor = a.cursor
  if (run.attempt !== p.attempts || run.attempt < cursor.attempt) return
  const previous = cursor.attempt === run.attempt ? cursor.elapsed : 0
  if (run.elapsed <= previous || !Number.isFinite(run.elapsed)) return
  a.active = Math.max(run.elapsed, a.active + (run.elapsed - previous))
  cursor.attempt = run.attempt
  cursor.elapsed = run.elapsed
}

export { isAdBooster } from './boosters'

export type AdResult =
  'rewarded' | 'shown' | 'closed' | 'error' | 'timeout' | 'unavailable' | 'busy' | 'blocked' | 'storage'
export type AdReceipt = { result: AdResult; id?: number }
type Host = {
  profile: () => Bloom
  save: () => boolean
  // An SDK callback can arrive while a history entry is reacquiring the
  // right to save. Deliver it in order only after rechecking the journal.
  deliver?: (process: (valid: boolean) => void) => void
  busy: (value: boolean) => void
  blocked: () => boolean
  driver?: AdDriver
  now?: () => number
  requestTimeoutMs?: number
}

const kindOf = (place: AdPlace): AdKind => (place === 'interstitial' ? 'midgame' : 'rewarded')
const today = (p: Bloom, now: number) =>
  Math.max(mailDay(now), p.ads.day ?? -Infinity, p.mail.day ?? -Infinity)
const left = (a: Ads, place: Daily, day: number) =>
  settings.daily[place] - (day === a.day ? a.used[place] : 0)

function fullLevel(p: Bloom) {
  const r = p.payout
  return (
    !!r &&
    r.success &&
    !r.free &&
    r.stars > 0 &&
    r.level <= p.cleared &&
    r.attempt === p.lastSettlement &&
    r.attempt === p.attempts &&
    r.part === campaign[r.level - 1].shifts.length - 1
  )
}
function breakAllowed(p: Bloom, now: number, driver: AdDriver) {
  if (!fullLevel(p)) return false
  const a = p.ads,
    { level, attempt } = p.payout!
  const { skipLevels, firstSeconds, afterShifts, afterReward, minGap, crazyGap } = settings
  if (
    a.prompt >= attempt ||
    level <= skipLevels ||
    level % rules.chapterSize === 0 ||
    (level + 1) % rules.chapterSize === 0
  )
    return false
  const gap = driver.name === 'crazygames' ? Math.max(crazyGap, minGap) : minGap
  return (
    a.active >= firstSeconds &&
    a.active - a.lastBreak.active >= gap &&
    p.wins - a.lastBreak.wins >= afterShifts[a.breaks % afterShifts.length] &&
    (a.rewardAt === null || now - a.rewardAt >= afterReward * 1000)
  )
}
function eligible(p: Bloom, o: AdOffer, now: number, driver: AdDriver) {
  const a = p.ads,
    run = p.run
  if (o.place === 'continue')
    return !!run && run.status === 'failed' && !!run.failure && !run.continued && !run.plan.free
  if (run) return false
  if (o.place === 'interstitial') return breakAllowed(p, now, driver)
  if (left(a, o.place, today(p, now)) <= 0) return false
  switch (o.place) {
    case 'fountain':
      return cap(p.cleared) >= settings.fountainLevel
    case 'greenhouse':
      return p.garden.pots.some((x) => x.serial === o.serial && !x.video && x.left > 0)
    case 'double': {
      const r = p.payout
      if (
        !r ||
        !fullLevel(p) ||
        !r.firstLevel ||
        !r.firstShift ||
        r.level !== p.cleared ||
        r.doubled !== undefined
      )
        return false
      return (
        campaign[r.level - 1].shifts.every((s) => p.marks[s.id] && !p.marks[s.id].doubled) &&
        levelBase(p, r.level) > 0
      )
    }
    case 'boost': {
      const { id, shift } = o
      if (id === 'basket' && !shift.free && p.marks[shift.id]) return false
      if (a.boost?.attempt === p.attempts + 1 || !availableBoosters(p).includes(id)) return false
      if (id === 'clock' && !shift.limit && !shift.goals.some((g) => g?.kind === 'time')) return false
      if (shift.free) return p.cleared >= rules.chapterSize && !!shift.id
      return (
        shift.level <= cap(p.cleared) &&
        campaign[shift.level - 1]?.shifts[shift.part]?.id === shift.id &&
        (!!p.marks[shift.id] || nextPart(p, shift.level) === shift.part)
      )
    }
  }
}

function grant(p: Bloom, o: AdOffer, day: number) {
  const a = p.ads
  if (o.place === 'continue') return !!p.run && act(p.run, { type: 'continue' }).ok
  if (o.place === 'interstitial') return false
  switch (o.place) {
    case 'fountain':
      p.sun += settings.fountainSun
      break
    case 'greenhouse': {
      const pot = p.garden.pots.find((x) => x.serial === o.serial)!
      pot.left = Math.max(0, pot.left - settings.greenhouseShifts)
      pot.video = true
      break
    }
    case 'double': {
      const r = p.payout!
      const extra = levelBase(p, r.level)
      p.marks[campaign[r.level - 1].shifts[r.part].id].doubled = true
      r.doubled = extra
      r.coins += extra
      p.coins += extra
      break
    }
    case 'boost':
      a.boost = { id: o.id, shift: o.shift.id, attempt: p.attempts + 1 }
      break
  }
  if (day !== a.day) {
    a.day = day
    a.used = emptyCounts()
  }
  a.used[o.place]++
  return true
}

export function createAds(host: Host) {
  const { driver = disabledAds(), now = Date.now } = host
  let active = false
  function supported(place: AdPlace) {
    try {
      return driver.available(kindOf(place))
    } catch {
      return false
    }
  }
  function remaining(place: Daily) {
    const p = host.profile()
    return left(p.ads, place, today(p, now()))
  }
  // Rendering a restored receipt may precede the end of the loading screen.
  // Input still checks visibility, pause, storage and this offer again.
  function present(offer: AdOffer) {
    return supported(offer.place) && eligible(host.profile(), offer, now(), driver)
  }
  function can(offer: AdOffer) {
    return !active && !host.blocked() && present(offer)
  }
  function persist() {
    try {
      return host.save()
    } catch {
      return false
    }
  }

  async function show(input: AdOffer): Promise<AdReceipt> {
    if (active) return { result: 'busy' }
    if (!supported(input.place)) return { result: 'unavailable' }
    if (host.blocked()) return { result: 'blocked' }
    const p = host.profile(),
      a = p.ads,
      start = now()
    // Freeze the choice, even if a selector is rebuilt on a resize.
    const offer = input.place === 'boost' ? { ...input, shift: { ...input.shift } } : { ...input }
    if (!eligible(p, offer, start, driver) || !natural(a.serial + 1)) return { result: 'blocked' }
    const requestDay = today(p, start)
    const rewarded = kindOf(offer.place) === 'rewarded'
    const { attempts, run, payout } = p
    const id = ++a.serial
    if (!rewarded) a.prompt = attempts
    active = true
    host.busy(true)
    try {
      // Reserve a monotonic id before dispatch. No pending grant can be
      // inferred from a reload, a close, or a stale SDK callback.
      if (!persist()) return { id, result: 'storage' }
      return await new Promise<AdReceipt>((resolve) => {
        let done = false,
          opened = false,
          confirmed = false,
          failedSave = false
        const current = () =>
          host.profile() === p &&
          p.ads === a &&
          a.serial === id &&
          p.attempts === attempts &&
          p.run === run &&
          p.payout === payout
        const previous = a.lastBreak
        const timer = setTimeout(
          () => dispatch('timeout'),
          host.requestTimeoutMs ?? settings.requestTimeoutMs,
        )
        function save() {
          if (!persist()) failedSave = true
        }
        function rememberVideo() {
          a.rewardAt = Math.max(a.rewardAt ?? -Infinity, Math.floor(now()))
        }
        function finish(result: AdResult) {
          done = true
          clearTimeout(timer)
          resolve({ id, result: failedSave ? 'storage' : result })
        }
        function dispatch(signal: AdSignal) {
          if (done) return
          // The SDK has opened the overlay even if the page is still waiting
          // for its writer lock. Do not queue a request timeout behind open.
          if (signal === 'open') clearTimeout(timer)
          if (!host.deliver) return notify(signal)
          host.deliver((valid) => {
            if (done) return
            if (valid) notify(signal)
            else finish('blocked')
          })
        }
        function notify(signal: AdSignal) {
          if (done) return
          if (!current()) return finish('blocked')
          if (signal === 'open') {
            if (opened || confirmed) return
            opened = true
            if (rewarded) rememberVideo()
            else a.lastBreak = { wins: p.wins, active: a.active }
            save()
            return
          }
          if (signal === 'reward') {
            if (!rewarded || confirmed || a.credited >= id) return
            if (!eligible(p, offer, now(), driver)) return
            const day = Math.max(requestDay, today(p, now()))
            if (!grant(p, offer, day)) return
            confirmed = true
            a.credited = id
            rememberVideo()
            // The player can close the tab after confirmation and before the
            // SDK closes. All effects and the receipt share this journal save.
            save()
            return
          }
          if (rewarded) {
            if (opened || confirmed) {
              const prior = a.rewardAt
              rememberVideo()
              if (prior !== a.rewardAt) save()
            }
            finish(confirmed ? 'rewarded' : signal === 'shown' ? 'closed' : signal)
          } else {
            if (signal === 'shown') {
              a.lastBreak = { wins: p.wins, active: a.active }
              a.breaks++
              save()
            } else if (opened) {
              a.lastBreak = previous
              save()
            }
            finish(signal)
          }
        }
        try {
          const pending = driver.request(kindOf(offer.place), dispatch)
          if (pending) void pending.catch(() => dispatch('error'))
        } catch {
          dispatch('error')
        }
      })
    } finally {
      active = false
      host.busy(false)
    }
  }
  return { present, can, show, busy: () => active, supported, remaining }
}
export type AdController = ReturnType<typeof createAds>
