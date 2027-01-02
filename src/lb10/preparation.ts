import { tr } from '../i18n'
import { warmShop } from './warmShop'
import { Brush, cached, canvas, random, shade, shine } from './art/brush'
import { bouquetArt, escapeText, fitArt, materialArt } from './art/draw'
import { archBridge, bush, growTree, plank } from './art/grove'
import { head, leaf } from './art/petals'
import { bow } from './art/trimmings'
import { campaign, cap, chapter, config, natural, speciesName, sum } from './catalog'
import { goalLines, levelStars, replaySales, sunFor } from './campaign'
import { goalHint } from './goalHints'
import { friendBonuses } from './friends'
import { limitFor, priceFor } from './counter-orders'
import { boosterBar, boosterArt, paintBoosters, chosenBoosters } from './boosterView'
import type { Loadout } from './boosters'
import { nextPart, planFor } from './plan'
import { buy, offer, offers, shops, type Offer } from './equipment'
import { focus, levelTitle, period, periodName, story, storyLead } from './story'
import { friendArt, friendName, paintFriends } from './shopFriends'
import { btn, cash, close, icon, img, sun, title, wallet, type UI, type Frame } from './ui'
import type { Plan } from './order'
import './preparation.css'

const preparation = () => tr('Подготовка', 'Preparation')
const guideTitle = () => tr('Как получить звёзды', 'How to earn stars')
const improvements = () => tr('Улучшения', 'Upgrades')
const shopName = (i: number) =>
  tr(['Лесная лавка', 'Озёрная лавка', 'Восточная лавка'][i], ['Forest shop', 'Lake shop', 'Eastern shop'][i])
const sections = ['bucket', 'bed', 'wrapping', 'estate'] as const
const sectionName = (i: number) =>
  tr(['Вёдра', 'Клумбы', 'Оформление', 'Усадьба'][i], ['Buckets', 'Flower beds', 'Wrapping', 'Estate'][i])
const stamp = (id: string) => `<canvas data-prep-art="${escapeText(id)}" aria-hidden="true"></canvas>`

function shiftId(ui: UI, id: string) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(id)
  if (!match) return
  const level = Number(match[1])
  const chapter = campaign[level - 1]
  if (!chapter || level > cap(ui.p.cleared)) return
  const available = nextPart(ui.p, level)
  const part = match[2] === undefined ? available : Number(match[2])
  const shift = chapter.shifts[part]
  if (!shift || (!ui.p.marks[shift.id] && part !== available)) return
  return { level, part, id: level + '.' + part }
}

