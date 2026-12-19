import {
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ball, box, detail, group, part, random, rod, texture, wood } from './primitives'

export const counterY = -0.82
const tau = Math.PI * 2
const oat = 0xffefc9,
  teak = 0xb47642

// Keep the garden behind the glass pale. The specimens on the bench have to
// remain recognisable even when the flower is almost white or very small.
function outdoors(parent: Group, awards: Group[]) {
  const sky = texture(512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, '#97dce6')
    g.addColorStop(0.44, '#a3e6ee')
    g.addColorStop(0.64, '#e5f5e0')
    g.addColorStop(0.697, '#fff6ce')
    g.addColorStop(1, '#d7e49b')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 512)
    const glow = c.createRadialGradient(149, 262, 0, 149, 262, 146)
    glow.addColorStop(0, '#fffde4')
    glow.addColorStop(0.33, 'rgba(255,255,200,.58)')
    glow.addColorStop(1, 'rgba(255,240,185,0)')
    c.fillStyle = glow
    c.fillRect(0, 0, 512, 512)
  })
  const plane = part(parent, new PlaneGeometry(42, 27), new MeshBasicMaterial({ map: sky }), 0, 2.4, -12)
  plane.castShadow = plane.receiveShadow = false
  const rand = random(9759)
  const canopy = new SphereGeometry(1, 12, 8)
  // Place the orchard by projected height, independently of its distance
  // behind the mullions. Near and distant trees still have volume.
  function tree(g: Group, color: number, x: number, h: number, z: number, r: number) {
    const m = part(g, canopy, color, x, (h + 0.352 * z) / 0.936, z)
    m.scale.set(r, r * 0.9, r)
    m.castShadow = m.receiveShadow = false
    return m
  }
  for (let i = 0; i < 20; i++) {
    const x = (i - 9.5) * 0.85
    tree(parent, i % 2 ? 0x98dcb9 : 0xbddea1, x, 0.59 + rand() * 0.5, -8.2, 0.72 + 0.4 * rand())
    const h = 0.18 + rand() * 0.31 + Math.min(0.51, Math.abs(x) * 0.18)
    tree(parent, i % 2 ? 0xa5cc6d : 0xb9db7a, x, h, -6, 0.59 + 0.24 * rand())
    if (Math.abs(x) < 3.2) {
      for (let j = 0; j < 4; j++)
        tree(
          parent,
          j % 2 ? 0xa2c959 : 0xc2d957,
          x + 0.22 * j,
          0.57 + 0.14 * rand(),
          -4.39,
          0.17 + 0.18 * rand(),
        )
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = s * (2.99 + rand() * 2.68),
        h = 0.55 + rand() * 1.36
      tree(parent, i % 2 ? 0x99cc68 : 0xc4db67, x, h, -5.27, 0.64 + rand() * 0.52)
      tree(awards[3], i % 2 ? 0xffabad : 0xffccd1, x, h + 0.19, -4.76, 0.49 + 0.24 * rand())
      tree(awards[7], i % 2 ? 0xffae38 : 0xffd351, x + s * 0.202, h + 0.16, -4.04, 0.176)
    }
  }
  const glass = texture(256, (c) => {
    c.fillStyle = 'rgba(255,255,235,.345)'
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = 'rgba(255,255,255,.158)'
    for (const x of [6, 124, 206]) {
      for (const [a, width] of [
        [x, 8],
        [x + 11, 2],
      ]) {
        c.beginPath()
        c.moveTo(a, 0)
        c.lineTo(a + width, 0)
        c.lineTo(a + width - 59, 256)
        c.lineTo(a - 59, 256)
        c.fill()
      }
    }
  })
  const glassMat = new MeshBasicMaterial({ map: glass, transparent: true, depthWrite: false })
  part(parent, new PlaneGeometry(29, 20), glassMat, 0, 3, -3.46)
}

