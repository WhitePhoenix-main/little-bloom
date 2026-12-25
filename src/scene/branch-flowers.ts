import { Color, type Group } from 'three'
import type { ShopSpec } from '../catalogue'
import { ball, group, part, rod } from './primitives'
import { round, pointed, cup, silk } from './silk'

type Flower = ShopSpec['flowers'][number]
const fabrics = new Map<string, ReturnType<typeof silk>>()
function dye(color: string) {
  if (!fabrics.has(color)) fabrics.set(color, silk(color))
  return fabrics.get(color)!
}
const tau = 2 * Math.PI

// Shared attachment point for the worker's paws, the beds and the wrapped
// bouquets. Petals open about their base as the stem reaches its full height.
export function branchFlower(head: Group, flower: Flower) {
  const { color, center, shape } = flower
  const petal = dye(color)
  const light = new Color(color).lerp(new Color(center), 0.41)
  if (shape === 'spire') {
    rod(head, 0x639531, [0, -0.02, 0], [0, 0.34, 0], 0.04)
    const buds = Array.from({ length: 15 }, (_, i) => {
      const pair = group(head, 0, -0.25 + 0.045 * i, 0)
      pair.rotation.y = 2.4 * i
      const r = 1 - 0.025 * i
      ball(pair, i % 2 ? color : light, 0, 0.03, 0.116, 0.141, 0.125, 0.167).rotation.x = -0.47
      ball(pair, center, 0, 0.077, 0.25, 0.067, 0.067, 0.041)
      pair.scale.setScalar(r)
      return pair
    })
    return (t: number) => buds.forEach((g, i) => (g.rotation.x = -0.71 * Math.min(1, 1 - t + i * 0.01)))
  }

  if (shape === 'pom') {
    ball(head, color, 0, 0, 0, 0.293, 0.293, 0.293)
    const buds = Array.from({ length: 27 }, (_, i) => {
      const h = (2 * (i + 0.5)) / 27 - 1
      const r = Math.sqrt(1 - h * h)
      const axis = group(head)
      axis.rotation.y = i * 2.4
      const bud = ball(
        axis,
        h > 0.76 ? center : h > 0.1 ? light : color,
        0,
        h * 0.249,
        r * 0.249,
        0.126,
        0.163,
        0.122,
      )
      bud.rotation.x = Math.acos(h)
      return axis
    })
    return (t: number) => buds.forEach((g) => g.scale.setScalar(0.73 + 0.27 * t))
  }

  if (shape === 'bell' || shape === 'cup') {
    const bell = shape === 'bell'
    const bloom = group(head, 0, bell ? 0.273 : -0.207, 0)
    if (bell) {
      rod(head, 0x79a73c, [0, -0.05, 0], [0, 0.273, 0], 0.043)
      ball(head, 0x86b942, 0, 0.275, 0, 0.108, 0.07, 0.104)
      for (const i of [-1, 0, 1]) {
        rod(bloom, 0xffe189, [0, 0.16, 0], [i * 0.09, 0.51, 0], 0.017)
        ball(bloom, 0xffb93c, i * 0.09, 0.532, 0, 0.039, 0.055, 0.039)
      }
    }
    const petals = Array.from({ length: 6 }, (_, i) => {
      const g = group(bloom)
      g.rotation.y = (tau * (i + 0.5)) / 6
      const blade = part(g, cup, petal)
      blade.scale.set(0.46, 0.497 - 0.012 * Math.cos(g.rotation.y), 0.477)
      return blade
    })
    if (!bell) ball(bloom, color, 0, 0.147, 0, 0.177, 0.172, 0.177)
    ball(bloom, center, 0, bell ? 0.367 : 0.292, 0, 0.153, 0.118, 0.153)
    return (t: number) => {
      bloom.rotation.x = bell ? 1.6 + 0.67 * t : 0.32 * t
      petals.forEach((blade, i) => (blade.rotation.x = (bell ? 0.178 : 0.415) * t + (i % 2) * 0.064))
    }
  }

  const fan = shape === 'fan'
  const petals = Array.from({ length: fan ? 5 : 9 }, (_, i) => {
    const g = group(head)
    g.rotation.z = (tau * i) / (fan ? 5 : 9)
    const blade = part(g, fan ? round : pointed, petal)
    blade.scale.set(fan ? 0.837 : 0.592, fan ? 0.657 : 0.606, 0.748)
    return blade
  })
  ball(head, center, 0, 0, 0.066, 0.132, 0.132, 0.097)
  if (fan) {
    for (const s of [-1, 1])
      ball(head, center, s * 0.069, -0.112, 0.112, 0.091, 0.119, 0.051).rotation.z = 0.53 * s
    ball(head, 0xffe895, 0, -0.033, 0.151, 0.076, 0.076, 0.058)
  }
  return (t: number) => {
    head.rotation.x = -0.98 + 0.44 * t
    petals.forEach((p, i) => (p.rotation.x = 1.25 - (1.116 - 0.118 * (i % 2)) * t))
  }
}
