import { tr } from '../i18n'
import { availableBoosters } from './boosters'
import { cap, chapter, check, config, natural } from './catalog'
import { friendIds } from './friends'
import {
  advanceCounter,
  advanceGarden,
  categories,
  categoryName,
  checkTask,
  chooseTask,
  done,
  emptyCursor,
  taskAvailable,
  taskName,
  type Cursor,
  type MailEvent,
  type Task,
} from './tasks'
import type { Booster } from './order'
import type { Bloom } from './profile'

export type { MailEvent } from './tasks'
const settings = config.mail
export type CalendarGift =
  { kind: 'coins' | 'sun'; amount: number } | { kind: 'booster'; id: Booster; amount: number }
export type MailReward =
  CalendarGift | { kind: 'stamp' | 'thanks'; amount: number } | { kind: 'decor'; id: string; amount: number }
export type CalendarOffer = CalendarGift | { kind: 'choice'; options: Booster[] }
export type Mail = {
  day: number | null
  index: number
  claimed: boolean
  history: CalendarGift[]
  tasks: Task[]
  replaced: boolean
  activeDays: number
  cursor: Cursor
}
type Owner = Pick<Bloom, 'cleared' | 'attempts' | 'garden' | 'sun' | 'coins' | 'boosters'> & { mail: Mail }

export function newMail(): Mail {
  return {
    day: null,
    index: 0,
    claimed: false,
    history: [],
    tasks: [],
    replaced: false,
    activeDays: 0,
    cursor: emptyCursor(),
  }
}
export const mailOpen = (p: Pick<Owner, 'cleared'>) => cap(p.cleared) >= settings.opensAt

export function validateMail(p: Owner) {
  const m = p.mail
  check(
    m && (m.day === null || Number.isSafeInteger(m.day)) && natural(m.index, chapter(p.cleared) - 1),
    'Invalid mail day',
  )
  check(
    typeof m.claimed === 'boolean' && typeof m.replaced === 'boolean' && natural(m.activeDays),
    'Invalid mail flags',
  )
  check(
    Array.isArray(m.history) &&
      m.history.length <= settings.calendar.length &&
      (m.claimed ? m.history.length > 0 : m.history.length < settings.calendar.length),
    'Invalid login sequence',
  )
  for (const [i, gift] of m.history.entries()) {
    const offer = settings.calendar[i]
    if (offer.kind === 'coins' || offer.kind === 'sun')
      check(gift.kind === offer.kind && offer.amount?.includes(gift.amount), 'Invalid calendar value')
    else
      check(
        gift.kind === 'booster' && availableBoosters(p).includes(gift.id) && gift.amount === 1,
        'Invalid calendar booster',
      )
  }
  check(
    Array.isArray(m.tasks) && m.tasks.length === (m.day === null ? 0 : categories.length),
    'Invalid mail tasks',
  )
  m.tasks.forEach((task, i) => checkTask(task, categories[i], m.index))
  if (m.day === null) check(!m.activeDays && !m.history.length && !m.replaced, 'Mail has no day')
  else check(mailOpen(p) && (m.tasks.filter(done).length < 2 || m.activeDays > 0), 'Invalid mail day count')
  const c = m.cursor
  check(
    c &&
      natural(c.attempt, p.attempts) &&
      natural(c.served) &&
      natural(c.guests, c.served) &&
      natural(c.quick, c.served) &&
      natural(c.dayServed, c.served) &&
      natural(c.dayQuick, c.quick) &&
      typeof c.won === 'boolean',
    'Invalid mail cursor',
  )
  check(
    c.dayQuick <= c.dayServed &&
      c.quick - c.dayQuick <= c.served - c.dayServed &&
      ((m.day !== null && c.attempt > 0 && c.served > 0) || (!c.attempt && !c.served && !c.won)),
    'Inconsistent mail cursor',
  )
}

// Use local calendar fields before converting the date to a sortable civil day.
// Subtracting four hours in milliseconds would shift the boundary on DST days.
export function mailDay(now: number) {
  const d = new Date(now)
  check(Number.isFinite(d.getTime()), 'Invalid local time')
  const date = d.getDate() - Number(d.getHours() < settings.resetHour)
  return Date.UTC(d.getFullYear(), d.getMonth(), date) / 86400000
}

