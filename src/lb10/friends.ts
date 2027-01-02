import { tr } from '../i18n'
import { availableBoosters } from './boosters'
import { campaign, cap, chapter, check, config, hue, keys, natural, people, unique } from './catalog'
import type { Booster } from './order'
import type { Bloom } from './profile'

const { social, service } = config
export const friendIds = keys(social.bonuses)
export type Friend = (typeof friendIds)[number]
export type RepeatLetter = {
  day: number
  swapped: boolean
  friend: Friend
  needs: string[]
  coins: number
  sun: number
  booster?: Booster
}
export type Friends = {
  // Story visit and letter IDs are their authored unlock levels. Shuffling
  // the board or translating a title cannot invalidate an earned reward.
  visits: number[]
  letters: number[]
  active: string[]
  rewards: number[]
  gallery: string
  landscape: number
  photo: boolean
  freeDays: number
  lastFreeAttempt: number
  lastDeliveryDay: number
  lastLegendDay: number
  repeat?: RepeatLetter
}
export type FriendOwner = Pick<Bloom, 'cleared' | 'garden' | 'attempts' | 'coins' | 'sun'> & {
  friends: Friends
  boosters: Record<Booster, number>
}

export function newFriends(): Friends {
  return {
    visits: [],
    letters: [],
    active: [],
    rewards: [],
    gallery: '',
    landscape: 0,
    photo: false,
    freeDays: 0,
    lastFreeAttempt: 0,
    lastDeliveryDay: 0,
    lastLegendDay: 0,
  }
}

export const letterId = (after: number) => 'letter-' + after
export const repeatId = (r: RepeatLetter) => 'day-' + r.day + (r.swapped ? '-b' : '-a')
export const letterSlots = (p: FriendOwner) =>
  p.cleared < social.lettersAfter ? 0 : social.letterSlots[chapter(p.cleared) - 1]

export function hearts(p: FriendOwner, id: string) {
  const friend = friendIds.find((f) => f === id)
  if (!friend || service.meet[friend] > cap(p.cleared)) return 0
  const visit = people.visits.some((v) => v.friend === friend && p.friends.visits.includes(v.level))
  const letter = people.letters.some((l) => l.friend === friend && p.friends.letters.includes(l.after))
  return 1 + Number(visit) + Number(letter)
}
export const heartTotal = (p: FriendOwner) => friendIds.reduce((total, id) => total + hearts(p, id), 0)
const maxHearts = () => social.milestones.at(-1)!.at
export const festivalReady = (p: FriendOwner) => p.cleared >= campaign.length && heartTotal(p) === maxHearts()
export function takePhoto(p: FriendOwner) {
  if (p.friends.photo || !festivalReady(p)) return false
  syncFriends(p)
  p.friends.photo = true
  return true
}

// A newly introduced friend can cross a threshold between two requests.
// Settle it at that point as well as after each delivery, never during reads.
export function syncFriends(p: FriendOwner) {
  const total = heartTotal(p)
  const granted: number[] = []
  for (const prize of social.milestones) {
    if (prize.at > total || p.friends.rewards.includes(prize.at)) continue
    if (prize.at === maxHearts() && !festivalReady(p)) continue
    p.friends.rewards.push(prize.at)
    for (const id of prize.boosters) p.boosters[id as Booster]++
    granted.push(prize.at)
  }
  return granted
}

export function friendBonuses(p: FriendOwner, free = false) {
  const rate = (id: Friend) => (hearts(p, id) === 3 ? social.bonuses[id] : 0)
  return {
    patienceBonus: rate('lea'),
    bonus: rate('marta') + (free ? rate('rik') : 0),
    energyBonus: rate('flora'),
    refillBonus: rate('oli'),
    speedBonus: rate('mei'),
  }
}
export function friendDecorations(p: FriendOwner) {
  const decor = people.letters.flatMap((l, i) =>
    p.friends.letters.includes(l.after) ? [social.letterDecor[i]] : [],
  )
  for (const { at, decor: id } of social.milestones)
    if (id && p.friends.rewards.includes(at) && (id !== 'photo' || p.friends.photo)) decor.push(id)
  return decor
}

// A deterministic draw per attempt keeps everyone in place through a save,
// modal, locale change or view resize. Each ID has its own garden landmark.
export function gardenFriends(p: FriendOwner, festival = false) {
  if (festival && festivalReady(p)) return [...friendIds]
  const pool = friendIds.filter((id) => hearts(p, id) > 0)
  const result: Friend[] = []
  let seed = Math.imul(p.attempts + 1, 0x9e3779b9) >>> 0
  while (pool.length && result.length < social.gardenCount) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const index = Math.floor((seed / 4294967296) * pool.length)
    result.push(...pool.splice(index, 1))
  }
  return result
}
export function displayFlower(p: FriendOwner, id: string) {
  if (!hearts(p, 'rik') || !p.garden.known.includes(id)) return false
  p.friends.gallery = id
  return true
}
export function nextLandscape(p: FriendOwner) {
  if (!hearts(p, 'flora')) return false
  p.friends.landscape = (p.friends.landscape + 1) % social.landscapes
  return true
}

