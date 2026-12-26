import { balance, type Game, type GameEvent } from './sim'
import {
  activeVisit,
  chapter,
  flowerOpen,
  forestLevels,
  gate,
  growPlots,
  harvestRare,
  materialOpen,
  newAttempt,
  newBook,
  plantRare,
  resolveVisit,
  rollVisits,
  sum,
  unlockBeds,
  type Attempt,
  type Book,
} from './forest'
import { closePart, currentRound, retryPart, validateForest } from './forest-engine'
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
import { compatible, emptyTray, fromTicket, matches, validTray, type Tray } from './free-trays'

const rules = balance.shifts
// The first forest and pier shifts in saves through v13 had three guests.
const legacyIntro = 3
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
  key?: string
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
  trays: [emptyTray()],
})
export type State = ReturnType<typeof fresh> & {
  chapter?: Book
  run?: Attempt
  shortIntro?: true
  // Only for saves with two unfinished orders from the former per-guest trays.
  pendingTray?: Tray
  untilCharm?: number
  nextCharm?: number
  preparing?: true
  forestTier?: number
  forestStars?: (number | null)[]
}

export function trayCost(s?: State) {
  return s?.trays?.length === 2 ? balance.counter.secondTrayPrice : 0
}

export function trayStems(s?: State) {
  const trays = s?.trays ?? []
  return (
    trays.reduce((stems, tray) => stems + total(tray.packed), 0) +
    (s?.pendingTray ? total(s.pendingTray.packed) : 0)
  )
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
  constructor(
    readonly outlet?: Outlet,
    readonly location = outlet ? shops.indexOf(outlet.spec) + 2 : -1,
  ) {}
  legacyTransition?: 'old' | 'pier'
  get story() {
    return this.state.chapter ? forestLevels[this.state.day] : undefined
  }
  get part() {
    return this.story?.phases[this.state.run?.part ?? 0]
  }
  get visit() {
    return activeVisit(this.state.run)
  }
  get blocked() {
    const r = this.state.run
    return !!this.visit?.open || r?.phase === 'decision' || r?.phase === 'retry'
  }
  get attempting() {
    return !!this.state.run && this.state.run.phase !== 'won'
  }
  get rareRevenue() {
    return this.state.run?.visits.reduce((n, v) => n + (v.decision === 'sold' ? v.price : 0), 0) ?? 0
  }
  get pending() {
    const r = this.state.run
    return r?.checkpoint ? this.state.revenue : 0
  }
  get round() {
    return currentRound(this.state)
  }
  allowedMaterial(id: string) {
    return !this.story || materialOpen(this.state.day, id)
  }
  allowedFlower(i: number) {
    return !this.story || flowerOpen(this.state.day, i)
  }
  bindForest(game: Game) {
    game.forestPolicy = {
      allowed: (id) =>
        !this.attempting && chapter.upgrades.some((u) => u.id === id && this.completed >= u.afterClear),
      pins: () => this.completed >= gate('leaf') || !!this.state.chapter?.legacyDecor,
      material: (id) => this.allowedMaterial(id),
    }
  }
  migrateForest(game: Game, pier: boolean) {
    const s = this.state
    if (this.location !== 0 || s.chapter || s.tickets.length || (s.served && !this.done)) return false
    const book = newBook()
    book.bouquets = this.servedTotal
    book.legacyPier = pier || this.completed >= balance.campaign.introLevels
    book.legacyDecor = !!game.beds[1].level
    book.inherited = Math.min(this.completed, balance.campaign.introLevels)
    book.best = s.forestStars?.slice() ?? Array(book.inherited).fill(null)
    book.legacyStars = s.stars
    s.chapter = book
    this.bindForest(game)
    unlockBeds(game, book)
    this.resetForest(book.best.length)
    return true
  }
  private resetForest(day: number) {
    const { chapter, stock, cut, trays, stars, pendingTray, nextCharm } = this.state
    this.state = { ...fresh(), day, chapter, stock, cut, trays, stars, preparing: true }
    if (pendingTray) this.state.pendingTray = pendingTray
    if (nextCharm !== undefined) this.state.nextCharm = nextCharm
  }
  selectForest(day: number) {
    const b = this.state.chapter
    if (!b || !this.preparing || this.attempting || !Number.isInteger(day) || day < 0 || day > b.best.length)
      return false
    this.resetForest(day === forestLevels.length ? day + b.free : day)
    return true
  }
  plantHybrid(slot: number, kind: number, replace = false) {
    const b = this.state.chapter
    return !!b && !this.attempting && plantRare(b, this.state.stock, slot, kind, replace)
  }
  cutHybrid(slot: number) {
    const b = this.state.chapter
    return !!b && !this.attempting && harvestRare(b, slot)
  }
  decide(game: Game, sell: boolean) {
    const { chapter: b, run: r } = this.state
    if (!b || !r || !resolveVisit(game, b, r, sell)) return false
    if (r.phase === 'decision') closePart(this, game)
    return true
  }
  mistake(game: Game) {
    const r = this.state.run
    if (!game.paused && r?.phase === 'playing' && !this.blocked) {
      if (++r.errors > (this.part!.required.maxErrors ?? Infinity)) closePart(this, game)
    }
    return false
  }
  retry(game: Game) {
    if (game.paused || this.state.run?.phase !== 'retry') return false
    retryPart(this.state, game)
    return true
  }
  abandon(game: Game) {
    if (game.paused || !this.attempting || this.visit) return false
    if (this.state.run!.checkpoint) retryPart(this.state, game)
    this.resetForest(this.completed + this.state.chapter!.free)
    return true
  }

  // Travel is a presentation delay. A restored order is already at the counter.
  private arrivals = new WeakMap<Ticket, number>()
  // A new voyage can replace all tickets after just one payment.
  private receipts = new WeakSet<Ticket>()
  private origins = new WeakMap<Ticket, number>()
  wasServed(ticket: Ticket) {
    return this.receipts.has(ticket)
  }
  soldFrom(ticket: Ticket) {
    return this.origins.get(ticket)
  }
  approach(ticket: Ticket, until: number) {
    this.arrivals.set(ticket, until)
  }
  arrived(game: Game, ticket: Ticket) {
    return (this.arrivals.get(ticket) ?? 0) <= game.time
  }
  state: State = fresh()
  buyTray(game: Game) {
    const price = balance.counter.secondTrayPrice
    if (
      game.paused ||
      (this.outlet && this.outlet !== game) ||
      !game.allows('tray2') ||
      this.state.trays.length !== 1 ||
      game.coins < price
    )
      return false
    game.coins -= price
    this.state.trays.push(emptyTray())
    this.migrateTrays(game)
    return true
  }

  // Move earlier per-ticket work exactly once on entering the playable counter.
  // If both old trays were occupied, keep the second bouquet until a tray is free.
  migrateTrays(game: Game) {
    const s = this.state
    const free = () => s.trays.findIndex((tray) => !tray.packed.some(Boolean))
    if (s.pendingTray && free() >= 0) {
      s.trays[free()] = s.pendingTray
      delete s.pendingTray
    }
    for (const ticket of s.tickets) {
      if (!ticket.packed.some(Boolean)) continue
      const slot = free()
      if (slot < 0 && s.pendingTray) break
      const tray = fromTicket(ticket)
      if (slot < 0) s.pendingTray = tray
      else s.trays[slot] = tray
      // Old pier orders reserved stems in stock instead of removing them.
      if (game instanceof Lake) ticket.packed.forEach((n, i) => (game.stock[i] -= n))
      ticket.packed = zeros()
      delete ticket.arrangement
      ticket.wrapping = 0
    }
  }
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
    if (this.state.chapter)
      return day < this.completed ? chapter.rules.repeatClearBonus : (forestLevels[day]?.firstClearBonus ?? 0)
    return this.level(day)?.bonus ?? at(rules.bonus, day)
  }
  get goal() {
    return this.part?.orders.length ?? this.goalFor(this.state.day)
  }
  goalFor(day: number, shortIntro = !!this.state.shortIntro) {
    if (this.state.chapter && forestLevels[day])
      return sum(forestLevels[day].phases.map((p) => p.orders.length))
    if (day === 0 && shortIntro) return legacyIntro
    return this.level(day)?.orders.length ?? at(rules.sizes, day)
  }
  private priorGuests(day: number, shortIntro = !!this.state.shortIntro) {
    const lengths = this.outlet?.spec.levels.map((l) => l.orders.length)
    return lengths
      ? Math.floor(day / lengths.length) * total(lengths) + total(lengths.slice(0, day % lengths.length))
      : total(rules.sizes.slice(0, day)) +
          Math.max(0, day - rules.sizes.length) * rules.sizes.at(-1)! -
          (day && shortIntro ? rules.sizes[0] - legacyIntro : 0)
  }
  get servedTotal() {
    return this.state.chapter?.bouquets ?? this.priorGuests(this.state.day) + this.state.served
  }
  get patience() {
    return this.part?.tipSec ?? this.level()?.tipSeconds ?? at(rules.tipSeconds, this.state.day)
  }
  get done() {
    return this.story ? this.state.run?.phase === 'won' : this.state.served === this.goal
  }
  get completed() {
    return this.state.chapter?.best.length ?? this.state.day + Number(this.done)
  }
  get preparing() {
    return this.state.preparing === true
  }
  prepare() {
    if (this.state.run && this.state.run.phase !== 'waiting') return false
    if (this.state.served || this.state.tickets.length || this.state.forestTier !== undefined) return false
    this.state.preparing = true
    return true
  }
  private tier(game: Game) {
    return this.state.forestTier ?? game.beds.filter((bed) => bed.level).length - 1
  }
  private recipeFor(game: Game, guest: number) {
    if (this.part) return { recipe: null, need: this.part.orders[guest].need }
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
    const s = this.state
    if (s.chapter && this.story) {
      if (this.part!.required.maxActiveSec !== undefined && this.preparation(game).some((row) => row.missing))
        return false
      const r = (s.run ??= newAttempt(s.chapter, this.story, game))
      if (r.phase !== 'waiting') return false
      r.phase = 'playing'
      r.checkpoint = structuredClone({
        id: r.id,
        part: r.part,
        game: game.snapshot(),
        stock: s.stock,
        cut: s.cut,
        trays: s.trays,
        ...(s.pendingTray ? { pendingTray: s.pendingTray } : {}),
        rareCoins: s.chapter.rareCoins,
      })
    }
    if (game instanceof Lake) game.manifest = game.planOrders(this.goal)
    else if (!this.outlet && !this.story) this.state.forestTier = this.tier(game)
    delete this.state.preparing
    this.refill(game)
    return true
  }
  get rating() {
    const s = this.state
    if (s.chapter) return s.run?.result?.stars ?? 0
    return 1 + Number(s.fast >= this.goal * rules.starTippedRatio) + Number(s.best >= rules.starCombo)
  }
  levelStars(index: number): number | undefined {
    return this.state.chapter?.best[index] ?? this.state.forestStars?.[index] ?? undefined
  }
  get bonus() {
    if (this.state.chapter) return this.state.run?.result?.bonus ?? 0
    return this.baseBonus + (this.rating - 1) * rules.extraStarCoins
  }
  get combo() {
    return this.state.comboLeft > 0 ? this.state.streak : 0
  }
  tip(support: number) {
    return rules.tip * Math.min(this.combo + 1, rules.maxCombo) + support + (this.outlet?.effect('tip') ?? 0)
  }

  // Keep the space needed for undo until the player folds the paper.
  basketLimit(game: Game, i: number) {
    let limit = game.capacity
    const { tickets, trays, pendingTray } = this.state
    const loose = game instanceof Lake ? [...trays] : [...tickets, ...trays]
    if (pendingTray) loose.push(pendingTray)
    for (const t of loose) {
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
    return (game instanceof Lake ? game.stock[i] : this.state.stock[i]) < this.basketLimit(game, i)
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
    if (game instanceof Lake) game.gather(i, Math.min(stems, this.basketLimit(game, i) - game.stock[i]))
    else this.state.stock[i] = Math.min(this.basketLimit(game, i), before + stems)
    if (hand) this.state.cut[i] = true
    return this.available(game, i) - before
  }
  canPack(game: Game, ticket: Ticket) {
    if (this.story || ticket.arrangement || !this.arrived(game, ticket) || packed(ticket)) return false
    // At the pier all reservations share a hard capacity.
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
    if (this.part) {
      const { paper, ribbon, charm } = this.part.orders[guest]
      return { paper, ribbon, ...(charm ? { charm } : {}) }
    }
    return orderDesign(shop, day, guest)
  }

  refill(game: Game) {
    if (this.preparing || this.blocked || (this.story && this.state.run?.phase !== 'playing')) return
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
    while (
      s.tickets.length < (this.part?.seats ?? rules.tickets) &&
      s.served + s.tickets.length < this.goal
    ) {
      const guest = s.served + s.tickets.length
      let recipe: number | null = null
      let need: number[]
      if (game instanceof Lake) {
        if (!offers.length) break
        const unseen = (id: number) => !s.tickets.some((t) => t.recipe === id)
        const manifest = game.manifest
        let order
        if (manifest) {
          // Prefer variety, but a full counter can have more guests than recipes.
          const pending = manifest.slice(guest)
          const different = pending.filter(unseen)
          const choices = different.length ? different : pending
          const id = choices.find((id) => id === game.reserve) ?? choices[0]
          const index = manifest.indexOf(id, guest)
          manifest[index] = manifest[guest]
          manifest[guest] = id
          order = offers.find((o) => o.id === id)!
        } else {
          const different = offers.filter((o) => unseen(o.id))
          const choices = different.length ? different : offers
          order = choices.find((o) => o.id === game.reserve) ?? choices[s.served % choices.length]
        }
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
      const tool = this.story ? undefined : charmStation(game)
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
        ...(s.run ? { key: s.run.part + '-' + guest } : {}),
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
      if (t.patience !== null || (this.story && !this.arrived(game, t))) continue
      // Stems committed to a compatible bouquet can satisfy this guest's order.
      const enough = (packed: number[]) => t.need.every((n, i) => n <= packed[i] + this.available(game, i))
      if (
        enough(t.packed) ||
        s.trays.some((tray) => tray.arrangement && compatible(tray, t) && enough(tray.packed))
      )
        t.patience = this.patience
    }
  }

  advance(game: Game, seconds: number, events: GameEvent[], serving = true) {
    const s = this.state
    if (this.blocked) return
    if (this.story && s.run?.phase === 'playing' && serving) {
      const r = s.run
      // A harvest is delivered at the end of the simulation step. Never
      // charge the guest for the preceding period with no usable stems.
      const delivered = zeros()
      for (const e of events) if (e.type === 'pick') delivered[e.bed] += e.stems ?? 0
      const playable = s.tickets.filter(
        (t) =>
          this.arrived(game, t) &&
          (t.wrapping > 0 ||
            packed(t) ||
            t.need.some((n, i) => n > t.packed[i] && this.available(game, i) > delivered[i]) ||
            s.trays.some(
              (tray) =>
                tray.arrangement &&
                compatible(tray, t) &&
                (tray.wrapping > 0 || t.need.every((n, i) => tray.packed[i] === n)),
            )),
      )
      const first = Math.min(...playable.map((t) => this.arrivals.get(t) ?? -Infinity))
      const dt = Math.max(0, Math.min(seconds, game.time - first))
      if (playable.length) {
        const ms = r.fraction + dt * 1000
        const elapsed = Math.floor(ms + 1e-7)
        r.fraction = ms - elapsed
        r.ms += elapsed
        r.elapsed += elapsed
        rollVisits(s.chapter!, r, this.story)
        if (r.ms > (this.part!.required.maxActiveSec ?? Infinity) * 1000) {
          closePart(this, game)
          return
        }
        seconds = elapsed / 1000
      } else serving = false
    }
    const remaining = (v: number, dt: number) =>
      Math.max(0, this.story ? Math.round(v * 1000 - dt * 1000) / 1000 : v - dt)
    if (serving) s.comboLeft = remaining(s.comboLeft, seconds)
    for (const tray of s.trays) tray.wrapping = Math.max(0, tray.wrapping - seconds)
    if (s.pendingTray) s.pendingTray.wrapping = Math.max(0, s.pendingTray.wrapping - seconds)
    for (const t of s.tickets) {
      if (serving && t.patience !== null) {
        const arrival = this.arrivals.get(t)
        const spent = arrival === undefined ? seconds : Math.max(0, Math.min(seconds, game.time - arrival))
        t.patience = remaining(t.patience, spent)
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
    if (this.story || events.length || (!s.tickets.length && !this.done)) this.refill(game)
  }

  private atTray(game: Game, t: Ticket) {
    return !game.paused && !this.blocked && this.state.tickets.includes(t) && this.arrived(game, t)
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
    // Legacy per-order reservations must still have a safe completion order.
    // Finishing a bouquet only frees space, so any finishable order can go first.
    const pending = this.state.tickets.filter((o) => o === t || (!packed(o) && o.packed.some(Boolean)))
    while (pending.length > 1) {
      const next = pending.findIndex((order) =>
        order.need.every((n, j) => {
          let required = n
          for (const other of pending)
            if (other !== order) required += other.packed[j] + Number(other === t && i === j)
          return required <= game.capacity
        }),
      )
      if (next < 0) return false
      pending.splice(next, 1)
    }
    return true
  }

  place(game: Game, t: Ticket, i: number) {
    if (this.story || !this.atTray(game, t) || !this.canPlace(game, t, i)) return false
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
    if (this.story || !this.atTray(game, ticket) || !readyToGive(ticket)) return null
    const sale = game instanceof Lake ? game.send(ticket.recipe!) : game.sellBouquet(ticket.need)
    if (!sale) return null
    return this.finish(game, ticket, sale, support)
  }

  give(game: Game, tray: Tray, ticket: Ticket, support: number): Delivery | null {
    const slot = this.state.trays.indexOf(tray)
    if (slot < 0 || !this.atTray(game, ticket)) return null
    if (!matches(tray, ticket)) {
      if (tray.arrangement && isRibbon(tray.arrangement.finish)) this.mistake(game)
      return null
    }
    const sale = this.story
      ? this.price(game, ticket)
      : game instanceof Lake
        ? game.sendBouquet(ticket.recipe!)
        : game.sellBouquet(ticket.need)
    if (!sale) return null
    ticket.packed = tray.packed
    ticket.arrangement = tray.arrangement
    ticket.wrapping = tray.wrapping
    this.origins.set(ticket, slot)
    this.state.trays[slot] = emptyTray()
    const delivery = this.finish(game, ticket, sale, support)
    if (this.state.pendingTray) this.migrateTrays(game)
    return delivery
  }

  dispatchTicket(game: Lake, recipe: number) {
    const tickets = this.state.tickets.filter((t) => t.recipe === recipe)
    return (
      tickets.find(
        (t) => this.arrived(game, t) && (readyToGive(t) || this.state.trays.some((tray) => matches(tray, t))),
      ) ?? tickets[0]
    )
  }

  // A workshop shipment may only use unreserved stock. Matching orders
  // have to be ready for handoff, just like at the counter.
  canDispatch(game: Lake, offer: Lake['offers'][number]) {
    const t = this.dispatchTicket(game, offer.id)
    if (!t) return offer.ready && offer.need.every((n, i) => this.available(game, i) >= n)
    return (
      this.atTray(game, t) &&
      ((offer.ready && readyToGive(t)) || this.state.trays.some((tray) => matches(tray, t)))
    )
  }
  dispatch(game: Lake, recipe: number, support: number) {
    const ticket = this.dispatchTicket(game, recipe)
    if (!ticket || !this.atTray(game, ticket)) return null
    const tray = this.state.trays.find((tray) => matches(tray, ticket))
    return tray ? this.give(game, tray, ticket, support) : this.serve(game, ticket, support)
  }
  shipped(game: Lake, recipe: number, sale: number, support: number) {
    if (!sale || game.paused) return null
    const ticket = this.dispatchTicket(game, recipe)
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
    if (s.run) {
      const pin = charmValue(ticket)
      s.run.receipts.push({ guest: ticket.guest, tip: tip - pin, pin })
      s.revenue += sale + tip
      this.receipts.add(ticket)
      s.tickets.splice(s.tickets.indexOf(ticket), 1)
      if (s.served === this.goal) closePart(this, game)
      else this.refill(game)
      const bonus = s.run?.result?.bonus ?? 0
      return {
        design: {
          ...ticket.design,
          ...(ticket.arrangement?.charm ? { charm: ticket.arrangement.charm } : {}),
        },
        need: ticket.need,
        amount: sale + tip + bonus,
        tip,
        bonus,
      }
    }
    if (s.chapter) s.chapter.bouquets++
    const bonus = this.done ? this.bonus : 0
    if (this.done) {
      if (s.chapter) {
        s.chapter.free++
        growPlots(s.chapter)
      }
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
    // Put the replacement in the vacated slot, leaving the other guests in place.
    if (slot < s.tickets.length - 1) s.tickets.splice(slot, 0, s.tickets.pop()!)
    const design: Design & BouquetTrim = { ...ticket.design }
    if (ticket.arrangement?.charm) design.charm = ticket.arrangement.charm
    if (ticket.arrangement?.sprigs) design.sprigs = true
    return { design, need: ticket.need, amount, tip, bonus }
  }

  next(game: Game, prepare = false) {
    if (!this.done || game.paused) return false
    if (this.location === 0 && (this.state.chapter || this.legacyTransition)) {
      if (!this.state.chapter) this.migrateForest(game, this.legacyTransition === 'pier')
      else this.resetForest(this.completed + this.state.chapter.free)
      return prepare || this.start(game)
    }
    const { day, stars, stock, cut, nextCharm, forestStars, trays, pendingTray, shortIntro } = this.state
    this.state = { ...fresh(), day: day + 1, stars, stock, cut, trays }
    if (shortIntro) this.state.shortIntro = true
    if (pendingTray) this.state.pendingTray = pendingTray
    if (nextCharm !== undefined) this.state.nextCharm = nextCharm
    if (forestStars) this.state.forestStars = forestStars
    if (prepare) this.prepare()
    else this.refill(game)
    return true
  }

  restore(game: Game, s: State) {
    valid(!!s && count(s.day))
    if (s.chapter !== undefined || s.run !== undefined) {
      valid(this.location === 0 && !!s.chapter)
      this.state = structuredClone(s)
      this.bindForest(game)
      validateForest(this, game)
      if (this.story) return
    }
    valid(s.shortIntro === undefined || (s.shortIntro === true && !this.outlet))
    const legacy = s.trays === undefined
    const shortIntro =
      !!s.shortIntro || (legacy && !this.outlet && !!(s.day || s.served || s.tickets?.length))
    const tool = charmStation(game)
    if (s.untilCharm !== undefined) valid(!!tool && count(s.untilCharm, balance.counter.charmEvery - 1))
    if (s.nextCharm !== undefined) valid(!!tool && count(s.nextCharm, tool.choices.length - 1))
    const level = this.level(s.day)
    const goal = this.goalFor(s.day, shortIntro)
    const completed = s.day + Number(s.served === goal)
    valid(
      !!s.chapter ||
        this.priorGuests(s.day, shortIntro) + s.served <=
          (game instanceof Lake ? game.sent : game.bouquetStems),
    )
    valid(
      count(s.served, goal) && count(s.fast, s.served) && count(s.best, s.fast) && count(s.streak, s.best),
    )
    valid(
      count(s.revenue, game.earned) &&
        (!!s.chapter || (count(s.stars, completed * 3) && s.stars >= completed)),
    )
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
    const expected = Math.min(rules.tickets, goal - s.served)
    valid(Array.isArray(s.tickets) && s.tickets.length <= expected)
    // Earlier saves issued at most two orders at a time.
    const expand =
      legacy &&
      expected > s.tickets.length &&
      (s.tickets.length === 2 || (game instanceof Lake && s.tickets.length === 1))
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
          (s.tickets.length === expected || expand) &&
          s.tickets.every(
            (t) => t.guest < s.served + s.tickets.length && game.manifest![t.guest] === t.recipe,
          ),
      )
    if ((this.outlet || s.forestTier !== undefined || expand) && !s.preparing)
      valid(
        (s.tickets.length === expected || expand) &&
          s.tickets.every((t) => t.guest < s.served + s.tickets.length),
      )
    valid(new Set(s.tickets.map((t) => t.guest)).size === s.tickets.length)
    // Upgrade old tickets on a copy, keeping already tied bows and elapsed time.
    s = structuredClone(s)
    if (shortIntro) s.shortIntro = true
    if (s.trays === undefined) s.trays = [emptyTray()]
    valid(Array.isArray(s.trays) && (s.trays.length === 1 || s.trays.length === 2))
    for (const tray of s.trays) valid(validTray(tray, game, rules.wrapSeconds))
    if (s.pendingTray !== undefined)
      valid(
        s.trays.length === 1 &&
          validTray(s.pendingTray, game, rules.wrapSeconds) &&
          s.pendingTray.packed.some(Boolean),
      )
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
      if (!(game instanceof Lake) && !this.outlet) valid(t.recipe === null)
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
    if (!s.chapter) this.restoreForestStars(game)
    if (game instanceof Lake)
      valid(game.stock.every((n, i) => n <= this.basketLimit(game, i) && this.available(game, i) >= 0))
    else valid(s.stock.every((n, i) => n <= this.basketLimit(game, i)))
    if (expand) this.refill(game)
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
  forest = new Shift(undefined, 0)
  lake = new Shift(undefined, 1)
  get completed() {
    return this.forest.completed + this.lake.completed
  }
  snapshot() {
    return structuredClone({ forest: this.forest.state, lake: this.lake.state })
  }
}
