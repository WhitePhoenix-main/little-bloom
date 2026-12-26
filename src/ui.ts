import { shops, flowerIcon } from './catalogue'
import { localName, type Outlet } from './campaign'
import { balance, type Game } from './sim'
import { lakeBalance } from './lake'
import type { Perk } from './shop'
import { flowerName, giftName, orderName, orderNote, tr } from './i18n'
import './ui.css'
import { basketOffer, expandBasket, quote, purchaseLevels } from './purchases'
import { basketButton } from './basket-ui'
import type { Shift } from './shifts'
import { trayButton, trayPrice } from './tray-upgrade'
import { coin, plan, line, target, pickTarget } from './buy-ui'
import { forestKeys, toolOffer } from './florist-tools'
import goldenDew from './art/golden-dew.svg?inline'

export const svg = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`
export const icons = {
  orders: svg(
    '<rect x="3" y="10" width="42" height="30" fill="#ffebb2" rx="6"/><path d="M5 14 24 29 43 14" stroke="#e49a55" stroke-width="4" fill="none"/><path fill="#fff9df" d="M4 13Q3 8 9 8H39Q45 8 44 13L24 27Z"/><circle cx="24" cy="27" r="7" fill="#ff765b"/><circle cx="24" cy="27" r="4" fill="#ffb356"/>',
  ),
  improve: svg(
    '<rect x="7" y="17" width="34" height="26" fill="#ffcb7b" rx="4"/><path d="M18 42V31Q24 23 30 31V42" fill="#b07546"/><path d="M4 17L10 6H38L44 17V21Q39 29 34 21Q29 29 24 21Q19 29 14 21Q9 29 4 21" fill="#ff805c"/><path d="M17 6H24V21Q19 29 14 21V17M31 6H38L44 17V21Q39 29 34 21V17" fill="#fff2c9"/>',
  ),
  dew: svg(`<image href="${goldenDew}" width="48" height="48"/>`),
  speed: svg(
    '<g fill="#fff5ce" transform="rotate(15 24 24)"><circle cx="8" cy="20" r="5"/><circle cx="18" cy="10" r="5"/><circle cx="31" cy="10" r="5"/><circle cx="41" cy="20" r="5"/><path d="M10 35Q24 6 38 35Q41 46 24 41Q7 46 10 35"/></g>',
  ),
  hire: svg(
    '<g fill="#fffef3"><ellipse cx="13" cy="13" rx="8" ry="11" transform="rotate(-35 13 13)"/><ellipse cx="30" cy="13" rx="8" ry="11" transform="rotate(35 30 13)"/></g><ellipse cx="22" cy="28" rx="20" ry="13" fill="#784328"/><path fill="#ffcd37" d="M11 17Q18 14 21 15Q14 28 21 41Q16 41 11 39Q5 28 11 17"/><circle cx="32" cy="28" r="13" fill="#ffcf4a"/><circle cx="29" cy="26" r="2" fill="#542d1d"/><circle cx="40" cy="26" r="2" fill="#542d1d"/><path d="M32 31Q35 35 38 31" fill="none" stroke="#542d1d" stroke-width="2"/>',
  ),
  auto: svg(
    '<path fill="#fffce1" d="M22 30Q4 30 4 10Q23 10 24 26Q25 5 44 5Q43 30 28 30V36Q42 36 42 43H6Q7 36 22 36Z"/>',
  ),
  star: svg(
    '<path fill="currentColor" d="M21 5Q24 0 27 5L32 16L44 18Q49 19 45 23L36 31L38 42Q39 47 34 45L24 39L14 45Q9 47 10 42L12 31L3 23Q-1 19 4 18L16 16Z"/>',
  ),
}
export const blooms = [
  svg(
    Array.from(
      { length: 6 },
      (_, i) =>
        `<g transform="rotate(${i * 60} 24 24)"><ellipse cx="24" cy="13" rx="8" ry="11" fill="#ffe5bf" stroke="#e6ac70"/>
      <ellipse cx="24" cy="11.5" rx="7.5" ry="9.5" fill="#fffdf3"/></g>`,
    ).join('') +
      '<circle cx="24" cy="25" r="10" fill="#ec8618"/><circle cx="24" cy="23" r="9.2" fill="#ffc125"/><ellipse cx="22" cy="19" rx="4" ry="2.4" fill="#fff4a8"/>',
  ),
  svg(
    '<path fill="#5daa57" d="M24 46Q7 46 4 32Q19 31 22 40V26H26V40Q34 31 44 32Q43 44 24 46"/><ellipse cx="24" cy="17" rx="11" ry="15" fill="#e74a35"/><path fill="#fc5635" d="M7 6Q10 2 24 19Q38 2 41 6Q46 31 24 33Q2 31 7 6"/><path d="M7 6Q13 2 24 19L32 29Q10 37 7 6" fill="#ff8961"/><path d="M11 11Q12 17 15 19" fill="none" stroke="#ffcb9c" stroke-width="3" stroke-linecap="round"/>',
  ),
  svg(
    '<path d="M8 21 24 46 39 20M24 45V9" stroke="#64a357" stroke-width="4" fill="none"/>' +
      [-32, 0, 32]
        .map(
          (a) =>
            `<g transform="rotate(${a} 24 42)"><ellipse cx="24" cy="17" rx="7" ry="14" fill="#9962cc"/><ellipse cx="24" cy="10" rx="5" ry="8" fill="#ca96ff"/><ellipse cx="23" cy="6" rx="2.6" ry="2.3" fill="#f3deff"/></g>`,
        )
        .join(''),
  ),
]
const localBlooms = new Map(shops.map((s) => [s, s.flowers.map(flowerIcon)]))
export const artFor = (outlet?: Outlet) => (outlet ? localBlooms.get(outlet.spec)! : blooms)
export const flowerFor = (i: number, outlet?: Outlet) =>
  outlet ? localName(outlet.spec.flowers[i].name) : flowerName(i)

const lake = document.getElementById('postcard')!.innerHTML
export { coin }
const perks = ['speed', 'hire', 'auto'] as const
const titles = {
  improve: () => tr('Улучшения', 'Upgrades'),
  orders: () => tr('Заказы соседей', 'Neighbors’ Orders'),
  rank: () => tr('Лесная лавка', 'Forest Shop'),
}
type Page = keyof typeof titles
const ranks = [
  ['Первая грядка', 'First Flower Bed'],
  ['Яркие флажки', 'Bright Flags'],
  ['Тёплые огни', 'Warm Lights'],
  ['Сад на крыше', 'Rooftop Garden'],
  ['Праздничные банты', 'Party Bows'],
] as const
const rankName = (i: number) => tr(ranks[i][0], ranks[i][1])
export const get = (id: string) => document.getElementById(id)!
export const stars = (rank: number) =>
  `<span class="stars">${ranks.map((_, i) => `<i class="${i < rank ? 'gold' : ''}">${icons.star}</i>`).join('')}</span>`
const boost = Math.round(100 * (balance.boost - 1))
const info: Record<Perk, () => [string, string]> = {
  speed: () => [
    tr('Быстрые лапки', 'Quick Paws'),
    tr(`Медвежонок ходит на ${boost}% быстрее`, `Little Bear walks ${boost}% faster`),
  ],
  hire: () => [
    tr('Нанять Бусю', 'Hire Busya'),
    tr('Быстрее вяжет букеты, помогает со сбором и поливом', 'Faster wrapping, harvesting and auto-watering'),
  ],
  auto: () => [tr('Автопосев', 'Auto-Plant'), tr('Сразу сажает после сбора', 'Replants after each harvest')],
}
function purchase(game: Game, key: number | Perk, selected: number, bulk: boolean) {
  const bed = typeof key === 'number' ? game.beds[key] : null
  const { cost, count, next } = quote(game, key, bulk)
  const id = typeof key === 'number' ? 'upgrade-' + key : key
  const done =
    typeof key === 'number'
      ? bed!.level === balance.beds[key].prices.length
      : key === 'hire'
        ? game.hired
        : game[key]
  let title: string, desc: string, icon: string
  if (typeof key === 'number') {
    const { prices, seconds } = balance.beds[key],
      name = flowerName(key),
      level = bed!.level
    title = level ? `${name} <em>${tr('ур.', 'Lv.')} ${level}</em>` : tr('Открыть · ', 'Unlock · ') + name
    icon = blooms[key]
    desc = level
      ? `${tr('За цветок', 'Per flower')} ${coin} ${game.price(key)}${done ? '' : ' → ' + prices[next - 1] + tr(` · окупится за ${Math.ceil(cost / (prices[next - 1] - prices[level - 1]))} шт.`, ` · pays back in ${Math.ceil(cost / (prices[next - 1] - prices[level - 1]))} sales`)}`
      : tr(
          `${seconds} с роста · ${coin} ${prices[next - 1] ?? prices[0]} за цветок`,
          `${seconds} s to grow · ${coin} ${prices[next - 1] ?? prices[0]} each`,
        )
    if (count > 1) title += ` <em class="multi">+${count} ${tr('ур.', 'Lv.')}</em>`
    if (!level && !isFinite(cost)) desc = tr('Сначала откройте тюльпаны', 'Unlock tulips first')
  } else {
    ;[title, desc] = info[key]()
    icon = icons[key]
    if (!done && !isFinite(cost)) {
      desc =
        key === 'hire'
          ? game.beds[1].level
            ? tr(
                `Когда скопится урожай или после ${balance.hireAfterSales} сборов`,
                `When flowers pile up or after ${balance.hireAfterSales} harvests`,
              )
            : tr('После открытия тюльпанов', 'Unlock tulips first')
          : tr('Нужны Буся и лаванда', 'Needs Busya and lavender')
    }
  }
  if (game.forestPolicy && !done && !isFinite(cost)) {
    const forest = balance.campaign.forest
    const id = typeof key === 'number' ? 'bed' + key + '_' + (bed!.level + 1) : key
    const row = forest.upgrades.find((u) => u.id === id)
    const free = typeof key === 'number' && !bed!.level
    const level = free ? forest.flowers[key as number].availableAfterClear : row?.afterClear
    if (level !== undefined && !game.allows(id))
      desc =
        (free ? tr('Бесплатно после уровня ', 'Free after level ') : tr('После уровня ', 'After level ')) +
        level +
        (row ? ' · ' + coin + row.cost : '')
  }
  const enabled = game.coins >= cost
  const tool = forestKeys.findIndex((k) => k === key)
  const toolLine =
    tool >= 0 && !(key === 1 && game.forestPolicy)
      ? '<small class="tool-desc">' + toolOffer(game, tool) + '</small>'
      : ''
  const label = done ? '✓' : isFinite(cost) ? coin + cost : tr('Позже', 'Later')
  return line(
    game,
    key,
    `<button id="${id}" data-price="${cost}" class="row ${done ? 'done' : ''} ${key === selected ? 'spot' : ''}" ${enabled ? '' : 'disabled'}>
    <i class="icon kind-${key}">${icon}</i><span>${title}<small>${desc}</small>${toolLine}</span><b class="buy">${label}</b></button>`,
  )
}
function recipe(game: Game, id: number, compact = false) {
  return `<span class="recipe">${balance.orders[id].need
    .map((total, i) => {
      const rest = game.remaining[id][i]
      return total
        ? `<span class="${!rest ? 'met' : ''}" title="${flowerName(i)}">${blooms[i]}${compact ? rest || '✓' : total - rest + '/' + total}</span>`
        : ''
    })
    .join('')}</span>`
}
function orders(game: Game) {
  const cards = game.availableOrders
    .map((id) => {
      const o = balance.orders[id],
        current = id === game.order
      return `<button class="request ${current ? 'spot' : ''}" id="order-${id}" ${current ? 'disabled' : ''}>
      <strong>${orderName(id)}</strong><small>${orderNote(id)}</small>
      <span class="line">${recipe(game, id)}<b class="buy">${current ? tr('В работе', 'Active') : tr('Взять', 'Accept')} +${o.reward}${coin}</b></span></button>`
    })
    .join('')
  const count = game.ordersDone.length,
    total = balance.orders.length
  const help = cards
    ? tr(
        'Соседи доплачивают за нужные цветы в проданных букетах. Просьбу можно сменить.',
        'Earn extra for these flowers in sold bouquets. Switch requests anytime.',
      )
    : count === total
      ? tr('Все заказы доставлены. Спасибо от соседей!', 'All orders delivered. Your neighbors say thanks!')
      : game.beds[1].level
        ? tr('Откройте лаванду для новых заказов.', 'Unlock lavender for more orders.')
        : tr(
            'Откройте тюльпаны, чтобы получать заказы и зарабатывать больше.',
            'Unlock tulips to take orders and earn more coins.',
          )
  const next = balance.gifts[game.gifts]
  const mode = game.dewMode
  const hint =
    mode === 'manual'
      ? tr('Вы сами решаете, куда тратить росу.', 'Choose where to spend your dew.')
      : mode === 'orders'
        ? tr(
            'При сборе тратим каплю, если для заказа нужно ещё два таких цветка.',
            'Use a drop at harvest if the order needs at least two more of this flower.',
          )
        : tr(
            'При сборе поливаем только самый дорогой из открытых сортов.',
            'Use dew at harvest only on the most valuable unlocked flower.',
          )
  const panel = game.hired
    ? `<div class="strategy"><strong>${tr('Буся · золотая роса', 'Busya · Golden Dew')}</strong>
  <div class="batch">${(['manual', 'orders', 'value'] as const).map((m, i) => `<button id="dew-${m}" aria-pressed="${m === mode}">${[tr('Вручную', 'Manual'), tr('Заказ', 'Order'), tr('Доход', 'Profit')][i]}</button>`).join('')}</div>
  <small>${hint}</small></div>`
    : ''
  return `<p>${help}</p>${panel}${cards}<div class="summary">
    ${next ? tr(`Подарок «${giftName(game.gifts)}»`, `Next gift · ${giftName(game.gifts)}`) : tr('Все подарки в саду', 'All gifts unlocked')} · ${count} ${tr('из', 'of')} ${next?.orders ?? total}
    <span class="meter"><i style="width:${(100 * count) / (next?.orders ?? total)}%"></i></span>
  </div>`
}
function overview(game: Game, visited: boolean, opened: boolean) {
  const next = balance.rankSteps[game.rank]
  const progress = game.complete
    ? tr('Лесная лавка достигла высшего уровня.', 'The Forest Shop is at its highest level.')
    : tr(
        `Следом — ${rankName(game.rank).toLowerCase()}. Куплено улучшений ${game.upgrades} из ${next}.`,
        `${rankName(game.rank)} next. Upgrades bought · ${game.upgrades} of ${next}.`,
      )
  const invite = !opened
    ? tr(
        `Пройдите все уровни леса до свадьбы включительно (всего ${balance.campaign.forest.levels.length}).`,
        `Clear all ${balance.campaign.forest.levels.length} forest levels through the wedding.`,
      )
    : visited
      ? tr(
          'Ваша мастерская букетов ждёт. В лес можно вернуться в любой момент.',
          'Your bouquet workshop awaits. You can return to the forest anytime.',
        )
      : tr(
          `Откройте мастерскую букетов и получите ${coin} ${lakeBalance.bonus} на первый рейс. Лесная лавка подождёт вас.`,
          `Open the bouquet workshop and get ${coin} ${lakeBalance.bonus} for your first trip. Your Forest Shop will wait for you.`,
        )
  return `<div class="level">${stars(game.rank)}
    <strong>${game.complete ? tr('Лавка расцвела!', 'Your shop is in bloom!') : tr('Уровень ', 'Level ') + game.rank + ' · ' + rankName(game.rank - 1)}</strong>
    <p>${progress}</p></div>
    <div class="numbers"><span>${tr('Сборов', 'Harvests')}<b>${game.crops}</b></span><span>${tr('Выручка', 'Earnings')}<b>${coin} ${game.earned}</b></span><span>${tr('Заказы', 'Orders')}<b>${game.ordersDone.length}/${balance.orders.length}</b></span></div>
    <p>${tr(`Одна капля росы за каждые ${balance.dew.every} сборов. Выберите каплю и полейте цветок, чтобы удвоить урожай, если в корзине есть место.`, `Earn a drop of dew every ${balance.dew.every} harvests. Tap the drop, then a flower to double the harvest if there is room in your basket.`)}</p>
    <div class="invite">${opened ? lake : ''}<strong>${opened ? tr('Озёрный причал', 'Lakeside Pier') : tr('Путь к озеру', 'The Path to the Lake')}</strong>
    <p>${invite}</p>
    ${opened ? `<button id="sail" class="continue">${tr('К озеру', 'To the lake')} →</button>` : ''}</div>
    <button class="continue" id="continue">${game.complete ? tr('Продолжить', 'Continue') : tr('К улучшениям', 'View upgrades')}</button>`
}

export function controls(
  game: Game,
  shift: Shift,
  refresh: () => void,
  celebrate: (i: number, bought?: boolean) => void,
  visited: boolean,
  opened: () => boolean,
  travel: () => void,
) {
  const panel = get('panel'),
    contents = get('contents'),
    toast = get('toast'),
    dew = get('dew')
  let page: Page | null = null,
    selected = -1,
    watering = false
  let signature = '',
    until = 0,
    completed = game.ordersDone.length,
    lastDew = game.dew,
    offered = isFinite(game.cost('hire'))
  let panelSignature = ''
  let mapTrigger: HTMLElement | null = null
  let bulk = false
  let ready = false
  const items = [...game.beds.map((_, i) => i), ...perks]
  function notify(message: string) {
    toast.innerHTML = message
    toast.hidden = false
    until = game.time + 3.3
  }
  function show(next: Page | null, index = -1) {
    if (next && !page) {
      const active = document.activeElement
      mapTrigger = active instanceof HTMLElement && active.closest('#preparation.forest') ? active : null
    }
    if (next !== 'improve') bulk = false
    page = next
    selected = index
    watering = false
    panel.hidden = !next
    if (next) {
      panel.dataset.page = next
      panel.querySelector('h2')!.textContent = titles[next]()
    }
    signature = ''
    panelSignature = ''
    update()
    contents.scrollTop = 0
    if (mapTrigger) {
      if (next) get('close').focus({ preventScroll: true })
      else {
        mapTrigger.focus({ preventScroll: true })
        mapTrigger = null
      }
    }
    if (index >= 0) get('upgrade-' + index)?.scrollIntoView({ block: 'nearest' })
  }
  function update() {
    if (game.time > until) toast.hidden = true
    const state = [
      game.coins,
      game.crops,
      game.dew,
      game.order,
      game.backlog,
      opened(),
      game.goal,
      bulk,
      game.dewMode,
      game.upgrades,
      game.capacity,
      shift.state.trays.length,
      shift.completed,
      shift.attempting,
      page,
      watering,
    ].join()
    if (state === signature) return
    // Keep the pressed element alive if a sale happens between pointerdown and click.
    if (signature && !panel.hidden && panel.matches(':active')) return
    signature = state
    if (completed < game.ordersDone.length) {
      const finished = game.ordersDone.at(-1)!
      const gift = balance.gifts.findIndex((g) => g.orders === game.ordersDone.length)
      const title =
        gift >= 0
          ? tr('Подарок в саду · ', 'Garden gift · ') + giftName(gift)
          : tr(`«${orderName(finished)}»`, `“${orderName(finished)}”`)
      notify(`${title} · ${tr('бонус', 'bonus')} ${coin} +${balance.orders[finished].reward}`)
      completed = game.ordersDone.length
    } else if (!offered && isFinite(game.cost('hire'))) {
      offered = true
      notify(tr('В улучшениях можно нанять Бусю', 'Hire Busya in Upgrades'))
    } else if (game.dew > lastDew && game.crops === balance.dew.every) {
      notify(
        icons.dew + tr(' Нажмите на каплю, чтобы удвоить урожай', ' Tap the drop to double your harvest'),
      )
    }
    lastDew = game.dew
    const canBuyGoal = game.goal !== null && game.coins >= quote(game, game.goal).cost
    if (!ready && canBuyGoal && page === null)
      notify(tr('Цель доступна · ', 'Ready to buy · ') + target(game))
    ready = canBuyGoal
    const next = balance.rankSteps[game.rank]
    get('rank').innerHTML =
      `<strong>${tr('Лесная лавка', 'Forest Shop')}</strong><small>${opened() ? tr('К озеру →', 'To the lake →') : `${tr('Улучшения', 'Upgrades')} · ${game.upgrades}/${next ?? game.upgrades}`}</small>`
    dew.hidden = !game.dew && game.crops < balance.dew.every
    dew.setAttribute('aria-pressed', String(watering))
    dew.innerHTML = icons.dew + `<span>${game.dew}<small>×${balance.dew.multiplier}</small></span>`
    dew.title = tr('Золотая роса · двойной урожай', 'Golden Dew · double the harvest')
    dew.setAttribute('aria-label', dew.title + ' · ' + game.dew)
    const id = game.order
    const available = game.availableOrders.length > 0
    const title = id === null ? tr('Соседи', 'Neighbors') : orderName(id)
    const hint =
      id !== null
        ? recipe(game, id, true)
        : available
          ? tr('Выбрать заказ', 'Pick an order')
          : game.beds[2].level
            ? tr('Все выполнены', 'All done')
            : game.beds[1].level
              ? tr('Нужна лаванда', 'Need lavender')
              : tr('Нужны тюльпаны', 'Need tulips')
    get('orders').innerHTML =
      `<i class="icon mail">${icons.orders}</i><span><strong>${title}</strong><small>${hint}</small></span>`
    get('orders').classList.toggle('ready', id === null && available)
    const costs = [...game.beds.map((_, i) => game.cost(i)), ...perks.map((p) => game.cost(p))]
    const basket = basketOffer(game)
    if (basket) costs.push(basket.cost)
    const tray = trayPrice(shift)
    if (isFinite(tray) && game.allows('tray2')) costs.push(tray)
    const count = costs.filter((c) => c <= game.coins).length
    get('improve').innerHTML =
      `<i class="icon">${icons.improve}</i><span>${titles.improve()}<small>${target(game) || (!isFinite(Math.min(...costs)) && game.forestPolicy ? tr('Между сменами', 'Between shifts') : game.complete && !basket && !isFinite(tray) ? tr('Все куплены', 'All bought') : isFinite(game.cost('hire')) ? `${tr('Буся', 'Busya')} · ${coin} ${balance.hireCost}` : `${tr('от', 'from')} ${coin} ${Math.min(...costs)}`)}</small></span>${count ? `<b class="badge">${count}</b>` : ''}`
    get('improve').classList.toggle('ready', game.goal === null ? !!count : canBuyGoal)
    for (const id of Object.keys(titles)) get(id).setAttribute('aria-expanded', String(page === id))
    if (page) {
      const key =
        page === 'improve' ? [...costs, count, game.upgrades, game.coins, game.goal, bulk].join() : state
      if (panelSignature === key) return
      panelSignature = key
      const current = document.activeElement?.id
      const scroll = contents.scrollTop
      contents.innerHTML =
        page === 'orders'
          ? orders(game)
          : page === 'rank'
            ? overview(game, visited, opened())
            : shift.attempting
              ? '<p>' +
                tr('Улучшения можно купить между попытками.', 'Upgrades are available between attempts.') +
                '</p>'
              : `<p>${game.complete ? tr('Лавка достигла высшего уровня', 'Shop at maximum level') : tr(`Уровень лавки ${game.rank} · до нового уровня ещё ${next - game.upgrades}`, `Shop level ${game.rank} · ${next - game.upgrades} more to level up`)}</p>` +
                trayButton(game, shift) +
                basketButton(game) +
                plan(game, items, bulk) +
                items.map((k) => purchase(game, k, selected, bulk)).join('')
      contents.scrollTop = scroll
      if (current && contents.contains(get(current))) get(current).focus({ preventScroll: true })
    }
  }
  function upgrade(key: number | Perk, price: number) {
    const rank = game.rank
    if (!purchaseLevels(game, key, price)) return
    const grown = rank < game.rank
    const message =
      typeof key === 'number'
        ? flowerName(key) + tr(' · доход ', ' · price ') + coin + game.price(key)
        : {
            hire: tr(
              'Буся в команде · настройте полив в заказах',
              'Busya joined · set up watering in Orders',
            ),
            auto: tr('Автопосев включён', 'Auto-Plant is on'),
            speed: tr('Медвежонок ходит быстрее', 'Little Bear walks faster'),
          }[key]
    notify(
      grown ? `${tr('Лавка · уровень', 'Shop level')} ${game.rank} · ${rankName(game.rank - 1)}` : message,
    )
    celebrate(typeof key === 'number' ? key : -1, true)
    show(game.complete || key === 'auto' ? 'rank' : null)
    refresh()
  }
  for (const key of Object.keys(titles) as Page[]) get(key).onclick = () => show(page === key ? null : key)
  get('close').onclick = () => show(null)
  contents.onclick = (e) => {
    const button = (e.target as Element).closest('button')
    if (!button || button.disabled) return
    const id = button.id
    signature = ''
    if (id === 'upgrade-tray') {
      if (shift.buyTray(game)) {
        show(null)
        refresh()
      }
      return
    }
    if (id === 'upgrade-basket') {
      if (expandBasket(game, Number(button.dataset.price))) refresh()
      return
    }
    if (id === 'max' || id === 'one') {
      bulk = id === 'max'
      update()
      return
    }
    if (id.startsWith('pin-')) {
      if (pickTarget(game, id)) refresh()
      return
    }
    if (game.hired && !game.paused && (id === 'dew-manual' || id === 'dew-orders' || id === 'dew-value')) {
      game.dewMode = id.slice(4) as Game['dewMode']
      watering = false
      refresh()
      return
    }
    if (id === 'sail') travel()
    else if (id === 'continue') show(game.complete ? null : 'improve')
    else if (id.startsWith('order-')) {
      const order = Number(id.slice(6))
      if (game.accept(order)) notify(orderName(order) + tr(' · заказ принят', ' · order accepted'))
      show(null)
      refresh()
    } else if (id.startsWith('upgrade-')) upgrade(Number(id.slice(8)), Number(button.dataset.price))
    else upgrade(id as Perk, Number(button.dataset.price))
  }
  dew.onclick = () => {
    const active = watering
    show(null)
    if (!game.dew)
      notify(
        tr('До новой капли · сборов осталось ', 'Harvests until the next drop · ') +
          (balance.dew.every - (game.crops % balance.dew.every)),
      )
    else if (!active) {
      watering = true
      notify(tr('Выберите грядку · урожай ×', 'Pick a bed · harvest ×') + balance.dew.multiplier)
    } else toast.hidden = true
    refresh()
  }
  function use(i: number) {
    if (page) {
      show(null)
      return true
    }
    if (i < 0) {
      watering = false
      return true
    }
    const bed = game.beds[i]
    if (!bed.level) {
      show('improve', i)
      return true
    }
    if (watering) {
      if (bed.phase === 'empty') game.plant(i)
      if (game.water(i)) {
        watering = false
        notify(tr('Золотая роса · ', 'Golden Dew · ') + flowerName(i) + ' ×' + balance.dew.multiplier)
        celebrate(i)
      } else notify(tr('На этом цветке уже есть роса', 'This flower already has dew'))
      refresh()
      return true
    }
    return false
  }
  return { update, use, watering: () => watering, close: () => show(null), notify }
}
