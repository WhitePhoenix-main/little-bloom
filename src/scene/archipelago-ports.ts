import { CylinderGeometry, Group, LatheGeometry, TorusGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ports } from '../mail-types'
import { ball, group, part, rod, shade, wood } from './primitives'

const cream = 0xfff0cc,
  walnut = 0x84472d,
  honey = 0xffc448,
  coral = 0xf15544,
  teal = 0x299e9c
const tau = Math.PI * 2
export const floor = 0.226

// A small family of moulds keeps the whole town in a handful of batches.
const block = new RoundedBoxGeometry(1, 1, 1, 1, 0.125)
const tower = new CylinderGeometry(0.82, 1, 1, 24)
const ring = new TorusGeometry(1, 0.084, 6, 24)
const jar = new LatheGeometry(
  [
    [0, 0],
    [0.61, 0],
    [0.98, 0.31],
    [1, 0.49],
    [0.86, 0.62],
    [0.543, 0.762],
    [0.521, 0.901],
    [0.694, 0.928],
    [0.7, 0.986],
    [0.492, 1],
    [0.368, 0.927],
    [0.336, 0.671],
    [0, 0.631],
  ].map(([r, y]) => new Vector2(r, y)),
  18,
)
function brick(p: Group, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const mesh = part(p, block, color, x, y, z)
  mesh.scale.set(w, h, d)
  return mesh
}
function tub(p: Group, color: number, y: number, r: number, h: number) {
  part(p, tower, color, 0, y, 0).scale.set(r, h, r)
}
function rim(p: Group, color: number, y: number, r: number) {
  const v = part(p, ring, color, 0, y, 0)
  v.rotation.x = -Math.PI / 2
  v.scale.setScalar(r)
}

export function daisy(p: Group, x: number, y: number, z: number, scale: number, color: number) {
  const head = group(p, x, y, z)
  head.scale.setScalar(scale)
  head.rotation.x = 0.461
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6
    ball(head, color, Math.sin(a) * 0.091, 0, Math.cos(a) * 0.091, 0.066, 0.052, 0.091).rotation.y = a
  }
  ball(head, honey, 0, 0.057, 0, 0.077, 0.059, 0.074)
}

function pier(p: Group, side: number) {
  const deck = group(p, 0.793 * side, -0.053, 0.297)
  for (let i = -2; i <= 2; i++) {
    const beam = part(deck, block, wood(i % 2 ? 0xe59a50 : 0xf5b462, true), i * 0.112, 0, 0)
    beam.scale.set(0.108, 0.077, 0.395)
  }
  for (const s of [-1, 1]) {
    const x = 0.223 * side,
      z = s * 0.161
    rod(deck, walnut, [x, -0.393, z], [x, 0.115, z], 0.05)
    rod(deck, cream, [x, 0.037, z], [x, 0.067, z], 0.055)
    ball(deck, 0xffc079, x, 0.114, z, 0.051, 0.021, 0.051)
  }
}

function letter(p: Group, x: number, y: number, z: number, size: number) {
  const sign = group(p, x, y, z)
  sign.scale.setScalar(size)
  sign.rotation.x = -0.838
  brick(sign, 0xbd4029, 0, 0, 0, 0.758, 0.527, 0.109)
  brick(sign, cream, 0, 0, 0.043, 0.697, 0.452, 0.087)
  for (const s of [-1, 1]) rod(sign, coral, [s * 0.319, 0.185, 0.092], [0, -0.038, 0.092], 0.023)
  ball(sign, 0xf5aa27, 0, -0.036, 0.123, 0.064, 0.061, 0.033)
}

function doorway(p: Group, x: number, z: number, paint: number) {
  const frame = group(p, x, 0, z)
  brick(frame, walnut, 0, 0.239, 0, 0.291, 0.483, 0.064)
  brick(frame, paint, 0, 0.232, 0.023, 0.24, 0.436, 0.06)
  brick(frame, 0x456553, 0, 0.325, 0.061, 0.154, 0.112, 0.026)
  ball(frame, honey, 0.068, 0.147, 0.072, 0.028, 0.031, 0.023)
  brick(frame, 0xf5bd74, 0, 0.028, 0.087, 0.367, 0.056, 0.177)
}

