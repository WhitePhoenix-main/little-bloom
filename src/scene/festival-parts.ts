import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Euler,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import { bevelledBlock } from './park-kit-block'
import { mat, texture } from './primitives'

export const tau = Math.PI * 2
export const pitch = 0.782
export const spacing = 2.43
export const depth = 2.82
export const ivory = 0xfff0cc,
  bronze = 0x9b472a,
  wood = 0xdf8c46,
  gold = 0xffb226
export const ribbons = [0xf8525a, 0x1bc5a8, 0x9f74f8]
export const sides = [-1, 1]
export const xOf = (i: number) => ((i % 3) - 1) * spacing
export const zOf = (i: number) => (Math.floor(i / 3) - 1) * depth

function jewel() {
  const s = new Shape()
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10,
      r = i % 2 ? 0.54 : 0.92
    const x = r * Math.sin(a),
      y = r * Math.cos(a)
    if (i) s.lineTo(x, y)
    else s.moveTo(x, y)
  }
  s.closePath()
  return new ExtrudeGeometry(s, {
    depth: 0.13,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.069,
    bevelThickness: 0.092,
  }).translate(0, 0, -0.065)
}
function crescent() {
  const s = new Shape()
  s.moveTo(0.617, 0.79)
  s.bezierCurveTo(-0.89, 1.8, -1.69, -0.893, -0.08, -1)
  s.bezierCurveTo(0.59, -1.049, 0.921, -0.526, 0.943, -0.315)
  s.bezierCurveTo(-0.34, -0.81, -0.618, 0.98, 0.617, 0.79)
  return new ExtrudeGeometry(s, {
    depth: 0.12,
    steps: 1,
    bevelSegments: 3,
    bevelSize: 0.052,
    bevelThickness: 0.07,
    curveSegments: 18,
  }).translate(0, 0, -0.06)
}
const glint = texture(64, (c) => {
  const mask = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [at, value] of [
    [0, 1],
    [0.31, 0.45],
    [0.64, 0.13],
    [1, 0],
  ])
    mask.addColorStop(at, `rgba(255,255,255,${value})`)
  c.fillStyle = mask
  c.fillRect(0, 0, 64, 64)
})
const addLight = new MeshBasicMaterial({
  transparent: true,
  map: glint,
  depthWrite: false,
  blending: AdditiveBlending,
  opacity: 0.61,
})
const softShade = new MeshBasicMaterial({ transparent: true, map: glint, depthWrite: false, opacity: 0.53 })
const sphere = new SphereGeometry(1, 14, 9)
const tiny = new SphereGeometry(1, 8, 5)
const box = bevelledBlock()
const cylinder = new CylinderGeometry(1, 1, 1, 20)
const ring = new TorusGeometry(1, 0.085, 6, 30)
const star = jewel(),
  moon = crescent()
const plane = new PlaneGeometry(2, 2)
const shadePlane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const spark = new MeshBasicMaterial()

