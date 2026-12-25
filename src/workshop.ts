import { bouquetName, flowerName, tr, voyageName } from './i18n'
import { lakeBalance as config, type Branch, type Lake } from './lake'
import { get, svg, blooms, coin, stars, icons } from './ui'
import './workshop.css'
import { charmValue, readyToGive, type Shift } from './shifts'
import { matches } from './free-trays'
import { quote, purchaseLevels } from './purchases'
import { plan, line, target, pickTarget } from './buy-ui'
import { charms, toolOffer } from './florist-tools'
import { localName } from './campaign'
import { balance } from './shop'
import { trayButton, trayPrice } from './tray-upgrade'

const basket = svg(
  '<path d="M12 24Q17-5 24 11Q31-5 36 24" fill="none" stroke="#985531" stroke-width="4"/><path d="M5 18H43L38 39Q36 43 31 43H17Q11 43 10 39Z" fill="#db853c"/><path d="M12 27H37M14 35H35" stroke="#f8be68" stroke-width="4" stroke-linecap="round"/><rect x="2" y="16" width="44" height="8" rx="4" fill="#ffd178"/>',
)
const bow = svg(
  '<path d="M11 45 14 29 23 22 34 29 38 45 25 36Z" fill="#d94247"/><path d="M24 18Q0-7 3 19T24 27Q49 46 45 18T24 18" fill="#ff7960"/><circle cx="24" cy="23" r="8" fill="#ffcb64"/>',
)
const ship = svg(
  '<path d="M23 3V29H4Z" fill="#fffdf3"/><path d="M26 8 43 29H26Z" fill="#ffbf60"/><path d="M2 32H46L36 42H12Z" fill="#fa6652"/>',
)
const retail = svg(
  '<rect x="6" y="15" width="36" height="27" rx="6" fill="#bd7931"/><rect x="6" y="17" width="36" height="14" rx="5" fill="#fcb74b"/><circle cx="24" cy="29" r="5" fill="#fff2b0"/><circle cx="24" cy="10" r="8" fill="#ffc430" stroke="#fff1bc" stroke-width="3"/>',
)
const branchNames = {
  basket: () => tr('Корзина', 'Basket'),
  wrap: () => tr('Упаковка', 'Wrapping'),
  retail: () => tr('Урожай', 'Harvest'),
}
const signs = { basket, wrap: bow, retail }
const branches = Object.keys(branchNames) as Branch[]
const titles = {
  orders: () => tr('Букеты на рейс', 'Send Bouquets'),
  improve: () => tr('Мастерская', 'Workshop'),
  rank: () => tr('Озёрный причал', 'Lakeside Pier'),
}
type Page = keyof typeof titles
const decor = [
  ['Пристань', 'Pier'],
  ['Ленты и цветы', 'Ribbons and flowers'],
  ['Фонарики', 'Lanterns'],
  ['Сад на крыше', 'Rooftop garden'],
  ['Золотые вымпелы', 'Golden pennants'],
] as const