function cottage(p: Group, post: boolean) {
  const roof = post ? coral : teal
  const edge = post ? 0xcf4536 : 0x267d80
  const v = group(p, 0, 0, -0.031)
  shade(v, 0, 0.012, 0, 0.893, 0.73, 0.41)
  brick(v, 0xb77241, 0, 0.087, 0, 0.965, 0.164, 0.713)
  brick(v, post ? 0xffd791 : 0xf8be6f, 0, 0.391, 0, 0.92, 0.573, 0.674)
  brick(v, cream, 0, 0.638, 0, 0.951, 0.11, 0.731)
  for (const s of [-1, 1]) {
    const panel = group(v, 0, 0.805, s * 0.222)
    panel.rotation.x = 0.542 * s
    brick(panel, edge, 0, -0.037, 0, 1.128, 0.128, 0.597)
    for (let i = -3; i <= 3; i++)
      brick(panel, i % 2 ? roof : post ? 0xff7451 : 0x4abeb3, i * 0.156, 0.036, 0, 0.173, 0.087, 0.589)
    brick(v, 0xcb7941, s * 0.413, 0.361, 0.34, 0.087, 0.55, 0.067)
  }
  rod(v, roof, [-0.559, 0.965, 0], [0.559, 0.965, 0], 0.083)
  if (post) {
    for (const s of [-1, 1]) {
      brick(v, cream, s * 0.285, 0.346, 0.349, 0.186, 0.235, 0.061)
      brick(v, 0x439692, s * 0.285, 0.35, 0.386, 0.134, 0.184, 0.023)
      brick(v, cream, s * 0.285, 0.348, 0.403, 0.143, 0.024, 0.021)
    }
    doorway(v, 0, 0.356, teal)
    letter(v, 0, 0.989, 0.234, 0.956)
    const box = group(v, -0.582, 0, 0.24)
    brick(box, 0xb93339, 0, 0.061, 0, 0.217, 0.108, 0.188)
    brick(box, coral, 0, 0.237, 0, 0.203, 0.337, 0.182)
    ball(box, coral, 0, 0.391, 0, 0.106, 0.074, 0.093)
    brick(box, walnut, 0, 0.33, 0.097, 0.14, 0.037, 0.02)
    brick(box, cream, 0, 0.218, 0.092, 0.107, 0.079, 0.014)
  } else {
    brick(v, walnut, 0, 0.287, 0.349, 0.648, 0.513, 0.083)
    for (const x of [-0.154, 0.154]) {
      brick(v, 0x59aba0, x, 0.273, 0.394, 0.295, 0.451, 0.052)
      for (const row of [0, 1, 2]) brick(v, 0x328c84, x, 0.166 + row * 0.118, 0.421, 0.269, 0.017, 0.024)
    }
    parcel(v, -0.36, 0.017, 0.472, 0.248)
    parcel(v, -0.141, 0.017, 0.531, 0.195)
    const packageSign = group(v, 0, 0.997, 0.182)
    packageSign.rotation.set(-0.368, 0.346, 0.066)
    parcel(packageSign, 0, -0.193, 0, 0.471)
  }
}

function parcel(p: Group, x: number, y: number, z: number, s: number) {
  const box = group(p, x, y + s * 0.428, z)
  box.scale.setScalar(s)
  brick(box, 0xf4ac45, 0, 0, 0, 1, 0.856, 0.862)
  brick(box, coral, 0, 0, 0, 0.159, 0.887, 0.889)
  brick(box, coral, 0, 0, 0, 1.017, 0.883, 0.157)
  for (const side of [-1, 1])
    ball(box, 0xff644e, side * 0.116, 0.478, 0, 0.149, 0.081, 0.077).rotation.z = side * 0.437
}

function lighthouse(p: Group) {
  const v = group(p, 0, 0, 0.023)
  shade(v, 0, 0.012, 0, 0.719, 0.671, 0.41)
  tub(v, 0xb86440, 0.097, 0.436, 0.187)
  for (let i = 0; i < 3; i++) tub(v, i === 1 ? coral : cream, 0.26 + i * 0.227, 0.363 - i * 0.051, 0.279)
  doorway(v, 0, 0.283, coral)
  for (const s of [-1, 1]) {
    const window = group(v)
    window.rotation.y = s * 0.821
    brick(window, 0x417073, 0, 0.666, 0.257, 0.097, 0.14, 0.039)
  }
  tub(v, 0xab4433, 0.839, 0.367, 0.11)
  rim(v, 0xffbf55, 0.894, 0.314)
  tub(v, 0xffde6b, 1.024, 0.213, 0.252)
  for (let i = 0; i < 6; i++) {
    const x = 0.189 * Math.sin((i * tau) / 6),
      z = 0.189 * Math.cos((i * tau) / 6)
    rod(v, walnut, [x, 0.913, z], [x, 1.152, z], 0.018)
  }
  ball(v, coral, 0, 1.179, 0, 0.282, 0.151, 0.282)
  ball(v, honey, 0, 1.342, 0, 0.073, 0.082, 0.073)
}

