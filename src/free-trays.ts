import type { Profile } from './profile'
import type { Ticket } from './shifts'
import type { Game } from './sim'
import { Lake } from './lake'
import { balance } from './shop'
import { isDesign, isRibbon, paperColors, type Paper, type Ribbon } from './packaging'
import { charmStation, ownedTool, selectedTool, toolList, type ToolPick } from './florist-tools'

// The bouquet renderer also draws order cards. On a physical tray "need"
// is just a snapshot of the actual flowers, never a customer's recipe.
export type Tray = Ticket
const zeros = () => balance.beds.map(() => 0)
export function emptyTray(): Tray {
  return {
    guest: -1,
    recipe: null,
    design: { paper: 'peach', ribbon: 'mint' },
    packed: zeros(),
    need: zeros(),
    patience: null,
    wrapping: 0,
  }
}

export function fromTicket(t: Ticket): Tray {
  const tray = emptyTray()
  if (!t.packed.some(Boolean)) return tray
  tray.packed = [...t.packed]
  tray.need = [...t.packed]
  tray.wrapping = t.wrapping
  const order = t.packed.flatMap((n, i) => Array<number>(n).fill(i))
  const complete = t.need.every((n, i) => t.packed[i] === n)
  tray.arrangement = t.arrangement
    ? { ...t.arrangement, order: [...t.arrangement.order] }
    : complete
      ? { order, paper: t.design.paper, finish: t.wrapping ? 'paper' : t.design.ribbon }
      : { order, finish: 'loose', prior: order.length }
  const a = tray.arrangement
  if (a.paper) tray.design.paper = a.paper
  if (isRibbon(a.finish)) tray.design.ribbon = a.finish
  return tray
}

export function validTray(tray: Tray, game: Game, wrapTime: number): boolean {
  if (
    !tray ||
    tray.guest !== -1 ||
    tray.recipe !== null ||
    tray.patience !== null ||
    !isDesign(tray.design) ||
    tray.design.charm !== undefined ||
    !Array.isArray(tray.packed) ||
    !Array.isArray(tray.need) ||
    tray.need.length !== game.beds.length ||
    tray.packed.length !== game.beds.length ||
    tray.packed.some(
      (n, i) =>
        !Number.isSafeInteger(n) ||
        n < 0 ||
        n > game.capacity ||
        (n > 0 && !game.beds[i].level) ||
        n !== tray.need[i],
    ) ||
    !Number.isFinite(tray.wrapping) ||
    tray.wrapping < 0 ||
    tray.wrapping > wrapTime
  )
    return false
  const a = tray.arrangement
  const total = tray.packed.reduce((n, x) => n + x, 0)
  if (!total) return a === undefined && tray.wrapping === 0
  if (
    !a ||
    !Array.isArray(a.order) ||
    a.order.length !== total ||
    tray.packed.some((n, i) => a.order.filter((k) => k === i).length !== n) ||
    (a.prior !== undefined && (!Number.isInteger(a.prior) || a.prior < 1 || a.prior > total)) ||
    (a.sprigs !== undefined &&
      (a.sprigs !== true ||
        tray.wrapping > 0 ||
        !toolList(game).some((_, i) => ownedTool(game, i)?.action === 'sprigs')))
  )
    return false
  if (a.finish === 'loose') return tray.wrapping === 0 && a.paper === undefined && a.charm === undefined
  return (
    a.paper === tray.design.paper &&
    (a.finish === 'paper' || (tray.wrapping === 0 && a.finish === tray.design.ribbon)) &&
    (a.charm === undefined || !!charmStation(game)?.choices.includes(a.charm))
  )
}

