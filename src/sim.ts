import { Shop, balance, empty } from './shop'
import type { Shift } from './shifts'
import { validateGameState, type GameState, type MotionState, type Point } from './snapshot'
export { balance, type Bed } from './shop'
export type { GameState } from './snapshot'

export type Vec = { x: number; z: number }
export type Layout = {
  home: Vec
  beds: { at: Vec; stand: Vec }[]
  counter: Vec
  queue: Vec[]
  entry: Vec
  exit: Vec
  bend?: Vec
  perch?: Vec
}
export type Bee = Vec & {
  phase: 'idle' | 'toBed' | 'pick' | 'return' | 'wait' | 'deliver' | 'give' | 'home'
  y: number
  yaw: number
  progress: number
  target: number | null
  flower: number | null
}
export type Actor = Vec & {
  yaw: number
  distance: number
  walking: boolean
  stride: number
  flower: number | null
}
export type Bear = Actor & {
  phase: 'idle' | 'turn' | 'toBed' | 'pick' | 'toCounter' | 'wait' | 'give' | 'toHome'
  progress: number
  target: number | null
}
export type Customer = Actor & {
  id: number
  kind: 'rabbit' | 'raccoon'
  leaving: boolean
  paidAt: number | null
}
export type GameEvent =
  | { type: 'pick'; bed: number; stems?: number }
  | { type: 'sale'; bed: number; amount: number; customerId: number }

const actor = (): Actor => ({
  x: 0,
  z: 0,
  yaw: 0,
  distance: 0,
  walking: false,
  stride: 0,
  flower: null,
})
const heading = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, b.z - a.z)
const shortest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const smooth = (t: number) => t * t * (3 - 2 * t)

// Keep the route in terms of garden landmarks. A rotation just projects the
// current fraction onto the new layout, without replaying either interaction.
function pose(layout: Layout, point: Point) {
  const [first, second] = layout.queue
  switch (point) {
    case 'home':
      return { ...layout.home, yaw: balance.idleYaw }
    case 'counter':
      return { ...layout.counter, yaw: heading(layout.counter, first) }
    case 'first':
      return { ...first, yaw: heading(first, layout.counter) }
    case 'second':
      return { ...second, yaw: balance.waitingYaw }
    case 'entry':
      return { ...layout.entry, yaw: heading(layout.entry, second) }
    case 'exit':
      return { ...layout.exit, yaw: heading(first, layout.exit) }
    default: {
      const { at, stand } = layout.beds[point]
      return { ...stand, yaw: heading(stand, at) }
    }
  }
}

class Motion {
  private part: MotionState['part'] = 'rest'
  progress = 0
  private from: Point
  private to: Point
  private delay = 0
  private readonly actor: Actor

  constructor(actor: Actor, start: Point, layout: Layout) {
    this.actor = actor
    this.from = this.to = start
    this.place(layout)
  }

  get done() {
    return this.part === 'rest'
  }

  snapshot(): MotionState {
    const { part, from, to, progress, delay, actor } = this
    return { part, from, to, progress, delay, distance: actor.distance }
  }

  restore(state: MotionState) {
    this.part = state.part
    this.from = state.from
    this.to = state.to
    this.progress = state.progress
    this.delay = state.delay
    this.actor.distance = state.distance
  }

  go(to: Point, delay = 0) {
    this.from = this.to
    this.to = to
    this.delay = delay
    this.part = 'turnOut'
    this.progress = 0
  }

