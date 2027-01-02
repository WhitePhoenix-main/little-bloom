import { tr } from '../i18n'
import { warmShop } from './warmShop'
import { btn, icon, img, sun, close, title, panel, type Frame, type UI } from './ui'
import { boosterBar, chosenBoosters, paintBoosters, boosterArt } from './boosterView'
import { config, kind, natural, studio, varietyName } from './catalog'
import { limitFor, patienceFor } from './counter-orders'
import { stockRisk } from './freeSupply'
import { home } from './equipment'
import {
  freeEvents,
  freePlan,
  freeShops,
  matchingRecipes,
  eventDay,
  type Difficulty,
  type FreeEvent,
} from './free'
import { bloomArt, escapeText } from './art/draw'
import { dayArt, paintDayArt, storefront } from './art/freeArt'
import { friendArt, paintFriends } from './shopFriends'
import type { Plan, Shop } from './order'
import type { Bloom } from './profile'
import './freeView.css'

const rules = config.free
export const dayLabel = () => tr('Свободная смена', 'Free shift')
export const locationLabel = (shop: Shop) =>
  ({
    forest: tr('Лесная лавка', 'Forest shop'),
    lake: tr('Озёрная пристань', 'Lake pier'),
    east: tr('Восточный сад', 'Eastern garden'),
    own: tr('Моя лавка', 'My shop'),
  })[shop]
const themeLabel = (event: FreeEvent) =>
  ({
    rainbow: tr('Радуга', 'Rainbow'),
    pairs: tr('Парные подарки', 'Gift pairs'),
    busya: tr('День Буси', 'Busya’s day'),
    flora: tr('Выставка Флоры', 'Flora’s show'),
  })[event]
const dayHint = (event: FreeEvent, hasSignatures: boolean) =>
  ({
    rainbow: tr('Все три вида в каждом обычном букете', 'Every regular bouquet includes all three flowers'),
    pairs: tr('Каждый гость закажет два букета', 'Each guest will order two bouquets'),
    busya: tr('Буся ускорит оформление на ', 'Busya speeds up wrapping by ') + rules.beeSpeed + '%',
    flora: hasSignatures
      ? tr(
          `Броши · шанс фирменного заказа ${rules.floraChance}%`,
          `Charms · ${rules.floraChance}% chance of a signature order`,
        )
      : tr('Броши для всех букетов на выставке', 'Every bouquet at the show has a charm'),
  })[event]
const difficultyName = (d: number) =>
  tr(['Спокойно', 'Обычно', 'Праздник'][d], ['Calm', 'Regular', 'Festival'][d])
const duration = (seconds: number) =>
  String(Math.floor(seconds / 60)) + ':' + String(seconds % 60).padStart(2, '0')
