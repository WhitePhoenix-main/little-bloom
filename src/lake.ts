import { balance, Game, type Layout } from './sim'
import type { Perk } from './shop'

export const lakeBalance = balance.lake
export type Branch = keyof typeof lakeBalance.costs
const { costs, voyages, wrap, retail, capacity, demandSeconds, demandMultiplier } = lakeBalance
const emptySales = () => retail.map((row) => row.map(() => 0))
const branches = Object.keys(costs) as Branch[]
const recipes = voyages
  .flatMap((v, stage) => v.recipes.map((r) => ({ ...r, stage })))
  .map((recipe, id) => ({ ...recipe, id }))
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
const value = (id: number, level: number) => Math.round((recipes[id].reward * (100 + wrap[level])) / 100)

function valid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid lake save')
}
function count(n: unknown, limit: number) {
  valid(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= limit)
  return n
}
function list(raw: unknown, length: number): unknown[] {
  valid(Array.isArray(raw) && raw.length === length)
  return [...raw]
}

export class Lake extends Game {
  stock = this.beds.map(() => 0)
  keep = this.beds.map(() => true)
  reserve: number | null = null
  // Keep the promised recipes available through the last handoff even if
  // that shift earns a new route. The next plan uses the new route.
  manifest?: number[]
  levels = { basket: 0, wrap: 0, retail: 0 }
  sent = 0
  delivered = 0
  private tips = 0
  private handPicked = 0
  private discarded = 0

  discard(stems: number) {
    this.discarded += stems
  }

  override get harvestExtra() {
    return this.levels.retail
  }
  gather(i: number, amount?: number) {
    const limit =
      amount !== undefined || this.reserve === null ? this.capacity : recipes[this.reserve].need[i]
    if (
      this.paused ||
      this.beds[i]?.phase !== 'ready' ||
      (amount === undefined && !this.storing(i)) ||
      this.stock[i] >= limit
    )
      return false
    const stems = Math.min(
      amount ?? balance.shifts.stemsAtHarvest + balance.shifts.handCutExtra,
      limit - this.stock[i],
    )
    this.stock[i] += stems
    this.handPicked += stems
    return true
  }

  payTips(amount: number) {
    this.tips += amount
    this.credit(amount)
  }

  // Counts by price tier let us reconcile the wallet on load. The save stays
  // the same size even after the player keeps trading at five stars.
  private bouquets = recipes.map(() => wrap.map(() => 0))
  private singles = emptySales()
  private specials = emptySales()

  constructor(layout: Layout) {
    super(layout)
    this.coins = lakeBalance.bonus
    this.speed = this.hired = this.auto = true
    this.beds.forEach((b, i) => {
      b.level = 1
      this.plant(i)
    })
  }

  // Automatic replanting in Game.pick keeps every bed occupied.
  override cost(_item: number | Perk) {
    return Infinity
  }
  override get availableOrders(): number[] {
    return []
  }
  override get canWater() {
    return false
  }
  // Only game time advances demand, including after a trip or a reload.
  get demand() {
    return Math.floor(this.time / demandSeconds) % this.beds.length
  }
  get demandLeft() {
    return Math.ceil(demandSeconds - (this.time % demandSeconds))
  }
  override price(i: number) {
    const base = retail[this.levels.retail][i] ?? 0
    return i === this.demand ? base * demandMultiplier : base
  }

  get improvements() {
    return sum(Object.values(this.levels))
  }
  // The pier already owns its own basket branch, with voyage rewards.
  override get basketUpgrades() {
    return []
  }
  override get capacity() {
    return capacity[this.levels.basket]
  }
  get stars() {
    const n = this.improvements
    return voyages.filter(({ goal }) => this.delivered >= goal.flowers && n >= goal.upgrades).length
  }
  get finished() {
    return this.stars === voyages.length
  }
  get voyage() {
    return voyages[this.stars - 1].name
  }
  get nextGoal() {
    return voyages[this.stars]?.goal ?? null
  }
  wrappedPrice(id: number, level: number) {
    return value(id, level)
  }
  get offers() {
    const stage = this.manifest ? recipes[this.manifest[0]].stage : this.stars - 1
    return recipes
      .filter((r) => r.stage === stage)
      .map(({ id, name, need }) => ({
        id,
        name,
        need: [...need],
        reward: value(id, this.levels.wrap),
        ready: need.every((n, i) => this.stock[i] >= n),
      }))
  }

