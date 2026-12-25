import { tr } from './i18n'
import type { Profile } from './profile'
import { get } from './ui'
import { forestIcons } from './forest-icons'
import { headerStudy } from './forest-header-study'
import orders from './art/orders.webp?inline'
import trophy from './art/tasks.webp?inline'
import bouquet from './art/bouquet.webp?inline'
import gift from './art/gift.webp?inline'
import tools from './art/upgrades.webp?inline'
import sun from './art/sun.webp?inline'
import './forest-hud.css'

const image = (src: string) => `<img alt="" draggable="false" src="${src}">`

// Same actions as in the garden and the florist book. The shortcuts never
// grant rewards, activate a charge or make a purchase by themselves.
const sides = [
  ['orders', orders, 'orders'],
  ['goals', trophy, 'plan-goals'],
  ['flowers', bouquet, 'home-album'],
  ['rewards', gift, 'home-tasks'],
  ['workshop', tools, 'home-upgrades'],
] as const

export function forestHud(panel: HTMLElement) {
  const wallet = get('wallet')
  wallet.insertAdjacentHTML(
    'beforebegin',
    `<button id="forest-stars" class="forest-resource" aria-haspopup="dialog">${forestIcons.star}<b></b></button>`,
  )
  wallet.insertAdjacentHTML(
    'afterend',
    `<button id="forest-power" class="forest-resource" aria-haspopup="dialog">${image(sun)}<b></b><i aria-hidden="true">+</i></button>`,
  )
  panel.insertAdjacentHTML(
    'beforeend',
    `<div class="forest-sides">
    <button id="forest-profile" aria-controls="panel"><b></b></button>
    ${sides
      .map(
        ([id, src]) => `<button class="forest-action" id="forest-${id}">
      ${image(src)}<span></span><b hidden></b>
    </button>`,
      )
      .join('')}
  </div>`,
  )

  const stars = get('forest-stars')
  const power = get('forest-power')
  const avatar = get('forest-profile')
  const ordersButton = get('forest-orders')
  const rewardsButton = get('forest-rewards')
  // The preview adds the coin flight to the same map layout.
  const study =
    import.meta.env.DEV && new URLSearchParams(location.search).get('header') === 'study'
      ? headerStudy(panel)
      : undefined
  const label = (id: string, value: string) => {
    get('forest-' + id).querySelector('span')!.textContent = value
  }
  const alert = (button: HTMLElement, value: string) => {
    const badge = button.querySelector('b')!
    badge.hidden = !value
    badge.textContent = value
  }

  avatar.onclick = () => get('rank').click()
  stars.onclick = () => get('open-map').click()
  power.onclick = () => get('home-sun').click()
  for (const [id, , target] of sides) {
    const button = get('forest-' + id)
    if (target === 'orders' || target === 'home-upgrades') button.setAttribute('aria-controls', 'panel')
    else button.setAttribute('aria-haspopup', 'dialog')
    button.onclick = () => get(target).click()
  }

  function update(p: Profile, available: number, starTotal: number) {
    const game = p.forest
    const rank = tr('Ранг лесной лавки', 'Forest Shop rank') + ' · ' + game.rank
    avatar.title = rank
    avatar.setAttribute('aria-label', rank)
    avatar.querySelector('b')!.textContent = String(game.rank)
    stars.setAttribute('aria-label', tr('Звёзды на карте', 'Stars on the map') + ' · ' + starTotal)
    stars.querySelector('b')!.textContent = String(starTotal)
    label('orders', tr('Заказы', 'Orders'))
    label('goals', tr('Цели', 'Goals'))
    label('flowers', tr('Альбом', 'Album'))
    label('rewards', available ? tr('Забрать', 'Claim') : tr('Награды', 'Rewards'))
    label('workshop', tr('Улучшения', 'Upgrades'))
    alert(ordersButton, game.order === null && game.availableOrders.length ? '!' : '')
    alert(rewardsButton, available ? String(available) : '')
    study?.(p)
  }

  function sunshine(charges: number, seconds: number) {
    const text = seconds ? seconds + tr('с', 's') : String(charges)
    power.querySelector('b')!.textContent = text
    power.setAttribute('aria-label', tr('Солнце', 'Sunshine') + ' · ' + text)
  }

  return { update, sunshine }
}