function scene(plan: Plan) {
  const { level, part, id } = plan
  const lead = storyLead(level, part)
  const orders = plan.guests.flatMap((g) => g.orders)
  const featured = Object.hasOwn(config.service.featured, id)
  const sample = featured ? orders.at(-1)! : orders[0]
  return `<div class="prep-scene" data-period="${period(level, part)}">
    <div class="prep-land">${stamp('scene:' + plan.shop + ':' + period(level, part))}${friendArt(lead)}<div class="prep-rail"></div></div>
    <div class="prep-posy">${bouquetArt(sample.bouquet)}</div>
    <span class="prep-name price">${friendName(lead)}</span>
  </div>`
}
function timeline(ui: UI, plan: Plan) {
  const { level, part } = plan
  const shifts = campaign[level - 1].shifts
  const tabs =
    shifts.length === 1
      ? `<b class="prep-shop">${shopName(shops.indexOf(plan.shop))} · ${periodName(level, part)}</b>`
      : shifts
          .map((s, i) => {
            const locked = !ui.p.marks[s.id] && i !== nextPart(ui.p, level)
            const word = periodName(level, i)
            const mark = ui.p.marks[s.id]
            const marker = locked ? img('lock') : mark?.a ? img('star') : mark ? icon('check') : ''
            const label = mark
              ? word +
                ' · ' +
                (mark.a ? tr('Цель выполнена', 'Goal met') : tr('Смена пройдена', 'Shift completed'))
              : word
            if (i === part) return `<span aria-current="step" aria-label="${label}">${marker}${word}</span>`
            return btn('prepare', marker + word, level + '.' + i, 'prep-part', label, locked)
          })
          .join('')
  const rating = levelStars(ui.p, level)
  return `<div class="prep-line">
    <div class="prep-parts">${tabs}</div>
    <div class="prep-stars" aria-label="${rating} / 3">${[1, 2, 3].map((i) => `<i class="pic pic-star ${i <= rating ? 'bright' : ''}"></i>`).join('')}</div>
  </div>`
}
function objectives(ui: UI, plan: Plan) {
  const { level, part, required, maxLost } = plan
  const limit = limitFor(plan)
  const row = campaign[level - 1]
  const all = sum(plan.guests.map((g) => g.orders.length))
  const main = tr('Выдать ', 'Deliver ') + required + tr(' из ', ' of ') + all
  const missed = maxLost ? tr('Уходы ≤ ', 'Departures ≤ ') + maxLost : tr('Без уходов', 'No departures')
  const timer = limit ? `<span class="prep-timer">${boosterArt('clock')}${limit}${tr(' с', ' s')}</span>` : ''
  const details = (
    text: string,
    met = false,
    active = true,
  ) => `<div class="prep-goal${active ? '' : ' later'}">
    ${img('star')}<span>${text}</span>${met ? '<i class="prep-ok">' + icon('check') + '</i>' : ''}</div>`
  let goals = ''
  if (row.shifts.length === 2) {
    goals = row.shifts
      .map((s, i) => {
        const shift = i === part ? plan : planFor(ui.p, level, i)
        return details(periodName(level, i) + ' · ' + goalLines(shift)[1], ui.p.marks[s.id]?.a, i === part)
      })
      .join('')
  } else {
    const m = ui.p.marks[plan.id]
    const [, first, second] = goalLines(plan)
    goals = details(first, m?.a)
    if (second) goals += details(second, m?.b)
    else {
      const completed = row.shifts.filter((s) => ui.p.marks[s.id]?.a).length
      goals += `<div class="prep-goal prep-triple">${img('tasks')}${tr('Цели смен', 'Shift goals')} · ${completed}/3
        <span>2 → ★★ &nbsp; 3 → ★★★</span></div>`
    }
  }
  return `<div class="prep-targets">
    <div class="prep-base">${img('bouquet')}<strong>${main}</strong><span>${missed}</span>${timer}</div>
    ${goals}
  </div>`
}
export function preparationOptions(ui: UI, id: string): Loadout {
  const route = shiftId(ui, id)
  if (!route) return {}
  const frame = [...ui.stack].reverse().find((f) => f.page === 'prepare' && f.id === route.id)
  return frame ? chosenBoosters(ui, frame, planFor(ui.p, route.level, route.part)) : {}
}

function letter(level: number, part: number) {
  const topic = focus(level)
  const line = story(level, part)
  return btn(
    'goalGuide',
    `<b class="prep-focus">${topic}<i aria-hidden="true">?</i></b><span>${line}</span>`,
    '',
    'prep-letter',
    topic + '. ' + line + ' ' + guideTitle(),
  )
}

function guide(ui: UI, frame: Frame) {
  const { level, part, id } = shiftId(ui, frame.id)!
  const parts = campaign[level - 1].shifts
  const loadout = preparationOptions(ui, id)
  const heading =
    parts.length === 3
      ? tr(
          'Первая звезда за три смены. Выполни две цели для второй звезды и все три для третьей.',
          'Finish all three shifts for one star. Meet two goals for two stars and all three for three stars.',
        )
      : tr(
          'За прохождение уровня даётся звезда. Каждая цель приносит ещё одну.',
          'Finish the level for one star. Each goal earns one more.',
        )
  const cards = parts
    .flatMap((s, i) => {
      const active = i === part
      const plan = planFor(ui.p, level, i, active ? loadout : {})
      const lines = goalLines(plan)
      const mark = ui.p.marks[s.id]
      return plan.goals.flatMap((target, j) => {
        if (!target) return []
        const met = j === 0 ? mark?.a : mark?.b
        const name = (parts.length > 1 ? periodName(level, i) + ' · ' : '') + lines[j + 1]
        const status = met ? tr('Выполнено', 'Goal met') : mark ? tr('Можно улучшить', 'Try again') : ''
        return `<section class="tile prep-rule${active ? ' chosen' : ''}${met ? ' met' : ''}">
        <div>${img('star')}${met ? '<i class="prep-ok">' + icon('check') + '</i>' : ''}</div>
        <div><h3>${name}${status ? '<small>' + status + '</small>' : ''}</h3>
          <p>${goalHint(target, plan)}</p></div></section>`
      })
    })
    .join('')
  return `<article class="frame prep-guide">
    ${title(guideTitle())}${close()}
    <p class="prep-guide-intro">${heading}</p>
    ${cards}
    <p class="prep-guide-note">${tr(
      'Смены можно повторять. Выполненные цели сохранятся.',
      'You can replay shifts. Completed goals stay checked.',
    )}</p>
  </article>`
}