export function updateMail(p: Owner, now: number) {
  if (!mailOpen(p)) return false
  const m = p.mail
  const today = mailDay(now)
  if (m.day !== null && today <= m.day) return false
  m.day = today
  m.index = chapter(p.cleared) - 1
  m.claimed = false
  if (m.history.length === settings.calendar.length) m.history = []
  m.replaced = false
  m.tasks = categories.map((category) => chooseTask(p, today, m.index, category))
  m.cursor.dayServed = m.cursor.served
  m.cursor.dayQuick = m.cursor.quick
  return true
}

function boosterFor(p: Owner, id: string | undefined) {
  const open = availableBoosters(p)
  const key = open.find((b) => b === id) ?? open[0]
  check(key, 'No mail booster available')
  return key
}

function calendarOffer(p: Owner, index: number): CalendarOffer {
  const item = settings.calendar[index]
  if (item.kind === 'coins' || item.kind === 'sun')
    return { kind: item.kind, amount: item.amount![chapter(p.cleared) - 1] }
  if (item.kind === 'choice') return { kind: 'choice', options: availableBoosters(p) }
  return { kind: 'booster', id: boosterFor(p, item.id), amount: 1 }
}

function award(p: Owner, prize: CalendarGift) {
  if (prize.kind === 'booster') p.boosters[prize.id] += prize.amount
  else p[prize.kind] += prize.amount
}

export function claimCalendar(p: Owner, now: number, choice?: Booster): CalendarGift | undefined {
  updateMail(p, now)
  const m = p.mail
  if (!mailOpen(p) || m.claimed) return
  const gift = calendarOffer(p, m.history.length)
  let actual: CalendarGift
  if (gift.kind === 'choice') {
    const id = choice ?? (gift.options.length === 1 ? gift.options[0] : undefined)
    if (!id || !gift.options.includes(id)) return
    actual = { kind: 'booster', id, amount: 1 }
  } else actual = gift
  award(p, actual)
  m.history.push({ ...actual })
  m.claimed = true
  return actual
}

export function rerollTask(p: Owner, now: number, i: number) {
  updateMail(p, now)
  const m = p.mail
  if (m.day === null || !natural(i, categories.length - 1) || m.replaced || done(m.tasks[i])) return false
  m.tasks[i] = chooseTask(p, m.day, m.index, categories[i], m.tasks[i].id)
  m.replaced = true
  if (categories[i] === 'mastery') {
    m.cursor.dayServed = m.cursor.served
    m.cursor.dayQuick = m.cursor.quick
  }
  return true
}

function taskRewards(p: Owner, before: number): MailReward[] {
  const m = p.mail
  const after = m.tasks.filter(done).length
  const out: MailReward[] = []
  const grant = (prize: CalendarGift) => {
    award(p, prize)
    out.push(prize)
  }
  if (before < 1 && after >= 1) grant({ kind: 'coins', amount: settings.taskCoins[chapter(p.cleared) - 1] })
  if (before < 2 && after >= 2) {
    grant({ kind: 'sun', amount: settings.taskSun })
    out.push({ kind: 'stamp', amount: 1 })
    m.activeDays++
    if (m.activeDays % settings.stampGoal === 0) {
      const index = m.activeDays / settings.stampGoal - 1
      const id = boosterFor(p, settings.parcelBoosters[index % settings.parcelBoosters.length])
      grant({ kind: 'booster', id, amount: 1 })
      if (index < settings.parcels.length) out.push({ kind: 'decor', id: settings.parcels[index], amount: 1 })
    }
  }
  if (before < categories.length && after === categories.length) out.push({ kind: 'thanks', amount: 1 })
  return out
}

