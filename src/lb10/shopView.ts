import { tr } from '../i18n'
import { bloomArt, bouquetArt, escapeText, materialArt } from './art/draw'
import type { Bouquet } from './bouquet'
import {
  campaign,
  config,
  materialIds,
  materialName,
  sections,
  shapeName,
  supplies,
  tier,
  varietyName,
  type Material,
} from './catalog'
import { allOrders } from './counter'
import type { ShopTill } from './shopSales'
import type { Guest, Order, Run } from './order'
import type { Bloom } from './profile'
import { btn, cash, icon, img, sun, tick } from './ui'
import { at, counterDecor, goods, sprite, trinkets } from './shopDecor'
import { friendArt, friendName } from './shopFriends'

export const { pageSize, flyMs, holdMs, exitMs, enterMs } = config.shopView
export type Shelves = Record<Material, { items: string[]; page: number }>
export function makeShelves(run: Run, profile: Bloom): Shelves {
  const { plan } = run
  const recipes = plan.guests.flatMap((g) => g.orders.map((o) => o.bouquet))
  if (plan.special) recipes.push(plan.special.bouquet)
  const level = plan.level
  const rank = plan.shop === 'own' ? tier(profile.reputation) : 1
  function stock(group: Material) {
    // Older saves and a pavilion preset can refer to an item earned in another
    // shop. Every ingredient needed by this queue must have a reachable control.
    const unlocked = new Set<string>(supplies(group, level, rank))
    for (const recipe of recipes) {
      const id = recipe[group]
      if (id) unlocked.add(id)
    }
    const items = materialIds(group).filter((id) => unlocked.has(id))
    // On a restored shift the tray, including work in progress, is authoritative.
    // Use this shelf's unlocked order, not a position in the full catalogue.
    const chosen = items.findIndex((id) => id === run.tray[group])
    return { items, page: chosen < 0 ? 0 : Math.floor(chosen / pageSize) }
  }
  return { ribbon: stock('ribbon'), paper: stock('paper'), charm: stock('charm') }
}
const label = (group: Material) =>
  ({
    ribbon: tr('Лента', 'Ribbon'),
    paper: tr('Бумага', 'Paper'),
    charm: tr('Брошь', 'Charm'),
  })[group]
const positions: Record<Material, number[][]> = {
  ribbon: [
    [371, 365, 203, 81],
    [285, 436, 222, 102],
    [186, 528, 254, 123],
  ],
  paper: [
    [1266, 364, 216, 81],
    [1324, 435, 225, 98],
    [1390, 527, 261, 124],
  ],
  charm: [
    [591, 367, 160, 63],
    [532, 433, 192, 87],
    [462, 526, 231, 116],
  ],
}
const pages: Record<Material, number[]> = { ribbon: [35, 481], charm: [516, 602], paper: [1640, 481] }
export function shelf(group: Material, shelves: Shelves) {
  const { items, page } = shelves[group]
  const count = Math.ceil(items.length / pageSize)
  const rows = positions[group]
    .map(([x, y, w, h], j) => {
      const id = items[j + page * pageSize]
      if (!id) {
        if (group === 'charm') return sprite(trinkets[j], 'sb-ornament', true)
        return `<i class="sb-cabinet sb-${group}" style="${at(x, y, w, h)}"></i>`
      }
      const pic = group === 'charm' ? materialArt(group, id) : goods(group, id)
      return `<span class="sb-slot" style="${at(x, y, w, h)}">${btn(group, pic + tick(), id, 'sb-pick sb-' + group, label(group) + ' · ' + materialName(group, id))}</span>`
    })
    .join('')
  if (count < 2) return rows
  const [x, y] = pages[group]
  const arrow = (direction: 'left' | 'right') =>
    btn(
      direction === 'left' ? 'prevMaterial' : 'nextMaterial',
      icon(direction),
      group,
      'round teal',
      label(group) + ' · ' + (direction === 'left' ? tr('Назад', 'Previous') : tr('Дальше', 'Next')),
    )
  return (
    rows +
    `<div class="sb-pager" style="${at(x, y, 167, 61)}">${arrow('left')}<span>${page + 1}/${count}</span>${arrow('right')}</div>`
  )
}

