import {
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeFlower } from './flowers'
import { ball, box, detail, group, mat, part, rod, wood } from './primitives'

// Keep the blossoms and raised markings facing the camera, despite the depth of the tray.
export const incline = 1.05
export const wind = '^>v<'
export const blooms = 'dtl123'
const tau = 2 * Math.PI

// Each small sculpture is rigid. Bake the local transforms and individual
// colours once so even a whole board of lavender needs only one draw.
function sculpture(build: (root: Group) => void) {
  const root = new Group()
  build(root)
  root.updateMatrixWorld()
  const parts: BufferGeometry[] = []
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return
    const shape = detail(node.geometry, true).clone().applyMatrix4(node.matrixWorld)
    const rgb = new Float32Array(shape.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) node.material.color.toArray(rgb, i)
    shape.setAttribute('color', new Float32BufferAttribute(rgb, 3))
    shape.deleteAttribute('uv')
    parts.push(shape)
  })
  return mergeGeometries(parts)
}

function stroke(parent: Group, points: number[][], width: number, colour: number) {
  const path = new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0)))
  part(parent, new TubeGeometry(path, 26, width, 8), colour)
  for (const [x, y] of [points[0], points[points.length - 1]])
    ball(parent, colour, x, y, 0, width, width, width)
}

function leaf(root: Group) {
  const blade = group(root, 0, 0.02, 0)
  blade.rotation.y = -0.83
  for (const s of [-1, 1]) {
    ball(blade, s === 1 ? 0x73b650 : 0x6bb15c, s * 0.053, 0, -0.026, 0.097, 0.038, 0.196).rotation.set(
      0,
      -s * 0.26,
      0.21 * s,
    )
  }
  rod(blade, 0xb5d85e, [0, 0.045, -0.129], [0, 0.053, 0.231], 0.014)
  ball(blade, 0xd9f9b9, -0.083, 0.052, -0.06, 0.037, 0.03, 0.039)
}

function stone(root: Group) {
  const rock = ball(root, 0x8e8894, 0.003, 0.132, 0.015, 0.376, 0.265, 0.312)
  rock.rotation.set(0.13, 0.47, 0.23)
  ball(root, 0x676272, 0.226, 0.066, 0.247, 0.163, 0.127, 0.132)
  ball(root, 0xb7afad, -0.254, 0.064, 0.19, 0.143, 0.114, 0.124)
  ball(root, 0xa39ca3, 0.259, 0.076, -0.17, 0.132, 0.127, 0.136)
  for (let i = 0; i < 3; i++)
    ball(root, 0x6a9553, -0.29 - 0.046 * i, 0.07, -0.14 + 0.078 * i, 0.044, 0.112, 0.056).rotation.z =
      0.3 + i * 0.45
}

function flower(root: Group, index: number) {
  const plant = makeFlower(root, index).root
  // The flowers in the shop are viewed in profile. Fan their stems across
  // the top of each leaf and tilt the open daisy a little less than the buds.
  plant.position.set(0, 0.027, 0.387)
  plant.scale.setScalar(index === 0 ? 0.72 : index === 1 ? 0.733 : 0.611)
  plant.scale.y *= index === 0 ? 0.749 : index === 1 ? 0.783 : 0.815
  plant.rotation.x = index === 0 ? -0.61 : -0.84
}

const numerals = [
  [
    [-0.084, 0.086],
    [0.008, 0.148],
    [0.012, -0.15],
  ],
  [
    [-0.095, 0.076],
    [-0.072, 0.124],
    [0, 0.151],
    [0.075, 0.129],
    [0.09, 0.066],
    [0.048, 0.003],
    [-0.093, -0.131],
    [-0.058, -0.149],
    [0.096, -0.149],
  ],
  [
    [-0.09, 0.111],
    [-0.02, 0.149],
    [0.068, 0.133],
    [0.09, 0.077],
    [0.06, 0.026],
    [-0.016, 0.004],
    [0.063, -0.018],
    [0.097, -0.076],
    [0.061, -0.139],
    [-0.027, -0.149],
    [-0.097, -0.108],
  ],
]

function numbered(root: Group, n: number) {
  const face = group(root, 0, 0.213, 0.121)
  face.rotation.x = -incline
  for (let i = 0; i < 8; i++) {
    const petal = group(face)
    petal.rotation.z = (i * tau) / 8
    ball(petal, i % 2 ? 0xff6480 : 0xff86a4, 0, 0.276, 0, 0.116, 0.127, 0.101)
  }
  ball(face, 0xffead0, 0, 0, 0.05, 0.257, 0.257, 0.098)
  const sign = group(face, 0, 0, 0.166)
  stroke(sign, numerals[n], 0.042, 0x492033)
}

