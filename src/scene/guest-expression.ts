import { MathUtils } from 'three'
import { balance } from '../shop'
import type { JoyPose } from './guest-joy'
import type { WaitingPose } from './guest-waiting'

const { lerp: mix, smoothstep: smooth } = MathUtils
const { guests } = balance.counter
const timing = guests.expression
export const pulse = (t: number, attack: number, hold: number, end: number) =>
  smooth(t, 0, attack) * (1 - smooth(t, hold, end))
export const flowerPulse = (kind: number, age: number) =>
  pulse((age - timing.reactionDelay[kind]) / guests.reaction, 0.23, 0.42, 0.94)

// Mouth dimensions are in face coordinates. Curl is the height of the
// corners over the centre of the upper lip. A negative curl rounds an "oh".
const { bunny, raccoon, bear, leya } = guests.mouth
const mouths = [bunny, raccoon, bear, leya]

type Cues = {
  cycle: number
  gesture: number
  greeting: { glance: number; lookDown: number; smile: number }
  waiting: WaitingPose
  impatience: number
  listen: number
  turn: number
  receive: number
  exit: number
  smileSettle: number
  joy: JoyPose
  ready: number
  reactionAge: number
  patience: number | null
  instant: boolean
}

export function expression(kind: number, cues: Cues) {
  const { cycle, gesture, listen, turn, receive, joy, ready, reactionAge, patience, instant } = cues
  const { thank } = joy
  const interval = timing.lookInterval[kind]
  const gazeClock = cycle + 0.21 * Math.sin(cycle * 0.97 + kind)
  // Two held fixations, separated by a quick return to the florist.
  const phase = gazeClock % interval
  const shift = timing.shiftSeconds
  const glance = instant ? 0 : pulse(phase, shift, interval * 0.18, interval * 0.18 + shift)
  const check = instant
    ? 0
    : pulse(phase - interval * timing.lookBack[kind], shift, interval * 0.12, interval * 0.12 + shift)
  const follow = instant
    ? 0
    : pulse(((gazeClock - guests.followThrough) % interval) / interval, 0.12, 0.22, 0.44)
  const blinkTime = (cycle + kind * 0.46 + 0.22 * Math.sin(cycle * 0.91)) % timing.blinkInterval[kind]
  const bloom = instant ? 0 : flowerPulse(kind, reactionAge) * (1 - ready)
  const waiting = patience === null || instant ? 0 : 1 - smooth(patience, 0, timing.waitingSeconds)
  const focus = Math.max(bloom, ready, receive)
  const hello = gesture * (1 - focus)
  const concern = waiting * (1 - Math.max(hello, focus))
  const free = 1 - Math.max(gesture, focus, cues.impatience)
  const look = (glance - check * 0.52) * free
  const blink = instant
    ? 0
    : pulse((blinkTime * timing.blinkSpeed[kind]) / guests.blink, 0.36, 0.51, 1) *
      (1 - Math.max(hello, bloom, receive))
  const wink = kind === 3 ? smooth(hello, 0.74, 0.98) : kind === 1 ? thank : 0
  // Release the bear's long sigh as soon as the flower catches his eye,
  // without waiting for the delayed shoulder and head movement.
  const eye = Math.max(blink, cues.waiting.shut * (1 - focus), kind === 0 || kind === 3 ? thank : 0)
  const poses = mouths[kind]
  const mouth = [...poses.rest]
  function blend(target: number[], amount: number) {
    if (!amount) return
    for (let i = 0; i < 4; i++) mouth[i] = mix(mouth[i], target[i], amount)
  }
  blend(poses.waiting, waiting)
  blend(poses.impatient, cues.waiting.mouth)
  blend(poses.hello, cues.greeting.smile)
  blend(poses.flower, bloom)
  blend(poses.ready, ready)
  blend(poses.thanks, receive)
  // Match the resting smile before the first painted angle.
  blend(poses.rest, cues.smileSettle)
  const [width, opening, curl, skew] = mouth
  const open = opening + joy.open * (1 - cues.smileSettle)
  const softSmile = listen * (1 - Math.max(gesture, focus, waiting))
  const shy = kind === 3 ? Math.max(bloom, listen * 0.65, thank) : 0
  const cheek = Math.max(hello * 0.82, ready * 0.55, receive, shy * 0.72, softSmile * 0.36)
  const inspect = Math.max(bloom, ready * 0.5 * (1 - receive), Math.sin(Math.PI * receive))
  const watching = 1 - focus
  const gazeY =
    [0.55, 0.5, 0.25, 0.7][kind] +
    timing.lookDown[kind] * inspect +
    0.6 * shy +
    0.9 * listen -
    timing.lookUp[kind] * hello +
    check * free * timing.lookDown[kind] * 0.55 +
    (cues.greeting.lookDown + cues.waiting.lookDown) * watching +
    joy.lookDown
  const yaw =
    [0.54, 0.57, 0.8, 0.37][kind] +
    0.53 * turn +
    [0.22, 0.28, 0.22, -0.2][kind] * follow * free -
    0.25 * inspect +
    0.1 * hello
  // Brow controls in atlas pixels and degrees. The fingers, face and eyes
  // all use the same event envelopes, even if a sale interrupts a gesture.
  const b = timing.brows
  const watch = cues.waiting.watch * watching
  const happy = Math.max(thank, receive * (1 - cues.exit) * 0.55)
  const signal = (i: number) =>
    b.greeting[kind][i] * Math.max(hello, cues.greeting.smile * watching) +
    b.watch[kind][i] * watch +
    b.flower[kind][i] * bloom +
    b.thanks[kind][i] * happy
  const squeeze = timing.smileSquint[kind] * Math.max(cheek * (1 - bloom), happy)
  return {
    eye,
    wink,
    yaw,
    width,
    open,
    curl: curl + softSmile * [1.8, 1.3, 1.5, 2.4][kind],
    skew,
    cheek,
    smile: curl + open * 0.4,
    // Both lanes use positive local x towards the centre of the shop.
    glance:
      1.65 * yaw +
      timing.lookAside[kind] * look +
      1.1 * turn -
      1.2 * inspect +
      (cues.greeting.glance + cues.waiting.glance) * watching +
      joy.glance,
    gazeY,
    brow: signal(0) + b.readyLift * ready * (1 - receive) + 2 * listen - b.blinkDip * blink,
    arch: signal(1) + 1.6 * look,
    cant: signal(2) + b.concern * concern,
    uneven: signal(3) + 3 * look,
    iris: 1 + timing.irisGrowth * Math.max(bloom, hello, thank),
    lid: Math.max(0, gazeY) * timing.lidFollow + 0.05 * concern,
    squeeze,
    flush: Math.min(1, [0.38, 0.19, 0.19, 0.34][kind] + 0.24 * cheek + 0.48 * shy + joy.blush),
  }
}
