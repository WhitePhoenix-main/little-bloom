import { CylinderGeometry, Group, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ball, group, part } from './primitives'

// Shared shapes for the garden, counter props and bouquet ornaments.
export const cream = 0xfff0cc,
  gold = 0xffb521,
  walnut = 0x874325,
  oak = 0xc0773a,
  pine = 0xf0af5d,
  coral = 0xfa5e49,
  teal = 0x32b6ad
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
