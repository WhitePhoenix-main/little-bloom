import { MathUtils } from 'three'
import { balance } from '../shop'
import { pulse } from './guest-expression'

const { smoothstep: smooth } = MathUtils
const { waiting, expression, followThrough, mouth } = balance.counter.guests
const planted = { lift: 0, inward: 0, turn: 0 }
const rest = {
  left: planted,
  right: planted,
  lean: 0,
  shoulders: 0,
  tilt: 0,
  dip: 0,
  glance: 0,
  lookDown: 0,
  shut: 0,
  watch: 0,
  mouth: 0,
}

// Patience can be null while flowers grow, and stays at zero after the
// tip expires. Only use it for emphasis, never as the gesture clock.
export function waitingWeight(elapsed: number, patience: number | null) {
  const late = patience === null ? 0 : 1 - smooth(patience, 0, expression.waitingSeconds)
  return Math.max(smooth(elapsed, waiting.start, waiting.full), late * smooth(elapsed, 0, waiting.start))
}

export function waitingPhase(kind: number, atRest: number) {
  return (atRest + waiting.drift * Math.sin(atRest)) % waiting.period[kind]
}

export function waitingPose(kind: number, atRest: number, weight: number) {
  if (!weight || !atRest) return rest
  const phase = waitingPhase(kind, atRest)
  const beat = ([start, peak, hold, end]: number[], delay = 0) =>
    weight * pulse(phase - start - delay, peak - start, hold - start, end - start)

  if (kind === 0) {
    // Three uneven taps with the outside paw. The ears trail each impact.
    const b = waiting.bunny
    const taps = (lag: number) =>
      b.delays.reduce((sum, delay, i) => sum + b.heights[i] * beat(b.tap, delay + lag), 0)
    const lift = taps(0)
    const watch = beat(b.watch)
    return {
      ...rest,
      left: { lift, inward: 0, turn: (b.turn * lift) / b.heights[0] },
      watch,
      tilt: b.tilt * beat(b.watch, followThrough),
      dip: (b.bob * (taps(followThrough) - lift)) / b.heights[0],
      glance: b.glance * watch,
      lookDown: b.lookDown * watch,
      mouth: beat(mouth.bunny.puff),
    }
  }
  if (kind === 1) {
    // Look towards the other tray, lean over planted paws, then check our own.
    const r = waiting.raccoon
    const shift = (lag: number) => beat(r.peek, lag) - r.recoil * beat(r.back, lag)
    return {
      ...rest,
      lean: r.lean * shift(followThrough),
      watch: shift(followThrough),
      tilt: r.tilt * shift(followThrough * 2),
      glance: r.glance * shift(0),
      lookDown: r.lookDown * beat(r.back),
      mouth: beat(r.peek, followThrough),
    }
  }
  if (kind === 2) {
    // A long sigh. Shoulders rise before the chin, then the head sinks.
    const b = waiting.bear
    const breath = (lag: number) => b.drop * beat(b.exhale, lag) - b.raise * beat(b.inhale, lag)
    return {
      ...rest,
      shoulders: breath(0),
      watch: beat(b.exhale) - beat(b.inhale),
      dip: breath(followThrough) + b.dip * beat(b.exhale, followThrough),
      tilt: b.tilt * beat(b.exhale, followThrough),
      lookDown: b.lookDown * (beat(b.exhale) - beat(b.inhale)),
      shut: beat(b.eyes),
      mouth: beat(b.exhale),
    }
  }
  // Lea props her cheek on one paw before looking up through her glasses.
  const l = waiting.leya
  const prop = beat(l.prop)
  // Lift the cheek clear before the paw settles back on the counter.
  const [start, peak, hold, end] = l.prop
  const support = (lag: number) => beat([start + lag, peak + lag, hold - lag, end - lag])
  const restHead = support(followThrough * 2)
  return {
    ...rest,
    left: { lift: l.lift * prop, inward: l.inward * prop, turn: l.turn * support(followThrough) },
    tilt: l.tilt * restHead,
    watch: beat(l.up),
    dip: l.dip * restHead,
    glance: l.glance * beat(l.up),
    lookDown: -l.lookUp * beat(l.up),
    mouth: beat(l.up, followThrough),
  }
}

export type WaitingPose = ReturnType<typeof waitingPose>