export function arrow(root: Group) {
  const shaft = group(root)
  shaft.rotation.x = -Math.PI / 2
  for (const [r, z, colour] of [
    [0.113, 0.105, 0x126c87],
    [0.065, 0.178, 0xfffdf0],
  ]) {
    for (const [x, y] of [
      [-0.209, 0.01],
      [0.209, 0.01],
      [0, -0.227],
      [0, 0.229],
    ]) {
      if (y < 0.229) rod(shaft, colour, [x, y, z], [0, 0.229, z], r)
      ball(shaft, colour, x, y, z, r, r, r)
    }
  }
}

function hive(root: Group) {
  const home = group(root, 0, 0.126, 0.266)
  home.rotation.x = -0.695
  home.scale.setScalar(0.934)
  ball(home, 0x9f542a, 0, -0.021, 0, 0.424, 0.091, 0.337)
  for (let i = 0; i < 5; i++) {
    const r = 0.389 - i * i * 0.0147
    ball(home, i < 2 ? 0xf7971c : 0xffba24, 0, 0.071 + i * 0.124, 0, r, 0.146, r * 0.829)
  }
  ball(home, 0xb55d23, 0, 0.203, 0.301, 0.166, 0.187, 0.067)
  ball(home, 0x492922, 0, 0.211, 0.341, 0.123, 0.143, 0.048)
  ball(home, 0xef9d35, 0, 0.084, 0.371, 0.188, 0.039, 0.102)
  for (const s of [-1, 1])
    ball(home, s < 0 ? 0x459545 : 0x70ba43, 0.085 * s, 0.698, 0, 0.068, 0.14, 0.058).rotation.z = -s * 1.14
}

function pond(root: Group) {
  ball(root, 0x1d708e, 0, 0.047, 0, 0.438, 0.089, 0.438)
  ball(root, 0x1acbdc, 0, 0.073, 0, 0.391, 0.083, 0.391)
  ball(root, 0x3461b5, 0, 0.105, 0, 0.314, 0.067, 0.314)
  const lily = group(root, -0.277, 0.119, 0.257)
  ball(lily, 0x45b285, 0, 0, 0, 0.188, 0.048, 0.149)
  for (let i = 0; i < 5; i++) {
    const petal = group(lily)
    petal.rotation.y = (i * tau) / 5
    ball(petal, 0xff95cd, 0, 0.083, 0.068, 0.048, 0.071, 0.045).rotation.x = 0.89
  }
  ball(lily, 0xffde4a, 0, 0.121, 0, 0.049, 0.064, 0.049)
}

function whirl(root: Group) {
  root.rotation.x = -Math.PI / 2
  const spiral = []
  for (let i = 0; i <= 30; i++) {
    const a = i * 0.311,
      r = 0.035 + i * 0.009
    spiral.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  stroke(root, spiral, 0.03, 0xb7ffff)
  ball(root, 0xebffff, 0.256, -0.196, 0, 0.045, 0.045, 0.045)
}

export function models() {
  const paint = mat(0xffffff).clone()
  paint.vertexColors = true
  const forms: Record<string, BufferGeometry> = {
    '.': sculpture(leaf),
    '#': sculpture(stone),
    H: sculpture(hive),
    P: sculpture(pond),
    '^': sculpture(arrow),
  }
  for (let i = 0; i < 3; i++) {
    forms[blooms[i]] = sculpture((g) => flower(g, i))
    forms[blooms[i + 3]] = sculpture((g) => numbered(g, i))
  }
  const ripple = sculpture(whirl)
  return { forms, ripple, paint }
}

export function tray(parent: Group) {
  const frames = [3, 4, 5, 6].map((n) => {
    const root = group(parent)
    box(root, wood(0xbc7337), 0, -0.316, 0, n + 0.347, 0.208, n + 0.347, 0.102)
    box(root, wood(0xf1ad57), 0, -0.152, 0, n + 0.38, 0.222, n + 0.38, 0.11)
    box(root, 0x786433, 0, -0.112, 0, n + 0.039, 0.162, n + 0.039, 0.078)
    for (const s of [-1, 1]) {
      for (const t of [-1, 1])
        ball(root, 0xffd66d, s * (n / 2 + 0.064), -0.031, t * (n / 2 + 0.064), 0.057, 0.04, 0.057)
    }
    return root
  })
  return (size: number) => frames.forEach((f, i) => (f.visible = i + 3 === size))
}

export function halo(parent: Group, colour: number, r: number, thickness: number) {
  const ring = part(parent, new TorusGeometry(r, thickness, 8, 40), colour)
  ring.rotation.x = -Math.PI / 2
  ring.castShadow = false
  return ring
}
