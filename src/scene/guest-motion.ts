import { MathUtils, Vector2 } from 'three'
import { isRightLane, type CounterFrame, type Visit } from '../counter'
import { balance } from '../shop'
import { readyToGive, type Ticket } from '../shifts'
import { expression, pulse as beat } from './guest-expression'
import { greetingPose } from './guest-greeting'
import { earMotion } from './guest-ear-motion'
import { joyPose } from './guest-joy'
import { arrivalTurn, turnPose } from './guest-turn'
import { footfall, gaits } from './guest-walk'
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
  const dx = isRightLane(lane) ? 1 : -1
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
  const stems = (work: Ticket) => work.packed.reduce((total, n) => total + n, 0)
  let previous = stems(ticket)
  let ready = readyToGive(ticket)
  let flowerAt = -Infinity
  let readyAt = -Infinity
  const { reactionDelay, headDelay } = beats.expression
  const nodDuration = beats.reaction + reactionDelay[kind] + headDelay[kind] + beats.followThrough
  return (time: number, instant: boolean, work = ticket, wrapped = readyToGive(ticket)): Reaction => {
    const count = stems(work)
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

// Friends greeting the player have no order, deadline or handoff.
export function guestMotion(
  visit: Omit<Visit, 'ticket'> & { ticket?: Ticket },
  time: number,
  age: number,
  cues: Reaction,
  instant: boolean,
  readyForPickup = visit.ticket ? readyToGive(visit.ticket) : false,
) {
  const { kind, start, stop, ticket } = visit
  const ready = readyForPickup ? (instant ? 1 : smooth(cues.readyAge, 0, timing.handoff)) : 0
  const elapsed = time - stop
  const walkingIn = !instant && stop > start
  const exitTime = age - timing.handoff
  const receive = smooth(age, 0, timing.handoff)
  const leaving = age >= 0
  const gait = gaits[kind]
  // Finish the route before turning in place. The ticket still becomes
  // available at the same stop time, after both paws have settled.
  const arrival = walkingIn && !leaving
  const untilStop = arrival ? Math.max(0, stop - time) : 0
  const duration = instant ? 0 : leaving ? timing.walkOut - beats.thanks : stop - start - arrivalTurn
  const travel = leaving ? exitTime - beats.thanks : time - start
  const stepAt = (lag: number) => footfall(kind, duration > 0 ? (travel - lag) / duration : 0, leaving)
  const step = stepAt(0)
  const follow = stepAt(gait.lag)
  const approach = arrival ? step.distance : 1
  const exit = leaving ? step.distance : 0
  const swing = step.sway
  const stride = step.support
  const walkLift = gait.sink * stride - gait.rise * step.rise
  const [reach, plant] = beats.walk.plantPaws
  const free = arrival ? 1 - smooth(travel / (stop - start), reach, plant) : 0
  const arm = beats.walk.arrival
  // The elbow follows the active shoulder. Let the wrist finish its
  // arc a little later, even as the last foot is coming to rest.
  const pawStep = free ? stepAt(arm.follow[kind]) : step
  const [raised, hanging] = arm.liftToDesk
  const hang = smooth(untilStop, raised, hanging)
  const farHang = smooth(untilStop + arm.farDelay[kind], raised, hanging)
  const wristHeight = mix(-gait.pawLift, arm.drop[kind], hang)
  // Use only game time so a pause, a repeated frame or a change of screen
  // size leaves the pose intact. Breathing and shifts of weight drift apart.
  const cycle = instant ? 0 : time + kind * 0.87 + (ticket?.guest ?? kind) * 0.36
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
  const impatience = instant || !ticket ? 0 : waitingWeight(elapsed, ticket.patience) * release * (1 - respond)
  const waiting = waitingPose(kind, atRest, impatience)
  const listen = instant ? 0 : beat(idle % 1, 0.21, 0.29, 0.56) * release * (1 - respond) * (1 - impatience)
  const hello = (elapsed + beats.leadIn) / beats.greeting
  const salute = (lag: number) =>
    walkingIn ? beat(hello - lag / beats.greeting, 0.4, 0.73, 1.31) * release : 0
  const gesture = salute(0)
  const headGesture = salute(slack)
  const greeting = greetingPose(kind, hello, gesture > 0 ? release : 0)
  const delight = 1 - (1 - ready * 0.74) * (1 - 0.62 * gesture) * (1 - respond) * (1 - receive)
  const departing = instant ? 0 : smooth(exitTime, beats.thanks * 0.63, beats.thanks + slack)
  const pivot = turnPose(kind, untilStop, exitTime, guestHeight - collarY, instant)
  const turn = pivot.reach - 1.65 * departing
  const down = 1 - (1 - respond) * (1 - nod) * (1 - listen) * (1 - ready * 0.42)
  const restLift = -1.65 * breath + nod * 4.5 + joy.lift - 1.8 * respond
  const lift = restLift + walkLift + pivot.dip
  const lean = 1.95 * sway + gait.sway * swing + 4 * listen + joy.lean + greeting.lean + pivot.shift
  const tilt =
    1.1 * breath +
    gait.tilt * follow.sway +
    turn * beats.walk.turnBody +
    [3.3, -3.2, 2.6, -3.5][kind] * listen +
    [-3, 2.5, -2.2, 3.4][kind] * respond +
    beats.restTilt[kind] * (1 - headGesture) * (1 - stride) * (1 - receive)

  return {
    approach,
    exit,
    swing,
    lift,
    // Let the paws swing in opposition while walking. They settle onto
    // the rim before the greeting, even as the shoulders take the weight.
    pawLift: restLift + free * (arm.bob * walkLift + wristHeight - gait.pawSwing * pawStep.rise),
    pawSwing: free * gait.pawSwing * pawStep.sway,
    pawArc: (free * (swing + pawStep.sway)) / 2,
    pawAngle: free * arm.swingAngle[kind] * pawStep.sway - hang * arm.hang[kind],
    farDrop: (farHang - hang) * (arm.drop[kind] + gait.pawLift),
    farHang,
    lean,
    tilt,
    balanceWeight: smooth(elapsed, -beats.leadIn, 0) * (1 - receive),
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
          stepAt,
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

    headLift: instant
      ? 0
      : 0.84 * Math.sin(lungs - 0.45) +
        1.6 * respond +
        beats.walk.headFollow * gait.rise * (step.rise - follow.rise),
    headLead: leaving ? pivot.collar : beats.walk.turnHead * turn,
    pivot,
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
      smileSettle: pivot.smileSettle,
      joy,
      ready,
      reactionAge: cues.flowerAge,
      patience: ticket?.patience ?? null,
      instant,
    }),
    down,
    listen,
    stride,
    ready,
    grip: bouquetGrip(
      lean + beats.gripOffset[kind] + 2 * turn + pivot.grip,
      beats.gripHeight + lift - joy.bouquetLift - beats.walk.carryLift[kind] * departing,
      (kind % 2 ? 4 : -4) - 2 * turn + swing * 2,
      visit.lane,
      joy.roll + pivot.carryAngle,
    ),
  }
}
export type GuestPose = ReturnType<typeof guestMotion>