function wells(run: Run) {
  const { buckets } = run
  return [0, 1, 2]
    .map((j) => {
      const i = buckets.length === 1 ? j - 1 : j
      const bucket = buckets[i]
      const x = [506, 927, 1346][j]
      if (!bucket) return `<i class="sb-shutter" style="${at(x - 188, 691, 376, 98)}">${img('lock')}</i>`
      const stock = `<span class="sb-stock">${sprite('stock-tag')}<b>${bucket.stock}</b><span class="sb-refill" hidden><span></span></span></span>`
      return `<div class="sb-well" style="${at(x - 197, 616, 394, 233)}" data-index="${i}">
      ${btn('stem', goods('flowers', bucket.id) + stock, bucket.id, 'sb-stem', varietyName(bucket.id))}
    </div>`
    })
    .join('')
}
export function boosterLabel(run: Run) {
  if (run.plan.active === 'bee') return tr('Буся', 'Busya')
  if (run.plan.active === 'dew') return tr('Роса', 'Dew')
  return tr('Магия', 'Magic')
}
function hud(run: Run, revenue: number) {
  const { plan } = run
  const level = plan.free ? tr('День', 'Day') : '№' + plan.level
  const clock =
    run.limit === null
      ? ''
      : `<span class="sb-clock sb-deadline price" role="timer" aria-label="${tr('До конца смены', 'Shift ends in')}"><i aria-hidden="true"></i><b></b></span>`
  const star =
    !plan.free && plan.goals.some((goal) => goal?.kind === 'time')
      ? `<span class="sb-clock sb-time-goal price" role="timer" aria-label="${tr('Время на звезду', 'Time left for the star')}">${img('star')}<b></b></span>`
      : ''
  const booster = plan.active
    ? btn(
        'boost',
        `<i class="sb-power sb-${plan.active}"></i><b>${boosterLabel(run)}</b>`,
        '',
        'sb-boost pill lime',
        boosterLabel(run),
      )
    : ''
  return `<header class="sb-hud">
    <div class="sb-wallet" aria-label="${tr('Выручка за смену', 'Shift revenue')}">${sprite('hud-wallet')}<b>${revenue}</b></div>
    <div class="sb-level">${sprite('hud-level')}<b>${level}</b></div>
    ${clock}${star}
    <div class="sb-status">
      ${sprite('hud-panel')}
      <b class="sb-customers" aria-label="${tr('Осталось гостей', 'Visitors left')}"></b>
      <b class="sb-total" aria-label="${tr('Букеты', 'Bouquets')}"></b>
      <span class="sb-extra" aria-label="${tr('Сверх цели', 'Above target')}"></span>
      <i class="sb-progress"><i></i></i>
      <span class="sb-star">${sprite('hud-star')}</span>
      <i class="sb-token">${sprite('hud-token')}</i>
    </div>
    ${booster}
    ${btn('pause', sprite('hud-pause'), '', 'sb-pause', tr('Пауза', 'Pause'))}
  </header>`
}
const describe = (b: Bouquet) =>
  [
    b.name,
    shapeName(b.shape),
    ...b.stems.map((s) => s.count + ' × ' + varietyName(s.id)),
    ...sections
      .filter((section) => b[section])
      .map((section) => label(section) + ' · ' + materialName(section, b[section])),
  ]
    .filter(Boolean)
    .join(', ')
