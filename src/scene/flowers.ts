import { Group, MathUtils, type Object3D } from 'three'
import { ball, group, rod } from './primitives'
import { branchFlower } from './branch-flowers'
import { onShopChange } from './theme'

export const smooth = MathUtils.smoothstep
const leaf = 0x8dbb36,
  stem = 0x729f30
const turn = Math.PI * 2

export function daisy(parent: Object3D, size = 1) {
  const flower = group(parent)
  flower.scale.setScalar(size)
  for (let i = 0; i < 6; i++) {
    const whorl = group(flower)
    whorl.rotation.z = (turn * i) / 6
    ball(whorl, 0xfffcf0, 0, 0.22, 0, 0.135, 0.187, 0.085).rotation.x = 0.15
  }
  ball(flower, 0xffba12, 0, 0, 0.075, 0.15, 0.15, 0.113)
  return flower
}

function forestFlower(crown: Group, kind: number) {
  const petals: Group[] = []
  if (kind === 0) {
    daisy(crown, 1.05)
  } else if (kind === 1) {
    ball(crown, 0xef5440, 0, 0.02, 0, 0.216, 0.258, 0.213)
    for (let i = 0; i < 5; i++) {
      const row = group(crown)
      row.rotation.y = (turn * i) / 5
      const axis = group(row, 0, -0.17, 0.064)
      ball(axis, i % 2 ? 0xff6547 : 0xff7754, 0, 0.218, 0.088, 0.193, 0.347, 0.129)
      petals.push(axis)
    }
  } else {
    for (const i of [-1, 0, 1]) {
      const axis = group(crown, 0, -0.46, 0)
      axis.rotation.z = i * 0.337
      if (i !== 0) axis.scale.setScalar(0.85)
      rod(axis, stem, [0, 0, 0], [0, 0.83, 0], 0.028)
      for (let k = 0; k < 4; k++) {
        const pair = group(axis, 0, 0.439 + k * 0.115, 0)
        pair.rotation.y = k * 0.76
        for (const s of [-1, 1])
          ball(
            pair,
            [0x9463cd, 0xa574ef, 0xba8eff, 0xd4adff][k],
            s * 0.06,
            0,
            0,
            0.085,
            0.118,
            0.089,
          ).rotation.z = -s * 0.48
      }
      ball(axis, 0xe2beff, 0, 0.864, 0, 0.077, 0.105, 0.08)
    }
  }
  return (open: number) => {
    if (kind === 0) crown.rotation.x = -0.24 - 0.53 * open
    petals.forEach((petal, i) => (petal.rotation.x = 0.051 + 0.113 * open + (i % 2) * 0.045))
  }
}

// All flowers share an origin at the base of the cut stem.
export function makeFlower(parent: Object3D, kind: number) {
  const root = group(parent)
  const greens = group(root)
  const stalk = group(root)
  const crown = group(root)
  rod(stalk, stem, [0, 0, 0], [0, 0.91, 0], 0.052)
  ball(stalk, stem, 0, 0, 0, 0.052, 0.054, 0.052)
  const leaves = [-1, 1].map((s) => {
    const axis = group(greens, 0, 0.2, 0)
    axis.rotation.y = s === -1 ? -0.22 : -0.3
    ball(axis, s === -1 ? leaf : 0x9bc63c, 0, 0.26, 0, 0.13, 0.31, 0.095)
    return axis
  })
  let unfurl = forestFlower(crown, kind)
  let opened = 1
  onShopChange(crown, (shop) => {
    crown.clear()
    crown.rotation.x = 0
    unfurl = shop ? branchFlower(crown, shop.flowers[kind]) : forestFlower(crown, kind)
    unfurl(opened)
  })
  function grow(t: number) {
    const shoot = smooth(t, 0, 0.22)
    const stretch = smooth(t, 0.23, 0.79)
    const open = smooth(t, 0.69, 0.97)
    root.visible = t > 0
    stalk.scale.y = 0.155 * shoot + 0.845 * stretch
    greens.position.y = -0.167 * (1 - stretch)
    greens.scale.setScalar(0.66 * shoot + 0.34 * stretch)
    leaves.forEach((g, i) => (g.rotation.z = (i === 0 ? 1 : -1) * (0.99 - 0.44 * stretch + 0.19 * i)))
    crown.visible = t > 0.4
    crown.position.y = 0.9 * stalk.scale.y
    crown.scale.setScalar(0.35 * smooth(t, 0.4, 0.7) + 0.65 * open)
    unfurl(open)
    opened = open
  }
  grow(1)
  return { root, grow }
}
