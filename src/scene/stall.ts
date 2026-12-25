import * as THREE from 'three'
import { branchFlower } from './branch-flowers'
import { crest } from './branch-props'
import { shopTheme } from './theme'
import { ball, box, group, part, rod, shade, wood } from './primitives'

const stripeWidth = 0.61
const cream = 0xfff0d7
const coral = 0xff8261
const honey = 0xffbf76

// Each stripe is a thick ribbon. Sweep its rounded section down the roof,
// roll over the front edge, then turn the same section around a semicircle.
function makeStripe() {
  const radius = stripeWidth / 2 - 0.001
  const bevel = 0.021
  const half = 0.055
  const profile = []
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 3; i++) {
      const a = ((sign * Math.PI) / 2) * (sign < 0 ? 1 - i / 3 : i / 3)
      const nx = Math.cos(a),
        nt = Math.sin(a)
      profile.push({ x: radius - bevel + bevel * nx, t: sign * (half - bevel) + bevel * nt, nx, nt })
    }
  }
  const mirrored = profile
    .slice()
    .reverse()
    .map((p) => ({ ...p, x: -p.x, nx: -p.nx }))
  const section = [...mirrored, ...profile, mirrored[0]]
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = []
  function vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
  }
  function connect(width: number) {
    const start = positions.length / 3 - 2 * width
    for (let i = start; i < start + width - 1; i++) {
      indices.push(i, i + 1, i + width, i + 1, i + width + 1, i + width)
    }
  }
  const pitch = 0.126
  const curl = 0.13
  const centerY = 2.795,
    centerZ = 0.73
  function row(y: number, z: number, a: number) {
    const c = Math.cos(a),
      s = Math.sin(a)
    for (const p of section) vertex(p.x, y + p.t * c, z + p.t * s, p.nx, p.nt * c, p.nt * s)
    if (positions.length > 3 * section.length) connect(section.length)
  }
  row(centerY + curl * Math.cos(pitch) + 1.4 * Math.tan(pitch), centerZ + curl * Math.sin(pitch) - 1.4, pitch)
  for (let i = 0; i <= 8; i++) {
    const a = pitch + ((Math.PI / 2 - pitch) * i) / 8
    row(centerY + curl * Math.cos(a), centerZ + curl * Math.sin(a), a)
  }
  const y = 2.45 + radius,
    z = centerZ + curl
  row(y, z, Math.PI / 2)

  const cap = [{ x: 0, t: -half, nx: 0, nt: -1 }, ...profile, { x: 0, t: half, nx: 0, nt: 1 }]
  for (let i = 0; i <= 20; i++) {
    const c = Math.cos((Math.PI * i) / 20),
      s = Math.sin((Math.PI * i) / 20)
    for (const p of cap) vertex(c * p.x, y - s * p.x, z + p.t, c * p.nx, -s * p.nx, p.nt)
    if (i) connect(cap.length)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2),
  )
  geometry.setIndex(indices)
  return geometry
}

function daisy(parent: THREE.Object3D, r: number) {
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5
    const petal = ball(
      parent,
      0xfff9e9,
      -Math.sin(a) * r * 0.55,
      Math.cos(a) * r * 0.55,
      0,
      r * 0.379,
      r * 0.48,
      r * 0.204,
    )
    petal.rotation.z = a
  }
  ball(parent, 0xffbd19, 0, 0, r * 0.18, r * 0.36, r * 0.36, r * 0.23)
}

// All stores share one mould for the sign, the cloth and the two jugs.
const stripe = makeStripe()
const sign = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(-2.093, 0)
  shape.lineTo(2.093, 0)
  shape.lineTo(2.093, 0.135)
  shape.quadraticCurveTo(2.093, 0.398, 1.79, 0.398)
  shape.lineTo(0.885, 0.398)
  shape.bezierCurveTo(0.57, 0.98, -0.57, 0.98, -0.885, 0.398)
  shape.lineTo(-1.79, 0.398)
  shape.quadraticCurveTo(-2.093, 0.398, -2.093, 0.135)
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.255,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 4,
    curveSegments: 20,
  })
})()

function canopy(stall: THREE.Group) {
  const color = shopTheme()?.color ?? coral
  for (let i = -3; i <= 3; i++) {
    part(stall, stripe, i % 2 ? color : cream, i * stripeWidth, 0, 0)
  }
  part(stall, sign, wood(0xe59a50), 0, 2.98, -0.794)
  const emblem = group(stall, 0, 3.502, -0.41)
  emblem.rotation.x = -0.085
  emblem.scale.setScalar(0.438)
  if (shopTheme()) crest(emblem)
  else daisy(emblem, 1)
}