// Local transforms are composed into the same few WebGL buffers for all
// programmes. Scenery is uploaded only on a change of venue or colours.
export function kit(root: Group, moving: boolean) {
  const position = new Vector3(),
    size = new Vector3(),
    orientation = new Quaternion(),
    rotation = new Euler()
  const basis = new Matrix4(),
    matrix = new Matrix4(),
    colour = new Color()
  const clay = mat(0xffffff)
  const all: InstancedMesh[] = []
  function anchor(x = 0, y = 0, z = 0, tilt = 0, spin = 0, roll = 0, scale = 1) {
    basis.compose(
      position.set(x, y, z),
      orientation.setFromEuler(rotation.set(tilt, spin, roll, 'YXZ')),
      size.setScalar(scale),
    )
  }
  function parts(geo: BufferGeometry, capacity: number, paint: Material = clay, cast = true) {
    const mesh = new InstancedMesh(geo, paint, capacity)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = cast && paint === clay
    mesh.receiveShadow = paint === clay
    mesh.setColorAt(0, colour)
    if (moving) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.instanceColor!.setUsage(DynamicDrawUsage)
    }
    if (paint === addLight) mesh.renderOrder = 2
    all.push(mesh)
    root.add(mesh)
    return (
      c: number,
      x: number,
      y: number,
      z: number,
      rx: number,
      ry = rx,
      rz = rx,
      tilt = 0,
      spin = 0,
      roll = 0,
    ) => {
      if (mesh.count >= capacity) throw Error('Festival part capacity')
      matrix
        .compose(
          position.set(x, y, z),
          orientation.setFromEuler(rotation.set(tilt, spin, roll, 'YXZ')),
          size.set(rx, ry, rz),
        )
        .premultiply(basis)
      mesh.setMatrixAt(mesh.count, matrix)
      mesh.setColorAt(mesh.count++, colour.setHex(c))
    }
  }
  const gem = parts(star, moving ? 100 : 48)
  const disk = parts(cylinder, 192)
  const lamp = parts(tiny, 400, spark)
  const halo = parts(plane, 160, addLight)
  const occlusion = parts(shadePlane, 108, softShade)
  const beam = parts(cylinder, 182, clay, false)
  function start() {
    for (const m of all) m.count = 0
    anchor()
  }
  function commit() {
    for (const m of all) {
      m.visible = !!m.count
      if (!m.visible) continue
      for (const a of [m.instanceMatrix, m.instanceColor!]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, m.count * a.itemSize)
        a.needsUpdate = true
      }
    }
  }
  function glow(x: number, y: number, z: number, r: number, c = gold) {
    halo(c, x, y, z, r, r, 1, -pitch)
  }
  function shade(x: number, y: number, z: number, rx: number, rz: number) {
    occlusion(0x371422, x, y, z, rx, rz, 1)
  }
  function starlet(x: number, y: number, z: number, r: number, c = ivory, angle = 0) {
    lamp(c, x, y, z, r * 0.2, r, r * 0.18, -pitch, 0, angle)
    lamp(c, x, y, z, r * 0.7, r * 0.22, r * 0.18, -pitch, 0, angle)
  }
  function string(
    c: number,
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    r: number,
  ) {
    const dx = x2 - x1,
      dy = y2 - y1,
      dz = z2 - z1
    const d = Math.hypot(dx, dy, dz)
    if (d > 0.0001)
      beam(c, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, r, d, r, Math.acos(dy / d), Math.atan2(dx, dz))
  }
  return {
    ball: parts(sphere, 245),
    bead: parts(tiny, 680, clay, false),
    bar: parts(box, 270),
    ring: parts(ring, 64),
    moon: parts(moon, 4),
    gem,
    disk,
    lamp,
    glow,
    shade,
    starlet,
    string,
    anchor,
    start,
    commit,
  }
}
export type Kit = ReturnType<typeof kit>
export function blossom(k: Kit, x: number, y: number, z: number, r: number, c: number, face = 0.63) {
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6
    const dx = Math.cos(a),
      dy = Math.sin(a)
    k.bead(
      c,
      x + dx * r * 0.57,
      y + dy * r * 0.57 * Math.cos(face),
      z - dy * r * 0.57 * Math.sin(face),
      r * 0.32,
      r * 0.466,
      r * 0.298,
      -face,
      0,
      a - Math.PI / 2,
    )
  }
  k.ball(gold, x, y + r * 0.13, z + r * 0.16, r * 0.37, r * 0.37, r * 0.28, -face)
}
export function knot(k: Kit, x: number, y: number, z: number, r: number, c: number) {
  for (const s of sides) {
    k.bead(c, x + s * 0.33 * r, y + 0.066 * r, z, 0.36 * r, 0.235 * r, 0.16 * r, 0, 0, s * 0.26)
    k.bar(
      c,
      x + s * 0.219 * r,
      y - 0.32 * r,
      z - 0.085 * r,
      0.218 * r,
      0.615 * r,
      0.069 * r,
      0.16,
      0,
      s * 0.45,
    )
  }
  k.bead(gold, x, y, z + 0.087 * r, 0.19 * r)
}
