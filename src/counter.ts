import type { Profile } from './profile'
import { balance } from './shop'
import type { Supply } from './packaging'
import type { Ticket, Shift } from './shifts'
import type { ToolPick } from './florist-tools'

const timing = balance.counter
export const guestKind = (day: number, ticket: Ticket) => (day + ticket.guest) % 4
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
      const start = skip
        ? now
        : now + (this.leaving.some((v) => v.lane === lane) ? timing.turnaround : lane * timing.stagger)
      const stop = skip ? now : start + timing.walkIn
      shift.approach(ticket, stop)
      const visit = { ticket, kind: guestKind(day, ticket), lane, start, stop }
      staying.push(visit)
      return visit
    })
  }
}

// Normalised coordinates shared by the 3D camera, order bubbles and touch targets.
// The back edge of the worktop is the line y = z = 0 in the scene.
export function counterFrame(width: number, height: number, equipped = false, slots = 4) {
  const ratio = width / height
  const portrait = ratio < 0.89
  const h = Math.max(7.7, 5.6 / ratio)
  const w = h * ratio
  const angle = portrait ? 0.55 : 0.485
  const rise = portrait && equipped ? 0.031 : 0
  const edge = portrait ? 0.467 - rise : 0.424
  const lane = w * (portrait ? 0.235 : 0.19)
  const customer = portrait
    ? Math.min(w * 0.26, h * (equipped ? 0.094 : 0.115))
    : Math.min(w * 0.121, h * 0.151)
  // Geometry follows the two paintings. Vertical coordinates on the desk are
  // measured from its back edge so the tool shelf can move independently.
  const depth = portrait ? (equipped ? 0.29 : 0.306) : equipped ? 0.306 : 0.396
  const desk = h * depth
  const trayY = edge + depth * (portrait ? 0.26 : 0.55)
  const plateW = w * (portrait ? 0.357 : 0.193)
  const plateH = desk * (portrait ? 0.39 : 0.49)
  const tray = Math.min(plateW * 1.14, plateH * 1.21)
  const spacing = w * (portrait ? 0.313 : 0.244)
  const boxW = spacing * 0.967
  const shelfEnd = portrait ? 0.897 - rise : equipped ? 0.838 : 0.989
  const shelfHeight = (shelfEnd - edge - depth + (portrait ? 0.018 : 0.046)) * h
  const boxH = Math.min(shelfHeight, boxW * 0.81)
  const base = shelfEnd - (shelfHeight - boxH) / (2 * h)
  const pot = Math.min(boxW * 0.58, boxH * 0.69)
  const station = (x: number, y: number, width: number, height: number) => ({
    x: w * x,
    y: h * edge + desk * y,
    width: w * width,
    height: desk * height,
  })
  // Paper and ribbon use mirrored columns in landscape and two rows on a phone.
  const supplies = Array.from({ length: 6 }, (_, i) => {
    const k = i % 3
    if (portrait) return station(0.102 + 0.178 * k, i < 3 ? 0.628 : 0.838, 0.164, 0.195)
    const inset = 0.15 - k * 0.021
    return station(i < 3 ? inset : 1 - inset, 0.18 + k * 0.262, 0.12 + k * 0.014, 0.254)
  })
  const register = portrait ? station(0.895, 0.732, 0.188, 0.343) : station(0.5, 0.213, 0.135, 0.376)
  const scissors = portrait ? station(0.67, 0.73, 0.178, 0.32) : station(0.5, 0.624, 0.116, 0.355)
  const gear = equipped ? Math.min(w * 0.154, (w * 0.676) / slots, h * (portrait ? 0.126 : 0.174)) : 0
  const gearHeight = Math.min(gear, h * (portrait ? 0.108 : 0.146))
  const gearY = portrait ? 0.935 : 0.913
  const z = (fraction: number) => ((fraction - edge) * h) / Math.sin(angle)
  const x = (seat: number) => (seat ? lane : -lane)
  return {
    w,
    h,
    portrait,
    angle,
    edge,
    lane,
    customer,
    spacing,
    pot,
    tray,
    trayY,
    base,
    desk,
    plateW,
    plateH,
    boxW,
    boxH,
    supplies,
    register,
    slots,
    gear,
    gearHeight,
    gearY,
    scissors,
    z,
    x,
  }
}
export type CounterFrame = ReturnType<typeof counterFrame>
