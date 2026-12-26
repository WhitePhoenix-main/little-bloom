import { coin } from './buy-ui'
import { tr } from './i18n'
import type { Shift } from './shifts'
import { balance } from './shop'
import type { Game } from './sim'

const tray = `<svg viewBox="0 0 56 48" aria-hidden="true">
  <path d="M8 16H48L54 33Q55 40 49 40H7Q1 40 2 33Z" fill="#b76333"/>
  <path d="M14 8H42Q47 8 48 13L54 29Q56 36 48 36H8Q0 36 2 29L8 13Q9 8 14 8Z" fill="#fffdf3" stroke="#f6b152" stroke-width="2.5"/>
  <path d="M15 14H41Q43 14 44 17L47 27Q48 30 44 30H12Q8 30 9 27L12 17Q13 14 15 14Z" fill="#fee7b5" stroke="#eda454" stroke-width="2"/>
  <circle cx="42" cy="33" r="13" fill="#6aca51" stroke="#fffde1" stroke-width="2.5"/>
  <path d="M36 33H48M42 27V39" stroke="white" stroke-width="4" stroke-linecap="round"/>
</svg>`

export function trayPrice(shift: Shift) {
  return shift.state.trays.length === 1 ? balance.counter.secondTrayPrice : Infinity
}

export function trayButton(game: Game, shift: Shift) {
  const cost = trayPrice(shift)
  const owned = !isFinite(cost)
  const title = tr('Второй поднос', 'Second tray')
  const detail =
    !owned && !game.allows('tray2')
      ? tr('После первой победы', 'After the first win')
      : tr('Собирайте два букета одновременно', 'Work on two bouquets at once')
  const action = owned
    ? tr('Куплено', 'Purchased')
    : game.coins < cost
      ? tr(`Не хватает монет · ${cost - game.coins}`, `Coins needed · ${cost - game.coins}`)
      : tr(`Купить за ${cost} монет`, `Buy for ${cost} coins`)
  return `<button id="upgrade-tray" class="row${owned ? ' done' : ''}" ${game.coins < cost || !game.allows('tray2') ? 'disabled' : ''}
    title="${action}" aria-label="${title} · ${detail} · ${action}">
    <i class="icon">${tray}</i><span>${title}<small class="tool-desc">${detail}</small></span>
    <b class="buy">${owned ? '✓' : coin + cost}</b>
  </button>`
}
