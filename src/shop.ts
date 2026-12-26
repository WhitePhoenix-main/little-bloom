import balance from '../BALANCE.json' with { type: 'json' }
import type { Item } from './purchases'

export { balance }
export type Perk = 'speed' | 'hire' | 'auto'
export type Bed = {
  phase: 'empty' | 'growing' | 'ready'
  level: number
  readyAt: number
  remaining: number
  progress: number
  dew: boolean
}
export function empty(level: number): Bed {
  return { phase: 'empty', level, remaining: 0, progress: 0, readyAt: 0, dew: false }
}

// Progress depends on permanent improvements, so spending coins never loses a rank.
// Optional orders can be put on hold. Each sale advances only the chosen order.
export abstract class Shop {
  abstract get time(): number
  // Attached only to the forest. Legacy receipts and other tills keep their original price table.
  forestPolicy?: { allowed: (id: string) => boolean; pins: () => boolean; material: (id: string) => boolean }
  allows(id: string) {
    return this.forestPolicy?.allowed(id) ?? true
  }
  paused = false
  goal: Item | null = null
  coins = 0
  sales = 0
  harvests = 0
  // Storage is local to the till. It does not unlock beds or tools.
  basketLevel = 0
  get basketUpgrades() {
    return balance.shifts.basketUpgrades
  }
  get capacity() {
    return this.basketUpgrades[this.basketLevel - 1]?.capacity ?? balance.shifts.basket
  }
  get basketSpent() {
    return this.basketUpgrades.slice(0, this.basketLevel).reduce((sum, step) => sum + step.cost, 0)
  }
  get crops() {
    return this.sales + this.harvests
  }
  bouquetStems = 0
  earned = 0
  dew = 0
  speed = false
  auto = false
  hired = false
  backlog = false
  readonly beds = balance.beds.map((_, i) => empty(i === 0 ? 1 : 0))
  order: number | null = null
  readonly ordersDone: number[] = []
  readonly remaining = balance.orders.map((o) => [...o.need])

  get upgrades() {
    return (
      this.beds.reduce((sum, b) => sum + b.level, 0) -
      1 +
      Number(this.speed) +
      Number(this.auto) +
      Number(this.hired)
    )
  }
  get rank() {
    const n = this.upgrades
    return balance.rankSteps.filter((step) => n >= step).length
  }
  get complete() {
    return this.rank === balance.rankSteps.length && this.auto
  }
  get gifts() {
    return balance.gifts.filter((g) => this.ordersDone.length >= g.orders).length
  }
  get availableOrders() {
    return balance.orders
      .map((_, i) => i)
      .filter(
        (i) =>
          !this.ordersDone.includes(i) &&
          balance.orders[i].need.every((n, b) => n === 0 || this.beds[b].level > 0),
      )
      .slice(0, balance.orderChoices)
  }
  accept(id: number) {
    if (this.paused || this.order === id || !this.availableOrders.includes(id)) return false
    this.order = id
    return true
  }
  need(i: number) {
    return this.order === null ? 0 : (this.remaining[this.order][i] ?? 0)
  }

  price(i: number) {
    return balance.beds[i]?.prices[this.beds[i].level - 1] ?? 0
  }
  cost(item: number | Perk) {
    if (!this.allows(typeof item === 'number' ? 'bed' + item + '_' + (this.beds[item]?.level + 1) : item))
      return Infinity
    if (typeof item === 'number') {
      const bed = this.beds[item]
      if (!bed || (item > 0 && !this.beds[item - 1].level)) return Infinity
      return balance.beds[item].costs[bed.level] ?? Infinity
    }
    if (item === 'speed' && !this.speed) return balance.speedCost
    if (
      item === 'hire' &&
      !this.hired &&
      this.beds[1].level &&
      (this.backlog || this.crops >= balance.hireAfterSales)
    )
      return balance.hireCost
    if (item === 'auto' && !this.auto && this.hired && this.beds.every((b) => b.level))
      return balance.autoCost
    return Infinity
  }
  upgrade(i: number) {
    const cost = this.cost(i)
    if (this.paused || this.coins < cost) return false
    this.coins -= cost
    const bed = this.beds[i]
    bed.level++
    if (bed.level === 1) this.plant(i)
    return true
  }
  buy(item: Perk) {
    const cost = this.cost(item)
    if (this.paused || this.coins < cost) return false
    this.coins -= cost
    if (item === 'hire') this.hired = true
    else if (item === 'speed') this.speed = true
    else {
      this.auto = true
      this.beds.forEach((_, i) => this.plant(i))
    }
    return true
  }
  growSeconds(i: number) {
    return balance.beds[i].seconds
  }
  get harvestExtra() {
    return 0
  }
  get canWater() {
    return true
  }
  plant(i: number) {
    const bed = this.beds[i]
    if (this.paused || !bed?.level || bed.phase !== 'empty') return false
    bed.phase = 'growing'
    bed.remaining = this.growSeconds(i)
    bed.readyAt = this.time + bed.remaining
    return true
  }
  water(i: number) {
    const bed = this.beds[i]
    if (!this.canWater || this.paused || this.dew < 1 || !bed?.level || bed.dew || bed.phase === 'empty')
      return false
    this.dew--
    bed.dew = true
    return true
  }
  private supply(i: number, units: number) {
    const id = this.order
    if (id !== null) {
      const rest = this.remaining[id]
      rest[i] = Math.max(0, rest[i] - units)
      if (!rest.some(Boolean)) {
        this.ordersDone.push(id)
        this.order = null
        return balance.orders[id].reward
      }
    }
    return 0
  }
  // One crop supplies the counter and the florist. Only a counter handoff moves the queue.
  sellBouquet(need: number[]) {
    let amount = 0
    for (const [i, n] of need.entries()) {
      this.bouquetStems += n
      amount += this.price(i) * n + this.supply(i, n)
    }
    this.coins += amount
    this.earned += amount
    return amount
  }
  protected payout(i: number, enriched: boolean) {
    const units = enriched ? balance.dew.multiplier : 1
    const amount = this.price(i) * units + this.supply(i, units)
    this.coins += amount
    this.earned += amount
    this.sales++
    if (this.sales % balance.dew.every === 0) this.dew = Math.min(balance.dew.capacity, this.dew + 1)
    return amount
  }
}
