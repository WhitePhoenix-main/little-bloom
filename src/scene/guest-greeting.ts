import { balance } from '../shop'
import { pulse } from './guest-expression'

const { greetings, greeting, followThrough, mouth } = balance.counter.guests
const lag = followThrough / greeting
const still = { lift: 0, inward: 0, turn: 0 }
const rest = {
  left: still,
  right: still,
  tilt: 0,
  lean: 0,
  shoulders: 0,
  dip: 0,
  glance: 0,
  lookDown: 0,
  smile: 0,
}

// The four times are the start, peak, end of the hold and return to rest.
// A positive delay lets one part follow another without a second clock.
export function greetingPose(kind: number, phase: number, weight: number) {
  if (!weight || phase <= 0) return rest
  const beat = ([start, peak, hold, end]: number[], delay = 0) =>
    weight * pulse(phase - start - delay, peak - start, hold - start, end - start)

  if (kind === 0) {
    // Bunny keeps one paw up between two waves, the second a little smaller.
    const b = greetings.bunny
    const wave = (delay: number) =>
      b.lift[0] * beat(b.raise, delay) + b.lift[1] * beat(b.first, delay) + b.lift[2] * beat(b.second, delay)
    const curl = wave(lag) / (b.lift[0] + b.lift[1])
    return {
      ...rest,
      right: { lift: wave(0), inward: b.inward * curl, turn: b.turn * curl },
      smile: (1 - mouth.bunny.waveDip) * beat(b.raise) + mouth.bunny.waveDip * curl,
      tilt: b.tilt * beat(b.raise, lag),
      dip: -b.bounce * curl,
    }
  }

  if (kind === 1) {
    // Raccoon shifts his weight to the planted paw before the other taps.
    const r = greetings.raccoon
    const tap = (times: number[], height: number) => {
      const curl = beat(times, lag / 2)
      return { lift: height * beat(times), inward: r.inward * curl, turn: r.turn * curl }
    }
    const shift = beat(r.first) - beat(r.second)
    return {
      ...rest,
      left: tap(r.first, r.lift[0]),
      right: tap(r.second, r.lift[1]),
      smile: beat(r.second, lag),
      lean: r.lean * shift,
      tilt: r.tilt * (beat(r.first, lag) - beat(r.second, lag)),
      glance: -r.glance * shift,
    }
  }

  if (kind === 2) {
    // Bear braces on the counter and looks down just before he bows.
    const b = greetings.bear
    const brace = beat(b.bow)
    const paw = { lift: 0, inward: b.inward * brace, turn: b.turn * brace }
    return {
      ...rest,
      left: paw,
      right: paw,
      smile: beat(b.bow, lag),
      shoulders: b.shoulders * brace,
      tilt: b.tilt * brace,
      dip: b.dip * beat(b.bow, lag),
      lookDown: b.lookDown * brace,
    }
  }

  // Lea brings the tips together under her bow as she winks.
  const l = greetings.leya
  const gather = (height: number, delay: number) => {
    const curl = beat(l.gather, delay + lag / 2)
    return { lift: height * beat(l.gather, delay), inward: l.inward * curl, turn: l.turn * curl }
  }
  return {
    ...rest,
    left: gather(l.lift[0], lag),
    right: gather(l.lift[1], 0),
    smile: beat(l.gather, lag),
    tilt: -l.tilt * beat(l.gather, lag),
  }
}
