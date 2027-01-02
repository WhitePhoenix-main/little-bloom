import { tr } from '../i18n'
import { config, natural } from './catalog'
import {
  claimCalendar,
  mailDay,
  mailDecorations,
  mailOpen,
  mailView,
  postalDecorName,
  rerollTask,
  updateMail,
  type MailView,
  type CalendarOffer,
  type MailReward,
} from './daily'
import type { Bloom } from './profile'
import { btn, cash, close, icon, img, sun, tick, title, wallet, type UI, type Frame } from './ui'
import { paintPostal, postalArt } from './art/postal'
import { boosterArt, boosterLabel, paintBoosters } from './art/boostArt'
import { friendArt, friendName, paintFriends } from './shopFriends'
import { availableBoosters } from './boosters'
import type { Booster } from './order'
import './mailView.css'

export { paintPostal }
const titleMail = () => tr('Почта', 'Mail')
const settings = config.mail
// Landmarks belong to the same 2400×1550 canvas as the house and flower beds.
const spots: Record<string, [number, number, number]> = {
  sign: [923, 992, 88],
  birdhouse: [965, 570, 96],
  basket: [1016, 1016, 74],
  garland: [1200, 610, 204],
  wateringCan: [1112, 1075, 72],
  butterflies: [1420, 974, 88],
  statue: [1297, 957, 80],
  goldenPost: config.world.buildings.mail as [number, number, number],
}
export function postalRewards(p: Bloom) {
  return mailDecorations(p)
    .map((id) => {
      const [x, y, size] = spots[id]
      const z = id === 'garland' ? config.world.buildings.manor[1] + 1 : id === 'goldenPost' ? y - 1 : y
      return `<span class="post-landmark post-${id}" title="${postalDecorName(id)}" style="left:${x}px;top:${y}px;z-index:${z};width:${size}px">${postalArt(id)}</span>`
    })
    .join('')
}
export function hasMail(p: Bloom): boolean {
  return mailOpen(p) && (!p.mail.claimed || p.mail.day === null || mailDay(Date.now()) > p.mail.day)
}
export function postalNotice(rewards: MailReward[]) {
  if (!rewards.length) return ''
  const items = rewards.map((r) => {
    switch (r.kind) {
      case 'coins':
        return '+' + r.amount + tr(' монет', ' coins')
      case 'sun':
        return '+' + r.amount + tr(' солнышко', ' sunshine')
      case 'stamp':
        return tr('Штамп', 'Stamp')
      case 'thanks':
        return tr('Спасибо!', 'Thanks!')
      case 'booster':
        return boosterLabel(r.id)
      case 'decor':
        return postalDecorName(r.id)
    }
  })
  return [titleMail(), ...items].join(' · ')
}
const tabs = ['calendar', 'tasks', 'parcels']
const tabName = (i: number) => tr(['Календарь', 'Задания', 'Посылки'][i], ['Calendar', 'Tasks', 'Parcels'][i])
const resetLabel = () =>
  tr('Обновление в ', 'Resets at ') + String(settings.resetHour).padStart(2, '0') + ':00'
const dayLabel = (day: number) => tr('День ', 'Day ') + day
const badge = (ok: boolean) => (ok ? '<i class="post-notice"></i>' : '')
const dayKey = (p: Bloom) => [p.mail.day, p.mail.history.length].join('.')