function mill(p: Group, moving: Group) {
  shade(p, 0, 0.012, 0, 0.742, 0.694, 0.41)
  tub(p, 0xb7713e, 0.136, 0.383, 0.252)
  tub(p, cream, 0.459, 0.339, 0.627)
  doorway(p, 0, 0.301, teal)
  ball(p, teal, 0, 0.827, 0, 0.355, 0.258, 0.355)
  rim(p, 0x31796f, 0.763, 0.348)
  ball(p, honey, 0, 1.067, 0, 0.068, 0.094, 0.068)
  const face = group(moving, 0, 0.744, 0.377)
  face.rotation.x = -0.462
  const axle = group(face)
  for (let i = 0; i < 4; i++) {
    const blade = group(axle)
    blade.rotation.z = (tau * i) / 4
    rod(blade, walnut, [0, 0, 0], [0, 0.635, 0], 0.035)
    brick(blade, 0xe68c36, -0.092, 0.408, -0.01, 0.176, 0.448, 0.049)
    brick(blade, cream, -0.092, 0.411, 0.018, 0.119, 0.342, 0.023)
    brick(blade, coral, -0.091, 0.543, 0.031, 0.141, 0.064, 0.024)
  }
  ball(axle, 0xb96232, 0, 0, 0.034, 0.124, 0.124, 0.084)
  ball(axle, honey, 0, 0, 0.097, 0.075, 0.075, 0.058)
  return (time: number) => {
    axle.rotation.z = 0.538 - time * 0.735
  }
}

function garden(p: Group) {
  const glass = group(p, -0.026, 0, -0.064)
  shade(glass, 0, 0.012, 0, 0.891, 0.742, 0.41)
  brick(glass, 0xce7d3e, 0, 0.099, 0, 1.051, 0.18, 0.684)
  brick(glass, 0x66cfbb, 0, 0.364, 0, 0.986, 0.489, 0.621)
  for (let i = -2; i <= 2; i++) brick(glass, cream, i * 0.235, 0.382, 0.318, 0.041, 0.478, 0.045)
  for (const side of [-1, 1]) {
    const roof = group(glass, 0, 0.726, side * 0.178)
    roof.rotation.x = side * 0.57
    brick(roof, 0x80e5d7, 0, 0, 0, 1.128, 0.107, 0.449)
    for (let i = -2; i <= 2; i++) brick(roof, cream, 0.265 * i, 0.059, 0, 0.043, 0.045, 0.457)
    brick(glass, cream, 0, 0.604, side * 0.353, 1.159, 0.062, 0.059)
  }
  rod(glass, cream, [-0.574, 0.889, 0], [0.574, 0.889, 0], 0.046)
  daisy(glass, 0, 0.918, 0.169, 1.719, 0xff6590)
  for (let i = -2; i <= 2; i++) {
    const c = group(p, i * 0.211, 0, 0.42 - 0.018 * i * i)
    ball(c, 0x689c3a, 0, 0.112, 0, 0.103, 0.119, 0.097)
    daisy(c, 0, 0.237, 0, 0.765, i % 2 ? 0xfff4de : 0xff6383)
  }
}