  planOrders(goal: number) {
    const offers = this.offers.filter((o) => Math.max(...o.need) <= this.capacity)
    const priority = offers.find((o) => o.id === this.reserve)
    const rest = offers.filter((o) => o !== priority)
    let next = 0
    return Array.from({ length: goal }, (_, i) => {
      if (priority && (!rest.length || i % lakeBalance.priorityEvery === 0)) return priority.id
      return rest[next++ % rest.length].id
    })
  }
  finishOrders() {
    if (this.manifest && recipes[this.manifest[0]].stage !== this.stars - 1) this.reserve = null
    delete this.manifest
  }

  storing(i: number) {
    return this.reserve === null ? this.keep[i] : this.stock[i] < recipes[this.reserve].need[i]
  }
  selectRecipe(id: number) {
    if (
      this.paused ||
      !this.levels.retail ||
      !this.offers.some((o) => o.id === id && Math.max(...o.need) <= this.capacity)
    )
      return false
    this.reserve = this.reserve === id ? null : id
    return true
  }
  toggle(i: number) {
    if (this.paused || !Number.isInteger(i) || !this.beds[i]) return false
    const next = !this.storing(i)
    this.reserve = null
    this.keep[i] = next
    return true
  }
  private credit(amount: number) {
    this.coins += amount
    this.earned += amount
    return amount
  }
  protected override payout(i: number, _enriched: boolean) {
    this.sales++
    const store = this.storing(i)
    if (store && this.stock[i] < this.capacity) {
      this.stock[i]++
      return 0
    }
    const level = this.levels.retail
    this.singles[level][i]++
    // Overflow clears inventory at the base price. The premium is reserved
    // for stems deliberately routed to retail at handoff.
    if (store) return this.credit(retail[level][i])
    if (i === this.demand) this.specials[level][i]++
    return this.credit(this.price(i))
  }

  upgradeCost(branch: Branch) {
    return costs[branch]?.[this.levels[branch]] ?? Infinity
  }
  improve(branch: Branch) {
    const cost = this.upgradeCost(branch)
    if (this.paused || this.coins < cost) return false
    const before = this.stars
    this.coins -= cost
    this.levels[branch]++
    if (before < this.stars) {
      this.reserve = null
      this.credit(voyages[before].goal.bonus)
    }
    return true
  }
  send(id: number) {
    if (this.paused) return 0
    const offer = this.offers.find((o) => o.id === id && o.ready)
    if (!offer) return 0
    offer.need.forEach((n, i) => (this.stock[i] -= n))
    return this.receipt(offer)
  }

  // Free trays already removed their stems at assembly time.
  sendBouquet(id: number) {
    const offer = this.offers.find((o) => o.id === id)
    if (this.paused || !offer) return 0
    return this.receipt(offer)
  }
  private receipt(offer: Lake['offers'][number]) {
    const before = this.stars
    const id = offer.id
    this.bouquets[id][this.levels.wrap]++
    this.sent++
    this.delivered += sum(offer.need)
    if (before < this.stars) this.reserve = null
    return this.credit(offer.reward + (before < this.stars ? voyages[before].goal.bonus : 0))
  }

  extra() {
    return {
      levels: { ...this.levels },
      stock: [...this.stock],
      keep: [...this.keep],
      reserve: this.reserve,
      ...(this.manifest && { manifest: [...this.manifest] }),
      bouquets: this.bouquets.map((row) => [...row]),
      singles: this.singles.map((row) => [...row]),
      specials: this.specials.map((row) => [...row]),
      tips: this.tips,
      handPicked: this.handPicked,
      ...(this.discarded && { discarded: this.discarded }),
    }
  }