function drawing(gift: CalendarOffer) {
  switch (gift.kind) {
    case 'coins':
      return img('coin')
    case 'sun':
      return img('sun')
    case 'booster':
      return boosterArt(gift.id)
    case 'choice':
      return img('gift')
  }
}
function giftName(gift: CalendarOffer) {
  switch (gift.kind) {
    case 'coins':
    case 'sun':
      return String(gift.amount)
    case 'booster':
      return boosterLabel(gift.id)
    case 'choice':
      return tr('Выбор', 'Choice')
  }
}
function giftLabel(gift: CalendarOffer) {
  const amount = giftName(gift)
  if (gift.kind === 'coins') return tr('Монеты', 'Coins') + ' · ' + amount
  if (gift.kind === 'sun') return tr('Солнышки', 'Sunshine') + ' · ' + amount
  return amount
}
function calendar(p: Bloom, m: MailView, frame: Frame) {
  const tiles = m.calendar
    .map((day) => {
      const { gift, claimed, current } = day
      const state = claimed ? tr(' · Получено', ' · Claimed') : ''
      const label = dayLabel(day.day) + ' · ' + giftLabel(gift) + state
      return `<div class="tile post-day${current ? ' chosen' : ''}${claimed ? ' was-claimed' : ''}" data-day="${day.day}" role="img" aria-label="${label}" title="${label}" ${current ? 'aria-current="date"' : ''}>
      <b>${dayLabel(day.day)}</b>
      <span class="post-icon">${drawing(gift)}</span>
      <strong>${giftName(gift)}</strong>
      ${claimed ? tick() : ''}
    </div>`
    })
    .join('')
  const gift = m.calendar[m.loginDay - 1].gift
  const options = gift.kind === 'choice' ? gift.options : []
  const choice = options.length > 1 && m.canClaim
  const pick = options.find((id) => id === frame.pick)
  const buttons = choice
    ? `<div class="post-picks">${options.map((id) => btn('chooseDay', boosterArt(id) + (pick === id ? tick() : ''), id, 'tile' + (id === pick ? ' picked' : ''), boosterLabel(id), false, id === pick)).join('')}</div>`
    : ''
  const hero = `<div class="post-sender">${friendArt(m.sender)}${postalArt('letter')}</div>`
  const lead = choice
    ? pick
      ? boosterLabel(pick)
      : tr('Выбери усилитель', 'Choose a booster')
    : friendName(m.sender)
  const text = `<div class="post-message"><h2>${lead}</h2>${buttons || '<p>' + m.message + '</p>'}</div>`
  const verb = tr('Забрать', 'Claim')
  const claimLabel = verb + ' · ' + (pick ? boosterLabel(pick) : giftLabel(gift))
  const claim = m.canClaim
    ? btn('claimDay', icon('check') + verb, dayKey(p), 'pill lime', claimLabel, choice && !pick)
    : `<div class="post-collected">${icon('check')}${tr('Получено', 'Claimed')}</div>`
  return `<div class="post-calendar">
    <div class="post-letter">${hero}${text}<div class="post-claim">${claim}</div></div>
    <div class="post-week">${tiles}</div>
    <div class="post-bottom"><span>${tr('Пропуски не сбрасывают календарь', 'Your progress stays even if you miss a day')}</span><b>${resetLabel()}</b></div>
  </div>`
}

function taskTip(id: MailView['tasks'][number]['id']) {
  switch (id) {
    case 'shifts':
    case 'precision':
    case 'hospitality':
      return tr(
        'Выиграй сюжетную смену или выдай минимум букетов в свободной.',
        'Win a story shift or meet the minimum in a free shift.',
      )
    case 'quick':
    case 'rush': {
      const threshold = Math.round(config.counter.quickFraction * 100)
      return tr(
        `Выдай букет, пока у гостя осталось хотя бы ${threshold}% терпения.`,
        `Deliver while the guest has at least ${threshold}% patience left.`,
      )
    }
    default:
      return ''
  }
}
function tasks(p: Bloom, m: MailView) {
  const list = m.tasks
    .map((t, i) => {
      const pct = (t.progress / t.target) * 100
      const tip = taskTip(t.id)
      const afford = t.canReroll
        ? btn(
            'swapTask',
            '<i class="post-refresh"></i>',
            i,
            'round teal',
            tr('Заменить бесплатно', 'Free swap') + ' · ' + t.title,
          )
        : t.done
          ? '<i class="post-done">' + icon('check') + '</i>'
          : ''
      return `<div class="tile post-task${t.done ? ' completed' : ''}" data-task="${t.id}">
      <div class="post-kind">${img(['basket', 'garden', 'tasks'][i])}<b>${t.label}</b></div>
      <span class="post-title"${tip ? ` title="${tip}"` : ''}>${t.title}</span>
      <span class="post-meter" role="progressbar" aria-label="${t.title}"${tip ? ` aria-description="${tip}"` : ''} aria-valuenow="${t.progress}" aria-valuemin="0" aria-valuemax="${t.target}"><i style="width:${pct}%"></i><b>${t.progress}/${t.target}</b></span>
      <div class="post-swap">${afford}</div>
    </div>`
    })
    .join('')
  const stages = [cash(m.taskCoins), sun(m.taskSun) + postalArt('seal'), tr('Спасибо!', 'Thanks!')]
  const prizes = stages
    .map(
      (reward, i) =>
        `<span class="post-stage${m.completed > i ? ' earned' : ''}"><b>${i + 1}</b>${icon('next')}${reward}</span>`,
    )
    .join('')
  const swap = p.mail.replaced
    ? tr('Замена использована', 'Free swap used')
    : tr('Одна бесплатная замена', 'One free swap')
  const note = m.thanks
    ? tr('Всё выполнено!', 'All done!')
    : m.completed >= 2
      ? tr('Штамп получен!', 'Stamp earned!')
      : swap
  return `<div class="post-tasks">
   <div class="post-task-list">${list}</div>
   <div class="post-stages">${prizes}</div>
   <div class="post-bottom"><span>${note}</span><b>${tr('Награды приходят сразу', 'Rewards arrive automatically')}</b></div>
  </div>`
}

