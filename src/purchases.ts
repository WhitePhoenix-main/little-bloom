import { Lake, type Branch } from './lake'
import { balance, type Game } from './sim'
import type { Perk } from './shop'

export type Item = number | Perk | Branch

// Always quote one step. The preparation board and the garden share this purchase.
export function basketOffer(game: Game): { capacity: number; cost: number } | undefined {
  if (!(game instanceof Lake))
    return game.allows('basket' + (game.basketLevel + 1)) ? game.basketUpgrades[game.basketLevel] : undefined
  const capacity = balance.lake.capacity[game.levels.basket + 1]
  if (capacity !== undefined) return { capacity, cost: game.upgradeCost('basket') }
}

export function expandBasket(game: Game, displayedCost: number) {
  const offer = basketOffer(game)
  if (game.paused || !offer || offer.cost !== displayedCost || game.coins < offer.cost) return false
  if (game instanceof Lake) return purchaseLevels(game, 'basket', offer.cost)
  game.coins -= offer.cost
  game.basketLevel++
  return true
}

const isBranch = (key: Item): key is Branch => key === 'basket' || key === 'wrap' || key === 'retail'

// A quote only includes levels that can be paid for up front. Voyage rewards
// remain in the wallet until the next purchase, even if a rank changes mid-batch.
export function quote(game: Game, key: Item, bulk = false) {
  let levels: number[] = []
  let level = 0
  if (game instanceof Lake) {
    if (isBranch(key)) {
      level = game.levels[key]
      levels = balance.lake.costs[key].slice(level)
    }
  } else if (!isBranch(key) && isFinite(game.cost(key))) {
    if (typeof key === 'number') {
      level = game.beds[key].level
      levels = balance.beds[key].costs.slice(level)
      const limit = levels.findIndex((_, j) => !game.allows('bed' + key + '_' + (level + j + 1)))
      if (limit >= 0) levels = levels.slice(0, limit)
    } else levels = [game.cost(key)]
  }
  let cost = levels[0] ?? Infinity,
    count = levels.length ? 1 : 0
  while (bulk && count < levels.length && cost + levels[count] <= game.coins) cost += levels[count++]
  return { count, cost, next: level + count }
}
export function validGoal(game: Game | null, key: unknown, restore = false): key is Item | null {
  if (key === null) return true
  if (
    !game ||
    !(
      (typeof key === 'number' && Number.isInteger(key) && key >= 0 && key < game.beds.length) ||
      key === 'speed' ||
      key === 'hire' ||
      key === 'auto' ||
      key === 'basket' ||
      key === 'retail' ||
      key === 'wrap'
    )
  )
    return false
  if (restore && game.forestPolicy) {
    const policy = game.forestPolicy
    try {
      game.forestPolicy = undefined
      return isFinite(quote(game, key).cost)
    } finally {
      game.forestPolicy = policy
    }
  }
  return isFinite(quote(game, key).cost)
}
export function pin(game: Game, key: Item) {
  if (game.paused || !validGoal(game, key)) return false
  game.goal = game.goal === key ? null : key
  return true
}
export function purchaseLevels(game: Game, key: Item, displayedCost: number) {
  if (game.paused || !Number.isSafeInteger(displayedCost) || displayedCost <= 0 || game.coins < displayedCost)
    return false
  const one = quote(game, key)
  const deal = one.cost === displayedCost ? one : quote(game, key, true)
  // Never silently spend extra when a sale arrives with the pointer down.
  if (deal.cost !== displayedCost) return false
  for (let n = 0; n < deal.count; n++) {
    const bought =
      typeof key === 'number'
        ? game.upgrade(key)
        : isBranch(key)
          ? game instanceof Lake && game.improve(key)
          : game.buy(key)
    if (!bought) throw Error('Invalid purchase quote')
  }
  if (game.goal === key) game.goal = null
  return true
}