export type GazeTarget = { x: number; y: number; horizontal: number; vertical: number; contact?: number }

// Each pupil follows its own ray to the same point. An elliptical limit
// keeps the iris under the lids without changing the direction of the ray.
export function pupilOffset(target: GazeTarget, x: number, y: number, rx: number, ry: number) {
  const dx = target.x - x
  const dy = target.y - y
  const limit = Math.max(1, Math.hypot(dx / (rx * target.horizontal), dy / (ry * target.vertical)))
  // Looking out at the player centres the irises in their own sockets.
  const travel = (1 - (target.contact ?? 0)) / limit
  return { x: dx * travel, y: dy * travel }
}

// A head tilt around the chin carries the ears much farther than the paws.
// On a crowded counter the shoulders lean back into balance. Keep the head
// angle and the planted wrists, and release the correction for the handoff.
export function shoulderX(
  p: GuestPose,
  { kind, lane }: Pick<Visit, 'kind' | 'lane'>,
  tilt: number,
  sideOrders: boolean,
) {
  const lean = p.lean + p.waiting.lean
  if (!sideOrders || !p.balanceWeight) return lean
  const angle = MathUtils.degToRad(tilt - beats.restTilt[kind] * 0.72)
  const { balanceHeight, balanceRange: range } = timing.framing.orderFit[kind]
  const reach = lean + Math.sin(angle) * balanceHeight[lane % 2]
  const excess = reach - range * Math.tanh(reach / range)
  return lean - excess * p.balanceWeight
}