function frame(parent: Group) {
  const beam = wood(0xf4c98e)
  box(parent, beam, 0, -0.741, -2.61, 56, 0.369, 1.22, 0.079)
  box(parent, oat, 0, -0.548, -2.61, 56, 0.065, 1.24, 0.03)
  box(parent, wood(0x9ccda5), 0, -2.3, -2.93, 56, 3.29, 0.37, 0.09)
  box(parent, beam, 0, -3.612, -2.66, 56, 0.278, 0.293, 0.039)
  for (const s of [-1, 1]) {
    box(parent, wood(0xc8e3b2, true), s * 19, 1.122, -2.97, 17.92, 3.737, 0.36, 0.04)
    for (let i = 0; i < 6; i++)
      box(parent, beam, s * (10.08 + 2.235 * i), 1.122, -2.74, 0.19, 3.737, 0.13, 0.04)
  }
  // A tall arched window is divided into three clear panes. Narrow glazing
  // bars line up with the spaces between the three flower heads.
  const curve = new CatmullRomCurve3(
    Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI
      return new Vector3(3.35 * Math.cos(a), 0.911 + Math.sin(a) * 1.84, -2.83)
    }),
  )
  const arch = new TubeGeometry(curve, 40, 0.119, 8, false)
  for (const x of [-6.7, 0, 6.7]) {
    part(parent, arch, 0xffe6af, x)
    part(parent, arch, 0xe6a765, x, 0.209, -0.092)
    for (const sign of [-1, 1]) {
      box(parent, 0xffedc4, x + sign * 1.117, 1.025, -2.97, 0.083, 3.271, 0.121, 0.038)
    }
  }
  for (const x of [-10.05, -3.35, 3.35, 10.05]) {
    box(parent, wood(0xf6c48c, true), x, 1.132, -2.91, 0.261, 3.72, 0.321, 0.075)
    box(parent, oat, x, 1.132, -2.734, 0.134, 3.72, 0.062, 0.025)
    for (const y of [-0.411, 1.01, 3.02]) {
      box(parent, beam, x, y, -2.91, 0.373, 0.161, 0.456, 0.061)
    }
  }
  for (let i = 0; i < 5; i++) {
    box(parent, i % 2 ? oat : beam, 0, 2.96 + i * 2.155, -2.97 + i * 2.125, 56, 0.142, 0.178, 0.044)
  }
  // Roof braces stay in view when the portrait frame extends above the arch.
  for (let i = -8; i < 8; i++) {
    const x = i * 2.235 + 1.117
    rod(parent, 0xf6cf91, [x, 2.96, -2.97], [1.24 * x, 11.58, 5.53], 0.074)
  }
}

export function florets(parent: Group, x: number, y: number, z: number, s: number, color: number) {
  const p = group(parent, x, y, z)
  p.scale.setScalar(s)
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6
    const petal = ball(p, color, 0.102 * Math.sin(a), 0.102 * Math.cos(a), 0, 0.073, 0.105, 0.047)
    petal.rotation.z = -a
  }
  ball(p, 0xffb529, 0, 0, 0.048, 0.077, 0.077, 0.04)
  return p
}

function creeper(parent: Group, x: number, y: number, z: number, size: number, count: number) {
  const p = group(parent, x, y, z)
  p.scale.setScalar(size)
  let dx = 0
  for (let i = 0; i < count; i++) {
    const next = Math.sin(0.94 * i + 0.53) * 0.098
    rod(p, 0x67934d, [dx, -i * 0.18, 0], [next, -(i + 1) * 0.18, 0], 0.021)
    const side = i % 2 ? 1 : -1
    const leaf = ball(
      p,
      [0x81b752, 0x99c556, 0x67ab57][i % 3],
      next + side * 0.107,
      -i * 0.18 - 0.179,
      0.032,
      0.093,
      0.162,
      0.062,
    )
    leaf.rotation.set(-0.37, 0.19 * side, 0.86 * side)
    dx = next
  }
}

