import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DodecahedronGeometry,
  Group,
  IcosahedronGeometry,
  SphereGeometry,
} from 'three'
import type { CascadeFrame } from '../stream-types'
import { smooth } from './flowers'
import { batch } from './lighting'
import { box, group, mat, part, rod, shade } from './primitives'
import { arrival, channels, runout, shift, x, y, z } from './sluice'

const tau = Math.PI * 2
const petals = [
  [0xffaf12, 0xffdf39, 0xffec6c],
  [0xec3050, 0xff5366, 0xff8278],
  [0x1490eb, 0x33b8ff, 0x75dafa],
  [0x8138d1, 0xa872f8, 0xd78fff],
]

// Two rounded wooden courses with a recessed border, also used to mark
// the beds where the *plant*, rather than just the soil, will take water.
function border(profile: number[][]) {
  const positions: number[] = [],
    indices: number[] = []
  const length = 24
  for (const [k, [r, h]] of profile.entries()) {
    for (let i = 0; i < length; i++) {
      const corner = Math.floor(i / 6)
      const a = ((corner + (i % 6) / 5) * tau) / 4
      positions.push(
        (corner === 1 || corner === 2 ? -0.77 : 0.77) + r * Math.cos(a),
        h,
        (corner < 2 ? 0.5 : -0.5) + r * Math.sin(a),
      )
      if (!k) continue
      const a0 = (k - 1) * length + i,
        b0 = (k - 1) * length + ((i + 1) % length)
      indices.push(a0, a0 + length, b0 + length, b0 + length, b0, a0)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
const course = border([
  [0.156, 0],
  [0.191, 0.012],
  [0.2, 0.047],
  [0.2, 0.116],
  [0.19, 0.142],
  [0.161, 0.157],
  [0.073, 0.157],
  [0.048, 0.148],
  [0.038, 0.12],
  [0.038, 0.032],
  [0.074, 0],
])
const piping = border([
  [0.211, -0.01],
  [0.212, 0.019],
  [0.191, 0.044],
  [0.139, 0.048],
  [0.113, 0.036],
  [0.11, -0.01],
])
const bead = new SphereGeometry(1, 9, 6)
const jewel = new IcosahedronGeometry(1)
const boulder = new DodecahedronGeometry(1, 1)
function oval(p: Group, c: number, a: number, b: number, d: number, w: number, h: number, l: number) {
  const mesh = part(p, bead, c, a, b, d)
  mesh.scale.set(w, h, l)
  return mesh
}

// Short, curved petals keep the silhouettes distinct at phone scale.
function lobe(shape: number) {
  const g = new SphereGeometry(1, 11, 7),
    v = g.getAttribute('position')
  for (let i = 0; i < v.count; i++) {
    const t = (v.getY(i) + 1) * 0.5
    const width = shape === 2 ? 0.133 * (1.46 - 1.42 * t) : shape === 1 ? 0.218 : 0.126
    const bow = shape === 1 ? 0.5 * t * (1 - t) : -0.145 * t * (1 - t)
    v.setXYZ(i, v.getX(i) * width, t * (shape === 2 ? 0.45 : 0.417), bow + v.getZ(i) * 0.068)
  }
  g.computeVertexNormals()
  return g
}
const blades = [0, 1, 2].map(lobe)
function sprig(p: Group, side: number) {
  const root = group(p, side * 0.398, 0.237, side * 0.047 + 0.104)
  const greens = group(root)
  const leaf = [-1, 1].map((s) => {
    const g = group(greens)
    g.rotation.set(0, s === 1 ? 1.06 : -1.16, 0, 'YXZ')
    oval(g, s === 1 ? 0x9acf32 : 0x79b432, 0, 0.203, 0, 0.129, 0.247, 0.097)
    return g
  })
  const stalk = rod(root, 0x679f25, [0, 0, 0], [0, 1, 0], 0.044)
  const head = group(root)
  const rounds = blades.map((blade, k) => {
    const crown = group(head)
    const n = [7, 5, 9][k]
    const ring = Array.from({ length: n }, (_, i) => {
      const socket = group(crown)
      socket.rotation.y = (tau * (i + (k === 1 ? 0.5 : 0.2))) / n
      const petal = part(socket, blade, 0xffe055)
      if (k === 1 && (i === 0 || i === n - 1)) petal.scale.y = 0.74
      return petal
    })
    return { crown, ring }
  })
  const pollen = group(head)
  const honey = oval(pollen, 0xffae0a, 0, 0, 0, 0.146, 0.119, 0.146)
  const mint = part(pollen, jewel, 0x16e1b5)
  mint.scale.set(0.165, 0.171, 0.165)
  mint.rotation.set(0.25, 0.57, 0.17)
  const shine = oval(pollen, 0xfff8d2, -0.048, 0.106, 0.031, 0.045, 0.031, 0.043)
  let shape = 0
  function choose(id: number) {
    shape = id >> 3
    const palette = petals[(id >> 1) & 3]
    rounds.forEach((v, k) => (v.crown.visible = k === shape))
    rounds[shape].ring.forEach((m, j) => (m.material = mat(palette[j % 3])))
    pollen.position.y = shape === 1 ? 0.299 : 0.124
    honey.visible = (id & 1) === 0
    mint.visible = !honey.visible
    shine.position.y = honey.visible ? 0.105 : 0.138
  }
  function move(time: number, growth: number, boost: number) {
    const opening = 0.27 * smooth(growth, 0.05, 0.8) + 0.73 * smooth(growth, 0.71, 1)
    const wave = Math.sin(time * 2.08 + side)
    const cup = shape === 1
    root.rotation.z = side * -0.07 + 0.046 * wave
    leaf[0].rotation.x = 0.86 + 0.34 * growth + 0.08 * wave
    leaf[1].rotation.x = 0.82 + 0.4 * growth - 0.07 * wave
    greens.scale.setScalar(0.85 + 0.19 * growth + boost * 0.15)
    const height = 0.214 + (cup ? 0.163 : 0.278) * growth
    stalk.scale.y = head.position.y = height
    stalk.position.y = height * 0.5
    head.rotation.x = (cup ? -0.16 : 0.21 + opening * 0.49) + 0.073 * wave
    head.rotation.y = side * 0.19 + wave * 0.16
    head.scale.setScalar(0.69 + 0.125 * growth + 0.185 * opening + boost * 0.15)
    const angle = cup ? 0.22 + 0.37 * opening : 0.475 + 0.907 * opening
    rounds[shape].ring.forEach((m, j) => (m.rotation.x = angle + 0.082 * (j % 2)))
    pollen.visible = opening > 0
    pollen.scale.setScalar(opening)
  }
  return { choose, move }
}

function barrier(p: Group) {
  const stones = group(p)
  const data = [
    [0, 0, -0.116, 0.74, 0.671, 0.59, 0x928879],
    [-0.564, 0.039, 0.159, 0.39, 0.395, 0.421, 0xafa795],
    [0.573, -0.035, 0.112, 0.329, 0.296, 0.385, 0xb7af97],
    [0.15, 0.028, 0.393, 0.372, 0.226, 0.261, 0xd2c7af],
  ]
  for (const [j, [a, b, d, w, h, l, c]] of data.entries()) {
    const rock = part(stones, boulder, c, a, b, d)
    rock.scale.set(w, h, l)
    rock.rotation.set(0.17, j * 1.63, 0.19)
  }
  for (let i = 0; i < 5; i++) {
    oval(
      stones,
      i % 2 ? 0x87a733 : 0xa5bc39,
      -0.27 + 0.102 * i,
      0.581 + 0.044 * Math.sin(i),
      -0.17 + 0.093 * Math.cos(i),
      0.151,
      0.092,
      0.154,
    )
  }
  return stones
}

function basin(p: Group) {
  const flat = group(p)
  const bottom = box(flat, 0x999381, 0, 0.132, 0, 1.67, 0.239, 1.126, 0.106)
  for (const s of [-1, 1]) {
    oval(flat, 0xd3c6ae, s * 0.594, 0.245, -0.192, 0.21, 0.076, 0.162)
    oval(flat, 0xa38a78, s * 0.681, 0.249, 0.148, 0.107, 0.082, 0.14)
    oval(flat, 0xfbefe1, s * 0.479, 0.24, 0.093, 0.132, 0.068, 0.107)
    rod(flat, 0xfffbea, [0, 0.265, 0.133], [s * 0.257, 0.265, -0.157], 0.058)
  }
  return { flat, bottom }
}

function spray(parent: Group) {
  const drops = Array.from({ length: 10 }, (_, i) =>
    oval(parent, i % 3 ? 0x47dafa : 0xfbffff, 0, 0, 0, 0.05, 0.05, 0.05),
  )
  const sparks = Array.from({ length: 6 }, (_, i) => {
    const g = group(parent)
    const c = i % 2 ? 0xffed3b : 0xfff8bf
    oval(g, c, 0, 0, 0, 0.041, 0.134, 0.034)
    oval(g, c, 0, 0, 0, 0.122, 0.043, 0.033)
    return g
  })
  function move(time: number, t: number, flow: boolean, success: boolean, won: boolean, inlets: number[]) {
    drops.forEach((d, i) => {
      const f = (t - i * 0.023) / 0.405
      const splash = f >= 0 && f < 1
      d.visible = flow && t >= 0 && (splash || i < 4)
      if (!d.visible) return
      const p = splash ? f : (time * 0.87 + i * 0.236) % 1
      const a = i * 2.39
      const reach = (splash ? 0.793 : 0.291) * p
      const start = inlets.length ? inlets[i % inlets.length] : 0
      d.position.set(
        start * (1 - 0.58 * p) + (i % 2 ? 1 : -1) * reach * (0.65 + 0.35 * Math.cos(a)),
        0.298 + (splash ? 2.54 : 0.93) * p * (1 - p),
        -0.386 + reach * (0.319 + 0.456 * Math.sin(a)),
      )
      const fade = won ? 1 - smooth(t, runout, runout + 0.17) : 1
      const r = (splash ? 0.078 : 0.05) * Math.sin(p * Math.PI) * fade
      d.visible = r > 0
      d.scale.set(r, r * (1.1 + Math.abs(p - 0.5)), r)
    })
    sparks.forEach((s, i) => {
      const p = (t - 0.212 - i * 0.029) / (won ? 0.67 : 0.44)
      s.visible = success && p >= 0 && p < 1 && (won || i < 3)
      if (!s.visible) return
      const a = i * 2.41 + p * 0.25
      const w = 0.41 + p * 0.721
      s.position.set(Math.sin(a) * w, 0.51 + p * 0.76, Math.cos(a) * w * 0.636)
      s.scale.setScalar(Math.sin(p * Math.PI) * (won ? 1.06 : 0.84))
      s.rotation.set(-0.79, 0, a + p * 1.6)
    })
  }
  return move
}

const gold = mat(0xffdf40),
  aqua = mat(0x23edff)
const damp = (dry: number, wet: number) =>
  Array.from({ length: 12 }, (_, i) => mat(new Color(dry).lerp(new Color(wet), i / 11)))
const basinColours = damp(0x998e7c, 0x24bdf7)
const soilColours = damp(0x965324, 0x68351f)

function bed(parent: Group, i: number) {
  const row = Math.floor(i / 3)
  const root = group(parent, x(i), y(row), z(row))
  shade(root, 0, 0.014, 0, 1.465, 1.07, 0.426)
  const rock = barrier(root)
  const raised = group(root)
  part(raised, course, 0xd28a39, 0, 0, 0)
  part(raised, course, 0xffb954, 0, 0.153, 0)
  const rim = part(raised, piping, 0x2fe2fb, 0, 0.282, 0)
  const { flat, bottom } = basin(raised)
  const garden = group(raised)
  const soil = box(garden, 0x945323, 0, 0.118, 0, 1.67, 0.241, 1.126, 0.107)
  const plants = [sprig(garden, -1), sprig(garden, 1)]
  for (let j = 0; j < 7; j++) {
    const a = 2.4 * j + i
    oval(
      garden,
      j % 2 ? 0xaf763a : 0x834725,
      0.679 * Math.cos(a),
      0.229,
      0.39 * Math.sin(a),
      0.097,
      0.047,
      0.061,
    )
  }
  const sprayWater = spray(root)
  const inlets: number[] = []
  let growth = 0,
    delta = 0,
    hit = false,
    flow = false
  function show(frame: CascadeFrame, animate: boolean) {
    const id = frame.flowers[i]
    rock.visible = id === -2
    raised.visible = !rock.visible
    flat.visible = id === -1
    garden.visible = id >= 0
    hit = frame.hits[i] > 0
    flow = frame.water[i] > 0 || hit
    inlets.length = 0
    for (const [j, dest] of frame.exits.entries()) {
      if (dest === i && frame.water[j] > frame.hits[j]) inlets.push((j + 3 - i) * shift)
    }
    if (!garden.visible) return
    growth = frame.grown[i] / frame.needs[i]
    delta = animate ? frame.hits[i] / frame.needs[i] : 0
    plants.forEach((v) => v.choose(id))
  }
  function update(time: number, elapsed: number, won: boolean) {
    const local = elapsed - arrival(row)
    const pulse = 0.5 + 0.5 * Math.sin(3.84 * time + i * 0.44)
    const awarded = won && garden.visible && local >= 0.285
    const wet = flow && local >= 0
    rim.visible = (hit && wet) || awarded
    rim.material = awarded ? gold : aqua
    const wetness = wet
      ? Math.round(11 * smooth(local, 0, 0.142) * (won ? 1 - smooth(local, runout, runout + 0.28) : 1))
      : 0
    bottom.material = basinColours[wetness]
    soil.material = soilColours[wetness]
    rim.position.y = 0.274 + 0.016 * pulse
    rim.scale.set(1 + 0.012 * pulse, 1, 1 + 0.019 * pulse)
    if (garden.visible) {
      for (let j = 0; j < 2; j++) {
        const t = local - j * 0.054
        const growthNow = growth + delta * smooth(t, 0.048, 0.565)
        const bounce = delta > 0 && t > 0 && t < 0.62 ? Math.sin(t * 5.068) : 0
        plants[j].move(time + i * 1.8, growthNow, bounce)
      }
    }
    sprayWater(time + i * 0.32, local, flow, hit || (won && garden.visible), won, inlets)
  }
  return { show, update }
}

export function cascade(parent: Group) {
  const paths = channels(group(parent))
  const field = group(parent)
  const cells = Array.from({ length: 9 }, (_, i) => bed(field, i))
  const upload = batch(field, true)
  let elapsed = 4,
    won = false
  function show(frame: CascadeFrame, animate: boolean) {
    won = frame.won
    elapsed = animate ? 0 : 4
    paths.show(frame, animate)
    cells.forEach((cell) => cell.show(frame, animate))
  }
  function update(time: number, dt: number) {
    elapsed = Math.min(4, elapsed + dt)
    paths.move(time, elapsed)
    cells.forEach((cell) => cell.update(time, elapsed, won))
    upload()
  }
  return { show, update }
}