function brief(ui: UI, frame: Frame) {
  const { level, part, id } = shiftId(ui, frame.id)!
  const base = planFor(ui.p, level, part, friendBonuses(ui.p))
  const plan = { ...base, ...chosenBoosters(ui, frame, base) }
  warmShop(plan, ui.p)
  const index = shops.indexOf(plan.shop)
  const row = campaign[level - 1]
  const last = part === row.shifts.length - 1
  const final = level === campaign.length && last
  const replay = !!ui.p.marks[plan.id]
  const orders = plan.guests.flatMap((g) => g.orders)
  const sales = sum(orders.map((o) => o.price))
  const extra = sum(orders.map((o) => priceFor(plan, o) - o.price))
  const coins = replay ? replaySales(sales) : plan.firstWinTargetCoins + extra
  const prize = sunFor(level)
  const light = last && !replay ? prize.garden + prize.final : 0
  const reward = `<div class="price prep-prize"><small>${tr('до', 'up to')}</small>${cash(coins)}${light ? sun(light) : ''}</div>`
  const canBuy =
    offers(ui.p, index).some((o) => o.available) ||
    shopOffers(ui, index, sections.indexOf('estate')).some((o) => o.available)
  const gear = btn(
    'upgrades',
    img('upgrades') + improvements() + (canBuy ? '<i class="prep-dot"></i>' : ''),
    index,
    'pill teal',
  )
  const play = btn(
    'launch',
    icon('check') + tr(replay ? 'Ещё раз' : 'Играть', replay ? 'Replay' : 'Play'),
    id,
    'pill lime',
  )
  const own = final ? btn('finale', icon('pencil') + tr('Мой букет', 'My design'), id, 'pill prep-edit') : ''
  return `<article class="frame prepare-sheet">
    ${title(tr('№', 'No. ') + level + ' · ' + levelTitle(level))}${close()}
    <div class="prep-body">
      <div class="prep-postcard">${scene(plan)}${boosterBar(ui, frame, base)}</div>
      <div class="prep-details">
        ${timeline(ui, plan)}
        ${letter(level, part)}
        ${objectives(ui, plan)}
      </div>
    </div>
    <div class="prep-foot">${gear}${reward}${own}${play}</div>
  </article>`
}

