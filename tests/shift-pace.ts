import assert from 'node:assert/strict'
import { arrange } from '../src/layout'
import { Profile } from '../src/profile'
import { Lake } from '../src/lake'
import { shopCount, levelCount } from '../src/campaign'
import { packed } from '../src/shifts'

// A single action at each decision point. No sunshine, videos or offline payouts.
const layout = arrange(false)
function play(seconds: number, cut: boolean, sow = true) {
  let profile = new Profile(layout)
  profile.shift.prepare()
  const result = {
    secondsPerAction: seconds,
    sow,
    cut,
    firstLevel: 0,
    pier: 0,
    garden: 0,
    festival: 0,
    finish: 0,
    stars: 0,
    purchases: 0,
  }
  let elapsed = 0
  while (elapsed < 14400) {
    const { game, shift, location } = profile
    elapsed += seconds
    profile.tick(seconds)
    if (profile.cleared(location) === levelCount(location)) {
      result.stars += profile.stars(location)
      if (location === shopCount - 1) {
        result.finish = elapsed
        break
      }
      assert.ok(profile.go(location + 1, layout, true))
      if (profile.location === 1) result.pier = elapsed
      if (profile.location === 2) result.garden = elapsed
      if (profile.location === shopCount - 1) result.festival = elapsed
      continue
    }
    if (shift.preparing) {
      assert.ok(shift.start(game))
      continue
    }
    const outlet = shift.outlet
    if (outlet && outlet.spec.equipment.some((_, i) => outlet.equip(i))) {
      result.purchases++
      continue
    }
    if (location === 0 && !game.beds[1].level && game.upgrade(1)) continue
    if (game instanceof Lake && (game.improve('basket') || game.improve('wrap'))) {
      shift.refill(game)
      continue
    }
    if (
      cut &&
      shift.state.tickets.some((t) =>
        t.need.some((n, i) => n > t.packed[i] + shift.available(game, i) && shift.cut(game, i)),
      )
    )
      continue
    if (shift.done) {
      profile = Profile.restore(profile.snapshot(), layout)
      assert.ok(profile.shift.next(profile.game, true))
      continue
    }
    const ready = shift.state.tickets.find((t) => packed(t) && !t.wrapping)
    if (ready) {
      if (ready.arrangement?.finish === 'paper') {
        assert.ok(shift.tie(game, ready, ready.design.ribbon))
        continue
      }
      if (ready.design.charm && !ready.arrangement?.charm) {
        assert.ok(shift.useTool(game, ready, ready.design.charm))
        continue
      }
      assert.ok(shift.serve(game, ready, profile.tipBoost))
      if (!result.firstLevel && shift.done) result.firstLevel = elapsed
    } else if (!shift.state.tickets.some((t) => shift.pack(game, t)) && sow && !(game instanceof Lake)) {
      const needs = shift.state.tickets.flatMap((t) => t.need.map((n, i) => (n > t.packed[i] ? i : -1)))
      if (!needs.some((i) => i >= 0 && game.plant(i))) game.beds.some((_, i) => game.plant(i))
    }
  }
  assert.ok(result.finish > result.festival && result.festival > result.garden && result.garden > result.pier)
  Profile.restore(profile.snapshot(), layout)
  return result
}
console.table([play(0.5, true), play(1, true), play(2, false), play(5, false), play(1, false, false)])
