import {
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Path,
  Shape,
  TorusGeometry,
  Vector2,
  type Object3D,
} from 'three'
import { ball, box, group, mat, part, random, shade, wood } from './primitives'
import { onShopChange } from './theme'
import { makeFlower, smooth } from './flowers'
import { bedDepth, bedWidth } from '../layout'
import { balance, type Bear, type Bed, type Bee } from '../sim'
import { rosette } from './decor'

function rounded<T extends Path>(path: T, w: number, h: number, r: number) {
  const x = w / 2,
    y = h / 2
  path.moveTo(x - r, y)
  path.lineTo(-x + r, y)
  path.quadraticCurveTo(-x, y, -x, y - r)
  path.lineTo(-x, -y + r)
  path.quadraticCurveTo(-x, -y, -x + r, -y)
  path.lineTo(x - r, -y)
  path.quadraticCurveTo(x, -y, x, -y + r)
  path.lineTo(x, y - r)
  path.quadraticCurveTo(x, y, x - r, y)
  return path
}
const rim = rounded(new Shape(), bedWidth - 0.084, bedDepth - 0.084, 0.247)
rim.holes.push(rounded(new Path(), bedWidth - 0.372, bedDepth - 0.372, 0.175))
const beam = new ExtrudeGeometry(rim, {
  depth: 0.168,
  bevelSize: 0.042,
  bevelThickness: 0.042,
  bevelSegments: 5,
  curveSegments: 9,
})
beam.rotateX(-Math.PI / 2)

const shackle = new TorusGeometry(0.112, 0.039, 10, 24)
const quarter = new Shape()
quarter.absarc(0, 0, 0.324, 0, Math.PI / 2, false)
quarter.absarc(0, 0, 0.089, Math.PI / 2, 0, true)
quarter.closePath()
const cap = new ExtrudeGeometry(quarter, {
  depth: 0.466,
  bevelSize: 0.019,
  bevelThickness: 0.024,
  bevelSegments: 3,
  curveSegments: 6,
})
cap.rotateX(-Math.PI / 2)

const drop = new LatheGeometry(
  [
    [0, -0.076],
    [0.042, -0.067],
    [0.069, -0.041],
    [0.078, -0.009],
    [0.074, 0.02],
    [0.053, 0.052],
    [0.023, 0.098],
    [0.006, 0.136],
    [0, 0.14],
  ].map(([r, y]) => new Vector2(r, y)),
  12,
)

function dew(parent: Group) {
  const drops = group(parent)
  const shines = [
    [-0.82, 0.212],
    [0.12, 0.644],
    [0.692, -0.56],
  ].map(([x, z]) => {
    const gem = group(drops, x, 0, z)
    part(gem, drop, 0xffbb1d)
    ball(gem, 0xfff5a8, -0.028, 0.015, 0.066, 0.016, 0.026, 0.008).rotation.z = -0.42
    const star = group(gem, 0.089, 0.136, 0)
    ball(star, 0xfffdcc, 0, 0, 0, 0.026, 0.107, 0.026)
    ball(star, 0xfffdcc, 0, 0, 0, 0.079, 0.026, 0.026)
    return { gem, star }
  })
  return (bed: Bed, time: number) => {
    drops.visible = bed.dew && bed.phase !== 'empty'
    if (!drops.visible) return
    // Float up with the shoots, in the gaps between the flower heads.
    const height = 0.672 + 0.865 * smooth(bed.progress, 0.09, 0.93)
    shines.forEach(({ gem, star }, i) => {
      const t = time * 4.8 + i * 2.15
      gem.position.y = height + 0.075 * Math.sin(t)
      gem.rotation.set(-0.37, -parent.rotation.y, 0.168 * Math.cos(t), 'YXZ')
      star.scale.setScalar(0.046 + 0.988 * Math.max(0, Math.sin(t * 1.35)) ** 3)
    })
  }
}

