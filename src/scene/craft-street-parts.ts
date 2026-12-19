import { CylinderGeometry, Group, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ball, group, part, rod } from './primitives'

// The town reuses moulds across all six plots for instancing.
export const cream = 0xfff0cc,
  gold = 0xffb521,
  walnut = 0x874325,
  oak = 0xc0773a,
  pine = 0xf0af5d,
  leaf = 0x65b449,
  coral = 0xfa5e49,
  teal = 0x32b6ad,
  violet = 0xa876db
export const tau = Math.PI * 2
const board = new RoundedBoxGeometry(1, 1, 1, 1, 0.14)
const bud = new SphereGeometry(1, 7, 5)
const rim = new TorusGeometry(1, 0.118, 6, 18)
const potShape = new LatheGeometry(
  [
    [0, 0],
    [0.5, 0],
    [0.84, 0.12],
    [1, 0.34],
    [1, 0.46],
    [0.9, 0.58],
    [0.62, 0.73],
    [0.58, 0.85],
    [0.67, 0.88],
    [0.69, 0.975],
    [0.58, 1],
    [0.48, 0.961],
    [0.44, 0.764],
    [0, 0.681],
  ].map(([r, y]) => new Vector2(r, y)),
  16,
)
const taper = new CylinderGeometry(0.79, 1, 1, 16)

export function beam(p: Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const mesh = part(p, board, c, x, y, z)
  mesh.scale.set(w, h, d)
  return mesh
}
export function tuft(p: Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  if (Math.max(w, h, d) > 0.176) return ball(p, c, x, y, z, w, h, d)
  const mesh = part(p, bud, c, x, y, z)
  mesh.scale.set(w, h, d)
  mesh.castShadow = false
  return mesh
}
export function hoop(p: Group, c: number, x: number, y: number, z: number, r: number) {
  const mesh = part(p, rim, c, x, y, z)
  mesh.scale.setScalar(r)
  mesh.rotation.x = Math.PI / 2
  return mesh
}
export function cup(p: Group, c: number, x: number, y: number, z: number, r: number, h: number) {
  const mesh = part(p, taper, c, x, y + h * 0.5, z)
  mesh.rotation.z = Math.PI
  mesh.scale.set(r, h, r)
  return mesh
}
export function jar(p: Group, c: number, x: number, y: number, z: number, r: number, h: number) {
  part(p, potShape, c, x, y, z).scale.set(r, h, r)
  hoop(p, cream, x, y + h * 0.504, z, 0.946 * r)
  hoop(p, gold, x, y + h * 0.931, z, 0.645 * r)
}

export function daisy(p: Group, c: number, x: number, y: number, z: number, s: number) {
  const bloom = group(p, x, y, z)
  bloom.rotation.x = 0.704
  bloom.scale.setScalar(s)
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6
    tuft(bloom, c, 0.122 * Math.sin(a), 0, 0.122 * Math.cos(a), 0.081, 0.069, 0.118).rotation.y = a
  }
  tuft(bloom, gold, 0, 0.063, 0, 0.096, 0.073, 0.096)
  return bloom
}
export function buds(p: Group, x: number, y: number, z: number, s = 1) {
  const flowers = group(p, x, y, z)
  flowers.scale.setScalar(s)
  for (let i = -1; i <= 1; i++) {
    const stem = group(flowers, i * 0.071, 0, 0.063 * Math.abs(i))
    stem.rotation.z = -0.242 * i
    const h = i ? 0.42 : 0.595
    rod(stem, leaf, [0, -0.071, 0], [0, h, 0], 0.033)
    tuft(stem, i === 0 ? 0xff8277 : coral, 0, h, 0, 0.147, 0.207, 0.142)
    for (const side of [-1, 1]) {
      tuft(stem, i === 0 ? coral : 0xf5443e, side * 0.073, h, 0.065, 0.088, 0.183, 0.093).rotation.z =
        side * -0.318
      tuft(stem, i === 0 ? 0x63ac42 : 0x9aca3f, side * 0.09, 0.207, 0.058, 0.081, 0.215, 0.066).rotation.z =
        side * -0.671
    }
  }
  return flowers
}
export function basket(p: Group, x: number, y: number, z: number, s = 1) {
  const pot = group(p, x, y, z)
  pot.scale.setScalar(s)
  cup(pot, pine, 0, 0, 0, 0.295, 0.393)
  hoop(pot, cream, 0, 0.375, 0, 0.29)
  buds(pot, 0, 0.347, 0, 0.963)
}
export function candle(p: Group, x: number, y: number, z: number, c: number, h: number, r: number) {
  rod(p, c, [x, y, z], [x, y + h, z], r)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    tuft(
      p,
      cream,
      x + 0.884 * r * Math.sin(a),
      y + h - r * 0.283,
      z + 0.884 * r * Math.cos(a),
      0.439 * r,
      (i % 2 ? 0.54 : 0.87) * r,
      0.439 * r,
    )
  }
  tuft(p, cream, x, y + h, z, r, r * 0.361, r)
  rod(p, walnut, [x, y + h, z], [x, y + h + r * 0.825, z], r * 0.094)
  const flame = group(p, x, y + h + r * 0.625, z)
  flame.userData.glow = 0.898
  tuft(flame, 0xff8421, 0, r * 0.415, 0, r * 0.639, r * 1.1, r * 0.61)
  tuft(flame, 0xfff779, 0, r * 0.585, r * 0.34, r * 0.42, r * 0.816, r * 0.406)
  return flame
}
export function flags(p: Group, c: number, x: number, y: number, z: number) {
  const f = group(p, x, y, z)
  beam(f, c, 0, -0.128, 0, 0.29, 0.26, 0.061)
  beam(f, c, 0, -0.238, 0, 0.201, 0.201, 0.04).rotation.z = 0.785
  return f
}