  place(layout: Layout, dt = 0, speed = 0) {
    const body = this.actor
    if (this.part === 'rest') {
      Object.assign(body, pose(layout, this.to))
      return
    }
    const a = pose(layout, this.from)
    const b = pose(layout, this.to)
    const bend =
      layout.bend && (this.from === 'counter' || this.to === 'counter')
        ? layout.bend
        : { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
    const turnOut = shortest(heading(a, bend) - a.yaw)
    const turnIn = shortest(b.yaw - heading(bend, b))
    if (this.delay > 0) {
      this.delay = Math.max(0, this.delay - dt)
      Object.assign(body, a)
      return
    }
    if (dt > 0) {
      const walking = this.part === 'walk'
      const angle = this.part === 'turnOut' ? turnOut : turnIn
      // The derivative of the quadratic path is measured in world units.
      // Integrating its inverse keeps the walking speed independent of the bend.
      const u = this.progress
      const rate =
        2 *
        Math.hypot(
          (1 - u) * (bend.x - a.x) + u * (b.x - bend.x),
          (1 - u) * (bend.z - a.z) + u * (b.z - bend.z),
        )
      const seconds = walking ? rate / speed : (balance.turnSeconds * Math.abs(angle)) / Math.PI
      const next = seconds === 0 ? 1 : Math.min(1, this.progress + dt / seconds)
      if (walking) body.distance += (next - this.progress) * rate
      this.progress = next
      if (next === 1) {
        this.part = this.part === 'turnOut' ? 'walk' : walking ? 'turnIn' : 'rest'
        this.progress = 0
      }
    }

    const p = this.progress
    const t = this.part === 'turnOut' ? 0 : this.part === 'walk' ? p : 1
    const left = { x: a.x + (bend.x - a.x) * t, z: a.z + (bend.z - a.z) * t }
    const right = { x: bend.x + (b.x - bend.x) * t, z: bend.z + (b.z - bend.z) * t }
    body.x = left.x + (right.x - left.x) * t
    body.z = left.z + (right.z - left.z) * t
    const yaw = heading(left, right)
    body.walking = this.part === 'walk'
    body.stride = smooth(
      Math.min(
        1,
        Math.min(Math.hypot(a.x - body.x, a.z - body.z), Math.hypot(b.x - body.x, b.z - body.z)) /
          balance.strideRamp,
      ),
    )
    switch (this.part) {
      case 'turnOut':
        body.yaw = a.yaw + turnOut * smooth(p)
        break
      case 'walk':
        body.yaw = yaw
        break
      case 'turnIn':
        body.yaw = yaw + turnIn * smooth(p)
        break
      case 'rest':
        Object.assign(body, b)
        body.stride = 0
    }
  }
}

export const hz = 120

export class Game extends Shop {
  private garden?: Shift
  readonly bear: Bear = { ...actor(), phase: 'idle', progress: 0, target: null }
  readonly helper: Bee = { x: 0, y: 0, z: 0, yaw: 0, phase: 'idle', progress: 0, target: null, flower: null }
  private readonly enriched = new Set<Bear | Bee>()
  helperSales = 0
  readonly customers: Customer[]

  private steps = 0
  private fraction = 0
  private layout: Layout
  private readonly route: Motion
  private readonly queue = new Map<Customer, Motion>()

  constructor(layout: Layout) {
    super()
    this.layout = layout
    this.placeBee()
    this.route = new Motion(this.bear, 'home', layout)
    this.customers = [this.customer('first', 0), this.customer('second', 1)]
  }

  get time() {
    return this.steps / hz
  }

  snapshot(): GameState {
    const worker = (w: Bear | Bee) => ({
      progress: w.progress,
      target: w.target,
      flower: w.flower,
      enriched: this.enriched.has(w),
    })
    return {
      steps: this.steps,
      fraction: this.fraction,
      coins: this.coins,
      earned: this.earned,
      sales: this.sales,
      ...(this.harvests ? { harvests: this.harvests } : {}),
      ...(this.basketLevel ? { basketLevel: this.basketLevel } : {}),
      bouquetStems: this.bouquetStems,
      helperSales: this.helperSales,
      speed: this.speed,
      hired: this.hired,
      auto: this.auto,
      backlog: this.backlog,
      dew: this.dew,
      beds: this.beds.map((bed) => ({ ...bed })),
      order: this.order,
      ordersDone: [...this.ordersDone],
      remaining: this.remaining.map((row) => [...row]),
      bear: { phase: this.bear.phase, ...worker(this.bear), motion: this.route.snapshot() },
      helper: { phase: this.helper.phase, ...worker(this.helper) },
      customers: this.customers.map((c) => ({
        id: c.id,
        flower: c.flower,
        paidAt: c.paidAt,
        motion: this.queue.get(c)!.snapshot(),
      })),
    }
  }

