import { levelCount, shopCount } from '../src/campaign'
import { CounterQueue } from '../src/counter'
import { Lake } from '../src/lake'
import { arrange } from '../src/layout'
import { Profile } from '../src/profile'
import { playForest } from './play-forest'
import { serveStep } from './serve-step'

function buy({ game, shift, location }: Profile) {
  const { outlet } = shift
  if (outlet) return outlet.spec.equipment.some((_, i) => outlet.equip(i))
  if (game instanceof Lake) return game.improve('basket') || game.improve('wrap')
  return location === 0 && !game.beds[1].level && game.upgrade(1)
}

// No welcome gift, sunshine, videos or offline harvests. Let the garden grow
// between actions, with small ticks so the start of a tip window isn't rounded
// to the next decision. Trips and opening the next shift also cost one action.
function play(seconds: number, { cut = false, sow = true, purchases = true } = {}) {
  const layout = arrange(false)
  let profile = new Profile(layout)
  profile.shift.prepare()
  const queue = new CounterQueue()
  const result = {
    secondsPerAction: seconds,
    sow,
    cut,
    purchases,
    firstBouquet: 0,
    firstLevel: 0,
    pier: 0,
    garden: 0,
    festival: 0,
    finish: 0,
    levels: 0,
    bouquets: 0,
    stars: 0,
    equipment: 0,
  }
  const frames = Math.round(seconds * 60)
  let elapsed = 0
  const step = () => {
    for (let frame = 0; frame < frames; frame++) profile.tick(seconds / frames, !profile.shift.preparing)
    elapsed += seconds
  }
  for (let shop = 0; shop < shopCount; shop++) {
    for (let day = 0; day < levelCount(shop); day++) {
      if (shop || day) {
        step()
        const opened = day ? profile.shift.next(profile.game, true) : profile.go(shop, layout, true)
        if (!opened) throw Error('Cannot open shop ' + shop + ', day ' + day)
      }
      const { shift, game } = profile
      queue.sync(profile, true)
      step()
      if (!shop) {
        const t = game.time
        playForest(profile, seconds, true, undefined, () => {
          result.firstBouquet ||= elapsed + game.time - t
        })
        result.bouquets += shift.goalFor(day)
        elapsed += game.time - t
        result.firstLevel ||= elapsed
        result.levels++
        result.stars += shift.rating
        profile = Profile.restore(profile.snapshot(), layout)
        continue
      }
      if (!shift.start(game)) throw Error('Cannot start shift')
      queue.sync(profile, false)
      const before = result.bouquets
      for (let n = 0; n < 1800 && !shift.done; n++) {
        step()
        if (purchases && buy(profile)) {
          if (shift.outlet) result.equipment++
        } else if (serveStep(profile, { sow, cut }) === 'sold') {
          result.bouquets++
          result.firstBouquet ||= elapsed
        }
        shift.refill(game)
        queue.sync(profile, false)
      }
      if (!shift.done || result.bouquets - before !== shift.goal || profile.cleared(shop) !== day + 1)
        throw Error('Stalled or incomplete shift at shop ' + shop + ', day ' + day)
      result.levels++
      result.firstLevel ||= elapsed
      result.stars += shift.rating
      // Checkpoint every level, including the last handoff before a new shop.
      try {
        profile = Profile.restore(profile.snapshot(), layout)
      } catch (cause) {
        throw Error(`Failed to restore shop ${shop + 1}, level ${day + 1} at ${game.time}s`, { cause })
      }
      if (!profile.shift.done || profile.completed !== result.levels) throw Error('Lost progress on reload')
    }
    if (shop === 0) result.pier = elapsed
    if (shop === 1) result.garden = elapsed
    if (shop === shopCount - 2) result.festival = elapsed
  }
  result.finish = elapsed
  return result
}

console.table([play(0.5, { cut: true }), play(0.75, { sow: false, purchases: false })])
