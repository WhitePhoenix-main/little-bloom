import type { Profile } from './profile'
import { balance } from './shop'
import type { Supply } from './packaging'
import type { Ticket, Shift } from './shifts'
import type { ToolPick } from './florist-tools'

const timing = balance.counter
export const isRightLane = (lane: number) => lane % 2 === 1
export const guestKind = (shift: Shift, guest: number) =>
  shift.part?.host === 'bear' && shift.goal === 1 ? 2 : (shift.state.day + guest) % 4
export type Visit = { ticket: Ticket; kind: number; lane: number; start: number; stop: number }
export type Departure = Visit & { paid: number }

// Keep the customer's physical place when the order list shrinks to one.
// A new visitor can already be on the path while the previous one walks out.
export class CounterQueue {
  held?: Supply | 'scissors'
  tool?: ToolPick
  visits: Visit[] = []
  leaving: Departure[] = []
  private shift?: Shift
  private day = -1

  // A cold GPU can stall on the first animated portrait. Never catch up
  // by skipping the other guest's entire turn. Keep orders and grips on
  // the same clock, including when a replacement is already on the way.
  frameStep(time: number, dt: number) {
    const limit = 1 / timing.guests.walk.minMotionFps
    if (dt <= limit) return dt
    const walking = this.leaving.length > 0 || this.visits.some((v) => v.stop > time)
    return walking ? limit : dt
  }

  sync({ game, shift }: Pick<Profile, 'game' | 'shift'>, instant: boolean) {
    const { day, served, tickets } = shift.state
    const now = game.time
    const entering = this.shift !== shift
    const changed = entering || day !== this.day
    if (changed) {
      this.held = undefined
      this.tool = undefined
      this.visits = []
      this.leaving = []
    } else if (!instant) {
      for (const visit of this.visits) {
        if (shift.wasServed(visit.ticket)) this.leaving.push({ ...visit, paid: now })
      }
    }
    this.shift = shift
    this.day = day
    this.leaving = this.leaving.filter((v) => !instant && now - v.paid < timing.handoff + timing.walkOut)
    const staying = this.visits.filter((v) => tickets.includes(v.ticket))
    this.visits = tickets.map((ticket) => {
      const known = staying.find((v) => v.ticket === ticket)
      if (known) {
        if (instant && known.stop > now) {
          known.start = known.stop = now
          shift.approach(ticket, now)
        }
        return known
      }
      const lane = Array.from({ length: balance.shifts.tickets }, (_, i) => i).find(
        (i) => !staying.some((v) => v.lane === i),
      )!
      const skip =
        instant || ticket.packed.some(Boolean) || (entering && (served > 0 || ticket.patience !== null))
      // Fill the centre first, then the edges. Serialise entrances by
      // time, not by seat number: two quick sales may free any two seats.
      let start = now
      if (!skip) {
        for (const other of staying) {
          if (other.stop > other.start) start = Math.max(start, other.stop, other.start + timing.stagger)
        }
        for (const other of this.leaving) {
          if (other.lane === lane) start = Math.max(start, other.paid + timing.turnaround)
        }
      }
      const stop = skip ? now : start + timing.walkIn
      shift.approach(ticket, stop)
      // Out-of-order sales can leave the next recipe's usual guest in
      // another seat. Preserve that guest and pick an unoccupied portrait.
      const preferred = guestKind(shift, ticket.guest)
      const kind =
        Array.from({ length: 4 }, (_, i) => (preferred + i) % 4).find(
          (kind) => !staying.some((v) => v.kind === kind),
        ) ?? preferred
      const visit = { ticket, kind, lane, start, stop }
      staying.push(visit)
      return visit
    })
  }
}

export { counterFrame, type CounterFrame } from './counter-frame'