  // Called on a fresh game. Validate the entire save before mutating live state.
  // Rebuild object-identity maps, then project the saved routes into this layout.
  restore(raw: unknown): void {
    validateGameState(
      raw,
      hz,
      this.beds.map((_, i) => this.growSeconds(i)),
      this.harvestExtra,
      this.basketUpgrades.length,
    )
    this.bouquetStems = raw.bouquetStems ?? 0
    this.harvests = raw.harvests ?? 0
    this.basketLevel = raw.basketLevel ?? 0
    for (const key of ['steps', 'fraction', 'coins', 'earned', 'sales', 'helperSales', 'dew'] as const)
      this[key] = raw[key]
    for (const key of ['speed', 'hired', 'auto', 'backlog'] as const) this[key] = raw[key]
    this.order = raw.order
    this.ordersDone.splice(0, this.ordersDone.length, ...raw.ordersDone)
    raw.remaining.forEach((row, i) => (this.remaining[i] = [...row]))
    raw.beds.forEach(({ level, phase, progress, readyAt, remaining, dew }, i) => {
      Object.assign(this.beds[i], { level, phase, progress, readyAt, remaining, dew })
    })
    this.enriched.clear()
    for (const key of ['bear', 'helper'] as const) {
      const { phase, progress, target, flower, enriched } = raw[key]
      Object.assign(this[key], { phase, progress, target, flower })
      if (enriched) this.enriched.add(this[key])
    }
    this.route.restore(raw.bear.motion)
    this.queue.clear()
    this.customers.length = 0
    for (const { id, flower, paidAt, motion } of raw.customers) {
      const c = this.customer(motion.to, id)
      c.flower = flower
      c.paidAt = paidAt
      c.leaving = motion.to === 'exit'
      this.queue.get(c)!.restore(motion)
      this.customers.push(c)
    }
    this.setLayout(this.layout)
  }

  setLayout(layout: Layout) {
    this.layout = layout
    this.route.place(layout)
    this.placeBee()
    for (const motion of this.queue.values()) motion.place(layout)
  }

  // Campaign workers supply the player's counter. Standalone simulations of
  // archived shops still have their original queue and retail receipts.
  tick(seconds: number, garden?: Shift): GameEvent[] {
    const events: GameEvent[] = []
    if (this.paused || !Number.isFinite(seconds) || seconds <= 0) return events
    // Fractional frames survive, while hidden time never enters the clock.
    this.garden = garden
    const sow = Math.round(balance.idle.sowSeconds * hz)
    this.fraction += seconds * hz
    const count = Math.floor(this.fraction + 1e-9)
    this.fraction -= count
    for (let n = 0; n < count; ++n) {
      this.steps++
      if (garden && !this.auto && this.steps % sow === 0)
        this.beds.forEach((b, i) => {
          if (b.phase === 'empty' && garden.hasRoom(this, i)) this.plant(i)
        })
      this.grow()
      this.moveQueue()
      this.work(events)
      if (this.hired) this.fly(events)
      else if (
        !this.backlog &&
        this.beds[1].level &&
        this.bear.phase !== 'idle' &&
        this.nextBed(this.bear) !== null
      )
        this.backlog = true
    }
    this.garden = undefined
    return events
  }

  private grow() {
    for (const [i, bed] of this.beds.entries()) {
      if (bed.phase !== 'growing') continue
      bed.remaining = Math.max(0, bed.readyAt - this.time)
      if (bed.remaining < 1e-9) {
        bed.remaining = 0
        bed.phase = 'ready'
      }
      // Subtracting the clock from a rounded deadline can add a fraction of a tick at sowing.
      bed.progress = Math.max(0, 1 - bed.remaining / this.growSeconds(i))
    }
  }

  private customer(start: Point, id: number): Customer {
    const customer: Customer = {
      ...actor(),
      id,
      kind: id % 2 ? 'raccoon' : 'rabbit',
      leaving: false,
      paidAt: null,
    }
    this.queue.set(customer, new Motion(customer, start, this.layout))
    return customer
  }

  private advanceQueue() {
    const [buyer, next] = this.customers
    buyer.leaving = true
    const arrival = this.customer('entry', next.id + 1)
    this.queue.get(buyer)!.go('exit')
    this.queue.get(next)!.go('first', balance.queueDelay)
    this.queue.get(arrival)!.go('second', balance.queueDelay)
    this.customers.splice(0, 2, next, arrival, buyer)
  }

  private moveQueue() {
    for (const [customer, motion] of this.queue) {
      if (motion.done) continue
      const queueBoost = this.speed ? balance.bee.fastQueueBoost : balance.bee.queueBoost
      motion.place(this.layout, 1 / hz, balance.customerSpeed * (this.hired ? queueBoost : 1))
      if (customer.leaving && motion.done) {
        this.queue.delete(customer)
        this.customers.splice(this.customers.indexOf(customer), 1)
      }
    }
  }