function planter(parent: Object3D) {
  const timber = group(parent)
  const oak = [wood(0xe8a250), wood(0xffbc67)]
  const aged = [wood(0xae8058), wood(0xc69b69)]
  const boards = oak.map((colour, i) => part(timber, beam, colour, 0, 0.05 + i * 0.244, 0))
  box(timber, 0x875032, 0, 0.26, 0, bedWidth - 0.24, 0.276, bedDepth - 0.23, 0.118)
  const rand = random(344)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const x = (i - 1.5) * 0.505,
        z = (j - 1) * 0.477
      ball(timber, i % 2 ? 0x935835 : 0x985e39, x, 0.342, z, 0.402, 0.102 + rand() * 0.015, 0.361)
    }
  for (let i = 0; i < 31; i++) {
    const x = rand() * 1.92 - 0.96,
      z = rand() * 1.31 - 0.655
    ball(timber, i % 3 === 0 ? 0xaf7042 : 0x794426, x, 0.439, z, 0.037, 0.018, 0.026)
  }
  shade(timber, 0, 0.014, 0, 2.1, 1.56, 0.45)
  const sod = group(timber)
  box(sod, 0x93b548, 0, 0.329, 0, bedWidth - 0.3, 0.332, bedDepth - 0.3, 0.153)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (0.5 + rand() * 0.45)
      const z = i * 0.337 - 0.558
      const grass = group(sod, x, 0.476, z)
      grass.rotation.y = rand() * 2.2
      for (const s of [-1, 0, 1]) {
        ball(
          grass,
          s === 0 ? 0xc1d644 : 0xaccd42,
          s * 0.07,
          0.047,
          0.02 * s,
          0.047,
          0.083 + rand() * 0.053,
          0.052,
        ).rotation.z = -s * 0.835
      }
    }
  }
  function lock(closed: boolean) {
    sod.visible = closed
    boards.forEach((board, i) => (board.material = closed ? aged[i] : oak[i]))
  }
  return { timber, lock }
}
function marker(parent: Object3D, kind: number) {
  const label = group(parent, 0, 0.41, 0)
  box(label, wood(0xf0af68, true), 0, 0.22, 0, 0.155, 0.52, 0.103, 0.044)
  const tile = group(label, 0, 0.716, 0)
  tile.rotation.x = -0.406
  tile.rotation.z = 0.084
  box(tile, wood(0xf4af57), 0, 0, -0.045, 1.012, 0.936, 0.161, 0.08)
  box(tile, 0xffefd0, 0, 0, 0.014, 0.934, 0.863, 0.132, 0.066)
  const flower = makeFlower(tile, kind).root
  flower.scale.setScalar(0.556)
  flower.position.set(0, -0.336, 0.125)
  flower.rotation.z = -0.194
  if (kind === 0) flower.rotation.x = -0.138
  const padlock = group(tile, 0.385, 0.276, 0.229)
  padlock.rotation.z = -0.18
  part(padlock, shackle, 0x775043, 0, 0.103, 0)
  box(padlock, 0xffbf36, 0, -0.025, 0, 0.375, 0.29, 0.145, 0.061)
  ball(padlock, 0x6a3924, 0, -0.007, 0.071, 0.047, 0.047, 0.014)
  box(padlock, 0x6a3924, 0, -0.057, 0.072, 0.054, 0.084, 0.024, 0.01)
  return { label, padlock }
}

