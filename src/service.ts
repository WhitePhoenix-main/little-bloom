import type { Profile } from './profile'
import { Lake } from './lake'
import { bowTied, packed, readyToGive, type Ticket } from './shifts'

type Shop = Pick<Profile, 'game' | 'shift'>
export type Task =
  | { kind: 'plant' | 'cut' | 'unlock' | 'water' | 'select'; bed: number }
  | { kind: 'choose' | 'fold' | 'wrap' | 'tie' | 'charm' | 'give' | 'wrong'; ticket: Ticket }
  | { kind: 'place'; ticket: Ticket; bed: number }
  | { kind: 'wait' | 'stock' }

// A flower stays in the player's hand until they choose a compatible tray.
export function orderTask({ game, shift }: Shop, ticket: Ticket, selected = -1): Task {
  if (readyToGive(ticket)) return { kind: 'give', ticket }
  if (bowTied(ticket)) return { kind: 'charm', ticket }
  if (ticket.wrapping) return { kind: 'wrap', ticket }
  if (ticket.arrangement?.finish === 'paper') return { kind: 'tie', ticket }
  if (packed(ticket)) return { kind: 'fold', ticket }
  if (selected >= 0)
    return shift.canPlace(game, ticket, selected)
      ? { kind: 'place', ticket, bed: selected }
      : { kind: 'wrong', ticket }
  if (ticket.need.some((_, i) => shift.canPlace(game, ticket, i))) return { kind: 'choose', ticket }
  const short = ticket.need.map((n, i) => n - ticket.packed[i] > shift.available(game, i))
  const cut = short.findIndex((needs, i) => needs && shift.canCut(game, i))
  if (cut >= 0) return { kind: 'cut', bed: cut }
  if (!(game instanceof Lake)) {
    const bed = short.findIndex((needs, i) => needs && game.beds[i].phase === 'empty')
    if (bed >= 0) return { kind: 'plant', bed }
  }
  return { kind: 'wait' }
}

export function stationTask({ game, shift }: Shop, bed: number, watering = false): Task {
  const plot = game.beds[bed]
  if (!plot.level) return { kind: 'unlock', bed }
  if (watering) return { kind: 'water', bed }
  const stock = shift.available(game, bed)
  if (stock && shift.state.tickets.some((t) => shift.canPlace(game, t, bed))) return { kind: 'select', bed }
  if (shift.canCut(game, bed)) return { kind: 'cut', bed }
  if (plot.phase === 'empty' && shift.hasRoom(game, bed)) return { kind: 'plant', bed }
  return { kind: stock ? 'stock' : 'wait' }
}
