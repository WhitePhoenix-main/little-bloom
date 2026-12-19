import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three'
import { parkX, parkZ, type ParkFrame } from '../park-types'
import { garden } from './park-land-garden'
import { parkMeadow, edgeAt } from './park-land-meadow'
import { type Builders, builders, coral, cream, honey, ice, mint, pine, tau, walnut } from './park-land-parts'
import { random } from './primitives'

type Flag = { x: number; y: number; z: number; direction: number; tint: number }
type Glide = { x: number; z: number; axis: number; cell: number }

// Low gate posts leave room to follow a visitor stepping through.
// Flags always unroll across the screen, even for side entrances.
function gate(p: Builders, f: ParkFrame, i: number, x: number, z: number) {
  const [dx, dz] = edgeAt(i, f.w, f.h)
  const { box, bead } = p
  const shade = f.terrain[i] === 'S' ? mint : coral
  const ox = x + 0.612 * dx,
    oz = z + 0.483 * dz
  box(0xffdc98, x, -0.031, z, 1.505, 0.158, 1.505)
  const dot = (a: number, b: number, q: number) =>
    bead(0xe4b276, x + dx * a + dz * b, 0.049, z + dz * a - dx * b, q, 0.007, 0.043)
  dot(0.24, -0.255, 0.068)
  dot(0.317, 0.211, 0.085)
  dot(0.317, -0.115, 0.037)
  const banner = dx || (x < 0 ? 1 : -1)
  let flag: Flag = { x: ox, y: 0, z: oz, direction: -banner, tint: shade }
  for (const k of [-1, 1]) {
    const px = ox + dz * k * 0.553,
      pz = oz - dx * k * 0.513
    const tall = dx ? dx * k > 0 : dz * k === banner
    const height = tall ? (dx ? 0.94 : 1.09) : 0.648
    box(walnut, px, 0.131, pz, 0.317, 0.231, 0.317)
    box(pine, px, height * 0.5, pz, 0.19, height, 0.186)
    box(shade, px, 0.296, pz, 0.231, 0.115, 0.233)
    box(cream, px, height - 0.044, pz, 0.234, 0.122, 0.234)
    if (!tall && f.terrain[i] === 'S') {
      // Lea's posy doubles as an entrance cue when the flag colours
      // are difficult to tell apart.
      bead(mint, px, height + 0.063, pz, 0.213, 0.137, 0.185)
      for (const dir of [-1, 1]) {
        bead(
          0x82bd45,
          px + dir * 0.145,
          height + 0.128,
          pz + 0.014,
          0.163,
          0.072,
          0.088,
          0,
          0.47 * dir,
          0.31 * dir,
        )
        bead(dir === 1 ? cream : honey, px + dir * 0.101, height + 0.167, pz - 0.062, 0.105, 0.116, 0.11)
      }
      bead(0xff778a, px, height + 0.203, pz + 0.096, 0.124, 0.125, 0.114)
    } else bead(tall ? honey : shade, px, height + 0.065, pz, 0.133, 0.137, 0.133)
    if (tall) flag = { x: px, y: height - 0.132, z: pz, direction: -banner, tint: shade }
    const u = px + dx * 0.145,
      v = pz + dz * 0.145
    bead(0x66ac4b, u, 0.106, v, 0.207, 0.158, 0.22)
    bead(shade, u, 0.221, v, 0.137, 0.105, 0.139)
    if (f.season === 3) bead(ice, u, 0.294, v, 0.114, 0.051, 0.102)
  }
  return flag
}