  private nextBed(other: Bear | Bee) {
    let target: number | null = null
    for (const [i, bed] of this.beds.entries()) {
      if (bed.phase !== 'ready' || (other.target === i && other.flower === null)) continue
      if (this.garden && !this.garden.state.cut[i] && !this.garden.hasRoom(this, i)) continue
      if (target === null) {
        target = i
        continue
      }
      const gap = bed.readyAt - this.beds[target].readyAt
      const left = this.layout.beds[i].at.x < this.layout.beds[target].at.x
      if (gap < -1e-9 || (Math.abs(gap) <= 1e-9 && left)) target = i
    }
    return target
  }
  private dispatch(afterSale: boolean) {
    const target = this.nextBed(this.helper)
    this.bear.target = target
    if (target !== null || afterSale) {
      this.route.go(target ?? 'home')
      this.bear.phase = 'turn'
    } else {
      this.bear.phase = 'idle'
    }
    this.bear.progress = 0
  }

  private queueReady() {
    return this.customers.every((c) => c.leaving || this.queue.get(c)!.done)
  }
  dewMode: 'manual' | 'orders' | 'value' = 'manual'
  private pick(actor: Bear | Bee, events: GameEvent[]) {
    const bed = actor.target!
    actor.flower = bed
    const plot = this.beds[bed]
    // At harvest the price and the active order may differ from planting time.
    // Don't spend a second drop on a flower the player already watered.
    if (
      this.hired &&
      this.dew &&
      !plot.dew &&
      this.dewMode !== 'manual' &&
      (!this.garden || this.garden.canEnrich(this, bed))
    ) {
      const other = actor === this.bear ? this.helper : this.bear
      const reserved = other.flower !== bed ? 0 : this.enriched.has(other) ? balance.dew.multiplier : 1
      const eligible =
        this.dewMode === 'orders'
          ? this.need(bed) - reserved >= balance.dew.multiplier
          : this.beds.every((b, i) => !b.level || this.price(i) <= this.price(bed))
      if (eligible) this.water(bed)
    }
    if (this.garden) {
      const stems = this.garden.harvest(this, bed)
      events.push({ type: 'pick', bed, stems })
      this.harvests++
      if (this.canWater && this.crops % balance.dew.every === 0)
        this.dew = Math.min(balance.dew.capacity, this.dew + 1)
    } else {
      if (plot.dew) this.enriched.add(actor)
      events.push({ type: 'pick', bed })
    }
    Object.assign(plot, empty(plot.level))
    if (this.auto) this.plant(bed)
  }
  private sell(actor: Bear | Bee, events: GameEvent[]) {
    const buyer = this.customers[0]
    const bed = actor.flower!
    if (this.garden) {
      actor.flower = null
      this.enriched.delete(actor)
      return
    }
    buyer.flower = bed
    buyer.paidAt = this.time
    actor.flower = null
    if (actor === this.helper) this.helperSales++
    const amount = this.payout(bed, this.enriched.delete(actor))
    events.push({ type: 'sale', bed, amount, customerId: buyer.id })
  }

  private work(events: GameEvent[]) {
    const bear = this.bear
    if (!this.route.done) {
      this.route.place(this.layout, 1 / hz, balance.speed * (this.speed ? balance.boost : 1))
      bear.progress = this.route.progress
      if (bear.walking) {
        bear.phase = bear.flower !== null ? 'toCounter' : bear.target !== null ? 'toBed' : 'toHome'
      } else if (this.route.done) {
        bear.phase = bear.flower !== null ? 'wait' : bear.target !== null ? 'pick' : 'idle'
      } else {
        bear.phase = 'turn'
      }
      return
    }
    if (bear.phase === 'idle') {
      this.dispatch(false)
      return
    }
    if (bear.phase === 'wait') {
      if (this.queueReady()) bear.phase = 'give'
      return
    }

    // Ownership and payment change together, exactly on the contact step.
    const picking = bear.phase === 'pick'
    const duration = picking ? balance.pickSeconds : balance.giveSeconds
    const previous = bear.progress
    bear.progress += 1 / (duration * hz)
    if (previous < balance.contact && bear.progress >= balance.contact) {
      if (picking) this.pick(bear, events)
      else this.sell(bear, events)
    }
    if (bear.progress >= 1 - 1e-9) {
      if (picking) {
        // The helper has the till until the recipient leaves. Keep the
        // worker by the planter rather than walking into the handoff.
        if (['deliver', 'give', 'wait'].includes(this.helper.phase)) {
          bear.progress = 1
          return
        }
        this.route.go('counter')
        bear.phase = 'turn'
        bear.progress = 0
      } else {
        if (this.customers[0].paidAt !== null) this.advanceQueue()
        this.dispatch(true)
      }
    }
  }