function greenery(parent: Group, awards: Group[]) {
  for (const side of [-1, 1]) {
    const x = side * 4.067
    const shelf = group(parent, x, -0.512, -2.43)
    ball(shelf, 0xf3a06a, 0, 0.225, 0, 0.357, 0.354, 0.357)
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10
      const b = group(shelf, 0, 0.37, 0)
      b.rotation.y = a
      ball(b, i % 2 ? 0x6bab50 : 0xa8d456, 0, 0.327, 0.221, 0.144, 0.417, 0.108).rotation.x =
        0.67 + Math.sin(i) * 0.27
    }
    florets(shelf, -0.14, 0.875, 0.309, 0.91, 0xfff0bc)
    florets(shelf, 0.127, 0.728, 0.338, 0.65, 0xff915f)
    const basket = group(parent, side * 4.24, 1.39, -2.48)
    for (const d of [-1, 1]) {
      rod(basket, teak, [d * 0.33, 0, 0], [0, 1.29, 0], 0.024)
      creeper(basket, d * 0.32, 0.139, 0.241, 1.17, d > 0 ? 5 : 3)
    }
    ball(basket, 0xf1ad68, 0, 0, 0, 0.426, 0.253, 0.367)
    for (let i = -2; i <= 2; i++)
      ball(basket, i % 2 ? 0x57ae6d : 0x9ccf53, i * 0.186, 0.168, -0.066, 0.203, 0.214, 0.186)
    const edge = side * 3.145
    creeper(parent, side * 3.36, 2.025, -2.59, 1.16, 4)
    creeper(parent, side * 2.74, 2.17, -2.85, 0.79, 4)
    creeper(awards[3], edge, 1.773, -2.54, 0.93, 6)
    for (let i = 0; i < 3; i++)
      florets(
        awards[3],
        edge + side * Math.sin(i * 3.72) * 0.103,
        1.531 - i * 0.268,
        -2.385,
        0.515,
        i % 2 ? 0xffeca6 : 0xff8e89,
      )
    const stem = group(awards[7], side * 3.14, 0.195, -2.23)
    rod(stem, 0x7d9a41, [0, 0.057, 0], [0.023, 0.615, -0.309], 0.022)
    for (let k = 0; k < 3; k++) {
      const o = group(stem)
      o.rotation.y = (k * tau) / 3
      ball(o, 0x689e45, 0, 0.229, 0.101, 0.078, 0.147, 0.05).rotation.x = 1.04
      ball(o, k % 2 ? 0xffab29 : 0xffcd3c, 0, 0.043 + 0.063 * Math.cos(k), 0.133, 0.142, 0.173, 0.147)
    }
  }
}

function bench(parent: Group) {
  // Closely spaced rounded maple boards and a solid apron under the worktop.
  for (let i = -2; i <= 2; i++) {
    const paint = wood([0xf8c386, 0xf6be81, 0xf9c286, 0xf4b977, 0xf6bd7f][i + 2])
    box(parent, paint, 0, counterY - 0.106, i * 0.702, 10.7, 0.212, 0.701, 0.039)
  }
  box(parent, wood(0xbe7841), 0, -1.164, 0, 10.52, 0.263, 3.346, 0.081)
  box(parent, wood(0xffda96), 0, -1.104, 1.697, 10.45, 0.094, 0.087, 0.038)
  box(parent, wood(0x529c8b), 0, -2.45, -0.04, 10.2, 2.463, 3.04, 0.077)
  for (let i = -2; i <= 2; i++) {
    const x = i * 2.01
    box(parent, wood(0x93d4ad), x, -1.724, 1.504, 1.956, 0.702, 0.148, 0.069)
    box(parent, wood(0xa6dfb6), x, -2.848, 1.504, 1.956, 1.478, 0.148, 0.069)
    for (const y of [-1.724, -2.611]) {
      ball(parent, 0xb7803b, x, y, 1.616, 0.121, 0.121, 0.045)
      ball(parent, 0xfaba56, x, y, 1.702, 0.096, 0.096, 0.091)
    }
  }
  box(parent, wood(0xc18149), 0, -3.721, -0.07, 10.25, 0.214, 3.22, 0.088)
  box(parent, wood(0xd99854), 0, -3.911, 0, 48, 0.36, 52, 0.06)
  for (let i = 0; i < 3; i++) {
    const book = group(parent, -4.158 + i * 0.083, counterY + 0.112 + 0.223 * i, -0.041)
    book.rotation.y = 0.264 - 0.17 * i
    box(book, 0xffe6b3, 0, 0, 0, 1.08, 0.157, 0.77, 0.024)
    const cover = [0xc86546, 0x568b90, 0x77ba8a][i]
    for (const s of [-1, 1]) box(book, cover, 0, s * 0.093, 0, 1.14, 0.043, 0.838, 0.021)
    box(book, cover, -0.536, 0, 0, 0.082, 0.211, 0.831, 0.036)
    box(book, 0xf5b84b, 0.287, 0.004, 0.427, 0.118, 0.023, 0.167, 0.011)
  }
  const jar = group(parent, 4.05, counterY, -0.078)
  rod(jar, 0xffe6b6, [0, 0, 0], [0, 0.581, 0], 0.284)
  ball(jar, 0xffeec5, 0, 0.097, 0, 0.289, 0.118, 0.291)
  ball(jar, 0xb8895b, 0, 0.586, 0, 0.257, 0.024, 0.257)
  for (let i = -1; i < 2; i++) {
    const pen = group(jar, 0, 0.219, i * 0.063)
    pen.rotation.z = i * 0.384
    rod(pen, [0xf4974c, 0x67a491, 0xa288be][i + 1], [0, 0.21, 0], [0, 0.917 + i * 0.046, 0], 0.057)
    ball(pen, oat, 0, 0.913 + i * 0.046, 0, 0.056, 0.117, 0.056)
    ball(pen, 0x765735, 0, 1.013 + i * 0.046, 0, 0.033, 0.059, 0.033)
  }
  florets(jar, 0, 0.312, 0.281, 0.69, 0xffaf55)
}

