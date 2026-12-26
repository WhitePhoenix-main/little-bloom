// Browser fixtures play real orders before testing a later shop.
// No currency, unlock flags, ratings or timers are written directly.
export async function finishLocation(oneLevel = false) {
  const { serveStep } = await import('/tests/serve-step.ts')
  const { levelCount } = await import('/src/campaign.ts')
  const { profile, game, advance } = window.qa
  const { shift, location } = profile
  const target = oneLevel ? shift.completed + 1 : levelCount(location)
  for (let n = 0; n < 9000 && shift.completed < target; n++) {
    if (game.paused) throw Error('Cannot finish a paused shift')
    if (shift.visit) {
      shift.visit.open = true
      shift.decide(game, false)
      advance(0)
      continue
    }
    if (shift.blocked) throw Error('Failed ' + (shift.state.day + 1))
    if (shift.done) shift.next(game, true)
    if (shift.preparing) {
      if (shift.story) {
        for (let i = 0; i < 180 && shift.preparation(game).some((row) => row.missing); i++)
          profile.tick(0.5, false)
        advance(0)
      }
      document.getElementById('start-shift').click()
      if (shift.preparing) throw Error('Cannot start shift at shop ' + location)
    }
    profile.tick(0.5)
    const action = serveStep(profile)
    shift.refill(game)
    // Let the live counter queue schedule each replacement guest.
    if (action === 'sold' && shift.completed < target) advance(0)
  }
  if (shift.completed < target) throw Error('Stalled at shop ' + location + ', day ' + shift.state.day)
  advance(0)
}