  // Flight paths are reconstructed from endpoints, including after a resize.
  private placeBee() {
    const b = this.helper
    const { counter, queue, beds, perch } = this.layout
    const home = { ...(perch ?? this.layout.home), y: 1.55, yaw: 0.77 }
    const approach = beds[b.target ?? 0]
    const angle = heading(approach.stand, approach.at)
    // Keep the grip on the outer stem, but hover on the garden side of the
    // narrow portrait path so the bear can walk behind with a delivery.
    const narrow = this.layout.bend !== undefined
    const bed = {
      x: approach.at.x - Math.sin(angle) * 0.85,
      z: approach.at.z - Math.cos(angle) * 0.85,
      y: 1.075,
      yaw: narrow ? 0.34 : angle,
    }
    const yaw = heading(counter, queue[0])
    const till = {
      x: counter.x + 1.053 * Math.sin(yaw) - 0.178 * Math.cos(yaw),
      z: counter.z + 1.053 * Math.cos(yaw) + 0.178 * Math.sin(yaw),
      y: 1.21,
      yaw,
    }
    const p = b.progress
    const hand =
      smooth(Math.min(1, p / balance.contact)) -
      smooth(Math.max(0, (p - balance.contact) / (1 - balance.contact)))
    if (b.phase === 'idle' || b.phase === 'wait') Object.assign(b, home)
    else if (b.phase === 'pick') Object.assign(b, bed, { y: bed.y - (bed.y - 0.715) * hand })
    else if (b.phase === 'give') Object.assign(b, till, { y: till.y - (till.y - 0.91) * hand })
    else {
      const end = b.phase === 'toBed' || b.phase === 'return' ? bed : till
      const t = b.phase === 'return' || b.phase === 'home' ? 1 - p : p
      const u = smooth(t)
      b.x = home.x + (end.x - home.x) * u - (narrow && end === bed ? 0.51 * Math.sin(Math.PI * t) : 0)
      b.z = home.z + (end.z - home.z) * u
      b.y = home.y + (end.y - home.y) * u + Math.sin(Math.PI * t) * 1.12
      b.yaw = home.yaw + shortest(end.yaw - home.yaw) * u
    }
    return Math.max(balance.bee.minFlight, Math.hypot(home.x - bed.x, home.z - bed.z) / balance.bee.speed)
  }

  private fly(events: GameEvent[]) {
    const b = this.helper
    if (b.phase === 'idle') {
      const target = this.nextBed(this.bear)
      if (target === null) return
      b.target = target
      b.phase = 'toBed'
    }
    if (b.phase === 'wait') {
      // The first worker to depart for the till keeps the reservation.
      if (
        this.bear.phase === 'give' ||
        (this.bear.flower !== null && this.bear.phase !== 'pick') ||
        !this.queueReady()
      )
        return
      b.phase = 'deliver'
    }
    const flight = this.placeBee()
    const seconds =
      b.phase === 'pick'
        ? balance.bee.pick
        : b.phase === 'give'
          ? balance.giveSeconds
          : b.phase === 'deliver' || b.phase === 'home'
            ? balance.bee.serve
            : flight
    const previous = b.progress
    b.progress = Math.min(1, b.progress + 1 / (seconds * hz))
    if (previous < balance.contact && b.progress >= balance.contact) {
      if (b.phase === 'pick') this.pick(b, events)
      if (b.phase === 'give') this.sell(b, events)
    }
    if (b.progress >= 1 - 1e-9) {
      b.progress = 0
      if (b.phase === 'give') {
        if (this.customers[0].paidAt !== null) this.advanceQueue()
        b.target = null
        b.phase = 'home'
      } else {
        const next = { toBed: 'pick', pick: 'return', return: 'wait', deliver: 'give', home: 'idle' } as const
        b.phase = next[b.phase]
      }
    }
    this.placeBee()
  }
}
