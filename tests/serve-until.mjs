// In-browser fixture. Earn purchase money from real shift receipts, including
// the requested decoration. Leave a playable shift for the next UI action.
export function serveUntil({ coins = 0, item, order = false, dew = 0, stars, recipe } = {}) {
  const { game, profile, advance } = window.qa
  const { shift } = profile
  const limit = game.time + 3600
  while (game.time < limit && !game.paused) {
    if (shift.done) shift.next(game, true)
    if (shift.preparing) shift.start(game)
    if (stars && game.stars < stars) {
      for (const key of ['wrap', 'basket', 'retail']) {
        if (game.stars < stars) game.improve(key)
      }
    }
    shift.refill(game)
    const target = item === undefined ? coins : game.cost(item)
    const ready = stars
      ? game.stars === stars
      : order
        ? game.order === null
        : recipe !== undefined
          ? shift.state.tickets.some((t) => t.recipe === recipe && !t.packed.some(Boolean))
          : game.coins >= target && game.dew >= dew
    if (ready) {
      advance(0)
      return target
    }
    const t = shift.state.tickets[0]
    if (t) {
      shift.pack(game, t)
      if (t.design.charm && !t.wrapping && t.arrangement?.finish === 'paper') {
        shift.tie(game, t, t.design.ribbon)
        shift.useTool(game, t, t.design.charm)
      }
      shift.serve(game, t, profile.tipBoost)
    }
    profile.tick(0.5)
  }
  throw Error(
    'Could not fulfill counter objective ' + JSON.stringify({ coins, item, order, dew, stars, recipe }),
  )
}
