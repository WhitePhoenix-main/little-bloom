import { bouquetName, flowerName, tr, voyageName } from './i18n'
import { lakeBalance as config, type Branch, type Lake } from './lake'
import { get, svg, blooms, coin, stars, icons } from './ui'
import './workshop.css'
import { quote, purchaseLevels } from './purchases'
import { plan, line, target, pickTarget } from './buy-ui'
import { rules } from './trails'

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
  retail: () => tr('Розница', 'Retail'),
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

export function lakeLabel(game: Lake, i: number, button: HTMLButtonElement) {
  const keep = game.storing(i)
  button.className = 'tag cargo ' + (keep ? 'stock' : 'cash')
  button.title =
    flowerName(i) +
    (keep
      ? tr(' · в запас. Нажмите для продажи', ' · storing. Tap to sell')
      : tr(' · в продажу. Нажмите для сбора', ' · selling. Tap to store'))
  button.setAttribute('aria-label', button.title)
  button.setAttribute('aria-pressed', String(keep))
  button.innerHTML =
    (keep ? basket : coin) + `<span>${keep ? game.stock[i] + '/' + game.capacity : game.price(i)}</span>`
  if (i === game.demand) {
    button.classList.add('wanted')
    button.innerHTML += `<small>×${config.demandMultiplier} · ${game.demandLeft} ${tr('с', 's')}</small>`
  }
}
function progress(game: Lake) {
  const goal = game.nextGoal
  return goal
    ? `<div class="journey"><strong>${voyageName(game.stars - 1)}</strong><span>${tr('Премия', 'Reward')} +${goal.bonus} ${coin}</span>
    <div>${tr('Цветы в букетах', 'Flowers sent')} · ${game.delivered}/${goal.flowers}</div>
    <div>${tr('Улучшения', 'Upgrades')} · ${game.improvements}/${goal.upgrades}</div>
    <span class="meter"><i style="width:${100 * Math.min(1, game.delivered / goal.flowers, game.improvements / goal.upgrades)}%"></i></span></div>`
    : `<div class="journey"><strong>${tr('Все пять рейсов открыты!', 'All five routes unlocked!')}</strong></div>`
}
function modes(game: Lake) {
  return `<div class="bins">${game.stock
    .map(
      (
        n,
        i,
      ) => `<button class="bin ${game.storing(i) ? '' : 'selling'} ${game.demand === i ? 'hot' : ''}" id="bin-${i}" aria-pressed="${game.storing(i)}" title="${tr('Сменить режим', 'Switch mode')} · ${flowerName(i)}">
    <strong>${blooms[i]}${n}/${game.capacity}</strong><small>${game.storing(i) ? tr('В запас', 'Store') : coin + ' ' + game.price(i) + tr(' · шт.', ' each')}</small></button>`,
    )
    .join('')}</div>`
}
function offers(game: Lake) {
  const cards = game.offers
    .map((o) => {
      const limit = Math.max(...o.need)
      const hint =
        limit > game.capacity
          ? tr('Нужна корзина на ', 'Basket size ') + limit
          : o.ready
            ? tr('Отправить', 'Send')
            : o.need.some((n, i) => n > game.stock[i] && !game.storing(i))
              ? tr('Включите сбор', 'Start storing')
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
      return `<div class="dispatch"><button id="send-${o.id}" class="shipment" ${o.ready ? '' : 'disabled'}>
      <strong>${bouquetName(o.id)}</strong><span class="recipe">${recipe}</span>
      <b class="buy"><span>+${o.reward} ${coin}</span><small>${hint}</small></b></button>${control}</div>`
    })
    .join('')
  const i = game.demand
  return (
    progress(game) +
    modes(game) +
    `<p class="market"><b>${flowerName(i)} ×${config.demandMultiplier} · ${coin} ${game.price(i)} · <span id="seconds">${game.demandLeft}</span> ${tr('с.', 's')}</b> ${tr('Нажмите на сорт для продажи вместо сбора. Излишки идут по обычной цене.', 'Tap a flower to sell it instead of storing it. Overflow sells at the regular price.')}</p>` +
    (game.levels.retail
      ? `<p class="routing">${
          game.reserve === null
            ? tr(
                'Резерв соберёт один букет, остальные цветы пойдут в продажу по спросу.',
                'Reserve keeps one bouquet in stock and sells the rest at market prices.',
              )
            : bouquetName(game.reserve) +
              tr(
                ' · резерв до смены рейса. Касание сорта вернёт ручной режим.',
                ' · reserved until the next route. Tap a flower for manual mode.',
              )
        }</p>`
      : '') +
    cards
  )
}
function improvements(game: Lake, bulk: boolean) {
  return (
    progress(game) +
    `<p>${tr('Каждому сорту отведено своё место в корзине. Цены действуют только на причале.', 'Each flower has its own space in the basket. These prices apply only at the pier.')}</p>` +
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
              : `${done ? tr('Цена', 'Price') : tr('Новые цены', 'New prices')} · ${config.retail[next].join(' / ')}`
        const benefit = done
          ? ''
          : branch === 'basket' && unlocked.length
            ? ' · +' + bouquetName(unlocked[0].id)
            : branch === 'wrap'
              ? ' · ' + bouquetName(sample.id) + ' +' + gain
              : branch === 'retail'
                ? ' · ' +
                  flowerName(game.demand) +
                  ' ×' +
                  config.demandMultiplier +
                  ' → ' +
                  config.retail[next][game.demand] * config.demandMultiplier
                : ''
        return line(
          game,
          branch,
          `<button data-price="${cost}" class="row ${done ? 'done' : ''}" id="upgrade-${branch}" ${game.coins < cost ? 'disabled' : ''}>
      <i class="icon kind-${branch}">${signs[branch]}</i><span>${branchNames[branch]()} <em>· ${level}/${config.costs[branch].length}</em>
      ${count > 1 ? ` <em class="multi">+${count} ${tr('ур.', 'Lv.')}</em>` : ''}<small>${text}${benefit}${branch === 'retail' && !level ? tr(' · резерв букета', ' · bouquet reserve') : ''}</small></span><b class="buy">${done ? '✓' : coin + cost}</b></button>`,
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
  <button class="continue" id="to-garden" ${game.stars < rules.pierStars ? 'disabled' : ''}>${tr('Сад опыления', 'Pollination Garden')} · ${game.stars < rules.pierStars ? '★ ' + rules.pierStars : tr('Лететь', 'Fly')}</button>
  ${config.voyages.map((_, i) => `<div class="stop ${game.stars === i + 1 ? 'here' : ''}"><i>${game.stars > i ? icons.star : i + 1}</i><span>${voyageName(i)}<small>${tr(decor[i][0], decor[i][1])}</small></span></div>`).join('')}
  <button class="continue" id="back-home">${tr('Вернуться в лес', 'Back to the forest')}</button>`
}

export function workshop(
  game: Lake,
  refresh: () => void,
  travel: () => void,
  dispatch: (need: number[], amount: number) => void,
  garden: () => void,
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
    get('garden-link').hidden = game.stars < rules.pierStars
    if (game.time > until) toast.hidden = true
    const timer = get('seconds')
    if (timer && timer.textContent !== String(game.demandLeft)) timer.textContent = String(game.demandLeft)
    const state = [
      game.reserve,
      game.goal,
      bulk,
      game.sales,
      game.demand,
      game.improvements,
      game.sent,
      ...game.keep,
      page,
    ].join()
    if (state === signature || (signature && !panel.hidden && panel.matches(':active'))) return
    signature = state
    const goal = game.nextGoal
    get('rank').innerHTML =
      stars(game.stars) +
      `<small>${goal ? game.delivered + '/' + goal.flowers + tr(' цветов', ' flowers') : tr('Все рейсы', 'All routes')}</small>`
    back.hidden = false
    back.removeAttribute('aria-pressed')
    back.title = tr('Вернуться в лесную лавку', 'Return to the Forest Shop')
    back.innerHTML = ship + `<span>${tr('В лес', 'Forest')}</span>`
    const available = game.offers.filter((o) => o.ready).length
    const capable = branches.filter((b) => game.coins >= game.upgradeCost(b)).length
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
        page === 'orders' ? offers(game) : page === 'rank' ? overview(game) : improvements(game, bulk)
      contents.scrollTop = scroll
      if (focus && contents.contains(get(focus))) get(focus).focus({ preventScroll: true })
    }
  }
  function toggle(i: number) {
    if (game.toggle(i)) {
      notify(
        flowerName(i) +
          (game.storing(i)
            ? tr(' · в запас', ' · storing')
            : tr(' · в продажу за ', ' · selling for ') + coin + game.price(i)),
      )
      refresh()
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
    if (id === 'to-garden') {
      garden()
      return
    }
    if (id.startsWith('reserve-')) {
      if (game.selectRecipe(Number(id.slice(8)))) refresh()
      return
    }
    if (id.startsWith('bin-')) {
      toggle(Number(id.slice(4)))
      return
    }
    const rank = game.stars
    const goal = game.nextGoal
    if (id.startsWith('send-')) {
      const offer = game.offers.find((o) => o.id === Number(id.slice(5)))
      if (!offer) return
      const amount = game.send(offer.id)
      if (!amount) return
      dispatch(offer.need, amount)
      notify(tr(`Отправлен букет «${bouquetName(offer.id)}»`, `Sent “${bouquetName(offer.id)}”`))
    } else if (id.startsWith('upgrade-')) {
      const key = id.slice(8) as Branch
      if (!purchaseLevels(game, key, Number(button.dataset.price))) return
      notify(branchNames[key]() + tr(' · уровень ', ' · level ') + game.levels[key])
    } else return
    if (game.stars > rank)
      notify(voyageName(game.stars - 1) + tr(' · премия ', ' · reward ') + coin + goal!.bonus)
    if (rank !== game.stars && game.stars === rules.pierStars)
      notify(tr('Открыт Сад опыления · летим с Бусей!', 'Pollination Garden unlocked · fly with Busya!'))
    show(game.finished && rank !== game.stars ? 'rank' : null)
    refresh()
  }
  return {
    update,
    notify,
    close: () => show(null),
    watering: () => false,
    use(i: number) {
      if (page) show(null)
      else if (i >= 0) toggle(i)
      return true
    },
  }
}
