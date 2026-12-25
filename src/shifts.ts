import { balance, type Game, type GameEvent } from './sim'
import { Lake } from './lake'
import type { Outlet } from './campaign'
import { shops } from './catalogue'
import {
  charmStation,
  selectedTool,
  ownedTool,
  toolList,
  type ToolPick,
  type BouquetTrim,
  type ToolAction,
} from './florist-tools'
import { isDesign, isRibbon, orderDesign, type Design, type Paper, type Ribbon } from './packaging'

const rules = balance.shifts
const zeros = () => balance.beds.map(() => 0)
const total = (a: number[]) => a.reduce((sum, n) => sum + n, 0)
const at = (table: number[], day: number) => table[Math.min(day, table.length - 1)]
const count = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max
const timer = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max
const valid = (ok: boolean) => {
  if (!ok) throw Error('Invalid florist shift')
}

type Arrangement = BouquetTrim & {
  order: number[]
  prior?: number
  paper?: Paper
  finish: 'loose' | 'paper' | Ribbon
}

export type Ticket = {
  design: Design & Pick<BouquetTrim, 'charm'>
  arrangement?: Arrangement
  need: number[]
  packed: number[]
  recipe: number | null
  patience: number | null
  wrapping: number
  guest: number
}
export type Delivery = {
  design?: Design & BouquetTrim
  need: number[]
  amount: number
  tip: number
  bonus: number
}
const fresh = () => ({
  day: 0,
  served: 0,
  fast: 0,
  streak: 0,
  best: 0,
  comboLeft: 0,
  revenue: 0,
  stars: 0,
  stock: zeros(),
  cut: balance.beds.map(() => false),
  tickets: [] as Ticket[],
})
type State = ReturnType<typeof fresh> & {
  untilCharm?: number
  nextCharm?: number
  preparing?: true
  forestTier?: number
  forestStars?: (number | null)[]
}

function forestRecipe(day: number, tier: number, guest: number) {
  const book = rules.recipes[tier]
  return book[(Math.max(0, day - tier) + guest) % book.length]
}

export function packed(ticket: Ticket) {
  return ticket.need.every((n, i) => ticket.packed[i] === n)
}

// Quote a requested decoration up front. It is only paid once, on handoff.
export const charmValue = (t: Ticket) =>
  t.design.charm || t.arrangement?.charm ? balance.counter.charmCoins : 0

export function bowTied(t: Ticket) {
  if (!packed(t) || t.wrapping) return false
  const a = t.arrangement
  // Bulk orders from earlier saves already include the requested wrapping.
  return !a || (a.paper === t.design.paper && a.finish === t.design.ribbon)
}

export function readyToGive(t: Ticket) {
  return bowTied(t) && (!t.design.charm || t.arrangement?.charm === t.design.charm)
}

function looseOrder(t: Ticket) {
  return t.arrangement?.order ?? t.packed.flatMap((n, i) => Array<number>(n).fill(i))
}

// The shops keep their work in progress when the player travels.
// A pier ticket earmarks stems in the existing basket until Lake.send writes the receipt.
export class Shift {
  constructor(readonly outlet?: Outlet) {}