function shopOffers(ui: UI, index: number, section: number): Offer[] {
  const kind = sections[section]
  if (kind === 'estate') return shops.map((_, i) => offer(ui.p, 'estate', i))
  return offers(ui.p, index).filter((o) =>
    kind === 'wrapping' ? o.kind === 'paper' || o.kind === 'bow' : o.kind === kind,
  )
}
function costBar(o: Offer) {
  if (o.rank === o.max) return `<span class="gear-max">${icon('check')}${tr('Максимум', 'Max level')}</span>`
  if (o.locked)
    return `<span class="gear-locked">${img('lock')}${tr('После №', 'After level ')}${o.after}</span>`
  const label = tr('Улучшить', 'Upgrade') + ' · ' + o.title + ' · ' + o.cost
  return btn(
    'buyGear',
    cash(o.cost),
    [o.kind, o.index, o.rank].join('.'),
    'pill ' + (o.available ? 'lime' : 'unaffordable'),
    label,
    !o.available,
  )
}
function gearStats(o: Offer) {
  const numbered = (now: number, then: number, suffix = '') =>
    o.rank && then && o.rank < o.max
      ? `${now}${suffix} ${icon('next')} <em>${then}${suffix}</em>`
      : `${now || then}${suffix}`
  if (o.kind === 'estate') {
    const cfg = config.counter
    const values = [cfg.beeEvery, cfg.millEvery, cfg.atelierEvery][o.index]
    const effect = [
      tr(
        'Упаковка за ' + String(cfg.beeSeconds).replace('.', ',') + ' с',
        'Wrap in ' + cfg.beeSeconds + ' s',
      ),
      tr('+1 в каждое ведро', '+1 in each bucket'),
      tr('Автобант и брошь', 'Auto bow and charm'),
    ][o.index]
    const now = values[o.rank - 1],
      next = values[o.rank]
    const rate = numbered(now, next, o.index === 0 ? tr('-я', '') : '')
    const few = new Intl.PluralRules('ru').select(next || now) === 'few'
    const unit = [
      tr('', 'wraps'),
      tr(few ? 'выдачи' : 'выдач', 'sales'),
      tr(few ? 'букета' : 'букетов', 'bouquets'),
    ][o.index]
    const prefix = tr(o.index === 0 ? 'Каждая ' : 'Каждые ', 'Every ')
    return `<div class="gear-effect gear-helper">${effect}<b>${prefix}${rate} ${unit}</b></div>`
  }
  if (o.kind === 'bucket')
    return `<div class="gear-effect">${tr('Запас цветов', 'Flower stock')}<b>${numbered(o.rank, o.rank + 1)}</b></div>`
  const label = o.kind === 'bed' ? tr('Один цветок', 'One flower') : tr('Время', 'Time')
  const clean = (v: string) => v.replace('+1 / ', '')
  const diff = o.next ? icon('next') + '<em>' + clean(o.next) + '</em>' : ''
  return `<div class="gear-effect">${label}<b>${clean(o.value)}${diff}</b></div>`
}
function gearCard(ui: UI, o: Offer) {
  const isFlower = o.kind === 'bucket' || o.kind === 'bed'
  const label = isFlower ? speciesName(o.index) : o.title
  const art =
    o.kind === 'paper'
      ? materialArt('paper', 'mint')
      : o.kind === 'bow'
        ? materialArt('ribbon', 'red')
        : o.kind === 'estate' && o.index === 0
          ? boosterArt('bee')
          : stamp(o.kind + ':' + (isFlower ? ui.p.garden.active[o.index] : o.index))
  const progress = Array.from({ length: o.max }, (_, i) => `<i class="${i < o.rank ? 'on' : ''}"></i>`).join(
    '',
  )
  return `<div class="tile gear-card${o.available ? ' affordable' : ''}" data-gear="${o.kind}.${o.index}" aria-label="${o.title}">
    <h3>${label}</h3>
    <div class="gear-art">${art}</div>
    <div class="gear-rank" aria-label="${o.rank} / ${o.max}">${progress}</div>
    ${gearStats(o)}
    ${costBar(o)}
  </div>`
}

function upgrades(ui: UI, frame: Frame) {
  const index = Number(frame.id),
    section = Number(frame.pick)
  const list = shopOffers(ui, index, section)
  const tabs = sections
    .map((_, i) => {
      const dot =
        shopOffers(ui, index, i).some((o) => o.available) && i !== section ? '<i class="prep-dot"></i>' : ''
      return btn(
        'gearSection',
        sectionName(i) + dot,
        i,
        'gear-tab' + (i === section ? ' is-selected' : ''),
        sectionName(i),
      )
    })
    .join('')
  const arrow = (direction: 1 | -1) => {
    const pick = index + direction
    return btn(
      'shopGear',
      icon(direction === 1 ? 'right' : 'left'),
      pick,
      'round',
      tr(
        direction === 1 ? 'Следующая лавка' : 'Предыдущая лавка',
        direction === 1 ? 'Next shop' : 'Previous shop',
      ),
      !natural(pick, chapter(ui.p.cleared) - 1),
    )
  }
  const header =
    sections[section] === 'estate'
      ? `<h2 class="estate-heading">${tr('Для всех лавок', 'All shops')}</h2>`
      : `${arrow(-1)}<h2>${shopName(index)}</h2>${arrow(1)}`
  return `<article class="frame upgrade-sheet">
    ${title(improvements())}${close()}
    <div class="gear-heading"><div>${header}</div><span class="price">${wallet(ui.p, 'coins')}</span></div>
    <div class="gear-tabs">${tabs}</div>
    <div class="gear-grid">${list.map((o) => gearCard(ui, o)).join('')}</div>
  </article>`
}

