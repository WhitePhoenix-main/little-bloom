import { MathUtils, Vector2 } from 'three'
import type { CounterFrame, Visit } from '../counter'
import { balance } from '../shop'
import { readyToGive } from '../shifts'
import { expression, pulse as beat } from './guest-expression'
import { greetingPose } from './guest-greeting'
import { earMotion } from './guest-ear-motion'
import { joyPose } from './guest-joy'
import { waitingPose, waitingWeight } from './guest-waiting'

const { smoothstep: smooth, lerp: mix } = MathUtils
const timing = balance.counter
const beats = timing.guests
const pi = Math.PI

// Local coordinates are relative to the back edge of the counter. Both the
// clipped character and the bouquet above the worktop use this projection.
export const guestHeight = 320
export const guestUnit = (f: CounterFrame) => (f.customer * 2.03) / guestHeight

// Arrive slightly ahead of the fingertips. The last part of the transfer
// is spent taking the weight of the bouquet, without extending the sale.
export function bouquetLift(age: number) {
  return 1 - (1 - smooth(age, 0, timing.handoff)) ** beats.catch.flightEase
}

// The knot is at (49,91) in the -5 -14 110 132 viewBox. The guest is
// mirrored in the right lane, but the lettering and bow on the paper aren't.
function bouquetGrip(x: number, y: number, angle: number, lane: number, roll: number) {
  const unit = beats.bouquetHeight / 132
  const dx = lane ? 1 : -1
  const offset = (deg: number) => {
    const theta = (deg * pi) / 180
    return {
      x: unit * (27 * Math.sin(theta) + dx * Math.cos(theta)),
      y: unit * (-27 * Math.cos(theta) + dx * Math.sin(theta)),
    }
  }
  // Turn around the knot, so showing off the flowers cannot pull either
  // paw across the jacket. The rendered bouquet rotates about its base.
  const base = offset(angle)
  const knotX = x + base.x
  const knotY = y + base.y
  if (!roll) return { x, y, angle, knotX, knotY }
  const tilted = offset(angle + roll)
  return { x: knotX - tilted.x, y: knotY - tilted.y, angle: angle + roll, knotX, knotY }
}

// The last stem and the ribbon can arrive a few frames apart. Start the
// reach without resetting the gaze or replaying the nod for the ribbon.
type Reaction = { flowerAge: number; readyAge: number }
export function guestReaction({ ticket, kind }: Visit) {
  const stems = () => ticket.packed.reduce((total, n) => total + n, 0)
  let previous = stems()
  let ready = readyToGive(ticket)
  let flowerAt = -Infinity
  let readyAt = -Infinity
  const { reactionDelay, headDelay } = beats.expression
  const nodDuration = beats.reaction + reactionDelay[kind] + headDelay[kind] + beats.followThrough
  return (time: number, instant: boolean): Reaction => {
    const count = stems()
    const wrapped = readyToGive(ticket)
    if (instant) flowerAt = readyAt = -Infinity
    else {
      if (count > previous && time - flowerAt >= nodDuration) flowerAt = time
      if (wrapped && !ready) readyAt = time
    }
    previous = count
    ready = wrapped
    return { flowerAge: time - flowerAt, readyAge: time - readyAt }
  }
}

