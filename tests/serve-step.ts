import { compatible, place, tie, useTool, wrap } from '../src/free-trays'
import type { Profile } from '../src/profile'
import { stationTask } from '../src/service'

// One drag or command per step. On the first shared tray, serve the oldest
// compatible guest who has arrived. The garden can also run entirely unaided.
export function serveStep(profile: Profile, { sow = true, cut = true } = {}) {
  const { game, shift } = profile
  const { trays, tickets } = shift.state
  const tray = trays[0]
  const ticket = tickets
    .filter((t) => shift.arrived(game, t) && compatible(tray, t))
    .sort((a, b) => a.guest - b.guest)[0]
  const missing = ticket?.need.map((n, i) => n - tray.packed[i])
  if (!ticket || missing.some(Boolean)) {
    if (cut && missing?.some((n, i) => n > shift.available(game, i) && shift.cut(game, i))) return 'cut'
    const stem = missing?.findIndex((n, i) => n > 0 && shift.available(game, i) > 0) ?? -1
    if (stem >= 0) {
      if (!place(profile, tray, stem)) throw Error('Could not place a stem')
      return 'place'
    }
    if (sow && game.beds.some((_, i) => stationTask(profile, i).kind === 'plant' && game.plant(i)))
      return 'plant'
    return 'wait'
  }
  const { paper, ribbon, charm } = ticket.design
  if (!tray.arrangement?.paper) {
    if (!wrap(profile, tray, paper)) throw Error('Could not fold the requested paper')
    return 'wrap'
  }
  if (tray.wrapping) return 'wait'
  if (tray.arrangement.finish === 'paper') {
    if (!tie(profile, tray, ribbon)) throw Error('Could not tie the requested ribbon')
    return 'tie'
  }
  if (charm && !tray.arrangement.charm) {
    if (!useTool(profile, tray, charm)) throw Error('Could not attach the requested decoration')
    return 'decorate'
  }
  const coins = game.coins
  const receipt = shift.give(game, tray, ticket, profile.tipBoost)
  if (!receipt || (!shift.story && game.coins !== coins + receipt.amount))
    throw Error('Missing or incorrect receipt')
  return 'sold'
}