// The collar follows the waist pivot. Keep step and gesture roll separate
// from the forward lean that the whole figure shares on the way out.
export const collarY = 263
// The front drawing tilts around the chin. Ease out its clearance as
// the smile settles, and carry the rest into the rotating outfit.
export function chinOffset(p: GuestPose, tilt: number, roll: number) {
  const clearance = Math.abs(tilt - roll) * 1.13 * (1 - p.stride) + p.headLift * 0.62 + 1.6 * p.down
  return (clearance + p.joy.dip) * (1 - beats.walk.turn.chinRelease * p.pivot.smileSettle)
}

export function coatPose(p: GuestPose, kind: number) {
  const width = (1 - 0.06 * Math.max(0, p.turn)) * p.pivot.width + 0.006 * p.breath
  const roll =
    -p.swing * gaits[kind].shoulders +
    0.52 * p.breath -
    p.listen +
    [0.75, -0.5, 0.8, -0.55][kind] * (1 - p.gesture) * (1 - p.receive) -
    (kind === 2 ? 0.85 : 1.6) * p.gesture
  return { width, roll, angle: roll - p.pivot.lean, seam: beats.walk.turn.coatSeam[kind] * width }
}

export function guestPosition(f: CounterFrame, visit: Visit, pose: GuestPose) {
  const facing = isRightLane(visit.lane) ? -1 : 1
  const anchor = f.seats[visit.lane][visit.kind].x
  const edge = f.w / 2 - Math.abs(anchor) + f.customer
  // The incoming guest walks in the row behind the departing one and
  // steps forward to the counter over the last part of the approach.
  const size = mix(beats.walk.backScale, 1, smooth(pose.approach, 0, 1))
  const x = anchor - facing * (1 - pose.approach + pose.exit) * edge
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
  const walk = beats.walk.arrival
  const arm = active ? walk.farPaw[kind] : walk.nearPaw[kind]
  const reach = arm - walk.pawSwing[kind] * p.pawArc
  const restX = p.lean + side * mix(x - hello.inward - wait.inward, reach, p.pivot.reach)
  const restY =
    y + p.pawLift + (active ? p.farDrop : 0) + 1.55 * p.breath - hello.lift - wait.lift + side * p.pawSwing

  // Keep the paper clear until it is almost up. Let the supporting paw
  // meet it first, then carry both contact points with the same knot.
  const { knotX, knotY, angle } = p.grip
  const close = smooth(p.transfer, meet.closeStart + lag, 1 - meet.stagger + lag)
  const span = mix(spread, meet.hold[kind], close)
  const catchY = knotY - 2 + side * (0.4 * span * Math.sin((angle * pi) / 180) - 1 + p.pivot.wristDrop)
  const wrist = new Vector2(
    mix(restX, knotX + side * span, smooth(p.transfer, 0, meet.closeStart + lag)),
    mix(restY, catchY, p.receive) + meet.settle * Math.sin(pi * close),
  )
  const restAngle = side * (hello.turn + wait.turn + p.pawAngle)
  return { wrist, angle: mix(restAngle, side * meet.curl[kind] + angle * 0.5, close) }
}
