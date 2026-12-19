import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { ball, box, group, part, random, shade, texture, wood } from './primitives'

type Point = [number, number]
type Spot = [number, number, number]
const tau = 2 * Math.PI
const lawn = 0.054

// Each orientation has a continuous sandy apron, widening into the approach
// path on the right. All positions are in the same XZ plane as the actors.
const courtyard: Point[] = [
  [-6.4, 3.8],
  [-5.16, 0.83],
  [-3.61, -2.14],
  [-2.64, -4.08],
  [-0.36, -2.88],
  [2.28, -2.06],
  [6.02, -0.35],
  [6.97, 2.52],
  [14, 5.08],
  [14, 7.77],
  [7.03, 5.86],
  [9.6, 13.7],
  [7, 14],
  [3.02, 6.32],
  [0.17, 6.94],
  [-2.12, 5.75],
  [-3.94, 5.1],
]
const tallCourtyard: Point[] = [
  [-3.45, 2.12],
  [-2.26, 0.62],
  [-1.6, -1.69],
  [-2.02, -4.45],
  [-0.94, -6.27],
  [2.58, -4.85],
  [2.93, -1.32],
  [10, 4.96],
  [8, 8.97],
  [3.16, 4.47],
  [2.62, 6.57],
  [1.73, 9.52],
  [0.35, 10.43],
  [-2.16, 9.01],
  [-3.22, 5.44],
]

// Tileable value noise at several scales plus a fine grain. Keeping the UVs
// in world units lets the rolled edge and the rest of the lawn share a map.
function surface(grass: boolean) {
  const size = 512
  const rand = random(grass ? 431 : 599)
  const map = texture(size, (ctx) => {
    const tile = ctx.createImageData(size, size)
    const noise = new Float32Array(size * size)
    for (const n of [4, 16, 64, 256, 512]) {
      const field = Float32Array.from({ length: n * n }, () => rand() - 0.5)
      const strength = (grass ? 9 : 6) * (n === size ? 1.5 : 1)
      for (let y = 0; y < size; y++) {
        const fy = (y * n) / size,
          v = Math.floor(fy),
          t = fy - v
        const a = v * n,
          b = ((v + 1) % n) * n
        for (let x = 0; x < size; x++) {
          const fx = (x * n) / size,
            u = Math.floor(fx),
            s = fx - u
          const w = (u + 1) % n
          const top = field[a + u] * (1 - s) + field[a + w] * s
          const bottom = field[b + u] * (1 - s) + field[b + w] * s
          noise[x + y * size] += ((1 - t) * top + t * bottom) * strength
        }
      }
    }
    for (let i = 0; i < noise.length; i++) {
      const value = noise[i]
      tile.data[i * 4] = (grass ? 166 : 225) + value
      tile.data[i * 4 + 1] = (grass ? 193 : 191) + value * 0.84
      tile.data[i * 4 + 2] = (grass ? 81 : 147) + value * 0.67
      tile.data[i * 4 + 3] = 255
    }
    ctx.putImageData(tile, 0, 0)
  })
  map.repeat.set(0.22, 0.22)
  return new MeshStandardMaterial({ map, roughness: 1 })
}

const sand = surface(false)
const grass = surface(true)
const base = new PlaneGeometry(88, 88)
const baseUV = base.getAttribute('uv')
for (let i = 0; i < baseUV.count; i++) baseUV.setXY(i, 88 * baseUV.getX(i), 88 * baseUV.getY(i))
const fringe = new MeshBasicMaterial({
  color: 0x86551d,
  vertexColors: true,
  transparent: true,
  depthWrite: false,
})