export function installPreparation(ui: UI) {
  ui.views.prepare = { modal: true, label: preparation, html: (f) => brief(ui, f), mounted: paintPreparation }
  ui.views.goalGuide = { modal: true, label: guideTitle, html: (f) => guide(ui, f) }
  ui.actions.goalGuide = () => {
    if (ui.top.page === 'prepare' && !ui.p.run && shiftId(ui, ui.top.id)) ui.open('goalGuide', ui.top.id)
  }
  ui.views.upgrades = {
    modal: true,
    label: improvements,
    html: (f) => upgrades(ui, f),
    mounted: paintPreparation,
  }
  ui.actions.prepare = (id) => {
    const route = shiftId(ui, id)
    if (!ui.p.run && route) ui.open('prepare', route.id, '', ui.top.page === 'prepare' ? 'replace' : 'push')
  }
  ui.actions.upgrades = (id) => {
    const index = Number(id)
    if (!ui.p.run && natural(index, chapter(ui.p.cleared) - 1))
      ui.open('upgrades', index, '0', ui.top.page === 'upgrades' ? 'replace' : 'push')
  }
  ui.actions.shopGear = (id) => {
    if (ui.top.page !== 'upgrades' || !natural(Number(id), chapter(ui.p.cleared) - 1)) return
    ui.top.id = id
    ui.draw()
  }
  ui.actions.gearSection = (id) => {
    if (ui.top.page !== 'upgrades' || !natural(Number(id), sections.length - 1)) return
    ui.top.pick = id
    ui.draw()
  }
  ui.actions.buyGear = (id) => {
    if (ui.top.page !== 'upgrades' || ui.p.run || ui.protected) return
    const [kind, idx, rank] = id.split('.')
    const entry = shopOffers(ui, Number(ui.top.id), Number(ui.top.pick)).find(
      (o) => o.kind === kind && o.index === Number(idx),
    )
    if (!entry || entry.rank !== Number(rank) || !buy(ui.p, entry.kind, entry.index)) return
    ui.play('star')
    ui.change()
    const target = ui.screen.querySelector<HTMLElement>(
      '[data-gear="' + entry.kind + '.' + entry.index + '"]',
    )
    target?.classList.add('gear-upgraded')
  }
}

