import { flowerName, tr } from './i18n'
import { pin, quote, type Item } from './purchases'
import type { Game } from './sim'
import './buy.css'

export const coin = '<i class="coin"></i>'

const mark =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4Q5 2 7 2H17Q19 2 19 4V21L12 16L5 21Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'

function name(key: Item) {
  return typeof key === 'number'
    ? flowerName(key)
    : {
        speed: tr('Лапки', 'Paws'),
        hire: tr('Буся', 'Busya'),
        auto: tr('Автопосев', 'Auto-Plant'),
        basket: tr('Корзина', 'Basket'),
        wrap: tr('Упаковка', 'Wrapping'),
        retail: tr('Урожай', 'Harvest'),
      }[key]
}
export function line(game: Game, key: Item, row: string) {
  const active = game.goal === key
  const label =
    tr(active ? 'Убрать цель' : 'Копить на покупку', active ? 'Unpin' : 'Save up for') + ' · ' + name(key)
  const pin = isFinite(quote(game, key).cost)
    ? `<button class="pin" id="pin-${key}" title="${label}" aria-label="${label}" aria-pressed="${active}">${mark}</button>`
    : ''
  return `<div class="deal${active ? ' goal' : ''}">${row}${pin}</div>`
}
export function plan(game: Game, keys: Item[], bulk: boolean) {
  const multiple = keys.some((k) => quote(game, k, true).count > 1)
  if (keys.every((k) => !isFinite(quote(game, k).cost))) return ''
  const control =
    multiple || bulk
      ? `<div class="batch"><button id="one" aria-pressed="${!bulk}">${tr('По одному', 'One level')}</button><button id="max" aria-pressed="${bulk}">${tr('Максимум', 'Max levels')}</button></div>`
      : ''
  const key = game.goal
  if (key === null)
    return (
      control +
      `<p class="target">${mark}${tr('Выберите закладку, чтобы копить на цель', 'Tap a bookmark to set a savings goal')}</p>`
    )
  const cost = quote(game, key).cost
  const text =
    cost > game.coins ? tr('Осталось ', 'To go · ') + (cost - game.coins) : tr('Можно купить', 'Ready to buy')
  return (
    control +
    `<p class="target pinned">${mark}${name(key)} · ${text}<i style="width:${Math.min(100, (game.coins * 100) / cost)}%"></i></p>`
  )
}

export function target(game: Game) {
  if (game.goal === null) return ''
  const left = quote(game, game.goal).cost - game.coins
  return name(game.goal) + ' · ' + (left <= 0 ? '✓' : tr('ещё ', '−') + left)
}
export function pickTarget(game: Game, id: string) {
  const k = id.slice(4)
  return pin(game, (/^\d+$/.test(k) ? Number(k) : k) as Item)
}
