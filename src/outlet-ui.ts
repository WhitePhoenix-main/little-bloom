import type { Outlet } from './campaign'
import { basketButton } from './basket-ui'
import { trayButton, trayPrice } from './tray-upgrade'
import { basketOffer, expandBasket } from './purchases'
import { localName } from './campaign'
import { tr } from './i18n'
import { toolDescription, toolOffer, type ToolAction } from './florist-tools'
import { toolArt } from './tool-art'
import type { Shift } from './shifts'
import { artFor, coin, get, icons } from './ui'
import './outlet.css'

export function benefit(kind: string, value: number) {
  const less = Math.round((1 - value) * 100) + '%'
  switch (kind) {
    case 'auto':
      return tr('Посев сразу после сбора и помощь Буси', 'Instant replanting and Busya’s help')
    case 'grow':
      return tr('Время роста −', 'Grow time −') + less
    case 'wrap':
      return tr('Время упаковки −', 'Wrap time −') + less
    case 'price':
      return tr('За каждый цветок +', 'Per stem +') + value + coin
    case 'yield':
      return tr('Стеблей за сбор +', 'Stems per harvest +') + value
    case 'tip':
      return tr('Быстрая выдача +', 'Fast delivery +') + value + coin
  }
}

export function outletControls(game: Outlet, shift: Shift, refresh: () => void) {
  const { equipment, recipes, flowers, name } = game.spec
  const blooms = artFor(game)
  const panel = get('panel'),
    contents = get('contents'),
    toast = get('toast')
  const book = tr('Рецепты', 'Recipes'),
    tools = tr('Оснащение', 'Equipment')
  type Page = 'orders' | 'improve' | null
  let page: Page = null,
    until = 0,
    signature = ''
  function notify(message: string) {
    toast.innerHTML = message
    toast.hidden = false
    until = game.time + 3
  }
  function show(next: Page) {
    page = next
    panel.hidden = !next
    if (next) {
      panel.dataset.page = next
      panel.querySelector('h2')!.textContent = next === 'orders' ? book : tools
      contents.scrollTop = 0
    }
    signature = ''
    update()
  }
  function gear() {
    return (
      `<p>${localName(name)} · ${tr('Перенесите инструмент с нижней полки на поднос. Покупки остаются в этой лавке.', 'Drag a tool from the lower shelf to a tray. Purchases stay at this shop.')}</p>` +
      trayButton(game, shift) +
      basketButton(game) +
      equipment
        .map(({ name, cost, kind, value, action }, i) => {
          const installed = game.installed[i]
          const badge = toolArt(action as ToolAction)
          return `<button id="equip-${i}" data-gear="${i}" class="row ${installed ? 'done' : ''}" ${installed || cost > game.coins ? 'disabled' : ''}>
          <i class="icon kind-${kind}">${badge}</i><span>${localName(name)}<small class="tool-desc">${toolDescription(action)}</small><small>${benefit(kind, value)}</small></span>
          <b class="buy">${installed ? '✓' : coin + cost}</b></button>`
        })
        .join('')
    )
  }
  function menu() {
    const level = shift.level()!
    return (
      `<div class="seed-book">${flowers
        .map(
          (flower, i) =>
            `<span>${blooms[i]}${localName(flower.name)}<small>${+game.growSeconds(i).toFixed(2)}${tr(' с', 's')} · ${coin}${game.price(i)}</small></span>`,
        )
        .join('')}</div>` +
      recipes
        .map((recipe, id) => {
          const active = level.orders.includes(id)
          const price = recipe.need.reduce((s, n, i) => s + n * game.price(i), 0)
          const stamps = recipe.need.map((n, i) => (n ? `<span>${blooms[i]}${n}</span>` : '')).join('')
          const first = game.spec.levels.findIndex((l) => l.orders.includes(id)) + 1
          return `<div class="row ${active ? 'today' : ''}"><span>${localName(recipe.name)}<small>${active ? tr('Сегодня', 'Today') : tr('С уровня ', 'From level ') + first} · ${coin}${price}</small></span><b class="recipe">${stamps}</b></div>`
        })
        .join('')
    )
  }
  function update() {
    if (game.time > until) toast.hidden = true
    const key = [
      page,
      game.coins,
      game.capacity,
      game.upgrades,
      shift.state.day,
      shift.state.served,
      shift.state.trays.length,
    ].join()
    if (key === signature || (signature && page && panel.matches(':active'))) return
    signature = key
    const costs = equipment.filter((_, i) => !game.installed[i]).map((item) => item.cost)
    const basket = basketOffer(game)
    if (basket) costs.push(basket.cost)
    const tray = trayPrice(shift)
    if (isFinite(tray)) costs.push(tray)
    const affordable = costs.filter((c) => c <= game.coins).length
    get('rank').innerHTML =
      `<strong>${localName(name)}</strong><small>${tr('Уровни', 'Levels')} · ${Math.min(shift.completed, game.spec.levels.length)}/${game.spec.levels.length} · ★ ${shift.state.stars}</small>`
    get('orders').innerHTML =
      `<i class="icon kind-0">${blooms[shift.state.day % blooms.length]}</i><span>${book}<small>${tr('В меню', 'On menu')} · ${new Set(shift.level()!.orders).size}</small></span>`
    get('improve').innerHTML =
      `<i class="icon">${icons.improve}</i><span>${tools}<small>${basket?.cost === 0 ? tr('Корзина в подарок', 'Free basket') : costs.length ? tr('от ', 'from ') + coin + Math.min(...costs) : tr('Всё куплено', 'All bought')}</small></span>${affordable ? `<b class="badge">${affordable}</b>` : ''}`
    get('improve').classList.toggle('ready', affordable > 0)
    for (const id of ['improve', 'orders']) get(id).setAttribute('aria-expanded', String(page === id))
    if (page) {
      const scroll = contents.scrollTop
      contents.innerHTML = page === 'orders' ? menu() : gear()
      contents.scrollTop = scroll
    }
  }
  get('dew').hidden = true
  get('rank').removeAttribute('aria-expanded')
  get('rank').onclick = () => get('shift').click()
  get('orders').classList.remove('ready')
  get('orders').onclick = () => show(page === 'orders' ? null : 'orders')
  get('improve').onclick = () => show(page === 'improve' ? null : 'improve')
  get('close').onclick = () => show(null)
  contents.onclick = (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>(
      '[data-gear], #upgrade-basket, #upgrade-tray',
    )
    if (!button || button.disabled || page !== 'improve') return
    if (button.id === 'upgrade-tray') {
      if (shift.buyTray(game)) {
        show(null)
        refresh()
      }
      return
    }
    if (button.id === 'upgrade-basket') {
      if (expandBasket(game, Number(button.dataset.price))) refresh()
      return
    }
    const i = Number(button.dataset.gear)
    if (!game.equip(i)) return
    show(null)
    notify(toolOffer(game, i))
    refresh()
  }
  return {
    update,
    notify,
    close: () => show(null),
    watering: () => false,
    use(i: number) {
      if (page) {
        show(null)
        return true
      }
      return i < 0
    },
  }
}