// Painted once per light and chapter. The portrait and the order stay separate
// so the preview uses the same face and bouquet as the live counter.
function vista(b: Brush, shop: string, light: string) {
  const east = shop === 'east',
    morning = light === 'morning',
    dusk = light === 'evening'
  const k = random(152)
  const sky = dusk
    ? ['#796eba', '#ff96a1', '#ffeaa4']
    : morning
      ? ['#76c9fe', '#ffddaa', '#fffec7']
      : ['#39beef', '#87e8fa', '#ffffca']
  b.path('M0 0H200V180H0Z', b.linear(0, 0, 0, 87, ...sky))
  const sunX = morning ? 44 : 138,
    sunY = dusk ? 45 : morning ? 35 : 17
  b.oval(sunX, sunY, 48, 48, b.radial(sunX, sunY, 48, '#fffeca', '#fff8ba75', '#fff3c300'))
  b.oval(sunX, sunY, 12, 12, '#fffde4')
  for (let i = 0; i < 8; i++) {
    const x = k() * 210,
      y = 11 + k() * 39
    b.oval(x, y, 18, 3, '#fffde273')
    b.oval(x - 3, y - 2, 7, 3, '#fffde265')
  }
  for (let i = 0; i < 2; i++) {
    const tint = i ? (dusk ? '#837598' : '#58b889') : dusk ? '#ac80b8' : '#70c8bc'
    for (let j = 0; j < 7; j++) {
      const x = j * 43 - 18 + k() * 14,
        y = k() * 16 + 43 + i * 18
      b.oval(x, 93, 33, 93 - y, b.linear(x, y, x, 93, shine(tint, 0.25), tint))
    }
  }
  b.path('M0 81H200V180H0Z', b.linear(0, 80, 0, 167, '#ccf045', '#90ce29', '#327512'))
  if (shop !== 'forest') {
    b.path('M0 87Q68 77 200 88V123Q126 109 0 123Z', b.linear(0, 85, 0, 123, '#40b19b', '#5ce6dc', '#279fc1'))
    for (let i = 0; i < 25; i++) b.oval(k() * 200, 90 + k() * 24, 3 + k() * 9, 0.45, '#ffffe399')
    archBridge(b, 146, 101, 110, -6, east)
  } else {
    b.path('M105 82Q183 94 160 108Q131 124 190 135L190 145H77Q54 122 119 111Q157 102 105 82', '#fdd28a')
    for (let i = 0; i < 7; i++) growTree(b, 12 + i * 35, 87 + k() * 5, 41 + k() * 31, i % 2 ? 0 : 5)
  }
  for (const x of [6, 202]) {
    growTree(b, x, 125, 155, east ? 3 : shop === 'lake' ? 2 : 0)
    for (let j = 0; j < 3; j++) bush(b, x + (k() - 0.5) * 53, 132 + k() * 11, 55 + k() * 22, east ? 3 : j)
  }
  for (let i = 0; i < 20; i++)
    head(b, i % 2 ? 'daisy.white' : 'camellia.pink', k() * 200, 128 + k() * 19, 6 + k() * 10, k() * 80)
  if (dusk) b.path('M0 0H200V180H0Z', b.linear(0, 28, 0, 180, '#e76a5b11', '#9e296338', '#290f563d'))
  for (let i = 0; i < 17; i++) b.spark(k() * 200, k() * 142, 0.7 + k() * 2.2)
}
function stockArt(b: Brush, id: string, bed: boolean) {
  const y = bed ? 63 : 48
  const rim = bed ? '#df7322' : '#80c1d9'
  const ink = bed ? '#803007' : '#344462'
  const metal = b.linear(
    12,
    45,
    87,
    52,
    shade(rim, 0.52),
    rim,
    shine(rim, 0.84),
    rim,
    shade(rim, 0.34),
    shade(rim, 0.66),
    rim,
  )
  b.oval(50, 91, 39, 7, b.radial(50, 91, 39, '#78311286', '#8c390517'))
  if (!bed) {
    b.stroke('M17 56C1 -4 99 -4 83 56', ink, 3.8)
    b.stroke('M16 56C0 -4 98 -4 82 56', '#ffd773', 1.9)
  }
  const tub = bed ? 'M9 62H91L82 89Q50 99 18 89Z' : 'M17 47H83L76 87Q51 99 24 87Z'
  b.path(tub, metal, ink, 1.3)
  b.stroke('M24 83Q50 93 76 83', ink, 1.34)
  b.stroke('M24 84Q50 94 76 84', '#ffe7a7ac', 1)
  if (bed) {
    for (let i = -1; i <= 1; i++)
      b.oval(
        50 + 17 * i,
        78 - Math.abs(i),
        3.7,
        3.7,
        b.radial(49 + 17 * i, 76, 6, '#fffcad', '#fcb43a', '#d66512'),
        ink,
        0.53,
      )
  } else {
    for (const x of [24, 76])
      b.oval(x, 60, 3, 3, b.radial(x - 1, 59, 5, '#ffffff', '#e6c499', '#91491e'), ink, 0.6)
    b.stroke('M24 60Q50 97 76 60', '#433246', 2.4)
    b.stroke('M24 59Q50 96 76 59', '#fff5a2', 1.26)
    plank(b, 39, 74, 22, 6, '#b65516')
  }
  b.oval(50, y + 2, bed ? 45 : 36, 10, metal, ink, 1.2)
  b.oval(50, y, bed ? 41 : 33, 8, bed ? '#6d3112' : '#1e5368', shine(rim, 0.7), 2)
  for (const s of [-1, 1]) {
    leaf(b, 50 + s * 10, y, 65 * s, 35, 10)
    leaf(b, 50 + s * 18, y, 35 * s, 33, 10)
    leaf(b, 50 + s * 5, y, 16 * s, 28, 12)
  }
  for (const s of [-1, 1, 0]) {
    const x = 50 + (bed ? 25 : 20) * s
    const top = (bed ? 18 : 19) + Math.abs(s) * 13
    b.stroke(`M${x} ${top}Q${x} ${y - 8} ${50 + 17 * s} ${y}`, '#366614', 3)
    head(b, id, x, top, bed ? 39 : 33, s * 15, true)
  }
  if (bed) {
    for (const s of [-1, 1]) {
      leaf(b, 50, y, -24 * s, 22, 10)
      head(b, id, 50 + 11 * s, y - 14, 32, -s * 12)
    }
  } else {
    b.stroke('M39 54Q50 57 62 54', '#fcfcf7', 1.6)
    b.spark(36, 61, 6)
  }
}