  // Travel is a presentation delay. A restored order is already at the counter.
  private arrivals = new WeakMap<Ticket, number>()
  // A new voyage can replace both tickets after just one payment.
  private receipts = new WeakSet<Ticket>()
  wasServed(ticket: Ticket) {
    return this.receipts.has(ticket)
  }
  approach(ticket: Ticket, until: number) {
    this.arrivals.set(ticket, until)
  }
  arrived(game: Game, ticket: Ticket) {
    return (this.arrivals.get(ticket) ?? 0) <= game.time
  }
  state: State = fresh()
  level(day = this.state.day) {
    const levels = this.outlet?.spec.levels
    // Additional shifts cycle through the local menu after the route is clear.
    return levels?.[day % levels.length]
  }
  wrapTime(game: Game) {
    return this.outlet
      ? rules.wrapSeconds * this.outlet.effect('wrap', 1)
      : game.hired
        ? rules.fastWrapSeconds
        : rules.wrapSeconds
  }
  get baseBonus() {
    return this.bonusFor(this.state.day)
  }
  bonusFor(day: number) {
    return this.level(day)?.bonus ?? at(rules.bonus, day)
  }
  get goal() {
    return this.goalFor(this.state.day)
  }
  goalFor(day: number) {
    return this.level(day)?.orders.length ?? at(rules.sizes, day)
  }
  private priorGuests(day: number) {
    const lengths = this.outlet?.spec.levels.map((l) => l.orders.length)
    return lengths
      ? Math.floor(day / lengths.length) * total(lengths) + total(lengths.slice(0, day % lengths.length))
      : total(rules.sizes.slice(0, day)) + Math.max(0, day - rules.sizes.length) * rules.sizes.at(-1)!
  }
  get servedTotal() {
    return this.priorGuests(this.state.day) + this.state.served
  }
  get patience() {
    return this.level()?.tipSeconds ?? at(rules.tipSeconds, this.state.day)
  }
  get done() {
    return this.state.served === this.goal
  }
  get completed() {
    return this.state.day + Number(this.done)
  }
  get preparing() {
    return this.state.preparing === true
  }
  prepare() {
    if (this.state.served || this.state.tickets.length || this.state.forestTier !== undefined) return false
    this.state.preparing = true
    return true
  }
  private tier(game: Game) {
    return this.state.forestTier ?? game.beds.filter((bed) => bed.level).length - 1
  }
  private recipeFor(game: Game, guest: number) {
    if (this.outlet) {
      const recipe = this.level()!.orders[guest]
      return { recipe, need: this.outlet.spec.recipes[recipe].need }
    }
    return { recipe: null, need: forestRecipe(this.state.day, this.tier(game), guest) }
  }
  // Preview every guest without seating anyone or advancing the charm rotation.
  preparation(game: Game) {
    const cap = game.capacity
    const needs = zeros()
    const orders = game instanceof Lake ? game.planOrders(this.goal) : undefined
    const offers = game instanceof Lake ? game.offers : []
    for (let guest = 0; guest < this.goal; guest++) {
      const { need } = orders
        ? offers.find((offer) => offer.id === orders[guest])!
        : this.recipeFor(game, guest)
      need.forEach((n, i) => (needs[i] += n))
    }
    return needs
      .map((need, i) => {
        const have = this.available(game, i)
        const target = Math.min(need, cap)
        return { i, need, have, target, missing: Math.max(0, target - have), later: need - target }
      })
      .filter((row) => row.need)
  }
  start(game: Game) {
    if (game.paused || !this.preparing) return false
    if (game instanceof Lake) game.manifest = game.planOrders(this.goal)
    else if (!this.outlet) this.state.forestTier = this.tier(game)
    delete this.state.preparing
    this.refill(game)
    return true
  }
  get rating() {
    const s = this.state
    return 1 + Number(s.fast >= this.goal * rules.starTippedRatio) + Number(s.best >= rules.starCombo)
  }
  levelStars(index: number): number | undefined {
    return this.state.forestStars?.[index] ?? undefined
  }
  get bonus() {
    return this.baseBonus + (this.rating - 1) * rules.extraStarCoins
  }
  get combo() {
    return this.state.comboLeft > 0 ? this.state.streak : 0
  }
  tip(support: number) {
    return rules.tip * Math.min(this.combo + 1, rules.maxCombo) + support + (this.outlet?.effect('tip') ?? 0)
  }