const exact = (tray: Tray, ticket: Ticket) => ticket.need.every((n, i) => tray.packed[i] === n)
export function compatible(tray: Tray, ticket: Ticket) {
  const a = tray.arrangement
  if (!a || a.finish === 'loose') return ticket.need.every((n, i) => tray.packed[i] <= n)
  return (
    exact(tray, ticket) &&
    a.paper === ticket.design.paper &&
    (a.finish === 'paper' || a.finish === ticket.design.ribbon) &&
    (!ticket.design.charm || !a.charm || a.charm === ticket.design.charm)
  )
}
export function matches(tray: Tray, ticket: Ticket) {
  const a = tray.arrangement
  return (
    !!a &&
    tray.wrapping === 0 &&
    a.finish === ticket.design.ribbon &&
    a.paper === ticket.design.paper &&
    exact(tray, ticket) &&
    (!ticket.design.charm || a.charm === ticket.design.charm)
  )
}

// Cards and facial reactions use the same visual hint. This never selects
// a recipient for a sale or changes a ticket's requested flowers.
export function previewTicket(tray: Tray, candidates: Ticket[]) {
  return (
    candidates.find((t) => matches(tray, t)) ??
    candidates.find((t) => exact(tray, t) && compatible(tray, t)) ??
    candidates.find((t) => compatible(tray, t))
  )
}

function active({ game, shift }: Profile, tray: Tray) {
  return !game.paused && !shift.blocked && !shift.done && !shift.preparing && shift.state.trays.includes(tray)
}
const stock = ({ game, shift }: Profile) => (game instanceof Lake ? game.stock : shift.state.stock)
export function canPlace(p: Profile, tray: Tray, i: number): boolean {
  return (
    active(p, tray) &&
    Number.isInteger(i) &&
    !!p.game.beds[i]?.level &&
    p.shift.allowedFlower(i) &&
    (!tray.arrangement || tray.arrangement.finish === 'loose') &&
    tray.packed[i] < p.game.capacity &&
    p.shift.available(p.game, i) > 0
  )
}
export function place(p: Profile, tray: Tray, i: number): boolean {
  if (!canPlace(p, tray, i)) return false
  if (p.shift.story && !p.shift.state.tickets.some((t) => compatible(tray, t) && t.need[i] > tray.packed[i]))
    return p.shift.mistake(p.game)
  tray.arrangement ??= { order: [], finish: 'loose' }
  tray.arrangement.order.push(i)
  tray.need[i] = ++tray.packed[i]
  stock(p)[i]--
  return true
}
export function undo(p: Profile, tray: Tray): boolean {
  const a = tray.arrangement
  if (!active(p, tray) || !a || a.finish !== 'loose') return false
  const i = a.order.at(-1)
  if (
    i === undefined ||
    stock(p)[i] >= p.game.capacity ||
    (a.prior === a.order.length && !p.shift.hasRoom(p.game, i))
  )
    return false
  a.order.pop()
  if (a.prior && a.order.length < a.prior) {
    if (a.order.length) a.prior = a.order.length
    else delete a.prior
  }
  tray.need[i] = --tray.packed[i]
  stock(p)[i]++
  if (!a.order.length) delete tray.arrangement
  return true
}
export function discard(p: Profile, tray: Tray): boolean {
  if (!active(p, tray) || !tray.arrangement) return false
  if (p.game instanceof Lake) p.game.discard(tray.arrangement.order.length)
  const trays = p.shift.state.trays
  trays[trays.indexOf(tray)] = emptyTray()
  p.shift.migrateTrays(p.game)
  return true
}
export function wrap(p: Profile, tray: Tray, paper: Paper): boolean {
  const a = tray.arrangement
  if (!active(p, tray) || !a || a.finish !== 'loose' || !paperColors.includes(paper)) return false
  if (!p.shift.allowedMaterial(paper)) return false
  if (p.shift.story && !p.shift.state.tickets.some((t) => exact(tray, t) && t.design.paper === paper))
    return p.shift.mistake(p.game)
  a.paper = tray.design.paper = paper
  a.finish = 'paper'
  tray.wrapping = a.sprigs ? 0 : p.shift.wrapTime(p.game)
  return true
}
export function tie(p: Profile, tray: Tray, ribbon: Ribbon): boolean {
  const a = tray.arrangement
  if (!active(p, tray) || !a || a.finish !== 'paper' || tray.wrapping > 0 || !isRibbon(ribbon)) return false
  if (!p.shift.allowedMaterial(ribbon)) return false
  if (p.shift.story && !p.shift.state.tickets.some((t) => compatible(tray, t) && t.design.ribbon === ribbon))
    return p.shift.mistake(p.game)
  a.finish = tray.design.ribbon = ribbon
  return true
}