  // Called after Game.restore. All counters and rewards are reconstructed from
  // the receipts so restoring a voyage never grants its reward a second time.
  restoreExtra(raw: unknown, trayCost = 0, trayStems = 0) {
    const { bear, helper } = this.snapshot()
    valid(
      this.auto &&
        !this.bouquetStems &&
        this.speed &&
        this.hired &&
        !this.dew &&
        !bear.enriched &&
        !helper.enriched &&
        !this.backlog &&
        this.beds.every((b) => b.level === 1 && b.phase !== 'empty' && !b.dew) &&
        this.order === null &&
        !this.ordersDone.length &&
        this.remaining.every((row, i) => row.every((n, j) => n === balance.orders[i].need[j])),
    )
    valid(
      raw &&
        typeof raw === 'object' &&
        'levels' in raw &&
        'stock' in raw &&
        'keep' in raw &&
        'singles' in raw &&
        'bouquets' in raw,
    )
    const levels = raw.levels
    valid(
      levels && typeof levels === 'object' && 'basket' in levels && 'wrap' in levels && 'retail' in levels,
    )
    const next = {
      basket: count(levels.basket, costs.basket.length),
      wrap: count(levels.wrap, costs.wrap.length),
      retail: count(levels.retail, costs.retail.length),
    }
    const stock = list(raw.stock, this.beds.length).map((n) => count(n, capacity[next.basket]))
    const keep = list(raw.keep, this.beds.length).map((flag) => {
      valid(typeof flag === 'boolean')
      return flag
    })
    let flowers = sum(stock),
      earned = 0,
      sent = 0,
      delivered = 0
    const singles = list(raw.singles, retail.length).map((row, level) =>
      list(row, this.beds.length).map((entry, i) => {
        const n = count(entry, level <= next.retail ? this.sales : 0)
        flowers += n
        earned += n * retail[level][i]
        return n
      }),
    )
    // Older workshop saves only recorded regular retail sales.
    const specials =
      'specials' in raw
        ? list(raw.specials, retail.length).map((row, level) =>
            list(row, this.beds.length).map((entry, i) => {
              const n = count(entry, this.time >= i * demandSeconds ? singles[level][i] : 0)
              earned += n * retail[level][i] * (demandMultiplier - 1)
              return n
            }),
          )
        : emptySales()
    const purchases = sum(Object.values(next))
    const { shifts } = balance
    const maxHarvests = this.crops + 2 + this.beds.filter((b) => b.phase === 'ready').length
    const handPicked =
      'handPicked' in raw
        ? count(raw.handPicked, maxHarvests * (shifts.stemsAtHarvest + shifts.handCutExtra + next.retail))
        : 0
    const bouquets = list(raw.bouquets, recipes.length).map((row, id) => {
      const { need, stage } = recipes[id]
      const goal = voyages[stage].goal
      const unlocked =
        purchases >= goal.upgrades && delivered >= goal.flowers && Math.max(...need) <= capacity[next.basket]
      return list(row, wrap.length).map((entry, level) => {
        const n = count(entry, unlocked && level <= next.wrap ? this.sales + handPicked : 0)
        sent += n
        delivered += n * sum(need)
        earned += n * value(id, level)
        return n
      })
    })
    for (const { goal } of voyages) {
      if (purchases >= goal.upgrades && delivered >= goal.flowers) earned += goal.bonus
    }
    const maxTip = shifts.tip * shifts.maxCombo + shifts.chapterTip * 7 + balance.counter.charmCoins
    const tips =
      'tips' in raw
        ? count(raw.tips, sent * (maxTip + Math.max(...shifts.bonus) + 2 * shifts.extraStarCoins))
        : 0
    earned += tips
    const spent = trayCost + sum(branches.map((k) => sum(costs[k].slice(0, next[k]))))
    const discarded = 'discarded' in raw ? count(raw.discarded, this.sales + handPicked) : 0
    valid(
      flowers + delivered + trayStems + discarded === this.sales + handPicked &&
        earned === this.earned &&
        this.coins === lakeBalance.bonus + earned - spent,
    )
    this.handPicked = handPicked
    this.discarded = discarded
    this.tips = tips
    this.levels = next
    this.stock = stock
    this.keep = keep
    this.singles = singles
    this.specials = specials
    this.bouquets = bouquets
    this.sent = sent
    this.delivered = delivered
    delete this.manifest
    if ('manifest' in raw) {
      const ids = raw.manifest
      valid(Array.isArray(ids) && ids.length > 0 && ids.length <= Math.max(...shifts.sizes))
      const stage = recipes[ids[0]]?.stage
      valid(
        stage < this.stars &&
          ids.every(
            (id) =>
              Number.isInteger(id) &&
              recipes[id]?.stage === stage &&
              Math.max(...recipes[id].need) <= this.capacity,
          ),
      )
      this.manifest = [...ids]
    }
    const reserve = 'reserve' in raw ? raw.reserve : null
    valid(
      reserve === null ||
        (next.retail > 0 &&
          this.offers.some((o) => o.id === reserve && Math.max(...o.need) <= this.capacity)),
    )
    this.reserve = reserve as number | null
  }
}
