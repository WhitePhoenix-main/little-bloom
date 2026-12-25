import { MathUtils } from 'three'
import { balance } from '../shop'

const { smoothstep: smooth } = MathUtils
const { walk } = balance.counter.guests
export const gaits = [walk.bunny, walk.raccoon, walk.bear, walk.leya]

// Each row marks a foot plant: fraction of travel time, fraction of the
// route covered, and the strength of the step ending at this plant.
function route(steps: number[][], carry: number, leaving: boolean) {
  const speed = steps.map(([end, to], i) => {
    const [start, from] = steps[i - 1] ?? [0, 0]
    return (to - from) / (end - start)
  })
  // Match the velocity on both sides of each plant. Only the counter
  // end of the route is at rest. The other end lies beyond the screen.
  const velocity = speed.map((v, i) => (i ? Math.min(speed[i - 1], v) * carry : leaving ? 0 : v))
  velocity.push(leaving ? speed[speed.length - 1] : 0)
  return steps.map(([end, to, strength], i) => {
    const [start, from] = steps[i - 1] ?? [0, 0]
    const span = end - start
    return { start, end, from, to, strength, span, push: velocity[i] * span, land: velocity[i + 1] * span }
  })
}

const paths = gaits.map(({ approach, leave, carry }) => ({
  approach: route(approach, carry, false),
  leave: route(leave, carry, true),
}))
const startPose = { distance: 0, sway: 0, rise: 0, support: 0 }
const endPose = { ...startPose, distance: 1 }

// Sample in game time, also for the delayed head, ears and ear tips.
export function footfall(kind: number, t: number, leaving: boolean) {
  if (t <= 0) return startPose
  if (t >= 1) return endPose
  const path = leaving ? paths[kind].leave : paths[kind].approach
  const i = path.findIndex((step) => t < step.end)
  const { start, from, to, span, push, land, strength } = path[i]
  const u = (t - start) / span
  // Cubic Hermite interpolation accelerates out of support and slows
  // into the next landing. The body is highest between the two contacts.
  const distance = from + (to - from) * smooth(u, 0, 1) + u * (1 - u) * ((1 - u) * push - u * land)
  const arc = Math.sin(Math.PI * u)
  const side = (i % 2 ? -1 : 1) * (leaving ? -1 : 1)
  const support = i === 0 ? smooth(u, 0, 0.45) : i === path.length - 1 ? 1 - smooth(u, 0.5, 1) : 1
  return { distance, sway: side * arc * strength * support, rise: arc * arc * strength, support }
}