export function friendInfo(id: Friend) {
  const [place, line, bonus] = {
    lea: [
      tr('Солнечная поляна', 'Sunny glade'),
      tr(
        'Бабушка научила меня плести венки. Этот подарю маме!',
        'Grandma taught me to weave wreaths. This one is for Mum!',
      ),
      tr('Терпение гостей', 'Guest patience'),
    ],
    rik: [
      tr('Витрина на ярмарке', 'Fair window'),
      tr('Какой цветок поставим в центре выставки?', 'Which flower should take centre stage?'),
      tr('Монеты свободных дней', 'Free day coins'),
    ],
    marta: [
      tr('Скамейка у арки', 'Bench by the arch'),
      tr('На свадебном фото цветёт весь наш сад.', 'Our whole garden is in bloom in the wedding photo.'),
      tr('За букет с округлением', 'Per bouquet, rounded'),
    ],
    flora: [
      tr('Мольберт', 'Easel'),
      tr(
        'На закате я вижу три разных пейзажа. Хочешь взглянуть?',
        'I see three different landscapes at sunset. Want to look?',
      ),
      tr('Энергия сада', 'Garden energy'),
    ],
    oli: [
      tr('Пристань у мельницы', 'Mill jetty'),
      tr('Колесо снова крутится! Прокатимся на лодке?', 'The wheel turns again! Fancy a boat ride?'),
      tr('Пополнение вёдер', 'Bucket refill speed'),
    ],
    mei: [
      tr('Чай под сакурой', 'Tea under the cherry tree'),
      tr(
        'Тонкий бант требует терпения. За чаем покажу как.',
        'A neat bow takes patience. I’ll show you over tea.',
      ),
      tr('Скорость оформления', 'Wrapping speed'),
    ],
  }[id]
  return { id, meet: service.meet[id], place, line, bonus: bonus + ' +' + social.bonuses[id] + '%' }
}

function validateRepeat(p: FriendOwner, r: RepeatLetter) {
  const f = p.friends
  const rules = social.repeat
  check(
    natural(r.day, f.freeDays) &&
      r.day === f.lastDeliveryDay + rules.interval &&
      typeof r.swapped === 'boolean',
    'Invalid repeat day',
  )
  check(friendIds.includes(r.friend) && hearts(p, r.friend) > 0, 'Unknown repeat author')
  check(
    Array.isArray(r.needs) && unique(r.needs) && r.needs.every((id) => p.garden.known.includes(id)),
    'Unknown repeat variety',
  )
  const count = r.needs.length
  const bounds = count === rules.sizes.regular ? rules.regular : rules.rare
  const validCoins =
    natural(r.coins, bounds[1]) &&
    r.coins >= bounds[0] &&
    [rules.sizes.regular, rules.sizes.rare].includes(count)
  const validSun =
    r.sun === 1 &&
    count === rules.sizes.legend &&
    hue(r.needs[0]) === 'legend' &&
    r.day - f.lastLegendDay >= rules.legendGap
  const validBoost =
    r.booster !== undefined && availableBoosters(p).includes(r.booster) && count === rules.sizes.booster
  check(
    natural(r.coins) &&
      natural(r.sun) &&
      ((validCoins && !r.sun && r.booster === undefined) ||
        (validSun && !r.coins && r.booster === undefined) ||
        (validBoost && !r.sun && !r.coins)),
    'Invalid repeat reward',
  )
}

export function validateFriends(p: FriendOwner) {
  const f = p.friends
  const known = (id: string) => p.garden.known.includes(id)
  const earned = (n: number) => natural(n, cap(p.cleared))
  check(
    f &&
      Array.isArray(f.visits) &&
      unique(f.visits) &&
      f.visits.every((n) => earned(n) && people.visits.some((v) => v.level === n && known(v.request))),
    'Invalid visits',
  )
  check(
    Array.isArray(f.letters) &&
      unique(f.letters) &&
      f.letters.every(
        (n) => natural(n, p.cleared) && people.letters.some((l) => l.after === n && l.needs.every(known)),
      ),
    'Invalid letters',
  )
  const score = heartTotal(p)
  check(
    Array.isArray(f.rewards) &&
      unique(f.rewards) &&
      f.rewards.every(
        (n) =>
          natural(n, score) &&
          social.milestones.some((m) => m.at === n) &&
          (n !== maxHearts() || festivalReady(p)),
      ),
    'Invalid heart prizes',
  )
  check(
    typeof f.photo === 'boolean' && (!f.photo || (festivalReady(p) && f.rewards.includes(maxHearts()))),
    'Invalid group photo',
  )
  check(
    (f.gallery === '' || (hearts(p, 'rik') && known(f.gallery))) &&
      natural(f.landscape, social.landscapes - 1) &&
      (!f.landscape || hearts(p, 'flora')),
    'Invalid friend scene',
  )
  check(
    natural(f.lastFreeAttempt, p.attempts) &&
      natural(f.freeDays, f.lastFreeAttempt) &&
      !!f.freeDays === !!f.lastFreeAttempt &&
      natural(f.lastDeliveryDay, f.freeDays) &&
      natural(f.lastLegendDay, f.lastDeliveryDay) &&
      (!f.freeDays || p.cleared >= config.rules.chapterSize),
    'Invalid free day history',
  )
  const available = people.letters
    .filter((l) => l.after <= p.cleared && !f.letters.includes(l.after))
    .map((l) => letterId(l.after))
  if (f.repeat !== undefined) {
    validateRepeat(p, f.repeat)
    available.push(repeatId(f.repeat))
  } else check(f.freeDays - f.lastDeliveryDay < social.repeat.interval, 'Missing repeat letter')
  check(
    Array.isArray(f.active) &&
      f.active.length <= letterSlots(p) &&
      unique(f.active) &&
      f.active.every((id) => available.includes(id)),
    'Invalid active letters',
  )
}
