import { MathUtils } from 'three'
import layout from '../../art/forest-study/customers/turns.json'
import { balance } from '../shop'

const { thanks, walk } = balance.counter.guests
const pivot = walk.turn
const arrival = walk.arrival
export const arrivalTurn = arrival.views[1]

// The first and last transitions bound a continuous interval. All easing
// is already in the projected positions. Do not ease the clock a second time.
function viewAt(time: number, [first, last]: number[]) {
  if (time < first) return 0
  if (time >= last) return layout.frames
  return 1 + Math.floor(((time - first) * (layout.frames - 1)) / (last - first))
}

// The back edge of the counter is the waist pivot. Local -X always leads
// out of the shop. Project each point at its own depth, so the flowers
// travel farther across the screen than the collar on the same turn.
export function turnPose(
  kind: number,
  untilStop: number,
  sinceCatch: number,
  waistToCollar: number,
  instant: boolean,
) {
  const phase = instant ? 0 : sinceCatch / thanks
  const cue = ([start, end]: number[]) => MathUtils.smoothstep(phase, start, end)
  // Signed views keep the two cheeks distinct. Walk in looking along
  // local +X, face the player at zero, then turn towards local -X.
  const entering = untilStop > 0
  const view = untilStop > arrival.views[0] ? -viewAt(untilStop, arrival.views) : viewAt(phase, pivot.views)
  const [upright, profile] = arrival.level
  const [plant, reach] = arrival.reach
  const reachWeight = MathUtils.smoothstep(untilStop, plant, reach)
  const [uncovered, tucked] = arrival.openPalm
  const landing = MathUtils.smoothstep(untilStop, 0, arrivalTurn)
  const shoulders = cue(pivot.shoulders)
  const hands = cue(pivot.flowers)
  const yaw = MathUtils.degToRad(pivot.yaw[kind])
  const across = Math.sin(yaw * shoulders)
  const lean = pivot.lean[kind] * shoulders
  const bend = MathUtils.degToRad(lean)
  const load = 4 * shoulders * (1 - shoulders)
  const forward = waistToCollar * Math.sin(bend)
  return {
    view,
    reach: reachWeight,
    tuck: MathUtils.smoothstep(untilStop, uncovered, tucked),
    level: entering ? MathUtils.smoothstep(untilStop, upright, profile) : cue(pivot.level),
    smileSettle: MathUtils.smoothstep(phase, pivot.smileSettle[kind], pivot.views[0]),
    fold: cue(pivot.fold),
    earFollow: pivot.earFollow[kind],
    shoulders,
    gaze: cue(pivot.gaze),
    focus: pivot.lookAhead[kind],
    // Transfer weight over the planted side before pushing off.
    shift: pivot.shift[kind] * load,
    dip: entering
      ? arrival.dip[kind] * 4 * landing * (1 - landing)
      : pivot.dip[kind] * load + waistToCollar * (1 - Math.cos(bend)),
    width: Math.cos(yaw * shoulders),
    side: pivot.sideDepth[kind] * across,
    lean,
    collar: -forward - pivot.chestDepth * across,
    profileTilt: pivot.profileTilt[kind],
    grip: -pivot.gripDepth * Math.sin(yaw * hands),
    carryAngle: pivot.carryAngle * hands,
    wristDrop: pivot.wristDrop * shoulders,
  }
}