  // Keep the space needed for undo until the player folds the paper.
  private basketLimit(game: Game, i: number) {
    let limit = game.capacity
    for (const t of this.state.tickets) {
      const a = t.arrangement
      if (a?.finish !== 'loose') continue
      limit -= t.packed[i]
      // Stems from an older partial order have already left the basket.
      if (a.prior) limit += a.order.slice(0, a.prior).filter((k) => k === i).length
    }
    return limit
  }
  hasRoom(game: Game, i: number) {
    if (!game.beds[i]?.level) return false
    return game instanceof Lake
      ? game.stock[i] < game.capacity
      : this.state.stock[i] < this.basketLimit(game, i)
  }
  canEnrich(game: Game, i: number) {
    return (
      game.canWater &&
      !!game.beds[i]?.level &&
      !this.state.cut[i] &&
      this.basketLimit(game, i) - this.state.stock[i] > rules.stemsAtHarvest + game.harvestExtra
    )
  }
  canCut(game: Game, i: number) {
    return game.beds[i]?.phase === 'ready' && !this.state.cut[i] && this.hasRoom(game, i)
  }
  // Both workers and the shears take the same crop. A hand cut leaves a
  // marker until the worker clears that bed, even across a save or a shift.
  harvest(game: Game, i: number, hand = false) {
    if (game.paused || game.beds[i]?.phase !== 'ready') return 0
    if (this.state.cut[i]) {
      if (!hand) this.state.cut[i] = false
      return 0
    }
    if (!this.hasRoom(game, i)) return 0
    const units = rules.stemsAtHarvest + (hand ? rules.handCutExtra : 0) + game.harvestExtra
    const stems = game.beds[i].dew ? units * balance.dew.multiplier : units
    const before = this.available(game, i)
    if (game instanceof Lake) game.gather(i, stems)
    else this.state.stock[i] = Math.min(this.basketLimit(game, i), before + stems)
    if (hand) this.state.cut[i] = true
    return this.available(game, i) - before
  }
  canPack(game: Game, ticket: Ticket) {
    if (ticket.arrangement || !this.arrived(game, ticket) || packed(ticket)) return false
    // At the pier both reservations share a hard capacity. Two half-filled
    // bouquets must never lock the last space needed to finish either one.
    if (game instanceof Lake) return ticket.need.every((n, i) => n <= this.available(game, i))
    return ticket.need.some((n, i) => n > ticket.packed[i] && this.available(game, i) > 0)
  }
  cut(game: Game, i: number) {
    if (game.paused || !this.canCut(game, i) || !this.harvest(game, i, true)) return false
    this.refill(game)
    return true
  }

  available(game: Game, i: number) {
    if (!(game instanceof Lake)) return this.state.stock[i]
    return game.stock[i] - this.state.tickets.reduce((sum, t) => sum + t.packed[i], 0)
  }
  price(game: Game, ticket: Ticket) {
    return game instanceof Lake
      ? (game.offers.find((o) => o.id === ticket.recipe)?.reward ?? 0)
      : ticket.need.reduce((sum, n, i) => sum + n * game.price(i), 0)
  }

  private design(game: Game, day: number, guest: number): Ticket['design'] {
    const shop = this.outlet ? shops.indexOf(this.outlet.spec) + 2 : Number(game instanceof Lake)
    return orderDesign(shop, day, guest)
  }