function trim(parent: Group, index: number) {
  const band = part(parent, beam, [0x85d7a8, 0xff876f, 0xbb95f1][index], 0, 0.218, 0)
  band.scale.set(1.015, 0.451, 1.022)
  const paint = band.material
  let local = false
  onShopChange(band, (shop) => {
    local = !!shop
    band.material = shop ? mat(shop.flowers[index].color) : paint
  })
  const badge = group(parent, 0, 0.271, bedDepth / 2 + 0.033)
  badge.rotation.x = -0.231
  ball(badge, 0xffbd3d, 0, 0, 0, 0.229, 0.229, 0.085)
  ball(badge, 0xbb793c, 0, 0, 0.035, 0.203, 0.203, 0.07)
  rosette(group(badge, 0, 0, 0.109), 0.168, [0xfff9e9, 0xff8261, 0xd4adff][index])
  const brass = group(parent)
  const vines = group(parent)
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const hinge = group(brass, x * (bedWidth / 2 - 0.289), 0.036, z * (bedDepth / 2 - 0.289))
      hinge.rotation.y = Math.atan2(-z, x) - Math.PI / 4
      part(hinge, cap, 0xffbf39)
      ball(hinge, 0xffe786, 0.14, 0.488, -0.14, 0.065, 0.037, 0.065)
    }
    const vine = group(vines, x * 0.432, 0.256, bedDepth / 2 + 0.05)
    for (let i = 0; i < 3; i++) {
      ball(
        vine,
        i % 2 ? 0xa5df69 : 0x73c770,
        x * (i * 0.199 - 0.135),
        i % 2 ? 0.054 : -0.026,
        0,
        0.126,
        0.061,
        0.041,
      ).rotation.z = x * (i % 2 ? 0.54 : -0.35)
    }
    rosette(group(vine, 0.359 * x, 0.014, 0.025), 0.113, 0xfff8e2)
  }
  return (level: number, pop: number) => {
    band.visible = local || level >= 2
    badge.visible = level >= 3
    brass.visible = level >= 4
    vines.visible = level >= 5
    badge.scale.setScalar(pop)
  }
}
export function growBed(index: number) {
  const root = new Group()
  const { timber, lock } = planter(root)
  const { label: seed, padlock } = marker(root, index)
  const paint = trim(root, index)
  const shimmer = dew(root)
  const plants = [
    [0.85, 0],
    [-0.65, -0.379],
    [-0.54, 0.383],
    [0.068, -0.417],
    [0.162, 0.395],
  ].map(([x, z]) => {
    const flower = makeFlower(root, index)
    flower.root.position.set(x, 0.45, z)
    shade(timber, x, 0.456, z, 0.351, 0.257, 0.41)
    return flower
  })
  let last = -1,
    lastLevel = -1,
    changed = -1
  function pose(bed: Bed, worker: Bear, time: number, hover: boolean, helper?: Bee, cut = false) {
    const closed = bed.level === 0
    if (bed.level !== lastLevel) {
      if (lastLevel >= 0) changed = time
      lock(closed)
      padlock.visible = closed
      lastLevel = bed.level
    }
    const spring = smooth(time - changed, 0, 0.42)
    const pop = 1 + 0.17 * Math.sin(2 * Math.PI * spring) * (1 - spring)
    paint(bed.level, pop)
    timber.scale.y = pop
    shimmer(bed, time)
    // At contact the main stem switches to the worker. Other blooms settle into the soil.
    // A worker waiting at the planter with a cut flower no longer controls the next crop.
    const picker =
      helper?.phase === 'pick' && helper.target === index && helper.progress < 1 ? helper : worker
    const picking = picker.phase === 'pick' && picker.target === index && picker.progress < 1
    const gathering = picking && bed.phase === 'ready' && picker.progress < balance.contact
    const reveal = picking ? smooth(picker.progress, balance.contact, 1) : 1
    seed.visible = closed || bed.phase === 'empty'
    seed.rotation.y = -root.rotation.y
    seed.scale.setScalar(reveal * pop * (closed ? 0.91 : 1) * (hover ? 1.09 : 1))
    seed.position.y = 0.414 + (closed ? 0 : 0.023 * Math.sin(time * 2.35 + index)) + (hover ? 0.064 : 0)
    const p = closed ? 0 : bed.progress
    plants.forEach(({ root, grow }, i) => {
      if (p !== last) grow(Math.max(0, p - Math.sin(i * 0.65) * 0.05))
      if (p === 1 && i) root.visible = !cut
      root.rotation.y = seed.rotation.y
      root.rotation.z =
        (0.038 * Math.sin(time * 2.31 + i * 3) + 0.052 * Math.cos(i * 5)) *
        (gathering ? 1 - smooth(picker.progress, 0, balance.contact) : 1)
      if (i)
        root.scale.setScalar(
          (0.81 + 0.033 * (bed.level - 1) + 0.085 * Math.sin(i * 12)) *
            (gathering ? 1 - smooth(picker.progress, 0.3, balance.contact) : 1) *
            pop,
        )
    })
    last = p
  }
  return { root, pose }
}