// A seedling crate marks the garden workbench. Checkout lives in the shop.
export function seedlings(stall: THREE.Group) {
  const boxwood = group(stall, -1.34, 1, 0.42)
  shade(boxwood, 0, 0.003, 0, 0.59, 0.46, 0.44)
  box(boxwood, wood(0xb46930), 0, 0.16, 0, 0.89, 0.32, 0.58, 0.06)
  box(boxwood, 0x68422c, 0, 0.32, 0, 0.81, 0.08, 0.5, 0.05)
  for (const z of [-0.28, 0.28]) {
    for (const y of [0.09, 0.265]) box(boxwood, wood(0xf6bb68), 0, y, z, 0.95, 0.155, 0.065, 0.025)
    for (const x of [-0.38, 0.38]) box(boxwood, 0xe19346, x, 0.18, z, 0.1, 0.39, 0.1, 0.025)
  }
  for (const side of [-1, 0, 1]) {
    const x = side * 0.24,
      y = side ? 0.53 : 0.68
    rod(boxwood, 0x588f37, [x, 0.32, 0], [x, y, 0], 0.023)
    for (const d of [-1, 1])
      ball(boxwood, d === 1 ? 0xb6df51 : 0x7dba32, x + d * 0.085, y, 0, 0.135, 0.075, 0.06).rotation.z =
        d * 0.62
  }
}

const jug = (() => {
  const outline = [
    [0, 0],
    [0.114, 0],
    [0.153, 0.013],
    [0.184, 0.055],
    [0.204, 0.12],
    [0.198, 0.195],
    [0.163, 0.266],
    [0.169, 0.276],
    [0.19, 0.288],
    [0.195, 0.325],
    [0.182, 0.341],
    [0.155, 0.341],
    [0.146, 0.327],
    [0.14, 0.253],
    [0, 0.243],
  ]
  return new THREE.LatheGeometry(
    outline.map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  )
})()

function bouquet(stall: THREE.Group, tulips: boolean) {
  const vase = group(stall, tulips ? -1.08 : 1.18, 1.154, -0.068)
  shade(vase, 0, 0.003, 0, 0.43, 0.38, 0.62)
  part(vase, jug, honey)
  if (tulips) {
    const handle = new THREE.TorusGeometry(0.091, 0.032, 8, 24)
    part(vase, handle, honey, 0.198, 0.18, 0)
  }

  for (const i of [-1, 0, 1]) {
    const x = i * 0.194
    const y = (tulips ? 0.572 : 0.547) + (i === 0 ? 0.074 : -i * 0.019)
    const z = i ? 0.069 : -0.061
    rod(vase, 0x709a33, [x * 0.16, 0.233, 0], [x, y, z], 0.025)
    const leaf = ball(vase, 0x93bd37, i * 0.167, 0.416, -z, 0.064, 0.176, 0.062)
    leaf.rotation.z = i * -0.99
    const bloom = group(vase, x, y, z)
    bloom.rotation.z = -i * 0.465
    const shop = shopTheme()
    if (shop) {
      bloom.scale.setScalar(0.375)
      branchFlower(bloom, shop.flowers[i === 0 ? 2 : tulips ? 1 : 0])(1)
      continue
    }
    if (!tulips) {
      bloom.rotation.x = -0.53
      daisy(bloom, 0.148)
      continue
    }
    for (let n = 0; n < 4; n++) {
      const axis = group(bloom)
      axis.rotation.y = (Math.PI * n) / 2 + 0.25
      ball(axis, 0xff7052, 0, 0, 0.056, 0.091, 0.135, 0.062).rotation.x = 0.29
    }
  }
}

export function createStall(): THREE.Group {
  const stall = new THREE.Group()
  stall.name = 'Flower stall'
  const boards = [wood(0xdf9249, true), wood(0xe69d51, true)]
  const paint = shopTheme()
  const planks = paint
    ? [
        wood(paint.color, true),
        wood(new THREE.Color(paint.color).lerp(new THREE.Color(cream), 0.087).getHex(), true),
      ]
    : boards
  shade(stall, 0, 0.01, 0, 2.91, 1.24, 0.37)
  box(stall, wood(0xb47036, true), 0, 0.416, 0, 3.97, 0.832, 1.47, 0.068)
  for (let i = 0; i < 10; i++) {
    box(stall, planks[i % 2], (i - 4.5) * 0.4, 0.414, 0.705, 0.399, 0.825, 0.147, 0.027)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      box(stall, planks[i % 2], side * 1.933, 0.414, (i - 1.5) * 0.35 - 0.062, 0.148, 0.825, 0.351, 0.028)
    }
    box(stall, boards[1], side * 1.876, 1.955, -0.399, 0.291, 2.1, 0.83, 0.064)
  }
  box(stall, wood(0xc7813e, true), 0, 2.075, -0.705, 3.74, 2.18, 0.199, 0.043)
  box(stall, wood(0xedac61), 0, 0.899, 0, 4.114, 0.202, 1.66, 0.078)
  box(stall, wood(0xe79d50), 0, 1.075, -0.238, 3.55, 0.158, 0.885, 0.052)
  seedlings(stall)
  bouquet(stall, true)
  bouquet(stall, false)
  canopy(stall)
  return stall
}