function apiary(p: Group, moving: Group) {
  shade(p, 0, 0.012, 0, 0.861, 0.762, 0.41)
  for (const [x, z, s] of [
    [-0.439, 0.174, 0.67],
    [0.069, -0.137, 1.118],
    [0.417, 0.209, 0.548],
  ]) {
    const hive = group(p, x, 0, z)
    hive.scale.setScalar(s)
    tub(hive, 0xac622e, 0.067, 0.422, 0.133)
    for (let i = 0; i < 5; i++) {
      const r = 0.385 - 0.0122 * i * i
      ball(hive, i % 2 ? 0xffaf23 : 0xffce42, 0, 0.207 + 0.157 * i, 0, r, 0.134, r)
    }
    ball(hive, 0xaf6625, 0, 0.331, 0.358, 0.138, 0.141, 0.044)
    ball(hive, 0x613720, 0, 0.312, 0.384, 0.099, 0.111, 0.042)
    ball(hive, 0xe38322, 0, 0.203, 0.396, 0.175, 0.038, 0.079)
    daisy(hive, 0.066, 0.949, 0.04, 0.983, 0xfffaeb)
  }
  const bees = [0, 1].map(() => {
    const bee = group(moving)
    ball(bee, honey, 0, 0, 0, 0.087, 0.083, 0.131)
    ball(bee, 0x6f4531, 0, 0, -0.031, 0.091, 0.087, 0.048)
    for (const side of [-1, 1]) {
      ball(bee, 0x462e23, side * 0.032, 0.021, 0.116, 0.017, 0.018, 0.016)
      ball(bee, 0xebffff, side * 0.072, 0.073, -0.025, 0.074, 0.031, 0.054).rotation.z = side * 0.302
    }
    return bee
  })
  return (time: number) =>
    bees.forEach((bee, i) => {
      const a = time * 1.718 + i * 3.08
      bee.position.set(0.563 * Math.cos(a), 0.894 + 0.125 * Math.sin(a * 2.7), 0.437 * Math.sin(a))
      bee.rotation.y = -a
      bee.rotation.z = 0.205 * Math.sin(a * 8)
    })
}

function pottery(p: Group) {
  const kiln = group(p, 0.084, 0, -0.148)
  shade(p, 0, 0.012, 0, 0.869, 0.771, 0.41)
  ball(kiln, 0xe9754a, 0, 0.369, 0, 0.489, 0.524, 0.489)
  rim(kiln, 0xffae6c, 0.394, 0.477)
  tub(kiln, 0xc65839, 0.921, 0.211, 0.35)
  rim(kiln, 0xffae6c, 1.077, 0.208)
  ball(kiln, walnut, 0, 1.097, 0, 0.148, 0.014, 0.148)
  ball(kiln, 0x914128, 0, 0.263, 0.421, 0.281, 0.242, 0.085)
  ball(kiln, 0xff9f28, 0, 0.227, 0.467, 0.205, 0.168, 0.061)
  for (const [x, z, r, h, color] of [
    [-0.51, 0.193, 0.196, 0.521, teal],
    [-0.278, 0.459, 0.143, 0.281, 0x3e97c7],
    [0.296, 0.388, 0.16, 0.34, 0xda603d],
  ]) {
    const vase = group(p, x, 0, z)
    part(vase, jar, color).scale.set(r, h, r)
    rim(vase, cream, h * 0.464, r)
    ball(vase, 0x764a38, 0, h * 0.9, 0, r * 0.39, 0.013, r * 0.39)
    for (const s of [-1, 1]) {
      const handle = part(vase, ring, color, s * r * 0.908, h * 0.677, 0)
      handle.scale.set(0.291 * r, 0.146 * h, 0.457 * r)
    }
  }
}

export function portModels(fixed: Group, moving: Group) {
  const animate: ((time: number) => void)[] = []
  const lamps: Group[] = []
  for (const [i, [x, z]] of ports.entries()) {
    const dock = group(fixed, x, floor, z)
    const side = i === 4 || i === 5 ? -1 : 1
    pier(dock, side)
    const lot = group(dock, -0.056 * side, 0, 0.019)
    const actor = group(moving, x - 0.056 * side, floor, z + 0.019)
    lot.rotation.y = actor.rotation.y = [-0.082, 0.223, 0.201, -0.033, -0.237, -0.229, 0.139][i]
    if (i === 0 || i === 6) {
      cottage(lot, i === 0)
      if (i === 0)
        for (let k = 0; k < 6; k++) {
          const px = (k - 2.5) * 0.177
          ball(lot, 0x8e482f, px, 0.624, 0.472, 0.054, 0.054, 0.053)
          const light = group(lot, px, 0.632, 0.502)
          ball(light, 0xffef75, 0, 0, 0, 0.049, 0.048, 0.045)
          lamps.push(light)
        }
    }
    if (i === 1) garden(lot)
    if (i === 2) animate.push(apiary(lot, actor))
    if (i === 3) lighthouse(lot)
    if (i === 4) pottery(lot)
    if (i === 5) animate.push(mill(lot, actor))
  }
  return {
    show(wins: number) {
      lamps.forEach((lamp, i) => (lamp.visible = i < wins))
    },
    update(time: number) {
      for (const pose of animate) pose(time)
    },
  }
}