// Each pennant has a notched trailing edge and a lighter silk stripe.
// One ribbon buffer covers the entrance and up to three destinations.
function windsocks(root: Group) {
  const geometry = new BufferGeometry()
  const strips = 5,
    capacity = 4
  const n = (strips + 1) * 3 * capacity
  const position = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage)
  const normal = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage)
  const color = new BufferAttribute(new Float32Array(n * 3), 3)
  const indices: number[] = []
  for (let k = 0; k < capacity; k++) {
    for (let j = 0; j < strips; j++) {
      const i = 3 * (k * (strips + 1) + j)
      for (const a of [i, i + 1]) indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('color', color)
  geometry.setDrawRange(0, 0)
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({ side: DoubleSide, vertexColors: true, roughness: 0.93 }),
  )
  mesh.frustumCulled = false
  root.add(mesh)
  const tint = new Color()
  let flags: Flag[] = []
  function update(t: number) {
    let i = 0
    for (const flag of flags) {
      for (let k = 0; k <= strips; k++) {
        const w = k / strips
        const phase = w * 5.7 - t * 3 + flag.z
        const s = Math.sin(phase),
          q = Math.cos(phase)
        const span = flag.direction * 0.651
        const a = flag.x + w * span
        const b = flag.y + w * (0.02 + 0.078 * s)
        const c = flag.z + w * 0.077 * q
        // Cross the tangent with the short edge of the silk. The standard
        // material normalises this, no per-frame mesh traversal is needed.
        const dy = 0.02 + 0.078 * (s + w * 5.7 * q),
          dz = 0.077 * (q - w * 5.7 * s)
        for (let j = 0; j < 3; j++)
          normal.setXYZ(i + j, 0.219 * dy + 0.277 * dz, -span * 0.219, -span * 0.277)
        position.setXYZ(i++, a, b, c)
        const notch = k === strips ? 0.124 * flag.direction : 0
        position.setXYZ(i++, a - notch, b - 0.138, c + 0.109)
        position.setXYZ(i++, a, b - 0.277, c + 0.219)
      }
    }
    position.needsUpdate = true
    normal.needsUpdate = true
  }
  function set(next: Flag[]) {
    flags = next
    let i = 0
    for (const f of flags) {
      for (let k = 0; k <= strips; k++) {
        tint.setHex(f.tint).multiplyScalar(k === 1 ? 1.47 : 1)
        color.setXYZ(i++, tint.r, tint.g, tint.b)
        color.setXYZ(i++, tint.r, tint.g, tint.b)
        color.setXYZ(i++, tint.r, tint.g, tint.b)
      }
    }
    color.needsUpdate = true
    geometry.setDrawRange(0, flags.length * 12 * strips)
  }
  return { set, update }
}

function shore(p: Builders, f: ParkFrame, i: number, x: number, z: number) {
  const { terrain, w } = f
  const bank = [i - w, i % w ? i - 1 : -1, i + w, i % w < w - 1 ? i + 1 : -1]
  const choices = [0, 1, 2, 3].filter((j) => terrain[bank[j]] === '.')
  const rng = random(i * 4271 + f.index * 67)
  const side = choices[Math.floor(rng() * choices.length)]
  const vertical = terrain[i + w] === '~' || terrain[i - w] === '~'
  if (choices.length && rng() > 0.19) {
    const dx = [0, -1, 0, 1][side],
      dz = [-1, 0, 1, 0][side]
    const shift = (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.121)
    const ox = x + dx * 0.595 + dz * shift,
      oz = z + dz * 0.595 - dx * shift
    if (f.season === 3) {
      p.bead(ice, ox, 0.048, oz, 0.176, 0.145, 0.12)
      p.bead(ice, ox + dz * 0.117, 0.038, oz - dx * 0.125, 0.091, 0.092, 0.084)
    } else if (rng() < 0.39) {
      p.bead(0x40b789, ox - dx * 0.19, 0.027, oz - dz * 0.19, 0.191, 0.035, 0.15)
      p.bead(f.index === 10 ? 0xffc248 : 0xffb5c2, ox - dx * 0.19, 0.084, oz - dz * 0.19, 0.091, 0.066, 0.081)
    } else {
      p.bead(0x9ab272, ox, 0.022, oz, 0.131, 0.123, 0.14)
      p.bead(0x65b276, ox - 0.066, 0.154, oz, 0.045, 0.214, 0.044, 0, 0, 0.331)
      p.bead(0x7db858, ox + 0.062, 0.207, oz, 0.048, 0.29, 0.041, 0.21, 0, -0.139)
      p.bead(0xbd7d46, ox + 0.109, 0.468, oz + 0.062, 0.05, 0.106, 0.049, 0.21, 0, -0.139)
    }
  }
  return { x, z, cell: i, axis: Number(vertical) }
}