export function mailEvent(p: Owner, now: number, event: MailEvent): MailReward[] {
  if (!mailOpen(p)) return []
  updateMail(p, now)
  const m = p.mail
  const before = m.tasks.filter(done).length
  if ('run' in event) {
    const run = event.run
    if (run.attempt !== p.attempts || (event.type === 'win' && run.status !== 'won')) return []
    advanceCounter(m.tasks, m.cursor, m.index, run, event.type === 'win')
  } else advanceGarden(p, m.tasks[categories.indexOf('garden')], event)
  const rewards = taskRewards(p, before)
  if ('run' in event && rewards.length) event.run.post = [...(event.run.post ?? []), ...rewards]
  return rewards
}

export function mailDecorations(p: Pick<Owner, 'mail'>) {
  return settings.parcels.slice(0, Math.floor(p.mail.activeDays / settings.stampGoal))
}
export function postalDecorName(id: string) {
  const i = settings.parcels.indexOf(id)
  return tr(
    [
      'Табличка',
      'Скворечник',
      'Корзинка',
      'Гирлянда',
      'Лейка',
      'Домик бабочек',
      'Статуэтка',
      'Золотая почта',
    ][i],
    [
      'Sign',
      'Birdhouse',
      'Basket',
      'Garland',
      'Watering can',
      'Butterfly house',
      'Statuette',
      'Golden postbox',
    ][i],
  )
}

const greetings = [
  [
    'В кармашке фартука нашлась монетка. Пусть пригодится!',
    'I found a coin in my apron. I hope it comes in handy!',
  ],
  ['Сегодня я возьму на себя хлопоты со временем.', 'Let me help you keep track of the time today.'],
  ['На ярмарке все спрашивают про твои цветы.', 'Everyone at the fair is asking about your flowers.'],
  ['Передаю привет всей очереди у прилавка.', 'A little something for the queue at your counter.'],
  [
    'За каждый букет, который порадовал друзей. Спасибо!',
    'Thank you for all the bouquets that made our friends smile!',
  ],
  ['У меня целая коробка подарков. Выбери любимый!', 'I have a whole box of gifts. Pick your favourite!'],
  [
    'В конверте два солнечных лучика для твоего сада.',
    'Two rays of sunshine for your garden are tucked inside.',
  ],
] as const

export function mailView(p: Owner, now: number) {
  updateMail(p, now)
  const m = p.mail
  const open = m.day !== null
  const gardenIndex = categories.indexOf('garden')
  const gardenTask = m.tasks[gardenIndex]
  // A pot may have been collected elsewhere. Repair an exhausted objective
  // without spending today's optional task swap or losing a completed reward.
  if (m.day !== null && !done(gardenTask) && !taskAvailable(p, gardenTask.id))
    m.tasks[gardenIndex] = chooseTask(p, m.day, m.index, 'garden', gardenTask.id)
  const current = m.history.length - Number(m.claimed)
  const completed = m.tasks.filter(done).length
  const contacts = friendIds.filter((id) => config.service.meet[id] <= cap(p.cleared))
  const sender = contacts[Math.abs(m.day ?? 0) % contacts.length]
  const [ru, en] = greetings[current]
  const calendar = open
    ? settings.calendar.map((_, i) => ({
        day: i + 1,
        current: i === current,
        claimed: i < m.history.length,
        gift: m.history[i] ? { ...m.history[i] } : calendarOffer(p, i),
      }))
    : []
  const tasks = m.tasks.map((t, i) => ({
    id: t.id,
    category: categories[i],
    label: categoryName(categories[i]),
    title: taskName(t.id, m.index),
    target: t.target,
    progress: t.progress,
    done: done(t),
    canReroll: !m.replaced && !done(t),
  }))
  return {
    open,
    sender,
    message: tr(ru, en),
    calendar,
    tasks,
    completed,
    loginDay: current + 1,
    canClaim: open && !m.claimed,
    activeDays: m.activeDays,
    stamps: m.activeDays % settings.stampGoal,
    stampGoal: settings.stampGoal,
    parcels: Math.floor(m.activeDays / settings.stampGoal),
    decorations: mailDecorations(p),
    taskCoins: settings.taskCoins[chapter(p.cleared) - 1],
    taskSun: settings.taskSun,
    thanks: completed === categories.length,
  }
}

export type MailView = ReturnType<typeof mailView>