function card(order: Order, guest: Guest) {
  const spec = order.bouquet
  const parts = spec.stems
    .map((s) => `<span data-qty="${s.count}">${bloomArt(s.id, false)}<b>${s.count}</b></span>`)
    .join('')
  const trim = sections
    .filter((section) => spec[section])
    .map((section) => materialArt(section, spec[section]))
    .join('')
  const one = guest.orders.length === 1
  const extra = one
    ? `<span class="sb-trim">${trim}</span>`
    : spec.charm
      ? `<span class="sb-pin">${materialArt('charm', spec.charm)}</span>`
      : ''
  const content =
    bouquetArt(spec) +
    `<span class="sb-parts">${parts}</span>${extra}${tick()}<i class="sb-deliver" aria-hidden="true"></i>`
  return btn(
    'order',
    content,
    order.id,
    'sb-order' + (order.signature ? ' sb-signature' : ''),
    friendName(guest.friend) + ' · ' + describe(spec),
  )
}
export function listOfCards(guest: Guest) {
  return `<div class="sb-strip" data-size="${guest.orders.length}">${guest.orders.map((o) => card(o, guest)).join('')}</div>`
}
export function seatStyle(run: Run, g: Guest) {
  const seats = run.plan.special ? 3 : run.plan.seats
  const x = seats === 1 ? 727 : seats === 2 ? 497 + g.lane * 463 : 377 + g.lane * 377
  return (
    at(x, 92, 382, 272) +
    `--blink-delay:${-g.id * 1.07}s;--blink:${4.5 + (g.id % 4) * 0.68}s;--sway:${2.6 + (g.id % 3) * 0.51}s`
  )
}
export function seat(run: Run, g: Guest) {
  const visit = g.special ? `<span class="sb-visit">${img('sun')}</span>` : ''
  const wait = g.special
    ? ''
    : `<div class="sb-patience" role="meter" aria-valuemin="0" aria-valuemax="100" aria-label="${tr('Терпение', 'Patience')} · ${friendName(g.friend)}"><i></i></div>`
  return `<div class="sb-seat" style="${seatStyle(run, g)}" data-seat="${g.id}" data-lane="${g.lane}">
    ${btn('guest', friendArt(g.friend), g.id, 'sb-person', friendName(g.friend))}
    <div class="sb-ticket">${sprite('ticket-paper')}${wait}${visit}${listOfCards(g)}</div>
  </div>`
}
function light(run: Run) {
  const { plan } = run
  const parts = plan.free ? 1 : (campaign[plan.level - 1]?.shifts.length ?? 1)
  return parts === 1 ? 'day' : !plan.part ? 'morning' : plan.part === parts - 1 ? 'evening' : 'day'
}
export function workshop(run: Run, shelves: Shelves, revenue = 0) {
  const stocks = sections
    .map((type) => `<div class="sb-shelf" data-shelf="${type}">${shelf(type, shelves)}</div>`)
    .join('')
  const controls = btn(
    'undo',
    icon('left'),
    '',
    'sb-undo round teal',
    tr('Вернуть последний цветок', 'Return the last flower'),
    true,
  )
  const tray = btn(
    'tray',
    '<canvas class="sb-bundle" width="320" height="320" aria-hidden="true"></canvas>' + tick(),
    '',
    'sb-tray',
    tr('Букет на подносе', 'Bouquet on the tray'),
  )
  const bell = btn('hint', sprite('station-deskBell'), '', 'sb-bell', tr('Подсказка', 'Hint'))
  const compost = btn(
    'discard',
    sprite('compost-mark'),
    '',
    'sb-compost',
    tr('Разобрать букет и вернуть цветы', 'Take apart and return the flowers'),
    true,
  )
  return `<div class="sb-board sb-${run.plan.shop} sb-${light(run)}" data-seats="${run.plan.special ? 3 : run.plan.seats}" style="--arrival:${enterMs}ms;--departure:${exitMs}ms">
    <div class="sb-room"></div><div class="sb-light"></div>
    ${counterDecor()}${sprite('station-porcelain', 'sb-dish', true)}
    <div class="sb-seats">${run.guests.map((g) => seat(run, g)).join('')}</div>
    ${stocks}${tray}${controls}${bell}${compost}${wells(run)}
    <span class="sb-workbar" hidden><i></i></span>
    <div class="sb-guide frame" hidden role="status"></div>
    <span class="sb-flash" role="status" hidden></span>
  </div>${hud(run, revenue)}`
}
export function details(run: Run, shelves: Shelves, id: number, till: ShopTill) {
  const orders = allOrders(run)
  const order = orders.find((o) => o.id === id) ?? orders[0]
  if (!order) return ''
  const g = run.guests.find((g) => g.orders.includes(order))!
  const b = order.bouquet
  const i = orders.indexOf(order)
  const arrow = (side: 'left' | 'right') =>
    orders.length < 2
      ? ''
      : btn(
          'browse',
          icon(side),
          orders[(i + orders.length + (side === 'left' ? -1 : 1)) % orders.length].id,
          'round sb-browse sb-' + side,
          side === 'left'
            ? tr('Предыдущий букет', 'Previous bouquet')
            : tr('Следующий букет', 'Next bouquet'),
        )
  const stems = b.stems
    .map(
      (s) =>
        `<span>${bloomArt(s.id, false)}<b>${s.count}×</b>${varietyName(s.id)}${s.id === b.main && b.stems.length > 1 ? img('star') : ''}</span>`,
    )
    .join('')
  const trim = sections
    .filter((section) => b[section])
    .map((section) => {
      const page = shelves[section].items.indexOf(b[section]!)
      const total = Math.ceil(shelves[section].items.length / pageSize)
      const number =
        total > 1
          ? `<small title="${tr('Лист', 'Page')}">${Math.floor(page / pageSize) + 1}/${total}</small>`
          : ''
      return `<span>${materialArt(section, b[section])}${materialName(section, b[section])}${number}</span>`
    })
    .join('')
  const heading = escapeText(b.name || friendName(g.friend))
  const replay =
    till.replay && !g.special
      ? `<span class="sb-replay" title="${tr('Если выдать сейчас. Округление по общей сумме.', 'If served next. Rounded on total sales.')}">${tr('База', 'Base')} ${order.price} · ${tr('Повтор', 'Replay')} ${Math.round(100 * config.service.replayShare)}%</span>`
      : ''
  const reward = g.special ? sun(1) : replay + cash(till.quote(order))
  const actions = g.special
    ? `<div class="sb-visit-actions">
    ${btn('decline', tr('Позже', 'Later'))}
    ${run.plan.special?.available ? btn('reserve', tr('Из сада', 'From garden'), '', 'pill lime') : btn('remember', tr('Запомнить сорт', 'Remember flower'), b.main, 'pill teal')}
  </div>`
    : ''
  return `<article class="frame sb-detail">
    ${arrow('left')}
    <div class="sb-hero">${bouquetArt(b)}</div>
    <div class="sb-recipe">
      <div class="sb-heading"><b>${heading}</b><span>${shapeName(b.shape)}</span>${reward}</div>
      <div class="sb-stems">${stems}</div>
      <div class="sb-materials">${trim}</div>
      ${actions}
    </div>
    ${arrow('right')}
    ${btn('back', icon('cross'), '', 'round sb-close', tr('Закрыть', 'Close'))}
  </article>`
}