function breeze(p: Builders) {
  const rng = random(53729)
  const fringes = Array.from({ length: 44 }, () => ({
    x: rng() - 0.5,
    z: rng() - 0.5,
    t: rng(),
    s: 0.61 + rng() * 0.49,
  }))
  const hues = [0xffabba, 0xffffa3, 0xff8840, 0xf4ffff]
  function update(f: ParkFrame, waters: Glide[], time: number) {
    const { season, w, h } = f
    const summer = season === 1,
      winter = season === 3
    const count = summer ? 13 : winter ? 44 : 23
    const { motion } = p
    motion.clear()
    for (let i = 0; i < count; i++) {
      const { x, z, t, s } = fringes[i]
      const a = s * time + t * tau
      const d = (t + s * time * 0.146) % 1
      const r =
        (summer ? 0.054 : season === 0 ? 0.077 : winter ? 0.047 : 0.079) *
        Math.min(1, Math.sin(d * Math.PI) * 3.2)
      const u = x * w * 1.88 + Math.sin(a * 0.84) * 0.355 + (d - 0.5) * (summer ? 0.133 : 1.829)
      const v = z * h * 1.96 + Math.cos(a * 0.75) * 0.237
      const y = summer ? 0.573 + 0.252 * Math.sin(a * 1.92) : 0.025 + 2.592 * (1 - d)
      const c = winter && f.index === 15 && i % 3 === 0 ? 0x95ffe2 : i % 4 || winter ? hues[season] : cream
      motion.add(
        c,
        u,
        y,
        v,
        r * s,
        r * (winter ? 0.86 : 0.33),
        r * (winter ? 0.91 : 1.27),
        a,
        a * 0.83,
        a * 0.42,
      )
    }
    for (const { cell, x, z, axis } of waters) {
      if (f.cells[cell].kind !== 0) continue
      const t = cell * 71.37 + time * 0.65
      const dx = 0.234 * Math.sin(t)
      const dz = (((t * 0.31) % 1) - 0.5) * 0.8
      const r = 0.084 + 0.041 * Math.cos(t * 2.7)
      const u = x + (axis ? dx : dz),
        v = z + (axis ? dz : dx)
      motion.add(ice, u, 0.022, v, r, 0.012, 0.021)
      motion.add(ice, u - 0.113, 0.022, v + 0.074, r * 0.42, 0.014, 0.024)
    }
    motion.flush()
  }
  return update
}

export function parkLand(root: Group) {
  const painter = parkMeadow(root)
  const parts = builders(root)
  const flags = windsocks(root)
  const drift = breeze(parts)
  let current: ParkFrame | undefined
  let terrainKey = '',
    painted = ''
  const streams: Glide[] = []
  function show(f: ParkFrame) {
    current = f
    const key = [f.index, f.season, f.w, f.h, f.terrain.join('')].join('/')
    const surface = key + Number(f.showcase)
    if (surface !== painted) {
      painter(f)
      painted = surface
    }
    if (key === terrainKey) return
    terrainKey = key
    parts.reset()
    streams.length = 0
    garden(f, parts)
    const posts: Flag[] = []
    for (let i = 0; i < f.terrain.length; i++) {
      const kind = f.terrain[i]
      const x = parkX(i, f.w),
        z = parkZ(i, f.w, f.h)
      if (kind === '~') streams.push(shore(parts, f, i, x, z))
      if (kind === 'S' || kind === 'G') posts.push(gate(parts, f, i, x, z))
    }
    flags.set(posts)
    parts.finish()
    update(0, 0)
  }
  function update(time: number, _dt: number) {
    if (!current) return
    flags.update(time)
    drift(current, streams, time)
  }
  return { show, update }
}
