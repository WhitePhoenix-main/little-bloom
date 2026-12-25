import { MathUtils } from 'three'
import { balance } from '../shop'
import { flowerPulse, pulse } from './guest-expression'
import { waitingPhase } from './guest-waiting'

const { handoff, walkOut, guests } = balance.counter
const { ears, greetings, waiting, joy } = guests

type Cues = {
  walkIn: number
  elapsed: number
  age: number
  atRest: number
  breath: number
  listen: number
  impatience: number
  flowerAge: number
  ready: number
  receive: number
}

const beat = (t: number, [start, peak, hold, end]: number[]) =>
  pulse(t - start, peak - start, hold - start, end - start)

// Evaluate the same gesture clocks a little later for the outer ear and
// the long tips. No integration state to reset after a pause or resize.
export function earMotion(kind: number, c: Cues) {
  const release = 1 - Math.max(c.ready, c.receive)
  const leaving = c.age >= 0
  const travel = leaving ? c.age - handoff : c.elapsed + c.walkIn
  const duration = leaving ? walkOut : c.walkIn
  const start = leaving ? guests.thanks : 0
  const direction = kind % 2 ? -1 : 1
  const ear = (i: number, lag: number) => {
    // The pair trails the sideways swing together. The vertical impact
    // spreads the ears in opposite directions on each footfall.
    const t = travel - lag
    const stride = t > start && t < duration ? Math.sin((Math.PI * (t - start)) / (duration - start)) ** 2 : 0
    const phase = (t * Math.PI) / guests.stride
    const sway = -direction * ears.swing[kind] * stride * Math.sin(phase)
    const step = ears.bounce[kind] * stride * Math.cos(2 * phase)
    const hi = c.walkIn > 0 ? (c.elapsed + guests.leadIn - lag) / guests.greeting : -1
    const wait = waitingPhase(kind, Math.max(0, c.atRest - lag))
    const gift = (c.age - handoff - lag) / guests.thanks
    const flower = flowerPulse(kind, c.flowerAge - lag) * (1 - c.receive)
    // Positive values perk towards the crown. Each response uses the
    // corresponding paw, head or shoulder beats, including the second laugh.
    let hello: number, impatient: number, thanks: number
    if (kind === 0) {
      const b = ears.bunny
      const wave = greetings.bunny
      const taps = waiting.bunny
      hello = b.wave[i] * (beat(hi, wave.first) + (wave.lift[2] / wave.lift[1]) * beat(hi, wave.second))
      impatient = b.tap[i] * beat(wait, taps.watch) + b.flick[i] * beat(wait - taps.delays[2], taps.tap)
      thanks = b.hop[i] * beat(gift, joy.bunny.hop) + b.land[i] * beat(gift, joy.bunny.landing)
    } else if (kind === 1) {
      const r = ears.raccoon
      const peek = waiting.raccoon
      hello =
        r.first[i] * beat(hi, greetings.raccoon.first) + r.second[i] * beat(hi, greetings.raccoon.second)
      impatient = r.peek[i] * (beat(wait, peek.peek) - peek.recoil * beat(wait, peek.back))
      thanks = r.wink[i] * beat(gift, joy.raccoon.wink)
    } else if (kind === 2) {
      const b = ears.bear
      hello = b.bow[i] * beat(hi, greetings.bear.bow)
      impatient = b.sigh[i] * (beat(wait, waiting.bear.exhale) - beat(wait, waiting.bear.inhale))
      thanks = b.laugh[i] * (beat(gift, joy.bear.first) + joy.bear.echo * beat(gift, joy.bear.second))
    } else {
      const l = ears.leya
      hello = l.wink[i] * beat(hi, greetings.leya.gather)
      impatient = l.rest[i] * beat(wait, waiting.leya.prop) + l.up[i] * beat(wait, waiting.leya.up)
      thanks = l.hug[i] * beat(gift, joy.leya.hug)
    }
    const rest = ears.breath[kind] * c.breath + ears.listen[kind][i] * c.listen
    const attend = MathUtils.lerp(ears.ready[kind] * c.ready * (1 - c.receive), ears.flower[kind][i], flower)
    const react = (hello * release + impatient * c.impatience) * (1 - flower) + attend + thanks
    return sway + (i ? -1 : 1) * (step + rest + react)
  }
  const side = (i: number) => {
    const lag = ears.lag[kind] + i * ears.stagger[kind]
    const angle = ear(i, lag)
    return kind === 0
      ? { angle: angle * ears.bunny.baseGain, tip: ear(i, lag + ears.bunny.tipLag) * ears.bunny.tipGain }
      : { angle, tip: angle }
  }
  return [side(0), side(1)]
}