function progress(game: Lake) {
  const goal = game.nextGoal
  return goal
    ? `<div class="journey"><strong>${voyageName(game.stars - 1)}</strong><span>${tr('Премия', 'Reward')} +${goal.bonus} ${coin}</span>
    <div>${tr('Цветы в букетах', 'Flowers sent')} · ${Math.min(game.delivered, goal.flowers)}/${goal.flowers}</div>
    <div>${tr('Улучшения', 'Upgrades')} · ${Math.min(game.improvements, goal.upgrades)}/${goal.upgrades}</div>
    <span class="meter"><i style="width:${100 * Math.min(1, game.delivered / goal.flowers, game.improvements / goal.upgrades)}%"></i></span></div>`
    : `<div class="journey"><strong>${tr('Все пять рейсов открыты!', 'All five routes unlocked!')}</strong></div>`
}
function offers(game: Lake, shift: Shift) {
  const cards = game.offers
    .map((o) => {
      const limit = Math.max(...o.need)
      const ticket = shift.dispatchTicket(game, o.id)
      const canSend = !!ticket && shift.canDispatch(game, o)
      const tray = ticket && shift.state.trays.find((tray) => matches(tray, ticket))
      const price = o.reward + (tray ? charmValue(tray) : ticket ? charmValue(ticket) : 0)
      const missing = !ticket?.arrangement?.charm && ticket?.design.charm
      const hint =
        limit > game.capacity
          ? tr('Нужна корзина на ', 'Basket size ') + limit
          : canSend
            ? tr('Отправить', 'Send')
            : o.ready
              ? missing
                ? tr('Добавьте · ', 'Add · ') + localName(charms[missing])
                : ticket
                  ? tr('На подносе', 'On tray')
                  : tr('Нет заказа', 'No order')
              : tr('Ждём цветы', 'Waiting')
      const recipe = o.need
        .map((n, i) =>
          n
            ? `<span class="${game.stock[i] >= n ? 'met' : ''}" title="${flowerName(i)}">${blooms[i]}${Math.min(n, game.stock[i])}/${n}</span>`
            : '',
        )
        .join('')
      const selected = game.reserve === o.id
      const control =
        game.levels.retail && limit <= game.capacity
          ? `<button class="reserve" aria-pressed="${selected}" aria-label="${tr('Резерв', 'Reserve')} · ${bouquetName(o.id)}" id="reserve-${o.id}">${selected ? tr('✓ Резерв', '✓ Reserved') : tr('В резерв', 'Reserve')}</button>`
          : ''
      return `<div class="dispatch"><button id="send-${o.id}" class="shipment" ${canSend ? '' : 'disabled'}>
      <strong>${bouquetName(o.id)}</strong><span class="recipe">${recipe}</span>
      <b class="buy"><span>+${price} ${coin}</span><small>${hint}</small></b></button>${control}</div>`
    })
    .join('')
  return (
    progress(game) +
    `<p class="market">${
      shift.preparing
        ? tr(
            'Выберите приоритетный букет. План смены сразу обновится.',
            'Choose a priority bouquet to update the shift plan.',
          )
        : tr(
            'Соберите букет по образцу и отдайте его гостю у прилавка. Меню нового рейса появится в следующей смене.',
            'Match the sample and serve the guest at the counter. New route menus start next shift.',
          )
    }</p>` +
    (game.levels.retail
      ? `<p class="routing">${
          game.reserve === null
            ? tr(
                'Во время смены резерв меняет только порядок заказов.',
                'During a shift, priority only changes the order of the requests.',
              )
            : bouquetName(game.reserve) +
              tr(' · приоритет до смены рейса.', ' · priority until the next route.')
        }</p>`
      : '') +
    cards
  )
}
function improvements(game: Lake, shift: Shift, bulk: boolean) {
  return (
    progress(game) +
    `<p>${tr('Каждому сорту отведено своё место в корзине. Цены действуют только на причале.', 'Each flower has its own space in the basket. These prices apply only at the pier.')}</p>` +
    trayButton(game, shift) +
    plan(game, branches, bulk) +
    branches
      .map((branch) => {
        const level = game.levels[branch],
          { cost, count, next } = quote(game, branch, bulk),
          done = !isFinite(cost)
        const unlocked = game.offers.filter(
          (o) => Math.max(...o.need) > game.capacity && Math.max(...o.need) <= config.capacity[next],
        )
        const sample = game.offers.at(-1)!
        const gain = game.wrappedPrice(sample.id, next) - sample.reward
        const text =
          branch === 'basket'
            ? `${tr('На сорт', 'Per variety')} · ${game.capacity}${done ? '' : ' → ' + config.capacity[next]}`
            : branch === 'wrap'
              ? `${tr('Букеты', 'Bouquets')} +${config.wrap[level]}%${done ? '' : ' → +' + config.wrap[next] + '%'}`
              : `${tr('Стеблей за сбор', 'Stems per harvest')} · ${balance.shifts.stemsAtHarvest + level}${done ? '' : ' → ' + (balance.shifts.stemsAtHarvest + next)}`
        const benefit = done
          ? ''
          : branch === 'basket' && unlocked.length
            ? ' · +' + bouquetName(unlocked[0].id)
            : branch === 'wrap'
              ? ' · ' + bouquetName(sample.id) + ' +' + gain
              : ''
        return line(
          game,
          branch,
          `<button data-price="${cost}" class="row ${done ? 'done' : ''}" id="upgrade-${branch}" ${game.coins < cost ? 'disabled' : ''}>
      <i class="icon kind-${branch}">${signs[branch]}</i><span>${branchNames[branch]()} <em>· ${level}/${config.costs[branch].length}</em>
      ${count > 1 ? ` <em class="multi">+${count} ${tr('ур.', 'Lv.')}</em>` : ''}<small>${text}${benefit}${branch === 'retail' && !level ? tr(' · резерв букета', ' · bouquet reserve') : ''}</small><small class="tool-desc">${toolOffer(game, branches.indexOf(branch))}</small></span><b class="buy">${done ? '✓' : coin + cost}</b></button>`,
        )
      })
      .join('') +
    `<p class="note">${tr('Розничные цены указаны по порядку грядок — ромашки, тюльпаны и лаванда.', 'Retail prices follow the order of the beds — daisies, tulips and lavender.')}</p>`
  )
}
function overview(game: Lake) {
  const goal = game.nextGoal
  return `<div class="level">${stars(game.stars)}<strong>${game.finished ? tr('Причал расцвёл!', 'The pier is in bloom!') : voyageName(game.stars - 1)}</strong></div>
  <div class="numbers"><span>${tr('Букетов', 'Bouquets')}<b>${game.sent}</b></span><span>${tr('Выручка', 'Earnings')}<b>${coin} ${game.earned}</b></span><span>${tr('Цветов', 'Flowers')}<b>${game.delivered}</b></span></div>
  <p>${goal ? tr(`Следующий рейс — ${voyageName(game.stars)}. Награда за открытие — ${coin} ${goal.bonus}.`, `Unlock ${voyageName(game.stars)} next and earn ${coin} ${goal.bonus}.`) : tr('Все маршруты открыты. Букеты можно отправлять и дальше.', 'All routes unlocked. You can keep sending bouquets.')}</p>
  <button class="continue" id="to-map">${tr('Карта лавок', 'Shop map')} →</button>
  ${config.voyages.map((_, i) => `<div class="stop ${game.stars === i + 1 ? 'here' : ''}"><i>${game.stars > i ? icons.star : i + 1}</i><span>${voyageName(i)}<small>${tr(decor[i][0], decor[i][1])}</small></span></div>`).join('')}
  <button class="continue" id="back-home">${tr('Вернуться в лес', 'Back to the forest')}</button>`
}

