import { tr } from '../i18n'
import { availableBoosters } from './boosters'
import { actionKey, bouquet } from './bouquet'
import { campaign, cap, catalog, config, hue, people, supplies } from './catalog'
import {
  friendIds,
  hearts,
  letterId,
  letterSlots,
  repeatId,
  syncFriends,
  type Friend,
  type FriendOwner,
  type RepeatLetter,
} from './friends'
import type { Booster, Run, Special } from './order'

const { social, rules } = config
const repeat = social.repeat
const englishTitles = [
  'A Gift for Mum',
  'Autumn Stores',
  'Wedding Memories',
  'Flowers for a Duckling',
  'River Sunset',
  'Tea for Friends',
  'Sunset Colours',
  'A Rare Collection',
  'A Bouquet of Friendship',
]

type Prize = {
  friend: string
  needs: string[]
  coins: number
  sun: number
  booster?: Booster
  decor?: string
}
export type FriendAward = Prize & { milestones: number[] }
export type RequestCard = Prize & {
  id: string
  title: string
  kind: 'story' | 'repeat'
  after: number
  missing: string[]
  active: boolean
  done: boolean
  canAccept: boolean
  canSwap: boolean
}

// A visit belongs to one named part, so a two- or three-shift level never
// repeats the request just because a second part began. Replaying that part
// offers it again until the saved personal reward has been collected.
export function visitFor(p: FriendOwner, level: number, part = 0): Special | undefined {
  if (part !== social.visitPart || level > cap(p.cleared) || p.friends.visits.includes(level)) return
  const i = people.visits.findIndex((v) => v.level === level)
  if (i < 0) return
  const { friend, request } = people.visits[i]
  const [min, max] = social.arrival
  const at = min + ((level + p.attempts) % (max - min + 1))
  const papers = supplies('paper', level),
    ribbons = supplies('ribbon', level)
  const b = bouquet([request], { paper: papers[i % papers.length], ribbon: ribbons[i % ribbons.length] })
  return { friend, at, bouquet: b, available: p.garden.known.includes(request) }
}

function currentVisit(p: FriendOwner, run: Run) {
  const { plan, attempt } = run
  const { level, part, special } = plan
  if (attempt !== p.attempts || plan.free || !special || campaign[level - 1]?.shifts[part]?.id !== plan.id)
    return
  const expected = visitFor(p, level, part)
  if (
    !expected ||
    expected.friend !== special.friend ||
    actionKey(expected.bouquet) !== actionKey(special.bouquet)
  )
    return
  return people.visits.find((v) => v.level === level)
}
export function rememberVisit(p: FriendOwner, run: Run) {
  if (run.special !== 'waiting' && run.special !== 'declined') return false
  const visit = currentVisit(p, run)
  if (!visit || p.garden.known.includes(visit.request) || p.garden.wishes.includes(visit.request))
    return false
  p.garden.wishes.push(visit.request)
  return true
}
export function claimVisit(p: FriendOwner, run: Run): FriendAward | undefined {
  if (run.special !== 'served' || !run.plan.special?.available) return
  const visit = currentVisit(p, run)
  if (!visit || !p.garden.known.includes(visit.request)) return
  p.friends.visits.push(visit.level)
  p.sun += visit.sun
  const milestones = syncFriends(p)
  run.visitMilestones = [...milestones]
  return {
    friend: visit.friend,
    needs: [visit.request],
    sun: visit.sun,
    coins: 0,
    milestones,
  }
}

export function board(p: FriendOwner): RequestCard[] {
  const f = p.friends
  const slots = letterSlots(p)
  if (!slots) return []
  const cards: RequestCard[] = []
  function add(data: Omit<RequestCard, 'active' | 'missing' | 'canAccept'>) {
    const active = f.active.includes(data.id)
    const missing = data.needs.filter((id) => !p.garden.known.includes(id))
    cards.push({ ...data, active, missing, canAccept: !data.done && !active && f.active.length < slots })
  }
  people.letters.forEach((letter, i) => {
    const { after, friend, needs, title, sun } = letter
    if (after > p.cleared) return
    add({
      id: letterId(after),
      kind: 'story',
      after,
      friend,
      title: tr(title, englishTitles[i]),
      needs: [...needs],
      sun,
      coins: 0,
      done: f.letters.includes(after),
      decor: social.letterDecor[i],
      canSwap: false,
    })
  })
  const r = f.repeat
  if (r)
    add({
      id: repeatId(r),
      kind: 'repeat',
      after: r.day,
      title: tr('Письмо из лавки', 'A Letter from the Shop'),
      friend: r.friend,
      needs: [...r.needs],
      coins: r.coins,
      sun: r.sun,
      ...(r.booster && { booster: r.booster }),
      done: false,
      canSwap: !r.swapped,
    })
  return cards
}

export function visitTiming() {
  const shift = social.visitPart + 1
  const first = social.arrival[0]
  return tr(
    `Смена ${shift}. Не раньше чем через ${first} с, когда освобожусь и будет место.`,
    `Shift ${shift}. At least ${first}s in, if I’m free and there’s room.`,
  )
}