export function guestMotion(visit: Visit, time: number, age: number, cues: Reaction, instant: boolean) {
  const { kind, start, stop, ticket } = visit
  const ready = readyToGive(ticket) ? (instant ? 1 : smooth(cues.readyAge, 0, timing.handoff)) : 0
  const elapsed = time - stop
  const walkingIn = !instant && stop > start
  const approach = walkingIn ? smooth(time, start, stop) : 1
  const exitTime = age - timing.handoff
  const exit = instant ? 0 : smooth(exitTime, beats.thanks, timing.walkOut)
  const receive = smooth(age, 0, timing.handoff)
  const stride = instant ? 0 : Math.sin(pi * (approach + exit)) ** 2
  const phase = instant ? 0 : ((age < 0 ? time - start : exitTime) * pi) / beats.stride
  const swing = stride * Math.sin(phase)
  const step = stride * Math.cos(phase) ** 2
  // Use only game time so a pause, a repeated frame or a change of screen
  // size leaves the pose intact. Breathing and shifts of weight drift apart.
  const cycle = instant ? 0 : time + kind * 0.87 + ticket.guest * 0.36
  const lungs = (cycle * 2 * pi) / beats.breathSeconds[kind] + 0.18 * Math.sin(1.42 * cycle)
  const breath = Math.sin(lungs)
  const sway = Math.sin(cycle * 1.29 + 0.32 * Math.sin(cycle * 0.73))
  const slack = beats.followThrough
  const joy = joyPose(kind, exitTime, instant)
  const nod = Math.sin(pi * receive)
  // A fast sale can interrupt the greeting as wrapping finishes. Ease out once,
  // even when readiness and receipt start on the same frame.
  const release = 1 - Math.max(ready, receive)
  // Gaze leads the nod. The portrait tilts around the base of the chin.
  const { reactionDelay, headDelay } = beats.expression
  const reaction = cues.flowerAge - reactionDelay[kind] - headDelay[kind]
  const interested = instant ? 0 : beat(reaction / beats.reaction, 0.28, 0.42, 0.94)
  const respond = interested * (1 - receive)
  // The greeting occurs once on entry. During a wait a guest can lean in
  // or shift their weight, without replaying a greeting.
  const atRest = Math.max(0, elapsed - beats.settle[kind])
  const idle = (atRest + 0.22 * Math.sin(atRest * 1.27)) / (beats.idle + beats.idleOffset[kind])
  const impatience = instant ? 0 : waitingWeight(elapsed, ticket.patience) * release * (1 - respond)
  const waiting = waitingPose(kind, atRest, impatience)
  const listen = instant ? 0 : beat(idle % 1, 0.21, 0.29, 0.56) * release * (1 - respond) * (1 - impatience)
  const hello = (elapsed + beats.leadIn) / beats.greeting
  const salute = (lag: number) =>
    walkingIn ? beat(hello - lag / beats.greeting, 0.51, 0.73, 1.31) * release : 0
  const gesture = salute(0)
  const headGesture = salute(slack)
  const greeting = greetingPose(kind, hello, gesture > 0 ? release : 0)
  const delight = 1 - (1 - ready * 0.74) * (1 - 0.62 * gesture) * (1 - respond) * (1 - receive)
  const turn = instant
    ? 0
    : 1 - smooth(approach, 0.42, 1) - 1.65 * smooth(exitTime, beats.thanks * 0.63, beats.thanks + 0.25)
  const down = 1 - (1 - respond) * (1 - nod) * (1 - listen) * (1 - ready * 0.42)
  const lift = -1.65 * breath - step * 4.7 + nod * 4.5 + joy.lift - 1.8 * respond
  const lean = 1.95 * sway + 4.5 * swing + 4 * listen + joy.lean + greeting.lean
  const tilt =
    1.1 * breath +
    1.9 * swing +
    [3.3, -3.2, 2.6, -3.5][kind] * listen +
    [-3, 2.5, -2.2, 3.4][kind] * respond +
    [2.4, -2.5, 1.3, -3][kind] * (1 - headGesture) * (1 - stride) * (1 - receive)

  return {
    approach,
    exit,
    swing,
    lift,
    lean,
    tilt,
    breath,
    turn,
    gesture,
    greeting,
    waiting,
    ears: instant
      ? [
          { angle: 0, tip: 0 },
          { angle: 0, tip: 0 },
        ]
      : earMotion(kind, {
          walkIn: stop - start,
          elapsed,
          age,
          atRest,
          breath,
          listen,
          impatience,
          flowerAge: cues.flowerAge,
          ready,
          receive,
        }),

    headLift: instant ? 0 : 0.84 * Math.sin(lungs - 0.45) + 1.6 * respond,
    delight,
    receive,
    transfer: MathUtils.clamp(age / timing.handoff, 0, 1),
    joy,
    thank: joy.thank,
    ...expression(kind, {
      cycle,
      gesture,
      greeting,
      waiting,
      impatience,
      listen,
      turn,
      receive,
      exit,
      joy,
      ready,
      reactionAge: cues.flowerAge,
      patience: ticket.patience,
      instant,
    }),
    down,
    listen,
    stride,
    ready,
    grip: bouquetGrip(
      lean + beats.gripOffset[kind] + 2 * turn,
      beats.gripHeight + lift - joy.bouquetLift,
      (kind % 2 ? 4 : -4) - 2 * turn + swing * 2,
      visit.lane,
      joy.roll,
    ),
  }
}
export type GuestPose = ReturnType<typeof guestMotion>

// The clothing turns around the collar, just below the chin.
export const collarY = 263
export function coatPose(p: GuestPose, kind: number) {
  const width = 1 - 0.06 * Math.abs(p.turn) + 0.006 * p.breath
  const angle =
    -p.swing * 1.6 +
    0.52 * p.breath -
    p.listen +
    [0.75, -0.5, 0.8, -0.55][kind] * (1 - p.gesture) * (1 - p.receive) -
    (kind === 2 ? 0.85 : 1.6) * p.gesture
  return { width, angle }
}

export function guestPosition(f: CounterFrame, visit: Visit, pose: GuestPose) {
  const facing = visit.lane ? -1 : 1
  const edge = f.w / 2 - f.lane + f.customer
  // The incoming guest walks in the row behind the departing one and
  // steps forward to the counter over the last part of the approach.
  const size = 0.87 + 0.13 * smooth(pose.approach, 0.46, 1)
  const x = f.x(visit.lane) - facing * (1 - pose.approach + pose.exit) * edge
  return { facing, x, size }
}

// Each folded paw travels as one painted shape. The pivot stays in the
// heel of the paw, so turning it lifts the toes a little more than the heel.
export function armPose(p: GuestPose, kind: number, side: number) {
  const { paws, catch: meet } = beats
  const active = side === 1
  const hello = active ? p.greeting.right : p.greeting.left
  const wait = active ? p.waiting.right : p.waiting.left
  const lag = active ? meet.stagger : 0
  const prepare = smooth(p.ready, lag, 1 - meet.stagger + lag)
  const spread = meet.open[kind]
  const x = mix(paws.restX[kind][active ? 1 : 0], spread, prepare)
  const y = mix(paws.restY[kind], meet.readyHeight, prepare)
  const restX = p.lean + side * (x - hello.inward - wait.inward)
  const restY = y + p.lift + 1.55 * p.breath - hello.lift - wait.lift

  // Keep the paper clear until it is almost up. Let the supporting paw
  // meet it first, then carry both contact points with the same knot.
  const { knotX, knotY, angle } = p.grip
  const close = smooth(p.transfer, meet.closeStart + lag, 1 - meet.stagger + lag)
  const span = mix(spread, meet.hold[kind], close)
  const catchY = knotY - 2 + side * (0.4 * span * Math.sin((angle * pi) / 180) - 1)
  const wrist = new Vector2(
    mix(restX, knotX + side * span, smooth(p.transfer, 0, meet.closeStart + lag)),
    mix(restY, catchY, p.receive) + meet.settle * Math.sin(pi * close),
  )
  return { wrist, angle: mix(side * (hello.turn + wait.turn), side * meet.curl[kind] + angle * 0.5, close) }
}