  refill(game: Game) {
    if (this.preparing) return
    const s = this.state
    const offers = game instanceof Lake ? game.offers.filter((o) => Math.max(...o.need) <= game.capacity) : []
    if (game instanceof Lake) {
      // A route unlock changes the entire menu. Nothing has been removed from the basket yet.
      if (s.tickets.some((t) => !offers.some((o) => o.id === t.recipe))) s.tickets = []
      if (game.stock.some((_, i) => this.available(game, i) < 0))
        for (const t of s.tickets) {
          delete t.arrangement
          t.packed = zeros()
          t.wrapping = 0
        }
    }
    while (s.tickets.length < rules.tickets && s.served + s.tickets.length < this.goal) {
      const guest = s.served + s.tickets.length
      let recipe: number | null = null
      let need: number[]
      if (game instanceof Lake) {
        const choices = offers.filter((o) => !s.tickets.some((t) => t.recipe === o.id))
        if (!choices.length) break
        const manifest = game.manifest
        let order
        if (manifest) {
          // Either tray can be served first. Move a different remaining recipe
          // forward so the workshop can still identify a tray by its recipe.
          const pending = manifest.slice(guest).filter((id) => choices.some((o) => o.id === id))
          if (!pending.length) break
          const id = pending.find((id) => id === game.reserve) ?? pending[0]
          const index = manifest.indexOf(id, guest)
          manifest[index] = manifest[guest]
          manifest[guest] = id
          order = choices.find((o) => o.id === id)!
        } else order = choices.find((o) => o.id === game.reserve) ?? choices[s.served % choices.length]
        recipe = order.id
        need = order.need
      } else {
        const order = this.recipeFor(game, guest)
        recipe = order.recipe
        need = [...order.need]
      }
      // Start counting only when a new guest can request the local accessory.
      // Buying equipment never changes orders already on the counter.
      const design = this.design(game, s.day, guest)
      const tool = charmStation(game)
      if (tool) {
        if (s.untilCharm) s.untilCharm--
        else {
          const index = s.nextCharm ?? tool.first
          design.charm = tool.choices[index]
          s.nextCharm = (index + 1) % tool.choices.length
          s.untilCharm = balance.counter.charmEvery - 1
        }
      }
      s.tickets.push({
        guest,
        recipe,
        need,
        design,
        packed: zeros(),
        patience: null,
        wrapping: 0,
      })
    }
    for (const t of s.tickets) {
      if (t.patience === null && t.need.every((n, i) => n <= t.packed[i] + this.available(game, i)))
        t.patience = this.patience
    }
  }

  advance(game: Game, seconds: number, events: GameEvent[], serving = true) {
    const s = this.state
    if (serving) s.comboLeft = Math.max(0, s.comboLeft - seconds)
    for (const t of s.tickets) {
      if (serving && t.patience !== null) {
        const arrival = this.arrivals.get(t)
        const spent = arrival === undefined ? seconds : Math.max(0, Math.min(seconds, game.time - arrival))
        t.patience = Math.max(0, t.patience - spent)
        if (arrival !== undefined && game.time >= arrival) this.arrivals.delete(t)
      }
      t.wrapping = Math.max(0, t.wrapping - seconds)
    }
    for (const e of events) {
      if (e.type !== 'pick' || e.stems !== undefined) continue
      if (!(game instanceof Lake) && !s.cut[e.bed])
        s.stock[e.bed] = Math.min(
          this.basketLimit(game, e.bed),
          s.stock[e.bed] + rules.stemsAtHarvest + game.harvestExtra,
        )
      s.cut[e.bed] = false
    }
    if (events.length || (!s.tickets.length && !this.done)) this.refill(game)
  }

  private atTray(game: Game, t: Ticket) {
    return !game.paused && this.state.tickets.includes(t) && this.arrived(game, t)
  }

  canPlace(game: Game, t: Ticket, i: number) {
    if (
      !this.state.tickets.includes(t) ||
      !this.arrived(game, t) ||
      !count(i, t.need.length - 1) ||
      t.need[i] <= t.packed[i] ||
      this.available(game, i) <= 0
    )
      return false
    return this.spaceFor(game, t, i)
  }

  private spaceFor(game: Game, t: Ticket, i: number) {
    const other = this.state.tickets.find((o) => o !== t)
    if (!other || packed(other) || !other.packed.some(Boolean)) return true
    // Do not divide the last free basket spaces so that neither order can finish.
    const cap = game.capacity
    return (
      t.need.every((n, j) => n + other.packed[j] <= cap) ||
      other.need.every((n, j) => n + t.packed[j] + Number(i === j) <= cap)
    )
  }

  place(game: Game, t: Ticket, i: number) {
    if (!this.atTray(game, t) || !this.canPlace(game, t, i)) return false
    if (!t.arrangement) {
      const order = looseOrder(t)
      t.arrangement = { order, finish: 'loose' }
      if (order.length) t.arrangement.prior = order.length
    }
    t.arrangement.order.push(i)
    t.packed[i]++
    if (!(game instanceof Lake)) this.state.stock[i]--
    if (packed(t)) t.patience ??= this.patience
    return true
  }