export function workshop(
  game: Lake,
  shift: Shift,
  refresh: () => void,
  travel: () => void,
  dispatch: (recipe: number) => boolean,
  map: () => void,
) {
  const panel = get('panel'),
    contents = get('contents'),
    toast = get('toast'),
    back = get('dew')
  let page: Page | null = null,
    until = 0,
    signature = '',
    bulk = false,
    ready = false
  function notify(message: string) {
    toast.innerHTML = message
    toast.hidden = false
    until = game.time + 3.4
  }
  function show(next: Page | null) {
    if (next !== 'improve') bulk = false
    page = next
    panel.hidden = !next
    if (next) {
      panel.dataset.page = next
      panel.querySelector('h2')!.textContent = titles[next]()
    }
    contents.scrollTop = 0
    signature = ''
    update()
  }
  function update() {
    if (game.time > until) toast.hidden = true
    const state = [
      game.reserve,
      ...shift.state.tickets.map((t) =>
        [
          t.recipe,
          ...t.packed,
          t.design.charm,
          t.arrangement?.charm,
          readyToGive(t),
          shift.arrived(game, t),
        ].join('/'),
      ),
      ...shift.state.trays.map((t) =>
        [...t.packed, t.arrangement?.paper, t.arrangement?.finish, t.arrangement?.charm, !!t.wrapping].join(
          '/',
        ),
      ),
      game.goal,
      bulk,
      game.coins,
      game.improvements,
      game.sent,
      ...game.stock,
      ...game.keep,
      page,
    ].join()
    if (state === signature || (signature && !panel.hidden && panel.matches(':active'))) return
    signature = state
    const goal = game.nextGoal
    get('rank').innerHTML =
      `<strong>${tr('Озёрный причал', 'Lakeside Pier')}</strong><small>${!goal ? tr('Все рейсы', 'All routes') : game.delivered < goal.flowers ? game.delivered + '/' + goal.flowers + tr(' цветов', ' flowers') : tr('Улучшения ', 'Upgrades ') + game.improvements + '/' + goal.upgrades}</small>`
    back.hidden = false
    back.removeAttribute('aria-pressed')
    back.title = tr('Вернуться в лесную лавку', 'Return to the Forest Shop')
    back.setAttribute('aria-label', back.title)
    back.innerHTML = ship + `<span>${tr('В лес', 'Forest')}</span>`
    const available = game.offers.filter(
      (o) => shift.dispatchTicket(game, o.id) && shift.canDispatch(game, o),
    ).length
    const capable =
      branches.filter((b) => game.coins >= game.upgradeCost(b)).length +
      Number(game.coins >= trayPrice(shift))
    const canBuyGoal = game.goal !== null && game.coins >= quote(game, game.goal).cost
    if (!ready && canBuyGoal && page === null)
      notify(tr('Цель доступна · ', 'Ready to buy · ') + target(game))
    ready = canBuyGoal
    const cart = game.stock.reduce((sum, n) => sum + n, 0)
    get('orders').innerHTML =
      `<i class="icon">${ship}</i><span>${tr('Букеты', 'Bouquets')}<small>${game.reserve !== null && game.offers.find((o) => o.id === game.reserve)?.ready ? tr('Резерв готов', 'Reserve ready') : available ? tr('Готово · ', 'Ready · ') + available : tr('В запасе · ', 'Stored · ') + cart}</small></span>`
    get('orders').classList.toggle('ready', available > 0)
    get('improve').innerHTML =
      `<i class="icon kind-wrap">${bow}</i><span>${titles.improve()}<small>${target(game) || (goal ? tr('Улучшения · ', 'Upgrades · ') + game.improvements + '/' + goal.upgrades : tr('Куплено · ', 'Bought · ') + game.improvements)}</small></span>${capable ? `<b class="badge">${capable}</b>` : ''}`
    get('improve').classList.toggle('ready', game.goal === null ? capable > 0 : canBuyGoal)
    for (const id of Object.keys(titles)) get(id).setAttribute('aria-expanded', String(page === id))
    if (page) {
      const focus = document.activeElement?.id
      const scroll = contents.scrollTop
      contents.innerHTML =
        page === 'orders'
          ? offers(game, shift)
          : page === 'rank'
            ? overview(game)
            : improvements(game, shift, bulk)
      contents.scrollTop = scroll
      if (focus && contents.contains(get(focus))) get(focus).focus({ preventScroll: true })
    }
  }
  for (const key of Object.keys(titles) as Page[]) get(key).onclick = () => show(page === key ? null : key)
  get('close').onclick = () => show(null)
  back.onclick = travel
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
    if (id === 'max' || id === 'one') {
      bulk = id === 'max'
      update()
      return
    }
    if (id.startsWith('pin-')) {
      if (pickTarget(game, id)) refresh()
      return
    }
    if (id === 'back-home') {
      travel()
      return
    }
    if (id === 'to-map') {
      map()
      return
    }
    if (id.startsWith('reserve-')) {
      if (game.selectRecipe(Number(id.slice(8)))) refresh()
      return
    }
    const rank = game.stars
    const goal = game.nextGoal
    if (id.startsWith('send-')) {
      const offer = game.offers.find((o) => o.id === Number(id.slice(5)))
      if (
        get('worktop').hidden ||
        !offer ||
        !shift.state.tickets.some((t) => t.recipe === offer.id) ||
        !shift.canDispatch(game, offer)
      )
        return
      if (!dispatch(offer.id)) return
      notify(tr(`Отправлен букет «${bouquetName(offer.id)}»`, `Sent “${bouquetName(offer.id)}”`))
    } else if (id.startsWith('upgrade-')) {
      const key = id.slice(8) as Branch
      if (!purchaseLevels(game, key, Number(button.dataset.price))) return
      notify(branchNames[key]() + tr(' · уровень ', ' · level ') + game.levels[key])
    } else return
    if (game.stars > rank)
      notify(voyageName(game.stars - 1) + tr(' · премия ', ' · reward ') + coin + goal!.bonus)
    show(game.finished && rank !== game.stars ? 'rank' : null)
    refresh()
  }
  return {
    update,
    notify,
    close: () => show(null),
    watering: () => false,
    use(_i: number) {
      if (!page) return false
      show(null)
      return true
    },
  }
}
