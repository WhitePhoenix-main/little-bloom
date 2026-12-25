import { Group, MeshBasicMaterial } from 'three'
import { ball, group, random } from './primitives'
import { landmark } from './branch-props'
import { shopIndex } from './theme'

// The tangent of the flight path steers the thorax. Each wing hinges separately
// from its root, with the smaller lobes following the same downstroke.
export function meadow() {
  const root = new Group()
  const poseLandmark = landmark(root)
  const insect = group(root)
  ball(insect, 0x964828, 0, 0, 0, 0.033, 0.036, 0.129)
  ball(insect, 0x7d4329, 0, 0.006, 0.1, 0.043, 0.041, 0.045)
  const wings = [-1, 1].map((s) => {
    const wing = group(insect)
    ball(wing, 0xff884e, s * 0.119, 0, 0.063, 0.125, 0.028, 0.101).rotation.y = -s * 0.48
    ball(wing, 0xffb338, s * 0.098, 0.004, -0.078, 0.086, 0.025, 0.077)
    ball(wing, 0xffedac, s * 0.161, 0.023, 0.091, 0.04, 0.011, 0.04)
    return wing
  })
  const rand = random(53)
  const motes = Array.from({ length: 16 }, () => {
    const light = new MeshBasicMaterial({ color: 0xfff9c2, transparent: true, depthWrite: false })
    const dot = ball(root, light, 0, 0, 0, 0.016, 0.016, 0.016)
    return { dot, light, x: rand() - 0.5, z: rand() - 0.5, phase: rand(), speed: 0.076 + rand() * 0.083 }
  })
  function pose(t: number, portrait: boolean) {
    poseLandmark(t, portrait)
    insect.visible = shopIndex < 0
    const s = t * 0.96
    const radius = portrait ? 0.469 : 0.57
    insect.position.set(
      (portrait ? -2.54 : -5.05) + radius * Math.sin(s),
      0.639 + 0.27 * Math.cos(1.38 * s) + 0.076 * Math.sin(5.41 * s),
      (portrait ? -0.52 : -0.081) + 0.72 * Math.sin(2 * s),
    )
    insect.rotation.set(
      -0.23,
      Math.atan2(radius * Math.cos(s), 1.44 * Math.cos(2 * s)),
      0.21 * Math.sin(s),
      'YXZ',
    )
    const lift = 0.56 + 0.72 * Math.sin(t * 35) + 0.115 * Math.sin(t * 17)
    wings[0].rotation.z = -lift
    wings[1].rotation.z = lift
    for (const { dot, light, x, z, phase, speed } of motes) {
      const age = (t * speed + phase) % 1
      dot.position.set(
        x * (portrait ? 6 : 11) + 0.188 * Math.sin(5 * age + phase),
        0.34 + 2.03 * age,
        z * (portrait ? 15 : 9),
      )
      light.opacity = 0.85 * Math.sin(Math.PI * age) ** 2
    }
  }
  return { root, pose }
}