function cottage(b: Brush, mill: boolean) {
  const tone = mill ? '#158f9c' : '#f04577'
  const ink = '#753018'
  b.oval(50, 87, 46, 9, b.radial(50, 86, 43, '#426d22', '#90bf37', '#87972519'))
  if (mill) {
    b.oval(49, 87, 45, 7, b.linear(48, 80, 48, 96, '#2d8cac', '#60f6ec', '#2186c3'))
    b.oval(74, 89, 13, 2, '#d7ffffbb')
  }
  bush(b, 17, 84, 28, 2)
  bush(b, 82, 84, 30, 1)
  plank(b, 62, 12, 10, 23)
  plank(b, 60, 10, 14, 6, '#a64419', 2)
  b.path(
    'M18 45Q39 25 46 16L78 43L76 81L16 83Z',
    b.linear(20, 41, 20, 82, '#a65624', '#ffda7e', '#ffeab7', '#c67a30'),
    ink,
    1.3,
  )
  for (const x of [18, 74]) plank(b, x - 3, 42, 6, 40, '#91411c')
  for (let i = 0; i < 2; i++) plank(b, 14, 77 + i * 5, 65, 6, '#be601f')
  const roof = 'M7 43Q19 37 39 15Q45 7 52 15Q67 32 87 41Q80 52 47 49Q8 52 7 43Z'
  const r = b.path(
    roof,
    b.linear(44, 11, 45, 51, shine(tone, 0.58), tone, shade(tone, 0.55)),
    shade(tone, 0.65),
    1.35,
  )
  b.clip(r, () => {
    for (let i = 0; i < 4; i++) {
      const path = `M7 ${12 + i * 9}Q45 ${25 + i * 9} 87 ${12 + i * 9}`
      b.stroke(path, shade(tone, 0.48), 2.3)
      b.stroke(path, shine(tone, 0.47), 1)
    }
  })
  b.stroke('M8 42Q21 39 42 13Q46 10 53 16Q73 37 86 41', '#fff5a9', 1.45)
  b.oval(46, 27, 9, 9, b.radial(43, 26, 10, '#fff7cd', '#ffee83', '#ec890c'), ink, 2)
  b.stroke('M46 19V35M38 27H54', ink, 1.63)
  b.path(
    'M27 80V62C27 50 46 50 46 62V80Z',
    b.linear(25, 60, 48, 60, '#732916', '#d57320', '#b0481a'),
    ink,
    1.14,
  )
  b.oval(41, 68, 2, 2, '#ffd749', ink, 0.65)
  plank(b, 50, 53, 18, 19, '#ffb43a', 3)
  b.stroke('M59 55V70M52 62H67', ink, 1.52)
  if (mill) {
    b.shadow(1.7, 1.7)
    b.oval(68, 66, 21, 21, '#36190f58', ink, 6)
    b.shadow()
    for (let i = 0; i < 10; i++)
      b.within(68, 66, i * 36, 1, 1, () => {
        plank(b, -2, -21, 4, 22, '#cd6d29', 1)
        plank(b, -5, -25, 10, 7, '#e79b38', 1)
      })
    b.oval(68, 66, 7, 7, b.radial(66, 63, 8, '#ffe297', '#bc5613'), ink, 1.45)
    b.oval(68, 66, 2.4, 2.4, ink)
    b.oval(57, 89, 9, 1.25, '#ffffffaa')
  } else {
    for (let i = 0; i < 8; i++) {
      const x = 9 + i * 9
      const color = i % 2 ? '#ff4884' : '#fff4d8'
      b.path(
        `M${x} 41h9v10q-3 8 -9 0z`,
        b.linear(0, 40, 0, 55, shade(color, 0.25), color, shade(color, 0.18)),
        shade(color, 0.47),
        0.61,
      )
    }
    b.within(66, 65, -10, 1.11, 1.05, () => bow(b, '#0eb4b6'))
    head(b, 'camellia.pink', 66, 65, 18, 0, true)
  }
  for (const s of [-1, 1]) head(b, 'daisy.white', 23 + s * 5, 81 + s * 2, 12, 23 * s, true)
}

const painted = cached(40, (key) => {
  const [type, id, light] = key.split(':')
  const image = type === 'scene' ? canvas(600, 540) : canvas(300)
  const b = new Brush(image.getContext('2d')!)
  b.within(0, 0, 0, 3, 3, () => {
    if (type === 'scene') vista(b, id, light)
    else if (type === 'estate') cottage(b, id === '1')
    else stockArt(b, id, type === 'bed')
  })
  return image
})
function paintPreparation(host: HTMLElement) {
  paintFriends(host)
  paintBoosters(host)
  fitArt(host, 'canvas[data-prep-art]', (node) => painted(node.dataset.prepArt!))
}