function ground(root: Group, points: Point[]) {
  const path = part(root, base, sand)
  path.rotation.x = -Math.PI / 2
  path.castShadow = false
  const curve = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  const rand = random(44)
  const bumps = Math.ceil(curve.getLength() / 0.105)
  const edge = curve.getSpacedPoints(bumps * 4)
  edge.pop()
  const rim: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const ao: number[] = [],
    rgba: number[] = [],
    triangles: number[] = []
  const loop: Vector2[] = []
  let peak = 0,
    sway = 0
  edge.forEach((p, i) => {
    const next = edge[(i + 1) % edge.length]
    const prev = edge[(i + edge.length - 1) % edge.length]
    const tangent = next.clone().sub(prev).normalize()
    const nx = tangent.z,
      nz = -tangent.x
    if (i % 4 === 0) {
      peak = 0.035 + rand() * 0.047
      sway = (rand() - 0.5) * 0.065
    }
    const tip = Math.sin((i * Math.PI) / 4) ** 2
    const section = [
      [sway * tip, 0],
      [0.027 + sway * tip, 0.033 + peak * tip],
      [0.062 + sway * tip, lawn + peak * tip],
      [0.107, lawn + 0.014 * tip],
      [0.17, lawn],
      [0.21, lawn],
    ]
    const stride = section.length
    const j = (i + 1) % edge.length
    for (let k = 0; k < stride; k++) {
      const [d, height] = section[k]
      const x = p.x + nx * d,
        z = p.z + nz * d
      rim.push(x, height, z)
      uv.push(x, -z)
      if (k === stride - 1) loop.push(new Vector2(x, -z))
      else {
        const a = i * stride + k,
          b = j * stride + k
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    ao.push(p.x - nx * 0.15, 0.003, p.z - nz * 0.15, p.x + nx * 0.035, 0.003, p.z + nz * 0.035)
    rgba.push(1, 1, 1, 0, 1, 1, 1, 0.21)
    triangles.push(2 * i, 2 * j, 2 * i + 1, 2 * i + 1, 2 * j, 2 * j + 1)
  })

  const border = new BufferGeometry()
  border.setAttribute('position', new Float32BufferAttribute(rim, 3))
  border.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  border.setIndex(indices)
  border.computeVertexNormals()
  part(root, border, grass).castShadow = false
  const contact = new BufferGeometry()
  contact.setAttribute('position', new Float32BufferAttribute(ao, 3))
  contact.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  contact.setIndex(triangles)
  part(root, contact, fringe)
  const field = new Shape([
    new Vector2(-44, -44),
    new Vector2(-44, 44),
    new Vector2(44, 44),
    new Vector2(44, -44),
  ])
  field.holes.push(new Path(loop))
  const flat = part(root, new ShapeGeometry(field), grass, 0, lawn)
  flat.rotation.x = -Math.PI / 2
  flat.castShadow = false
}

// The base flares into five shallow roots and narrows again above the lawn.
function trunkGeometry() {
  const sides = 32
  const rings = [
    [-0.08, 0.49, 0.108],
    [0.09, 0.417, 0.093],
    [0.23, 0.364, 0.062],
    [0.46, 0.334, 0.021],
    [0.95, 0.3, 0.011],
    [1.43, 0.3, 0.018],
    [1.69, 0.36, 0.025],
  ]
  const points: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (const [k, [y, radius, ripple]] of rings.entries()) {
    for (let i = 0; i <= sides; i++) {
      const a = (i * tau) / sides
      const r = radius + ripple * Math.cos(5 * a + 0.28 * y)
      points.push(Math.sin(a) * r + 0.032 * y, y, Math.cos(a) * r)
      uv.push(i / sides, y * 0.55)
      if (i < sides && k > 0) {
        const n = (k - 1) * (sides + 1) + i
        indices.push(n, n + 1, n + sides + 1, n + 1, n + sides + 2, n + sides + 1)
      }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(points, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
const trunk = trunkGeometry()

function clover(parent: Group, x: number, z: number, size: number) {
  const g = group(parent, x, lawn, z)
  g.scale.setScalar(size)
  for (const s of [-1, 0, 1]) {
    ball(
      g,
      s ? 0x93bd37 : 0xb5d74d,
      s * 0.092,
      0.052,
      s === 0 ? -0.044 : 0.015,
      0.054,
      0.107,
      0.064,
    ).rotation.z = -s * 0.92
  }
}

function tree(parent: Group, x: number, z: number, size: number) {
  const g = group(parent, x, lawn, z)
  g.scale.setScalar(size)
  shade(g, 0.08, 0.008, 0.01, 1.22, 0.93, 0.41)
  part(g, trunk, wood(0xc7823d, true))
  const crown = group(g, 0, 1.83, 0)
  crown.rotation.y = Math.sin(z) * 0.29
  ball(crown, 0x95b63a, -0.62, -0.019, -0.05, 0.69, 0.74, 0.72)
  ball(crown, 0x9ebb39, 0.55, 0.13, -0.08, 0.78, 0.85, 0.77)
  ball(crown, 0xadca42, 0.01, 0.51, -0.08, 0.85, 0.78, 0.88)
  ball(crown, 0xb6cf45, -0.08, -0.09, 0.49, 0.654, 0.655, 0.645)
  ball(crown, 0x92b53b, 0.025, 0.02, -0.57, 0.76, 0.72, 0.69)
  for (const i of [-1, 0, 1]) clover(g, 0.48 * i, 0.514 - 0.246 * Math.abs(i), 0.81)
}

function bush(parent: Group, x: number, z: number, size: number) {
  const g = group(parent, x, lawn, z)
  g.scale.setScalar(size)
  g.rotation.y = Math.cos(x + z) * 0.46
  shade(g, 0, 0.006, 0, 1.24, 0.81, 0.35)
  ball(g, 0x92b83d, -0.48, 0.24, -0.02, 0.52, 0.56, 0.58)
  ball(g, 0x9fc036, 0.51, 0.28, 0, 0.49, 0.5, 0.5)
  ball(g, 0xb3d142, -0.014, 0.54, -0.22, 0.67, 0.67, 0.66)
  ball(g, 0xa7c83e, -0.014, 0.26, 0.38, 0.48, 0.53, 0.49)
}

function fence(parent: Group, start: Point, end: Point) {
  const dx = end[0] - start[0],
    dz = end[1] - start[1]
  const length = Math.hypot(dx, dz)
  const posts = Math.round(length / 1.49)
  const g = group(parent, start[0], 0, start[1])
  g.rotation.y = Math.atan2(-dz, dx)
  box(g, wood(0xe4a153), length / 2, 0.467, 0, length, 0.292, 0.226, 0.069)
  for (let i = 0; i <= posts; i++) {
    const x = (i * length) / posts
    shade(g, x, lawn + 0.008, 0.026, 0.55, 0.46, 0.34)
    box(g, wood(0xeaa75b, true), x, 0.486, 0, 0.417, 1.01, 0.402, 0.163)
    if (i % 2 === 0) clover(g, x + 0.18, 0.245, 0.89)
  }
}

function stone(parent: Group, x: number, z: number, size: number) {
  shade(parent, x, lawn + 0.005, z, size * 1.52, size * 1.35, 0.35)
  const rock = ball(parent, 0xe3c7a6, x, lawn + size * 0.117, z, size, size * 0.59, size * 0.84)
  rock.rotation.set(0.16, Math.sin(z) * 0.92, 0.17)
}

function daisy(parent: Group, x: number, z: number, size: number) {
  const g = group(parent, x, lawn, z)
  g.scale.setScalar(size)
  shade(g, 0, 0.009, 0, 0.33, 0.31, 0.32)
  for (const i of [-1, 1]) {
    ball(g, 0x90b833, i * 0.11, 0.07, 0.009, 0.085, 0.157, 0.088).rotation.z = -i * 0.94
  }
  const head = group(g, 0, 0.195, 0)
  head.rotation.set(-1.04 + Math.cos(3 * x) * 0.154, Math.sin(7 * z) * 0.318, x + z)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    ball(head, 0xfffaeb, -0.125 * Math.sin(a), 0.125 * Math.cos(a), 0, 0.085, 0.101, 0.059).rotation.z = a
  }
  ball(head, 0xffbf22, 0, 0, 0.046, 0.078, 0.078, 0.061)
}

export function garden(portrait: boolean): Group {
  const root = new Group()
  root.name = 'Garden'
  ground(root, portrait ? tallCourtyard : courtyard)
  const scatter = (build: typeof bush, spots: Spot[]) => {
    for (const spot of spots) build(root, ...spot)
  }
  if (portrait) {
    fence(root, [-8.3, 0.8], [0.87, -13.7])
    fence(root, [-7.6, 9.81], [7.38, 14.7])
    scatter(tree, [
      [-2.98, -5.27, 0.93],
      [2.8, -7.42, 1.17],
      [-0.58, -11.06, 0.87],
      [-5.41, -0.49, 1.15],
      [5.26, -3.22, 0.87],
      [-4.99, 8.35, 1.14],
      [4.71, 10.77, 0.92],
    ])
    scatter(bush, [
      [-3.35, -2.82, 0.81],
      [3.48, -4.36, 1.1],
      [3.48, 7.27, 0.87],
      [-3.38, 8.62, 0.83],
      [3.12, 12.19, 1.05],
      [-3.19, 11.87, 1.06],
      [1.52, -10.65, 0.96],
      [4.99, 13.48, 0.87],
    ])
    scatter(daisy, [
      [-2.62, -1.21, 0.97],
      [-2.9, -1.66, 0.72],
      [-2.57, 0.075, 0.81],
      [2.89, -3.27, 0.83],
      [2.87, 8.16, 0.9],
      [2.55, 8.58, 0.74],
      [-2.63, 9.66, 1.07],
      [-2.18, 10.1, 0.78],
      [1.3, 10.79, 0.94],
      [1.76, 10.52, 0.73],
      [-1.62, -9.41, 0.84],
      [-1.92, -9.99, 0.89],
    ])
    scatter(stone, [
      [-2.64, -2.19, 0.33],
      [2.99, 8.98, 0.28],
      [-2.78, 9.26, 0.32],
      [0.62, 11.22, 0.34],
    ])
    scatter(clover, [
      [-2.74, 0.56, 0.93],
      [-2.38, -2.05, 0.88],
      [2.86, 7.52, 0.73],
      [-1.49, 10.24, 1.21],
      [1.14, 10.38, 0.88],
      [2.56, 9.46, 0.86],
    ])
  } else {
    fence(root, [-11.2, 3.62], [0.55, -8.93])
    fence(root, [-10.6, 5.89], [-1.28, 10.93])
    fence(root, [-0.54, 8.12], [2.12, 7.12])
    fence(root, [7.42, 6.67], [12.97, 6])
    scatter(tree, [
      [-4.66, -2.49, 0.995],
      [0.94, -3.91, 0.95],
      [6.84, -1.5, 1.16],
      [-7.87, 1.05, 1.01],
      [-9.75, -3.6, 0.89],
      [-2.99, -7.6, 0.97],
      [4.48, -6.24, 1.14],
      [9.93, -0.42, 1.02],
    ])
    scatter(bush, [
      [-6.35, 7.14, 1.6],
      [6.72, 7.37, 1.46],
      [-6.76, 0.05, 0.79],
      [-7.9, 6.33, 1.06],
      [-3.21, 8.77, 1.21],
      [2.98, 9.4, 1.5],
      [8.52, 1.13, 0.91],
      [6.55, 0.09, 0.75],
      [-6.91, -3.4, 0.85],
      [-2.16, -6.92, 0.9],
      [3.02, -4.31, 1.04],
    ])
    scatter(daisy, [
      [-5.77, 0.24, 0.99],
      [-4.08, -2.01, 0.77],
      [-0.37, -4.86, 0.87],
      [0.062, -4.42, 0.97],
      [1.76, -3.24, 0.79],
      [-4.12, 5.88, 1.02],
      [-3.59, 6.25, 0.78],
      [6.02, 1.06, 0.95],
      [6.29, 1.58, 0.78],
      [-7.24, 4.5, 0.86],
      [7.47, 2, 0.86],
      [0.78, 8.1, 0.96],
    ])
    scatter(stone, [
      [-4.84, 5.61, 0.451],
      [-5.21, 5.82, 0.22],
      [1.27, -2.74, 0.315],
      [-6.48, 1.83, 0.321],
      [-3.66, -4.97, 0.24],
      [5.98, 0.62, 0.268],
      [-7.4, 4.13, 0.36],
    ])
    scatter(clover, [
      [-5.17, -0.55, 1],
      [-5.59, 0.67, 0.74],
      [-3.58, -3.58, 0.83],
      [-0.43, -4.19, 0.72],
      [-2.71, 6.21, 0.94],
      [-4.46, 5.6, 0.82],
      [6.13, 1.88, 0.84],
      [0.85, -2.99, 0.88],
    ])
  }
  return root
}
