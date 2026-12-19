import { DirectionalLight, Group, Mesh, SphereGeometry } from 'three'
import { pitch } from '../src/layout'
import type { Bear } from '../src/sim'
import { animal } from '../src/scene/animals'
import { bee } from '../src/scene/bee'
import { daisy, makeFlower } from '../src/scene/flowers'
import { batch, studio } from '../src/scene/lighting'
import { ball, group, random } from '../src/scene/primitives'
import { createStall } from '../src/scene/stall'

// Position plants relative to the frame, keeping foreground and background
// at different depths so they catch the same sunlight as the characters.
function planting(parent: Group, x: number, y: number, z: number, size: number, kind: number) {
  const bush = group(parent, x, (y + Math.sin(pitch) * z) / Math.cos(pitch), z)
  bush.scale.setScalar(size)
  ball(bush, 0x71b54f, 0, -0.16, 0, 0.88, 0.55, 0.76)
  ball(bush, 0x60b759, 0, -0.68, 0, 0.81, 0.8, 0.76)
  for (let i = 0; i < 10; i++) {
    const ring = group(bush)
    ring.rotation.y = 0.63 * i
    ball(ring, i % 2 ? 0x5bbb64 : 0x91ce50, 0, 0.16, 0.5, 0.21, 0.41, 0.136).rotation.x =
      0.73 + 0.14 * (i % 3)
  }
  const plant = makeFlower(bush, kind).root
  plant.rotation.z = Math.sign(x) * 0.17
  const bloom = daisy(bush, 0.55)
  bloom.position.set(x > 0 ? 0.51 : -0.51, 0.54, 0.29)
  bloom.rotation.set(-0.67, -Math.sign(x) * 0.45, 0.13)
}

export function covers(canvas: HTMLCanvasElement) {
  const stage = studio(canvas)
  stage.setQuality('high')
  const rim = new DirectionalLight(0xffedb5, 2.85)
  rim.position.set(1, 0.6, -2.6)
  stage.scene.add(rim)
  const sphere = new SphereGeometry(1, 56, 38)
  let previous: Group | undefined
  return (name: string) => {
    if (previous) stage.scene.remove(previous)
    const set = new Group()
    previous = set
    const icon = name === 'yandex-icon'
    const tall = name === 'portrait'
    const wide = innerWidth > innerHeight
    const width = icon ? 2.89 : wide ? 5.69 : tall ? 3.63 : 3.92
    const height = (width * innerHeight) / innerWidth
    const z = icon ? 2.98 : tall ? 3.44 : wide ? 2.47 : 2.78
    const bear = animal('bear')
    const actor: Bear = {
      x: icon ? -0.36 : wide ? -0.84 : -0.44,
      z,
      yaw: 0.36,
      distance: 0.39,
      stride: 0.62,
      walking: true,
      phase: 'toCounter',
      progress: 0.4,
      target: 1,
      flower: 1,
    }
    bear.pose(actor, actor, 1.77, false, 0.39)
    const grip = bear.root.getObjectByName('bear-grip')!
    grip.scale.setScalar(1.32)
    grip.rotation.set(0.13, -actor.yaw, -0.43)
    set.add(bear.root)
    if (!icon) {
      const helper = bee()
      helper.root.scale.setScalar(wide ? 1 : 0.78)
      helper.pose(
        {
          phase: 'idle',
          flower: null,
          target: null,
          progress: 0,
          x: wide ? 1.1 : tall ? 0.47 : 0.7,
          z: 2.55,
          y: wide ? 1.48 : tall ? 2.4 : 2.17,
          yaw: -0.73,
        },
        1.03,
      )
      set.add(helper.root)
      const stall = createStall()
      stall.position.set(wide ? 1.89 : tall ? 0.76 : 0.55, 0, tall ? -0.54 : 0.1)
      stall.rotation.y = -0.29
      stall.scale.setScalar(tall ? 0.77 : 0.59)
      set.add(stall)
    }
    ball(set, 0x96d657, 0, -0.47, 0, 10, 0.44, 10)
    if (!icon) ball(set, 0xffdca2, 0.28, -0.32, 2.65, 3.8, 0.319, 11)
    const rng = random(571)
    for (let i = 0; i < 19; i++) {
      const x = i * 0.48 - 4.32
      ball(set, [0x6ab95a, 0x88c442, 0x92d557][i % 3], x, 0.53 + rng(), -2 - rng(), 0.86, 0.84, 0.95)
    }
    for (const s of [-1, 1]) {
      if (s < 0 || icon) planting(set, s * width * 0.52, height * 0.06, 0.6, 0.94, 0)
      if (!icon) {
        planting(set, s * width * 0.47, -height * 0.48, 4.86, 0.93, s < 0 ? 1 : 2)
        planting(set, s * width * 0.33, -height * 0.5 - 0.16, 5.76, 0.66, 0)
      }
    }
    // The small beads and ellipsoids on the game models fill hundreds of
    // pixels in print. Increase tessellation, preserving sculpted meshes.
    set.traverse((node) => {
      if (node instanceof Mesh && node.geometry instanceof SphereGeometry) {
        const { widthSegments } = node.geometry.parameters
        if (widthSegments === 12 || widthSegments === 24) node.geometry = sphere
      }
    })
    batch(set, false)
    stage.scene.add(set)
    stage.resize(width, height)
    stage.draw()
  }
}
