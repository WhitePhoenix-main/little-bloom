import { CylinderGeometry, Group } from 'three'
import { ball, group, part } from './primitives'
import { makeFlower, smooth } from './flowers'

// Display the chosen varieties in a hand-tied bunch, then carry it to the boat.
// Payment and inventory have already been settled by the simulation.
export function parcel() {
  const root = new Group()
  const wrap = group(root)
  const paper = new CylinderGeometry(0.41, 0.14, 0.56, 16)
  part(wrap, paper, 0xffd69a, 0, 0.33, 0)
  for (const s of [-1, 1]) {
    const flap = part(wrap, paper, 0xffedb5, s * 0.106, 0.35, 0.01)
    flap.rotation.z = -s * 0.32
    flap.scale.set(0.73, 1.15, 0.88)
    ball(wrap, 0xf8625b, s * 0.137, 0.22, 0.269, 0.168, 0.104, 0.085).rotation.z = s * 0.32
    ball(wrap, 0xec5346, s * 0.096, 0.067, 0.214, 0.066, 0.192, 0.03).rotation.z = s * 0.41
  }
  ball(wrap, 0xff9461, 0, 0.22, 0.31, 0.093, 0.092, 0.078)
  const stems = Array.from({ length: 5 }, (_, i) => {
    const stem = group(root, 0, 0.14, i < 3 ? -0.054 : 0.127)
    return { stem, flowers: [0, 1, 2].map((n) => makeFlower(stem, n).root) }
  })
  let started = -Infinity
  function send(need: number[], time: number) {
    started = time
    const types = need.map((_, i) => i).filter((i) => need[i])
    const count = Math.min(
      5,
      need.reduce((sum, n) => sum + n, 0),
    )
    const pool = need.flatMap((n, i) => Array(Math.max(0, n - 1)).fill(i))
    stems.forEach(({ stem, flowers }, i) => {
      const kind = types[i] ?? pool[i - types.length]
      stem.visible = i < count
      flowers.forEach((f, j) => (f.visible = kind === j))
    })
  }
  function pose(time: number, portrait: boolean) {
    const t = time - started
    root.visible = t >= 0 && t < 2.1
    if (!root.visible) return
    const p = smooth(t, 0.72, 2.1),
      open = smooth(t, 0, 0.42)
    const rise = Math.sin(Math.PI * p)
    root.position.set(
      (portrait ? 2.21 : -4.54) * p,
      1.65 - 1.54 * p + rise * (portrait ? 1.1 : 0.58),
      (portrait ? 2.72 : 3.58) * (1 - p) + (portrait ? 8.33 : -4.38) * p,
    )
    root.rotation.set(-0.19, 0.15 * Math.sin(6 * t), -0.08 * Math.cos(t * 7))
    root.scale.setScalar(
      (0.35 + 0.93 * open + 0.16 * Math.sin(open * Math.PI)) * (1 - 0.6 * p) * (1 - smooth(p, 0.94, 1)),
    )
    stems.forEach(({ stem }, i) => {
      stem.rotation.z = [0.57, 0, -0.57, 0.32, -0.32][i] * open
      stem.rotation.x = i < 3 ? -0.125 : 0.38
      stem.scale.setScalar(i < 3 ? 1.06 : 0.86)
    })
  }
  return {
    root,
    send,
    pose,
    clear() {
      started = -Infinity
    },
  }
}