// Assisted tools can use an order as a hint without reserving it.
// Picking by hand always allows a different recipe or colour.
function toolPlan(p: Profile, tray: Tray, pick: ToolPick) {
  const { game, shift } = p
  const action = selectedTool(game, pick)
  if (!action || !active(p, tray)) return
  const a = tray.arrangement
  if (action === 'sprigs') return a?.finish === 'loose' && !a.sprigs ? { action } : undefined
  if (typeof pick === 'string') return a?.paper && !a.charm ? { action: pick } : undefined
  for (const ticket of shift.state.tickets) {
    if (!shift.arrived(game, ticket) || !compatible(tray, ticket)) continue
    if (action === 'press' || action === 'knot') {
      if (exact(tray, ticket) && a?.finish === (action === 'press' ? 'loose' : 'paper'))
        return { action, ticket }
      continue
    }
    if (a && a.finish !== 'loose') continue
    const kinds = ticket.need
      .map((_, i) => i)
      .filter(
        (i) =>
          ticket.need[i] > tray.packed[i] &&
          (action === 'bloom'
            ? (game.beds[i].phase === 'growing' && shift.hasRoom(game, i)) || shift.canCut(game, i)
            : canPlace(p, tray, i)),
      )
    const last = a?.order.at(-1)
    if (kinds.length > 0) {
      const i =
        action === 'bloom'
          ? kinds.find((i) => !shift.available(game, i))
          : last !== undefined && kinds.includes(last)
            ? last
            : undefined
      return { action, ticket, i: i ?? kinds[0] }
    }
  }
}

export function canUseTool(p: Profile, tray: Tray, pick: ToolPick): boolean {
  return !!toolPlan(p, tray, pick)
}

export function useTool(p: Profile, tray: Tray, pick: ToolPick): boolean {
  const plan = toolPlan(p, tray, pick)
  if (!plan) return false
  const { game, shift } = p
  switch (plan.action) {
    case 'mix':
      plan.ticket!.need.forEach((n, i) => {
        if (n > tray.packed[i]) place(p, tray, i)
      })
      return true
    case 'bunch': {
      const i = plan.i!
      while (tray.packed[i] < plan.ticket!.need[i] && place(p, tray, i)) {
        /* until the basket is empty */
      }
      return true
    }
    case 'bloom': {
      const i = plan.i!
      const bed = game.beds[i]
      if (bed.phase === 'growing') {
        bed.phase = 'ready'
        bed.progress = 1
        bed.remaining = 0
        bed.readyAt = Math.max(Number.EPSILON, game.time)
      }
      return shift.cut(game, i) && place(p, tray, i)
    }
    case 'sprigs':
      tray.arrangement!.sprigs = true
      return true
    case 'press':
      if (!wrap(p, tray, plan.ticket!.design.paper)) return false
      tray.wrapping = 0
      return true
    case 'knot':
      tray.wrapping = 0
      return tie(p, tray, plan.ticket!.design.ribbon)
    default:
      if (
        shift.story &&
        !shift.state.tickets.some(
          (t) => compatible(tray, t) && (!t.design.charm || t.design.charm === plan.action),
        )
      )
        return shift.mistake(game)
      tray.arrangement!.charm = plan.action
      return true
  }
}
