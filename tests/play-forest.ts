import { CounterQueue } from '../src/counter'
import type { Profile } from '../src/profile'
import { serveStep } from './serve-step'

export function playForest(
  p: Profile,
  dt = 0.45,
  prepare = true,
  onPart?: (p: Profile, seconds: number) => void,
  onSale?: () => void,
) {
  const { shift, game } = p
  if (shift.done) shift.next(game, true)
  const queue = new CounterQueue()
  for (let i = 0; i < 2000 && !shift.done; i++) {
    if (shift.visit) {
      shift.visit.open = true
      if (!shift.decide(game, false)) throw Error('Decline failed')
      continue
    }
    if (shift.state.run?.phase === 'retry')
      throw Error('Failed ' + JSON.stringify([shift.state.day + 1, shift.round]))
    if (shift.preparing) {
      queue.sync(p, true)
      let wait = 0
      while (
        (prepare || shift.part?.required.maxActiveSec !== undefined) &&
        shift.preparation(game).some((row) => row.missing)
      ) {
        p.tick(0.25, false)
        wait += 0.25
        if (wait > 120) throw Error('Supply stalled')
      }
      onPart?.(p, wait)
      if (!shift.start(game)) throw Error('Start failed')
    }
    queue.sync(p, false)
    for (let n = 0; n < 10; n++) p.tick(dt / 10)
    if (shift.blocked) continue
    if (serveStep(p, { sow: false, cut: false }) === 'sold') onSale?.()
  }
  if (!shift.done) throw Error('Stalled at ' + shift.state.day)
}
