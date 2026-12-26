import { tr } from './i18n'
import { basketOffer } from './purchases'
import type { Game } from './sim'
import { coin } from './buy-ui'

const basket = `<svg viewBox="0 0 64 60" aria-hidden="true">
  <ellipse cx="32" cy="54" rx="22" ry="4" fill="#af6027" opacity=".19"/>
  <g stroke-linecap="round" fill="none">
    <path d="M13 30C15 -2 48 -2 51 30" stroke="#984c23" stroke-width="8"/>
    <path d="M13 29C15 -3 48 -3 51 29" stroke="#ffbf5b" stroke-width="5"/>
    <path d="M16 17Q21 6 32 6" stroke="#ffe494" stroke-width="2"/>
  </g>
  <path d="M30 33Q4 32 2 13Q23 10 30 33M30 33Q35 13 61 11Q57 33 30 33" fill="#65aa3a"/>
  <path d="M28 34Q8 30 2 13M34 33Q56 28 61 11" fill="#b9e554"/>
  <g fill="#fffdf3" stroke="#f9b561" stroke-width="1">${Array.from(
    { length: 6 },
    (_, i) => `<ellipse cx="31" cy="16" rx="5.1" ry="7.5" transform="rotate(${i * 60} 31 23)"/>`,
  ).join('')}</g>
  <circle cx="31" cy="23" r="6.4" fill="#f3a322"/><circle cx="30" cy="21" r="4.5" fill="#ffdd4e"/>
  <path d="M7 30Q12 54 18 54Q31 58 47 54Q53 54 57 30" fill="#e98a36" stroke="#984821" stroke-width="2.6"/>
  <path d="M16 33L21 52M26 34L28 53M38 34L36 53M48 33L43 52" stroke="#ffca64" stroke-width="5"/>
  <path d="M10 38Q32 43 54 38M13 46Q32 51 51 46" fill="none" stroke="#b65c24" stroke-width="3"/>
  <rect x="4" y="26" width="56" height="9" rx="4.5" fill="#fba746" stroke="#9e4b21" stroke-width="2.4"/>
  <path d="M9 29H52" stroke="#ffdf87" stroke-width="3" stroke-linecap="round"/>
</svg>`

export function basketButton(game: Game, plan?: { need: number; ready: boolean }) {
  const offer = basketOffer(game)
  const locked = game.forestPolicy && !offer && game.basketLevel < game.basketUpgrades.length
  const price = locked
    ? tr('Позже', 'Later')
    : !offer
      ? tr('Макс.', 'Max')
      : offer.cost
        ? coin + offer.cost
        : tr('Бесплатно', 'Free')
  const label = tr('Корзина', 'Basket') + ' · ' + game.capacity + (offer ? ' → ' + offer.capacity : '')
  const details = plan?.ready
    ? tr('Все цветы собраны!', 'All flowers ready!')
    : plan && plan.need > game.capacity
      ? tr(`На смену нужно ${plan.need} на сорт`, `Need ${plan.need} per variety`)
      : tr('Стеблей каждого сорта', 'Stems per variety')
  const action = locked
    ? tr('Откроется позже', 'Opens later')
    : !offer
      ? tr('Максимум', 'Maximum')
      : offer.cost > game.coins
        ? tr(`Не хватает монет · ${offer.cost - game.coins}`, `Coins needed · ${offer.cost - game.coins}`)
        : tr('Увеличить корзину', 'Expand basket')
  const cost = offer?.cost ? tr(`Монеты · ${offer.cost}`, `${offer.cost} coins`) : price
  return `<button id="${plan ? 'plan' : 'upgrade'}-basket" class="${plan ? 'plan-basket' : 'row basket-row'}${!offer ? ' done' : ''}${plan?.ready ? ' stocked' : ''}"
    title="${action}" aria-label="${label} · ${details} · ${action} · ${cost}"
    data-price="${offer?.cost ?? ''}" ${!offer || offer.cost > game.coins ? 'disabled' : ''}>
    <i class="icon">${basket}</i><span>${label}<small>${details}</small></span>
    <b class="buy">${offer ? '<svg class="basket-up" aria-hidden="true" viewBox="0 0 16 18"><path fill="currentColor" d="M7 1Q8 0 9 1L16 9H11V17H5V9H0Z"/></svg>' : ''}${price}</b>
  </button>`
}