function listLocations(p: Bloom, shop: Shop) {
  return (
    '<div class="free-locations">' +
    freeShops(p)
      .map((s) =>
        btn(
          'free-shop',
          locationLabel(s),
          s,
          'free-tab' + (s === shop ? ' chosen' : ''),
          '',
          false,
          s === shop,
        ),
      )
      .join('') +
    '</div>'
  )
}
function options(plan: Plan) {
  return (
    '<div class="day-difficulty">' +
    rules.seconds
      .map((base, i) => {
        const selected = i === plan.day!.difficulty
        const time = selected ? (limitFor(plan) ?? base) : base
        const text = duration(time) + ' · ' + rules.bouquets[i].join('–') + ' ' + img('bouquet')
        return btn(
          'difficulty',
          '<b>' + difficultyName(i) + '</b><span>' + text + '</span>',
          i,
          'tile' + (selected ? ' chosen' : ''),
          difficultyName(i) + ' · ' + time + tr(' с', ' s'),
          false,
          selected,
        )
      })
      .join('') +
    '</div>'
  )
}
function eventPanel(plan: Plan, hasSignatures: boolean) {
  const theme = plan.day!.event
  if (!theme) {
    const count = rules.eventEvery - ((plan.day!.index - 1) % rules.eventEvery)
    return `<div class="days-off"><div>${img('gift')}</div><span>${tr('До выбора праздника', 'Until the next theme')}<strong>${Array.from({ length: rules.eventEvery - 1 }, (_, i) => '<i class="' + (i < rules.eventEvery - 1 - count ? 'stamped' : '') + '">' + img('star') + '</i>').join('')}</strong></span>
   <p>${tr('Осталось смен', 'Shifts left')} · ${count}</p></div>`
  }
  const events = freeEvents
    .map((event) => {
      const selected = theme === event
      const graphic =
        event === 'flora' ? friendArt('flora') : event === 'busya' ? boosterArt('bee') : dayArt(event)
      return btn(
        'event',
        `<i>${graphic}</i><span>${themeLabel(event)}</span>`,
        event,
        'tile day-stamp' + (selected ? ' chosen' : ''),
        themeLabel(event),
        false,
        selected,
      )
    })
    .join('')
  return `<div class="day-event"><div class="day-themes">${events}</div><p>${dayHint(theme, hasSignatures)}</p></div>`
}
const memo = () => tr('Награды за смену', 'Shift rewards')
function activeDay(ui: UI, frame: Frame) {
  const [difficulty, event] = frame.pick.split('.')
  const mode = Number(difficulty) as Difficulty
  const location = frame.id as Shop
  return freePlan(ui.p, location, mode, event ? (event as FreeEvent) : undefined)
}
function equippedDay(ui: UI, frame: Frame, plan = activeDay(ui, frame)) {
  return { ...plan, ...chosenBoosters(ui, frame, plan) }
}
function dayInfo(plan: Plan) {
  const { shop, required, guests, day } = plan
  const d = day!.difficulty
  const orders = guests.flatMap((g) => g.orders)
  const total = orders.length
  const patience = patienceFor(plan, 100) - 100
  const sentiment = patience === 0 ? tr('обычное', 'regular') : (patience > 0 ? '+' : '') + patience + '%'
  const targets = [
    tr('Выдать ', 'Deliver ') + rules.coverage + '% (' + plan.goals[0].value + '/' + total + ')',
    tr('Без ошибок', 'No mistakes'),
  ]
  if (orders.filter((o) => o.signature).length >= rules.signatures)
    targets.push(tr('Фирменные', 'Signatures') + ' ×' + rules.signatures)
  const rate = (plan.bonus ?? 0) + (plan.prep === 'basket' ? config.counter.basketPercent : 0)
  const festival = shop === 'own' && d === rules.seconds.length - 1
  const included = festival
    ? tr('включая праздник', 'including festival') + ' +' + studio.price.festival + '%'
    : ''
  const prices =
    tr('К цене до округления', 'Price before rounding') +
    ' +' +
    rate +
    '%' +
    (included ? ' (' + included + ')' : '')
  return panel(
    memo(),
    `<h2>${locationLabel(shop)} · ${difficultyName(d)} · ${duration(limitFor(plan) ?? rules.seconds[d])}</h2>
 <p>${tr('Букеты', 'Bouquets')} ${total} · ${tr('Места', 'Seats')} ${plan.seats} · ${tr('Терпение', 'Patience')} ${sentiment}</p>
 <p>${tr('Поражений нет. Каждая продажа приносит монеты.', 'No losses. Every sale earns coins.')}<br>${tr('Минимум для роста цветов и наград', 'Minimum for flower growth and rewards')} · ${required}/${total} ${img('bouquet')}</p>
 <div class="line">${tr('Успешные смены', 'Productive shifts')} ×${rules.sunEvery} ${icon('next')} ${sun(rules.sun)}</div>
 ${
   shop === 'own'
     ? `<p>${tr('Репутация за минимум', 'Reputation at minimum')} +${rules.points[d]} · ${tr('За каждую цель', 'Per goal')} +${rules.bonus}</p>
 <p>${targets.join(' · ')}</p>`
     : ''
 }
 ${rate ? '<p>' + prices + '</p>' : ''}
 ${btn('back', icon('check') + tr('Понятно', 'Got it'), '', 'pill lime')}`,
    'day-info',
  )
}
const supplyTitle = () => tr('Запас цветов', 'Flower supply')
function slowest(p: Bloom, plan: Plan) {
  if (plan.shop !== 'own') return
  return matchingRecipes(
    p,
    plan.buckets.map((b) => b.id),
  )
    .map(({ bouquet }) => stockRisk(plan, bouquet))
    .filter((load) => load !== undefined)
    .sort((a, b) => b.wait - a.wait)[0]
}
function supplyNote(p: Bloom, plan: Plan) {
  const load = slowest(p, plan)
  if (!load)
    return panel(
      supplyTitle(),
      '<p>' +
        tr('Запаса достаточно для старта.', 'You have enough flowers to start.') +
        '</p>' +
        btn('back', icon('check') + tr('Готово', 'Done'), '', 'pill lime'),
      'small',
    )
  const { bucket, count, recipe } = load
  const x = tr('Нужно для букета', 'Needed') + ' ×' + count
  const stock = tr('В полном ведре', 'In a full bucket') + ' ×' + bucket.capacity
  const time =
    tr('Рост одного цветка', 'One flower grows in') +
    ' ' +
    String(bucket.seconds).replace('.', tr(',', '.')) +
    tr(' с', ' s')
  return panel(
    supplyTitle(),
    `<h2 class="supply-name">${escapeText(recipe.name)}</h2>
   <div class="line supply-case">${bloomArt(bucket.id)}<div><b>${varietyName(bucket.id)}</b><p>${x} · ${stock}</p><p>${time}</p></div></div>
   <p>${tr('Пока цветы растут, выдавайте другие заказы. Можно улучшить ведро или клумбу.', 'Serve other orders while the flowers grow. You can upgrade the bucket or the flower bed.')}</p>
   <div class="choices">${btn('back', tr('Понятно', 'Got it'), '', 'pill teal')}${btn('supply-upgrade', img('upgrades') + tr('Улучшения', 'Upgrades'), home(kind(bucket.id)), 'pill lime')}</div>`,
    'small',
  )
}
function layout(ui: UI, frame: Frame) {
  const p = ui.p,
    plan = activeDay(ui, frame),
    own = plan.shop === 'own'
  warmShop(plan, p)
  const ids = plan.buckets.map((b) => b.id)
  const stock = ids.map((id) => bloomArt(id)).join('')
  const name = own ? escapeText(p.pavilion.name) : locationLabel(plan.shop)
  const matches = own ? matchingRecipes(p, ids).length : 0
  const count = plan.guests.reduce((n, g) => n + g.orders.length, 0)
  const minimum = plan.required + tr(' из ', ' of ') + count
  const goal = tr('Для наград нужно ' + minimum, 'Deliver ' + minimum + ' for rewards')
  const goalLabel = memo() + ' · ' + tr('Выдайте минимум ', 'Deliver at least ') + minimum
  const thumb = `<div class="day-photo">${storefront(plan.shop)}${own ? '<span class="round teal change-tag">' + icon('pencil') + '</span>' : ''}<b class="price${own && p.pavilion.name.length > 14 ? ' wide-sign' : ''}">${name}</b>
 <div class="day-flowers" title="${ids.map(varietyName).join(' · ')}">${stock}</div></div>`
  const view =
    own && ui.actions.stock
      ? btn('stock', thumb, '', 'day-postcard', tr('Изменить ассортимент', 'Change assortment'))
      : '<div class="day-postcard">' + thumb + '</div>'
  const subtitle = own
    ? tr('Фирменные', 'Signatures') + ' · ' + matches + '/' + p.display.entries.length
    : tr('Рост цветов', 'Flower growth') + ' +1'
  const risk = slowest(p, plan)
  const streak = risk
    ? btn(
        'supply-note',
        bloomArt(risk.bucket.id) +
          tr('Запас', 'Stock') +
          ' ' +
          risk.bucket.capacity +
          '/' +
          risk.count +
          '<b>!</b>',
        '',
        'tile day-earn risky',
        supplyTitle(),
      )
    : `<span class="day-earn">${img('garden')} ${subtitle}</span>`
  return `<article class="frame day-sheet">${title(dayLabel())}${close()}
  ${listLocations(p, plan.shop)}
  <div class="day-main">
   <div class="day-left">${view}${boosterBar(ui, frame, plan)}</div>
   <div class="day-right">${options(equippedDay(ui, frame, plan))}${eventPanel(plan, matches > 0)}
   ${btn('day-info', `<span>${img('bouquet')} ${goal}</span><span>${p.friends.freeDays % rules.sunEvery} / ${rules.sunEvery} ${icon('next')} ${sun(rules.sun)}</span><b>?</b>`, '', 'day-goal', goalLabel)}</div>
  </div>
  <div class="day-foot">${streak}${own && ui.actions.display ? btn('display', img('album') + tr('Витрина', 'Showcase'), '', 'pill teal') : ''}
  ${btn('launch-free', icon('next') + tr('Начать', 'Start'), '', 'pill lime')}</div>
 </article>`
}
export function installFree(ui: UI, start: (p: Plan) => boolean) {
  ui.views['supply-note'] = {
    modal: true,
    label: supplyTitle,
    html: () => supplyNote(ui.p, activeDay(ui, ui.stack.at(-2)!)),
  }
  ui.actions['supply-note'] = () => {
    if (ui.top.page === 'free') ui.open('supply-note')
  }
  ui.actions['supply-upgrade'] = (id) => {
    if (ui.top.page !== 'supply-note') return
    ui.back()
    ui.act('upgrades', id)
  }
  ui.actions.free = (id) => {
    const shops = freeShops(ui.p)
    if (!shops.length || ui.p.run) return
    const [s, d] = id.split('.')
    const shop = shops.includes(s as Shop) ? s : shops.at(-1)!
    const diff = natural(Number(d), rules.seconds.length - 1) ? d : '1'
    ui.open('free', shop, diff)
  }
  ui.views.free = {
    modal: true,
    label: dayLabel,
    html: (f) => layout(ui, f),
    mounted(host) {
      paintDayArt(host)
      paintFriends(host)
      paintBoosters(host)
    },
  }
  ui.actions['free-shop'] = (id) => {
    if (!freeShops(ui.p).includes(id as Shop)) return
    const previous = activeDay(ui, ui.top)
    ui.top.id = id
    ui.top.pick = previous.day!.difficulty + '.' + (previous.day!.event ?? '')
    ui.draw()
  }
  ui.actions.difficulty = (id) => {
    if (!natural(Number(id), rules.seconds.length - 1)) return
    ui.top.pick = id + '.' + (activeDay(ui, ui.top).day!.event ?? '')
    ui.draw()
  }
  ui.actions.event = (id) => {
    if (!eventDay(ui.p) || !freeEvents.includes(id as FreeEvent)) return
    ui.top.pick = ui.top.pick.split('.')[0] + '.' + id
    ui.draw()
  }
  ui.views['day-info'] = { modal: true, label: memo, html: () => dayInfo(equippedDay(ui, ui.stack.at(-2)!)) }
  ui.actions['day-info'] = () => ui.open('day-info')
  ui.actions['launch-free'] = () => {
    if (ui.top.page !== 'free' || ui.p.run) return
    if (!start(equippedDay(ui, ui.top)))
      ui.notify(tr('Проверьте выбранные усилители', 'Check your selected boosters'))
  }
}