  undo(game: Game, t: Ticket) {
    if (!this.atTray(game, t) || t.arrangement?.finish !== 'loose') return false
    const i = t.arrangement.order.pop()
    if (i === undefined) return false
    t.packed[i]--
    if (!(game instanceof Lake)) this.state.stock[i]++
    if (t.arrangement.order.length === (t.arrangement.prior ?? 0)) delete t.arrangement
    return true
  }

  wrap(game: Game, t: Ticket, paper: Paper) {
    if (!this.atTray(game, t) || t.arrangement?.finish !== 'loose' || !packed(t) || paper !== t.design.paper)
      return false
    t.arrangement.paper = paper
    t.arrangement.finish = 'paper'
    t.wrapping = t.arrangement.sprigs ? 0 : this.wrapTime(game)
    return true
  }

  tie(game: Game, t: Ticket, color: Ribbon) {
    if (
      !this.atTray(game, t) ||
      t.arrangement?.finish !== 'paper' ||
      t.wrapping > 0 ||
      t.arrangement.paper !== t.design.paper ||
      color !== t.design.ribbon
    )
      return false
    t.arrangement.finish = color
    return true
  }

  private flowerForTool(game: Game, t: Ticket, action: ToolAction) {
    const canUse = (i: number) => {
      if (t.need[i] <= t.packed[i]) return false
      if (action !== 'bloom') return this.canPlace(game, t, i)
      const bed = game.beds[i]
      return (
        !!this.outlet &&
        (bed.phase === 'growing' || this.canCut(game, i)) &&
        this.state.stock[i] < this.basketLimit(game, i) &&
        this.spaceFor(game, t, i)
      )
    }
    const last = t.arrangement?.order.at(-1)
    if (action === 'bunch' && last !== undefined && canUse(last)) return last
    if (action === 'bloom') {
      const missing = t.need.findIndex((_, i) => !this.available(game, i) && canUse(i))
      if (missing >= 0) return missing
    }
    return t.need.findIndex((_, i) => canUse(i))
  }

  canUseTool(game: Game, t: Ticket, pick: ToolPick) {
    const action = selectedTool(game, pick)
    if (!action || !this.atTray(game, t) || (this.outlet && this.outlet !== game)) return false
    const a = t.arrangement
    switch (action) {
      case 'mix':
      case 'bunch':
      case 'bloom':
        return !packed(t) && this.flowerForTool(game, t, action) >= 0
      case 'sprigs':
        return a?.finish === 'loose' && !a.sprigs
      case 'press':
        return a?.finish === 'loose' && packed(t)
      case 'knot':
        return a?.finish === 'paper'
      default:
        return !!a?.paper && !a.charm && (!t.design.charm || t.design.charm === action)
    }
  }

  // Every stem still goes through place(), including the reservation checks
  // at the pier. Using a tool never changes the customer's recipe.
  useTool(game: Game, t: Ticket, pick: ToolPick): boolean {
    if (!this.canUseTool(game, t, pick)) return false
    const action = selectedTool(game, pick)!
    switch (action) {
      case 'mix': {
        let added = false
        t.need.forEach((_, i) => {
          if (this.place(game, t, i)) added = true
        })
        return added
      }
      case 'bunch': {
        const i = this.flowerForTool(game, t, action)
        let added = false
        while (this.place(game, t, i)) added = true
        return added
      }
      case 'bloom': {
        const i = this.flowerForTool(game, t, action)
        const bed = game.beds[i]
        if (bed.phase === 'growing') {
          bed.phase = 'ready'
          bed.progress = 1
          bed.remaining = 0
          // A zero readyAt marks an empty bed in saves, even on the first frame.
          bed.readyAt = Math.max(Number.EPSILON, game.time)
        }
        return this.cut(game, i) && this.place(game, t, i)
      }
      case 'sprigs':
        t.arrangement!.sprigs = true
        return true
      case 'press':
        if (!this.wrap(game, t, t.design.paper)) return false
        t.wrapping = 0
        return true
      case 'knot':
        t.wrapping = 0
        return this.tie(game, t, t.design.ribbon)
      default:
        t.arrangement!.charm = action
        return true
    }
  }

