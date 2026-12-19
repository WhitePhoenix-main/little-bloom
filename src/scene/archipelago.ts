import { CylinderGeometry, Group, LatheGeometry, Mesh, SphereGeometry, Vector2 } from 'three'
import { ports } from '../mail-types'
import { batch } from './lighting'
import { ball, group, mat, part, random, rod } from './primitives'
import { daisy, floor, portModels } from './archipelago-ports'
import { harbourLights, reefs, sea, wildlife } from './archipelago-sea'

// Shore, meadow, rocks, foliage in shadow, sunlit leaves, flowers.
const themes = [
  [0xffd18a, 0xb5dc51, 0xe2b487, 0x459948, 0x8bc646, 0xff7963],
  [0xffb352, 0xf5cc54, 0xe49237, 0x648f38, 0xc0c83b, 0xffffce],
  [0xca9784, 0xd7b669, 0x897885, 0xc65c25, 0xffa429, 0xffdf6c],
  [0xb5a6de, 0x86c8bc, 0x7474af, 0x4c7f99, 0x50c5bb, 0xff9ed5],
]

const tau = Math.PI * 2
const prism = new CylinderGeometry(0.823, 1, 1, 6)
const point = new CylinderGeometry(0.063, 0.829, 0.382, 6)
function coast(profile: number[][]) {
  const mesh = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    44,
  )
  const positions = mesh.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      z = positions.getZ(i)
    const a = Math.atan2(x, z)
    const v = 1 + 0.029 * Math.sin(5 * a) + 0.027 * Math.cos(3 * a + 0.62) + 0.019 * Math.cos(7 * a - 0.37)
    positions.setX(i, x * v)
    positions.setZ(i, z * v * 0.857)
  }
  mesh.computeVertexNormals()
  return mesh
}
const beach = coast([
  [1.154, -0.231],
  [1.127, -0.093],
  [1.046, 0.006],
  [0.965, 0.083],
  [0.893, 0.148],
  [0.831, 0.168],
  [0, 0.168],
])
const turf = coast([
  [0.852, 0.125],
  [0.864, 0.168],
  [0.833, 0.203],
  [0.769, 0.221],
  [0.69, floor],
  [0, floor],
])

function clump(p: Group, region: number) {
  const [, , , shadow, leaf] = themes[region]
  for (let i = -1; i < 2; i++) {
    const frond = ball(p, i ? shadow : leaf, 0.097 * i, 0.118, i * 0.029, 0.071, 0.151, 0.062)
    frond.rotation.z = -i * 0.689
  }
}
function palm(p: Group, region: number, rand: () => number) {
  const [, , , shadow, leaf] = themes[region]
  rod(p, 0xb36a37, [0, -0.055, 0], [-0.031, 0.312, 0.006], 0.083)
  rod(p, 0xc17b41, [-0.031, 0.277, 0.006], [-0.131, 0.683, 0.016], 0.073)
  const head = group(p, -0.131, 0.664, 0.016)
  for (let i = 0; i < 7; i++) {
    const frond = group(head)
    frond.rotation.y = (i * tau) / 7 + 0.258
    ball(frond, i % 2 ? shadow : leaf, 0, 0.026 + rand() * 0.067, 0.208, 0.129, 0.072, 0.264).rotation.x =
      0.227
  }
  ball(head, leaf, 0, 0.159, 0, 0.198, 0.132, 0.197)
  for (const s of [-1, 1]) ball(head, 0xb67035, 0.077 * s, -0.062, 0.081, 0.089, 0.093, 0.092)
}
function blossomTree(p: Group, region: number, rand: () => number) {
  const [, , , shadow, leaf, bloom] = themes[region]
  rod(p, 0xb36a37, [0, -0.088, 0], [0.041, 0.442, 0], 0.066)
  ball(p, shadow, 0, 0.416, 0, 0.291, 0.204, 0.272)
  for (let j = 0; j < 4; j++) {
    const a = (tau * j) / 4 + 0.48
    ball(
      p,
      region === 0 ? (j % 2 ? 0xffafad : 0xff899d) : leaf,
      0.186 * Math.sin(a),
      0.512 + rand() * 0.079,
      0.174 * Math.cos(a),
      0.176,
      0.214,
      0.18,
    )
  }
  ball(p, region === 0 ? 0xffb9b8 : leaf, 0, 0.673, 0, 0.217, 0.177, 0.196)
  daisy(p, 0.071, 0.777, 0.096, 0.691, region === 0 ? 0xfffbe8 : bloom)
}
function pine(p: Group, region: number) {
  const [, , , shadow, leaf] = themes[region]
  rod(p, 0x8a5836, [0, -0.09, 0], [0, 0.749, 0], 0.073)
  for (let j = 0; j < 3; j++) {
    const r = 0.316 - 0.063 * j
    const color = j ? leaf : shadow
    ball(p, color, 0, 0.316 + j * 0.212, 0, r, 0.182, r)
    ball(p, color, 0, 0.412 + j * 0.212, 0, r * 0.712, 0.208, r * 0.721)
  }
}
function crystals(p: Group, region: number) {
  for (let j = -1; j < 2; j++) {
    const h = j ? 0.343 : 0.637
    const stick = group(p, 0.109 * j, 0, 0)
    stick.rotation.z = -0.413 * j
    const color = region === 1 ? (j ? 0xee9330 : 0xffba24) : j ? 0xb487fd : 0x63e5f6
    part(stick, prism, color, 0, h * 0.5, 0).scale.set(0.127, h, 0.127)
    if (region === 3) part(stick, point, 0xc0ffff, 0, h + 0.075, 0).scale.set(0.127, 0.411, 0.127)
  }
}