// Each heart can be earned in either order. Shop repeats never replace the story letter.
export function requestGreeting(p: FriendOwner, friend: Friend): string | undefined {
  const cards = board(p).filter((c) => c.kind === 'story' && c.friend === friend)
  const visits = people.visits.filter((v) => v.friend === friend)
  const visited = visits.some((v) => p.friends.visits.includes(v.level))
  if (cards.some((c) => c.done)) {
    if (visited || !visits.length) return
    const level = visits[0].level
    const part = social.visitPart + 1
    return level <= p.cleared
      ? tr(
          `Для встречи повтори смену ${part} уровня ${level}.`,
          `To meet me, replay level ${level}, shift ${part}.`,
        )
      : tr(`Ищи меня на уровне ${level}, в смене ${part}.`, `Look for me in level ${level}, shift ${part}.`)
  }
  const active = cards.find((c) => c.active)
  if (active)
    return active.missing.length
      ? tr('Для моего письма не хватает цветов. Рецепт на доске.', 'Check the board for the flowers I need.')
      : tr('Все цветы есть! На доске нажми «Вручить».', 'All flowers found! Tap Deliver on the board.')
  if (!visited) return
  if (cards.length) return tr('Моё письмо ждёт на доске заказов.', 'My letter is on the request board.')
  const next = people.letters.find((l) => l.friend === friend)
  if (next)
    return tr(`Моё письмо придёт после уровня ${next.after}.`, `I’ll write to you after level ${next.after}.`)
}

export function acceptLetter(p: FriendOwner, id: string) {
  if (!board(p).some((l) => l.id === id && l.canAccept)) return false
  p.friends.active.push(id)
  return true
}
export function deferLetter(p: FriendOwner, id: string) {
  const index = p.friends.active.indexOf(id)
  if (index < 0) return false
  p.friends.active.splice(index, 1)
  return true
}

export function deliverLetter(p: FriendOwner, id: string): FriendAward | undefined {
  const card = board(p).find((l) => l.id === id)
  if (!card?.active || card.done || card.missing.length) return
  const f = p.friends
  deferLetter(p, id)
  if (card.kind === 'story') f.letters.push(card.after)
  else {
    f.lastDeliveryDay = f.freeDays
    if (card.sun) f.lastLegendDay = f.freeDays
    delete f.repeat
  }
  const { friend, needs, sun, coins, booster, decor } = card
  p.sun += sun
  p.coins += coins
  if (booster) p.boosters[booster]++
  return {
    friend,
    needs,
    sun,
    coins,
    ...(booster && { booster }),
    ...(decor && { decor }),
    milestones: syncFriends(p),
  }
}

function createRepeat(p: FriendOwner, old?: RepeatLetter): RepeatLetter {
  const day = old?.day ?? p.friends.freeDays
  const seed = day + Number(!!old)
  const friends = friendIds.filter((id) => hearts(p, id) && id !== old?.friend)
  const author = friends[seed % friends.length]
  const known = p.garden.known
  const legends = known.filter((id) => hue(id) === 'legend')
  const index = (Math.floor(day / repeat.interval) - 1 + Number(!!old)) % repeat.modes.length
  let mode = repeat.modes[index] as keyof typeof repeat.sizes
  if (mode === 'legend' && (!legends.length || day - p.friends.lastLegendDay < repeat.legendGap))
    mode = 'regular'
  // Draw only from the actual album and freeze the offer on arrival. Adding
  // a new variety later, reloading, or changing chapter must not reroll it.
  const available = known.filter((id) => hue(id) !== 'legend')
  const start = seed % available.length
  const pool = mode === 'legend' ? legends : [...available.slice(start), ...available.slice(0, start)]
  if (mode === 'rare') {
    const premium = (id: string) => Number(catalog.get(id)!.rarityDraft >= repeat.premiumRarity)
    pool.sort((a, b) => premium(b) - premium(a))
  }
  const needs = pool.slice(0, repeat.sizes[mode])
  const request: RepeatLetter = { day, swapped: !!old, friend: author, needs, sun: 0, coins: 0 }
  if (mode === 'legend') request.sun = 1
  else if (mode === 'booster') {
    const boosts = availableBoosters(p)
    request.booster = boosts[seed % boosts.length]
  } else {
    const [min, max] = repeat[mode]
    request.coins = min + (seed % (max - min + 1))
  }
  return request
}

export function swapLetter(p: FriendOwner, id: string): RequestCard | undefined {
  const f = p.friends
  if (!f.repeat || repeatId(f.repeat) !== id || f.repeat.swapped) return
  const active = f.active.indexOf(id)
  f.repeat = createRepeat(p, f.repeat)
  const next = repeatId(f.repeat)
  if (active >= 0) f.active[active] = next
  return board(p).find((card) => card.id === next)
}

// Successful days, not wall-clock days. The watermark also makes a repeated
// result callback harmless. Deferred letters stay until explicitly delivered.
export function freeDay(p: FriendOwner, run: Run) {
  const f = p.friends
  if (
    p.cleared < rules.chapterSize ||
    !run.plan.free ||
    run.status !== 'won' ||
    !run.score.served ||
    run.score.served < run.plan.required ||
    run.attempt !== p.attempts ||
    run.attempt <= f.lastFreeAttempt
  )
    return false
  f.lastFreeAttempt = run.attempt
  f.freeDays++
  if (!f.repeat && f.freeDays - f.lastDeliveryDay >= repeat.interval) f.repeat = createRepeat(p)
  return true
}
