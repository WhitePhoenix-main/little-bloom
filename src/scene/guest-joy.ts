import { balance } from '../shop'
import { pulse } from './guest-expression'

const { joy, thanks, followThrough, mouth } = balance.counter.guests
const quiet = {
  thank: 0,
  lift: 0,
  lean: 0,
  tilt: 0,
  dip: 0,
  bouquetLift: 0,
  roll: 0,
  glance: 0,
  lookDown: 0,
  open: 0,
  blush: 0,
}

// Zero is the moment both paws have taken the weight. One is the first
// step away. A reaction may anticipate contact or settle into that step.
export function joyPose(kind: number, sinceCatch: number, instant: boolean) {
  const phase = sinceCatch / thanks
  if (instant || phase < -1) return quiet
  const beat = ([start, peak, hold, end]: number[], delay = 0) =>
    pulse(phase - start - delay, peak - start, hold - start, end - start)
  const lag = followThrough / thanks

  if (kind === 0) {
    // The ears and chin follow the bounce, while the bouquet travels with the body.
    const b = joy.bunny
    const hop = beat(b.hop)
    const land = beat(b.landing)
    return {
      ...quiet,
      thank: beat(b.squint),
      lift: -b.height * hop + b.settle * land,
      dip: b.bounce * (hop - beat(b.hop, lag)),
      tilt: b.tilt * (hop - land),
      open: b.smile * hop,
    }
  }
  if (kind === 1) {
    // A sideways flourish: counter-rotate the paper and look up at the florist.
    const r = joy.raccoon
    const show = beat(r.show)
    return {
      ...quiet,
      thank: beat(r.wink),
      open: mouth.raccoon.grin * beat(r.wink),
      lean: r.lean * show,
      tilt: r.tilt * beat(r.show, lag / 2),
      dip: -r.chin * show,
      glance: r.glance * show,
      bouquetLift: r.lift * show,
      roll: r.roll * show,
    }
  }
  if (kind === 2) {
    // The mouth opens before each shoulder lift. The second laugh is quieter.
    const b = joy.bear
    const laugh = (delay: number) => beat(b.first, delay) + b.echo * beat(b.second, delay)
    const grin = beat(b.grin)
    const shrug = laugh(lag / 2)
    return {
      ...quiet,
      thank: grin,
      lift: -b.shoulders * shrug,
      tilt: b.tilt * grin,
      dip: -b.chin * shrug,
      lookDown: -b.lookUp * grin,
      open: b.laugh * laugh(0) - b.pause * grin,
    }
  }
  // Lea draws the flowers close before lowering her cheek towards them.
  const l = joy.leya
  const hug = beat(l.hug)
  return {
    ...quiet,
    thank: beat(l.squint),
    open: -mouth.leya.soften * hug,
    tilt: l.tilt * beat(l.hug, lag / 2),
    lean: l.lean * hug,
    bouquetLift: l.lift * hug,
    roll: l.roll * hug,
    blush: l.blush * hug,
  }
}

export type JoyPose = ReturnType<typeof joyPose>