// Each cabinet board has a different bevel length. Bake the rigid joinery
// once by wood grain so the window frames and the bench need only three draws.
function joinery(parent: Group) {
  const sets = new Map<number, { paint: MeshStandardMaterial; pieces: BufferGeometry[] }>()
  const boards: Mesh[] = []
  parent.updateMatrixWorld()
  parent.traverse((node) => {
    if (!(node instanceof Mesh && node.geometry instanceof RoundedBoxGeometry)) return
    const surface = node.material as MeshStandardMaterial
    const key = surface.map?.id ?? -1
    if (!sets.has(key)) {
      const paint = surface.clone()
      paint.onBeforeCompile = surface.onBeforeCompile
      paint.vertexColors = true
      paint.color.set(0xffffff)
      sets.set(key, { paint, pieces: [] })
    }
    const shape = detail(node.geometry, true).clone().applyMatrix4(node.matrixWorld)
    const rgb = new Float32Array(shape.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) surface.color.toArray(rgb, i)
    shape.setAttribute('color', new Float32BufferAttribute(rgb, 3))
    sets.get(key)!.pieces.push(shape)
    boards.push(node)
  })
  for (const node of boards) node.removeFromParent()
  for (const { paint, pieces } of sets.values()) part(parent, mergeGeometries(pieces), paint)
}

// Low planters fill the ends of the room on ultrawide screens.
function floorPlants(parent: Group) {
  for (const sign of [-1, 1]) {
    for (const [x, z, r] of [
      [6.92, -0.62, 1.2],
      [8.49, -0.45, 0.74],
      [11.62, -1.34, 0.93],
    ]) {
      const p = group(parent, sign * x, -3.729, z)
      p.scale.setScalar(r)
      rod(p, 0xd78f58, [0, 0, 0], [0, 0.8, 0], 0.49)
      rod(p, 0xf5b86d, [0, 0.77, 0], [0, 0.955, 0], 0.563)
      ball(p, 0x71412e, 0, 0.949, 0, 0.503, 0.048, 0.5)
      for (let i = 0; i < 9; i++) {
        const tuft = group(p, 0, 0.88, 0)
        tuft.rotation.y = (tau * i) / 9
        const tilt = 0.49 + 0.47 * Math.sin(i * 2.39)
        const leaf = ball(
          tuft,
          [0x57ab67, 0x8bc658, 0x65b95a][i % 3],
          0,
          0.74 * Math.cos(tilt),
          0.68 * Math.sin(tilt),
          0.1,
          0.1,
          0.1,
        )
        leaf.scale.set(0.257, 0.894, 0.131)
        leaf.rotation.x = tilt
      }
    }
  }
}

export function room(parent: Group, awards: Group[]) {
  outdoors(parent, awards)
  const furniture = group(parent)
  frame(furniture)
  greenery(parent, awards)
  bench(furniture)
  joinery(furniture)
  const ends = group(parent)
  floorPlants(ends)
  return ends
}