function places(p: Group, region: number) {
  const rand = random(13464 + region)
  const [, , rock, , , bloom] = themes[region]
  for (const [i, [x, z]] of ports.entries()) {
    const lot = group(p, x, 0, z)
    const side = i === 4 || i === 5 ? -1 : 1
    const tree = group(lot, -side * 0.539, floor - 0.032, -0.34)
    tree.scale.setScalar(i === 3 ? 1.019 : 0.839)
    if (region === 0 && i % 2 === 0) palm(tree, region, rand)
    else if (region === 2 || region === 3) pine(tree, region)
    else blossomTree(tree, region, rand)
    const seasonal = group(lot, side * 0.567, floor - 0.033, -0.319)
    seasonal.scale.setScalar(0.741)
    if (region === 1 || region === 3) crystals(seasonal, region)
    else if (region === 2) pine(seasonal, region)
    else clump(seasonal, region)
    for (let k = 0; k < 6; k++) {
      const a = (tau * (k + 0.64 + 0.164 * rand())) / 6
      const s = 0.098 + 0.076 * rand()
      ball(
        lot,
        k % 2 ? rock : 0xe9c7a6,
        0.918 * Math.sin(a),
        0.064,
        0.789 * Math.cos(a),
        s,
        0.861 * s,
        s * 0.852,
      ).rotation.y = a
    }
    const petal = group(lot, -side * 0.607, 0.187, 0.275)
    clump(petal, region)
    if (i !== 0) daisy(petal, 0.033, 0.246, 0, 0.79, bloom)
    const bed = group(lot, side * 0.356, 0.173, 0.536)
    clump(bed, region)
    daisy(bed, 0.027, 0.221, 0.042, 0.705, i % 2 ? bloom : 0xfff9d5)
  }
  // Keep the decorative reefs well beyond the navigation ring.
  for (const [i, [x, z, size]] of reefs.entries()) {
    const reef = group(p, x, 0, z)
    reef.scale.setScalar(size)
    for (let k = 0; k < 6; k++) {
      const a = (tau * (k + 0.23)) / 6
      const r = 0.192 + rand() * 0.274
      const h = region === 2 ? r * 1.52 : r * 0.74
      ball(
        reef,
        k % 3 ? rock : themes[region][0],
        Math.sin(a) * 0.58,
        -0.026,
        Math.cos(a) * 0.47,
        r,
        h,
        r * 0.95,
      )
    }
    ball(reef, themes[region][0], 0, -0.023, 0, 0.729, 0.293, 0.631)
    const tree = group(reef, -0.095, 0.203, 0.041)
    tree.rotation.y = 1.17 * rand() - 0.61
    tree.scale.setScalar(1.34 + 0.67 * rand())
    if (region === 0 && i % 4 !== 2) palm(tree, region, rand)
    else if (region === 0) blossomTree(tree, region, rand)
    else if (region === 1 || region === 3) crystals(tree, region)
    else pine(tree, region)
    const second = group(reef, 0.36, 0.158, -0.149)
    second.scale.setScalar(0.78 + 0.46 * rand())
    if (i % 3 === 0) clump(second, region)
    else if (region === 0 || region === 1) blossomTree(second, region, rand)
    else pine(second, region)
    const accent = group(reef, 0.217, 0.209, 0.366)
    clump(accent, region)
    daisy(accent, 0.024, 0.195, 0.041, 1.016, i % 2 ? 0xfff9d9 : bloom)
  }
}

export function archipelago(root: Group) {
  const ocean = sea(root)
  const fixed = group(root),
    actors = group(root)
  const ports3d = portModels(fixed, actors)
  const coastlines = ports.map(([x, z]) => [
    part(fixed, beach, themes[0][0], x, 0, z),
    part(fixed, turf, themes[0][1], x, 0, z),
  ])
  const islands = themes.map((_, region) => {
    const land = group(fixed)
    places(land, region)
    return land
  })
  const life = wildlife(actors)
  const lights = harbourLights(root)
  const small = new SphereGeometry(1, 8, 5)
  const medium = new SphereGeometry(1, 10, 6)
  for (const g of [fixed, actors])
    g.traverse((node) => {
      if (!(node instanceof Mesh && node.geometry instanceof SphereGeometry)) return
      const r = Math.max(node.scale.x, node.scale.y, node.scale.z)
      if (r < 0.113) {
        node.geometry = small
        node.castShadow = false
      } else if (r < 0.331) node.geometry = medium
    })
  const rebuild = batch(fixed, true)
  const upload = batch(actors, true)
  let region = -1,
    wins = -1
  function show(next: number, high: boolean, completed: number) {
    ocean.show(next, high)
    if (next === region && wins === completed) return
    region = next
    wins = completed
    for (const [a, b] of coastlines) {
      a.material = mat(themes[next][0])
      b.material = mat(themes[next][1])
    }
    islands.forEach((g, i) => (g.visible = i === next))
    ports3d.show(wins)
    rebuild()
  }
  function update(time: number, dt: number) {
    const height = ocean.update(time, dt)
    ports3d.update(time)
    life(time, height)
    lights(time, region, wins)
    upload()
    return height
  }
  show(0, false, 0)
  fixed.traverse((node) => (node.matrixAutoUpdate = false))
  update(0, 0)
  return { show, update }
}