  // Demo saves and fast-forward simulations still use the old bulk command.
  // Never finish a player's hand-laid order through that path.
  pack(game: Game, ticket: Ticket) {
    if (game.paused || !this.state.tickets.includes(ticket) || !this.canPack(game, ticket)) return false
    let changed = false
    ticket.need.forEach((n, i) => {
      const take = Math.min(n - ticket.packed[i], this.available(game, i))
      if (take <= 0) return
      changed = true
      ticket.packed[i] += take
      if (!(game instanceof Lake)) this.state.stock[i] -= take
    })
    if (packed(ticket)) {
      if (ticket.design.charm)
        ticket.arrangement = { order: looseOrder(ticket), paper: ticket.design.paper, finish: 'paper' }
      ticket.wrapping = this.wrapTime(game)
      ticket.patience ??= this.patience
    }
    return changed
  }

  serve(game: Game, ticket: Ticket, support: number): Delivery | null {
    if (game.paused || !this.state.tickets.includes(ticket) || !readyToGive(ticket)) return null
    const sale = game instanceof Lake ? game.send(ticket.recipe!) : game.sellBouquet(ticket.need)
    if (!sale) return null
    return this.finish(game, ticket, sale, support)
  }

  // A workshop shipment may only use unreserved stock. Matching orders
  // have to be ready for handoff, just like at the counter.
  canDispatch(game: Lake, offer: Lake['offers'][number]) {
    const t = this.state.tickets.find((t) => t.recipe === offer.id)
    return offer.ready && (t ? readyToGive(t) : offer.need.every((n, i) => this.available(game, i) >= n))
  }
  shipped(game: Lake, recipe: number, sale: number, support: number) {
    if (!sale || game.paused) return null
    const ticket = this.state.tickets.find((t) => t.recipe === recipe)
    if (ticket && readyToGive(ticket)) return this.finish(game, ticket, sale, support)
    this.refill(game)
    return null
  }

  private finish(game: Game, ticket: Ticket, sale: number, support: number): Delivery {
    const s = this.state
    const quick = (ticket.patience ?? this.patience) > 0
    const tip = (quick ? this.tip(support) : 0) + charmValue(ticket)
    s.streak = quick ? this.combo + 1 : 0
    s.best = Math.max(s.streak, s.best)
    s.comboLeft = quick ? rules.comboSeconds : 0
    s.fast += Number(quick)
    s.served++
    const bonus = this.done ? this.bonus : 0
    if (this.done) {
      s.stars += this.rating
      if (!this.outlet && !(game instanceof Lake) && s.day < balance.campaign.introLevels) {
        s.forestStars ??= Array(s.day).fill(null)
        s.forestStars.push(this.rating)
      }
    }
    if (game instanceof Lake) game.payTips(tip + bonus)
    else {
      game.coins += tip + bonus
      game.earned += tip + bonus
    }
    const amount = sale + tip + bonus
    s.revenue += amount
    this.receipts.add(ticket)
    const slot = s.tickets.indexOf(ticket)
    s.tickets.splice(slot, 1)
    if (this.done && game instanceof Lake) game.finishOrders()
    this.refill(game)
    // Keep the other customer's hit target still when a new one arrives.
    if (slot === 0 && s.tickets.length > 1) s.tickets.unshift(s.tickets.pop()!)
    const design: Design & BouquetTrim = { ...ticket.design }
    if (ticket.arrangement?.charm) design.charm = ticket.arrangement.charm
    if (ticket.arrangement?.sprigs) design.sprigs = true
    return { design, need: ticket.need, amount, tip, bonus }
  }