function parcelBoost(p: Bloom, number: number) {
  const cycle = settings.parcelBoosters
  const available = availableBoosters(p)
  return available.find((id) => id === cycle[number % cycle.length]) ?? available[0]
}
function parcels(p: Bloom, m: MailView, f: Frame) {
  const count = settings.parcels.length
  const selected = f.pick ? Number(f.pick) : m.parcels
  const booster = parcelBoost(p, selected)
  const id = settings.parcels[selected]
  const icons = settings.parcels
    .map((gift, i) => {
      const received = m.decorations.includes(gift)
      const name = postalDecorName(gift)
      const label =
        name + ' · ' + (received ? tr('В саду', 'In the garden') : tr('Посылка ', 'Parcel ') + (i + 1))
      return btn(
        'postPrize',
        postalArt(gift) + (received ? tick() : ''),
        i,
        'tile post-object' + (i === selected ? ' chosen' : ''),
        label,
      )
    })
    .join('')
  const stages = Array.from(
    { length: m.stampGoal },
    (_, i) => `<span class="post-stamp${i < m.stamps ? ' stamped' : ''}">${postalArt('seal')}</span>`,
  ).join('')
  const parcel = btn(
    'postPrize',
    postalArt('parcel'),
    'next',
    'post-box',
    tr('Следующая посылка', 'Next parcel'),
  )
  const status =
    selected < m.parcels
      ? tr('Уже в саду', 'In the garden')
      : selected === m.parcels
        ? tr('В следующей посылке', 'In the next parcel')
        : tr('Посылка ', 'Parcel ') + (selected + 1)
  const name = id ? postalDecorName(id) : boosterLabel(booster)
  const extra =
    id && selected >= m.parcels
      ? `<span class="post-extra">${icon('plus')}${boosterArt(booster)}${boosterLabel(booster)}</span>`
      : ''
  const show = `<div class="post-spotlight"><div class="post-art">${id ? postalArt(id) : boosterArt(booster)}</div>
   <div><small>${status}</small><h2>${name}</h2>${extra}</div></div>`
  const stamps = `<div class="post-stamps">
    <span>${tr('Штампы', 'Stamps')} · ${m.stamps}/${m.stampGoal}</span>
    <div>${stages}${parcel}</div>
    <small>${tr('За два задания в день', 'Complete two tasks in a day')}</small>
  </div>`
  const remaining =
    m.decorations.length < count
      ? tr('Украшения', 'Decorations') + ' · ' + m.decorations.length + '/' + count
      : tr('Все украшения в саду', 'All decorations in the garden')
  return `<div class="post-parcels">
    <div class="post-preview">${show}${stamps}</div>
    <div class="post-prizes">${icons}</div>
    <div class="post-bottom"><span>${remaining}</span><b>${tr('Посылок получено', 'Parcels received')} · ${m.parcels}</b></div>
  </div>`
}
function page(p: Bloom, frame: Frame) {
  // Rendering a stacked modal must never write to the profile.
  const m = mailView({ ...p, mail: structuredClone(p.mail) }, Date.now())
  const active = tabs.indexOf(frame.id)
  const headings = tabs
    .map((id, i) => {
      const alert = i === 0 && m.canClaim && i !== active
      return btn(
        'mailTab',
        tabName(i) + badge(alert),
        id,
        'post-tab' + (active === i ? ' current' : ''),
        tabName(i),
        false,
        active === i,
      )
    })
    .join('')
  const contents = active === 0 ? calendar(p, m, frame) : active === 1 ? tasks(p, m) : parcels(p, m, frame)
  return `<article class="frame post-sheet">
     ${title(titleMail())}${close()}
     <div class="post-head"><div class="post-tabs">${headings}</div>
     <div class="price">${wallet(p, 'coins')}${wallet(p, 'sun')}</div></div>
     ${contents}
  </article>`
}
export function installMail(ui: UI) {
  let timer = 0
  const reading = () => ui.top?.page === 'mail' && !ui.p.run && !ui.protected
  function sync(now = Date.now()) {
    const p = ui.p,
      garden = p.mail.tasks[1]
    const changed = updateMail(p, now)
    mailView(p, now)
    if ((changed || garden !== p.mail.tasks[1]) && !ui.save() && ui.protected) return false
    return true
  }
  function refresh(now = Date.now()) {
    if (!reading()) return false
    const old = ui.p.mail.day
    if (!sync(now)) return false
    if (old === ui.p.mail.day) return true
    ui.top.pick = ''
    ui.draw()
    return false
  }
  function watch() {
    window.clearTimeout(timer)
    if (!reading()) return
    const now = Date.now()
    const next = new Date(now)
    next.setHours(settings.resetHour, 0, 0, 0)
    if (next.getTime() <= now) next.setDate(next.getDate() + 1)
    timer = window.setTimeout(
      () => {
        if (refresh()) watch()
      },
      next.getTime() - now + 1,
    )
  }
  function resume() {
    if (reading() && !document.hidden && refresh()) watch()
  }
  const mount = (host: HTMLElement) => {
    paintPostal(host)
    paintBoosters(host)
    paintFriends(host)
    watch()
  }
  ui.views.mail = {
    modal: true,
    label: titleMail,
    mounted: mount,
    html: (f) => page(ui.p, f),
    unmount: () => window.clearTimeout(timer),
  }
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', resume)
  ui.actions.mail = () => {
    if (!mailOpen(ui.p) || ui.p.run || ui.protected || !sync()) return
    ui.open('mail', ui.p.mail.claimed ? 'tasks' : 'calendar', '', ui.top.page === 'mail' ? 'replace' : 'push')
  }
  ui.actions.mailTab = (id) => {
    if (!tabs.includes(id) || !reading()) return
    refresh()
    if (!reading()) return
    ui.top.id = id
    ui.top.pick = ''
    ui.draw()
  }
  ui.actions.chooseDay = (id) => {
    const now = Date.now()
    if (!refresh(now) || ui.top.id !== 'calendar' || ui.p.mail.claimed) return
    const gift = mailView(ui.p, now).calendar[ui.p.mail.history.length]?.gift
    if (gift?.kind !== 'choice' || !gift.options.includes(id as Booster)) return
    ui.top.pick = id
    ui.draw()
  }
  ui.actions.claimDay = (id) => {
    const now = Date.now()
    if (!refresh(now) || ui.top.id !== 'calendar' || id !== dayKey(ui.p)) return
    const chosen = ui.top.pick ? (ui.top.pick as Booster) : undefined
    const gift = claimCalendar(ui.p, now, chosen)
    if (!gift) return
    ui.top.pick = ''
    ui.play('star')
    ui.change()
    ui.screen.querySelector('.post-day.chosen')?.classList.add('post-earned')
  }
  ui.actions.swapTask = (id) => {
    const now = Date.now()
    if (!refresh(now) || ui.top.id !== 'tasks') return
    if (rerollTask(ui.p, now, Number(id))) ui.change()
  }
  ui.actions.postPrize = (id) => {
    if (
      !refresh() ||
      ui.top.id !== 'parcels' ||
      (id !== 'next' && !natural(Number(id), settings.parcels.length - 1))
    )
      return
    ui.top.pick = id === 'next' ? '' : id
    ui.draw()
  }
}
