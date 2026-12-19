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
  paused = false
  goal: Item | null = null
  coins = 0
  sales = 0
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
      (this.backlog || this.sales >= balance.hireAfterSales)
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
  plant(i: number) {
    const bed = this.beds[i]
    if (this.paused || !bed?.level || bed.phase !== 'empty') return false
    bed.phase = 'growing'
    bed.remaining = balance.beds[i].seconds
    bed.readyAt = this.time + bed.remaining
    return true
  }
  water(i: number) {
    const bed = this.beds[i]
    if (this.paused || this.dew < 1 || !bed?.level || bed.dew || bed.phase === 'empty') return false
    this.dew--
    bed.dew = true
    return true
  }
  protected payout(i: number, enriched: boolean) {
    const units = enriched ? balance.dew.multiplier : 1
    let amount = this.price(i) * units
    const id = this.order
    if (id !== null) {
      const rest = this.remaining[id]
      rest[i] = Math.max(0, rest[i] - units)
      if (!rest.some(Boolean)) {
        amount += balance.orders[id].reward
        this.ordersDone.push(id)
        this.order = null
      }
    }
    this.coins += amount
    this.earned += amount
    this.sales++
    if (this.sales % balance.dew.every === 0) this.dew = Math.min(balance.dew.capacity, this.dew + 1)
    return amount
  }
}
