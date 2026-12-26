import { balance, Game, type Layout, type GameState } from './sim'
import { shops, type ShopSpec } from './catalogue'
import { tr } from './i18n'
import type { Perk } from './shop'

export const shopCount = shops.length + 2
export const localName = (name: string[]) => tr(name[0], name[1])
export function shopName(i: number) {
  if (!i) return tr('Лесная лавка', 'Forest Shop')
  if (i === 1) return tr('Озёрный причал', 'Lakeside Pier')
  return localName(shops[i - 2].name)
}
export function levelCount(i: number) {
  if (i === 0) return balance.campaign.forest.levels.length
  return i === 1 ? balance.campaign.introLevels : shops[i - 2].levels.length
}
export function dayText(n: number, count: number) {
  return n <= count ? tr('Уровень ', 'Level ') + n : tr('Смена ', 'Shift ') + (n - count)
}

// An independent till, three local crops and the same harvesting/checkout simulation.
export class Outlet extends Game {
  readonly installed: boolean[]
  constructor(
    layout: Layout,
    readonly spec: ShopSpec,
  ) {
    super(layout)
    this.installed = spec.equipment.map(() => false)
    for (const bed of this.beds) bed.level = 1
  }
  override get canWater() {
    return false
  }
  override cost(_item: number | Perk) {
    return Infinity
  }
  override get availableOrders(): number[] {
    return []
  }
  override get upgrades() {
    return this.installed.filter(Boolean).length
  }
  override get basketUpgrades() {
    return this.spec.basketUpgrades
  }
  effect(kind: string, fallback = 0) {
    return this.spec.equipment.find((item, i) => item.kind === kind && this.installed[i])?.value ?? fallback
  }
  override get harvestExtra() {
    return this.effect('yield')
  }
  override growSeconds(i: number) {
    return this.spec.flowers[i].seconds * this.effect('grow', 1)
  }
  override price(i: number) {
    return this.spec.flowers[i].price + this.effect('price')
  }
  equip(i: number) {
    const item = this.spec.equipment[i]
    if (this.paused || !Number.isInteger(i) || !item || this.installed[i] || this.coins < item.cost)
      return false
    this.installed[i] = true
    this.coins -= item.cost
    if (item.kind === 'grow') {
      // Apply the upgrade to the unelapsed fraction of the current crop, too.
      for (const bed of this.beds)
        if (bed.phase === 'growing') {
          bed.remaining *= item.value
          bed.readyAt = this.time + bed.remaining
        }
    }
    if (item.kind === 'auto') {
      this.auto = this.hired = true
      this.beds.forEach((_, j) => this.plant(j))
    }
    return true
  }
  load(game: GameState, gear: boolean[], trayCost = 0) {
    if (
      !Array.isArray(gear) ||
      gear.length !== this.installed.length ||
      gear.some((v) => typeof v !== 'boolean')
    )
      throw Error('Invalid equipment')
    this.installed.splice(0, gear.length, ...gear)
    this.restore(game)
    const spent = this.spec.equipment.reduce((sum, item, i) => sum + (gear[i] ? item.cost : 0), 0)
    if (
      this.coins + spent + this.basketSpent + trayCost !== this.earned ||
      this.speed ||
      this.hired !== !!this.effect('auto') ||
      this.auto !== this.hired ||
      this.beds.some((b) => b.level !== 1 || b.dew) ||
      this.order !== null ||
      this.ordersDone.length ||
      this.remaining.some((row, j) => row.some((n, k) => n !== balance.orders[j].need[k]))
    )
      throw Error('Invalid outlet ledger')
  }
}