  next(game: Game, prepare = false) {
    if (!this.done || game.paused) return false
    const { day, stars, stock, cut, nextCharm, forestStars } = this.state
    this.state = { ...fresh(), day: day + 1, stars, stock, cut }
    if (nextCharm !== undefined) this.state.nextCharm = nextCharm
    if (forestStars) this.state.forestStars = forestStars
    if (prepare) this.prepare()
    else this.refill(game)
    return true
  }

  restore(game: Game, s: State) {
    valid(!!s && count(s.day))
    const tool = charmStation(game)
    if (s.untilCharm !== undefined) valid(!!tool && count(s.untilCharm, balance.counter.charmEvery - 1))
    if (s.nextCharm !== undefined) valid(!!tool && count(s.nextCharm, tool.choices.length - 1))
    const level = this.level(s.day)
    const goal = level?.orders.length ?? at(rules.sizes, s.day)
    const completed = s.day + Number(s.served === goal)
    valid(this.priorGuests(s.day) + s.served <= (game instanceof Lake ? game.sent : game.bouquetStems))
    valid(
      count(s.served, goal) && count(s.fast, s.served) && count(s.best, s.fast) && count(s.streak, s.best),
    )
    valid(count(s.revenue, game.earned) && count(s.stars, completed * 3) && s.stars >= completed)
    valid(timer(s.comboLeft, rules.comboSeconds))
    const row = (a: number[]) => Array.isArray(a) && a.length === game.beds.length
    valid(
      Array.isArray(s.cut) &&
        s.cut.length === game.beds.length &&
        s.cut.every((v, i) => typeof v === 'boolean' && (!v || game.beds[i].phase === 'ready')),
    )
    valid(
      row(s.stock) &&
        s.stock.every((n, i) => count(n, game instanceof Lake || !game.beds[i].level ? 0 : game.capacity)),
    )
    valid(Array.isArray(s.tickets) && s.tickets.length <= Math.min(rules.tickets, goal - s.served))
    if (s.preparing !== undefined)
      valid(
        s.preparing === true &&
          !s.served &&
          !s.tickets.length &&
          !s.revenue &&
          !s.comboLeft &&
          s.untilCharm === undefined &&
          s.forestTier === undefined,
      )
    if (s.forestTier !== undefined)
      valid(
        !this.outlet &&
          !(game instanceof Lake) &&
          count(s.forestTier, game.beds.filter((b) => b.level).length - 1),
      )
    if (game instanceof Lake && game.manifest)
      valid(
        !s.preparing &&
          s.served < goal &&
          game.manifest.length === goal &&
          !!s.tickets.length &&
          s.tickets.every(
            (t) => t.guest < s.served + s.tickets.length && game.manifest![t.guest] === t.recipe,
          ),
      )
    if ((this.outlet || s.forestTier !== undefined) && !s.preparing)
      valid(
        s.tickets.length === Math.min(rules.tickets, goal - s.served) &&
          s.tickets.every((t) => t.guest < s.served + s.tickets.length),
      )
    valid(new Set(s.tickets.map((t) => t.guest)).size === s.tickets.length)
    const seen = new Set<number>()
    // Upgrade old tickets on a copy, keeping already tied bows and elapsed time.
    s = structuredClone(s)
    // Older counters already issued the original design. Start the new rotation after it.
    if (tool && s.untilCharm !== undefined && s.nextCharm === undefined)
      s.nextCharm = (tool.first + 1) % tool.choices.length
    for (const t of s.tickets) {
      valid(!!t && row(t.need) && row(t.packed) && count(t.guest, goal - 1))
      const candidates =
        game instanceof Lake
          ? game.offers
              .filter((o) => o.id === t.recipe && Math.max(...o.need) <= game.capacity)
              .map((o) => o.need)
          : this.outlet
            ? this.outlet.spec.recipes
                .filter((_, i) => t.recipe === i && level?.orders[t.guest] === i)
                .map((r) => r.need)
            : s.forestTier === undefined
              ? rules.recipes.flat()
              : [forestRecipe(s.day, s.forestTier, t.guest)]
      if (game instanceof Lake) {
        valid(t.recipe !== null && !seen.has(t.recipe!))
        seen.add(t.recipe!)
      } else if (!this.outlet) valid(t.recipe === null)
      valid(candidates.some((need) => need.every((n, i) => n === t.need[i] && (!n || !!game.beds[i].level))))
      valid(t.packed.every((n, i) => count(n, t.need[i])))
      if (t.design === undefined) {
        t.design = this.design(game, s.day, t.guest)
        const a = t.arrangement
        if (a && a.finish !== 'loose') {
          a.paper = t.design.paper
          if (isRibbon(a.finish)) t.design.ribbon = a.finish
        }
      }
      valid(isDesign(t.design))
      if (t.design.charm !== undefined) valid(!!tool?.choices.includes(t.design.charm))
      if (t.arrangement !== undefined) {
        const a = t.arrangement
        valid(!!a && Array.isArray(a.order) && a.order.length > 0 && a.order.length === total(t.packed))
        valid(t.packed.every((n, i) => n === a.order.filter((k) => k === i).length))
        if (a.prior !== undefined) valid(!(game instanceof Lake) && count(a.prior, a.order.length - 1))
        if (a.finish === 'loose') valid(a.paper === undefined)
        else {
          valid(packed(t) && a.paper === t.design.paper)
          valid(a.finish === 'paper' || a.finish === t.design.ribbon)
        }
        valid(a.finish === 'paper' || t.wrapping === 0)
        const owns = (action: ToolAction) =>
          toolList(game).some((_, slot) => ownedTool(game, slot)?.action === action)
        if (a.charm !== undefined)
          valid(
            !!a.paper && !!tool?.choices.includes(a.charm) && (!t.design.charm || t.design.charm === a.charm),
          )
        if (a.sprigs !== undefined) valid(a.sprigs === true && owns('sprigs') && !t.wrapping)
      } else {
        if (t.design.charm) valid(!packed(t))
        if (game instanceof Lake) valid(!t.packed.some(Boolean) || packed(t))
      }
      valid(timer(t.wrapping, packed(t) ? rules.wrapSeconds : 0))
      valid(
        t.patience === null
          ? !packed(t)
          : timer(t.patience, level?.tipSeconds ?? at(rules.tipSeconds, s.day)),
      )
    }
    this.state = s
    this.restoreForestStars(game)
    if (game instanceof Lake) valid(game.stock.every((_, i) => this.available(game, i) >= 0))
    else valid(s.stock.every((n, i) => n <= this.basketLimit(game, i)))
  }

  private restoreForestStars(game: Game) {
    const s = this.state
    const levels = Math.min(this.completed, balance.campaign.introLevels)
    if (this.outlet || game instanceof Lake || !levels) {
      valid(s.forestStars === undefined)
      return
    }
    if (s.forestStars === undefined) {
      // Old saves retain the final shift's stats until the next one starts.
      // Earlier totals identify a score only for one day or a perfect/minimum run.
      const prior = s.stars - (this.done ? this.rating : 0)
      if (prior < s.day || prior > 3 * s.day) return
      const exact = s.day === 1 || prior === s.day || prior === 3 * s.day
      s.forestStars = Array(Math.min(s.day, levels)).fill(exact && s.day ? prior / s.day : null)
      if (s.day < levels) s.forestStars.push(this.rating)
      return
    }
    valid(Array.isArray(s.forestStars) && s.forestStars.length === levels)
    let remaining = this.completed
    let stars = s.stars
    for (const score of s.forestStars) {
      if (score === null) continue
      valid(count(score, 3) && score > 0)
      remaining--
      stars -= score
    }
    // Unknown older scores and free shifts still contribute to the total.
    valid(stars >= remaining && stars <= 3 * remaining)
    if (s.day < levels) valid(s.forestStars[s.day] === this.rating)
  }
}

export class Shifts {
  forest = new Shift()
  lake = new Shift()
  get completed() {
    return this.forest.completed + this.lake.completed
  }
  snapshot() {
    return structuredClone({ forest: this.forest.state, lake: this.lake.state })
  }
}
