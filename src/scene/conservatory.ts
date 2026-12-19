import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three'
import { batch } from './lighting'
import { ball, box, group, part, random, rod, shade, texture, wood } from './primitives'
import { counterY, florets, room } from './conservatory-room'

const tau = Math.PI * 2
const cream = 0xffefbf,
  gold = 0xffbf47,
  mint = 0x5bb9a5
const circle = new TorusGeometry(1, 0.024, 7, 48)
const profile = (p: number[][]) =>
  new LatheGeometry(
    p.map(([r, y]) => new Vector2(r, y)),
    48,
  )

// Each line is a turned ceramic profile. All three pots share the mould and
// have the same soil line at y=0, but the result has a wider, mint glaze.
const bowl = profile([
  [0, -0.741],
  [0.633, -0.741],
  [0.698, -0.729],
  [0.761, -0.698],
  [0.8, -0.645],
  [0.848, -0.545],
  [0.911, -0.23],
  [0.921, -0.129],
  [0.911, -0.093],
  [0.808, -0.091],
  [0.746, -0.594],
  [0, -0.678],
])
const brim = profile([
  [0.825, -0.12],
  [0.896, -0.162],
  [0.942, -0.15],
  [0.978, -0.13],
  [1, -0.094],
  [1, 0.003],
  [0.985, 0.033],
  [0.953, 0.053],
  [0.89, 0.058],
  [0.851, 0.043],
  [0.829, 0.022],
  [0.81, -0.011],
  [0.805, -0.12],
])
const dish = profile([
  [0, -0.82],
  [0.693, -0.82],
  [0.767, -0.814],
  [0.804, -0.791],
  [0.817, -0.742],
  [0.803, -0.718],
  [0.769, -0.702],
  [0.6, -0.71],
  [0, -0.71],
])
function stripe(p: Group, r: number, y: number, color: number, width: number) {
  const stripe = part(p, circle, color, 0, y, 0)
  stripe.rotation.x = Math.PI / 2
  stripe.scale.set(r, r, width / 0.024)
  stripe.castShadow = false
}

function specimen(parent: Group, awards: Group[], side: number) {
  const x = side * 2.2,
    z = side === 0 ? 0.42 : 0
  const r = side ? 0.638 : 0.792
  const pot = group(parent, x, 0, z)
  const pale = side ? 0xf6996d : 0x7ad4ba
  const body = side ? 0xec845e : mint
  shade(pot, 0, -0.812, 0, r * 1.59, r * 1.4, 0.51)
  shade(pot, 0, -0.809, 0, r * 1.14, r * 1.02, 0.37)
  part(pot, dish, side ? 0xc76547 : 0x389487).scale.set(r, 1, r)
  part(pot, bowl, body).scale.set(r, 1, r)
  part(pot, brim, pale).scale.set(r, 1, r)
  stripe(pot, r * 0.997, -0.047, cream, 0.014)
  stripe(pot, r * 0.801, -0.749, pale, 0.013)
  // The earth has a slightly uneven edge and little clumps of potting mix.
  ball(pot, 0x71412e, 0, -0.067, 0, r * 0.842, 0.067, r * 0.842)
  const rng = random(273 + side)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * tau,
      rad = r * (0.385 + 0.39 * rng())
    const size = 0.017 + rng() * 0.042
    ball(
      pot,
      [0x905237, 0x653724, 0x7f4733][i % 3],
      Math.sin(a) * rad,
      -0.013,
      Math.cos(a) * rad,
      size,
      0.022 + rng() * 0.013,
      size * 0.93,
    )
  }
  const gilded = group(awards[9], x, 0, z)
  stripe(gilded, r * 0.991, -0.008, gold, 0.021)
  stripe(gilded, r * 0.985, -0.098, gold, 0.019)
  stripe(gilded, r * 0.807, -0.775, gold, 0.02)
  if (side) {
    const motif = group(awards[4], x, -0.393, z)
    for (let i = -2; i <= 2; i++) {
      const leaf = group(motif)
      leaf.rotation.y = 0.344 * i
      leaf.rotation.x = -0.117
      ball(leaf, cream, 0, -0.063, r * 0.887, 0.062, 0.109, 0.024).rotation.z =
        i > 0 ? -0.64 : i < 0 ? 0.64 : 0
      ball(leaf, cream, 0, -0.207, r * 0.88, 0.028, 0.028, 0.023)
    }
  } else {
    const seal = group(awards[0], x, -0.392, z + r * 0.889)
    seal.rotation.x = -0.131
    ball(seal, 0x328c7e, 0, -0.015, 0.002, 0.215, 0.21, 0.048)
    florets(seal, 0, 0, 0.056, 0.97, 0xfffae4)
    const badge = group(awards[11], x, -0.4, z + r * 0.898)
    badge.rotation.x = -0.131
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const feather = ball(
          badge,
          i % 2 ? 0xf4a62a : 0xffd260,
          s * (0.291 + 0.034 * i),
          -0.072 + i * 0.081,
          -0.047,
          0.149,
          0.054,
          0.04,
        )
        feather.rotation.set(0, s * 0.42, s * (0.123 + i * 0.127))
      }
      box(badge, 0xff7654, s * 0.106, -0.153, 0.016, 0.097, 0.236, 0.044, 0.019).rotation.z = s * 0.31
    }
    part(badge, circle, gold, 0, 0, 0.055).scale.set(0.22, 0.22, 1.08)
    ball(badge, 0xf2932b, 0, 0, 0.174, 0.071, 0.071, 0.04)
    ball(badge, 0xffef8c, -0.015, 0.015, 0.207, 0.022, 0.022, 0.014)
  }
}

function tools(p: Group) {
  for (const s of [-1, 1]) {
    const tool = group(p, s * 2.935, counterY + 0.076, 0.91)
    tool.rotation.y = -s * 0.487
    shade(tool, 0, -0.07, 0, 0.235, 0.73, 0.37)
    rod(tool, 0x71928b, [0, 0, -0.245], [0, 0, 0.188], 0.034)
    ball(tool, wood(0xaf6635), 0, 0, 0.278, 0.081, 0.069, 0.235)
    rod(tool, 0xffd166, [0, 0, 0.114], [0, 0, 0.179], 0.073)
    if (s < 0) {
      ball(tool, 0x92bcb3, 0, 0.007, -0.343, 0.157, 0.055, 0.264)
      ball(tool, 0x5a8785, 0, 0.054, -0.346, 0.09, 0.017, 0.155)
    } else {
      rod(tool, 0x78999a, [-0.134, 0, -0.205], [0.134, 0, -0.205], 0.033)
      for (const d of [-1, 0, 1]) {
        rod(tool, 0x92bcb3, [d * 0.134, 0, -0.205], [d * 0.134, 0.025, -0.488], 0.03)
        ball(tool, 0x92bcb3, d * 0.134, 0.025, -0.488, 0.03, 0.03, 0.036)
      }
    }
  }
}

function wateringCan(parent: Group) {
  const p = group(parent, -1.18, counterY, -0.807)
  shade(p, 0, 0.012, 0, 0.558, 0.475, 0.37)
  ball(p, 0x54b8aa, 0, 0.228, 0, 0.267, 0.26, 0.233)
  rod(p, 0x60bfb0, [0, 0.061, 0], [0, 0.442, 0], 0.246)
  stripe(p, 0.242, 0.413, 0xffdc89, 0.018)
  ball(p, 0x308880, 0, 0.463, 0, 0.188, 0.025, 0.184)
  part(p, new TorusGeometry(0.178, 0.031, 7, 28), 0x258f86, -0.211, 0.29, 0)
  rod(p, 0x64b8a7, [0.157, 0.113, 0], [0.333, 0.544, 0.094], 0.045)
  ball(p, 0xf8b34f, 0.34, 0.557, 0.105, 0.092, 0.057, 0.084).rotation.z = -0.46
  florets(p, 0, 0.222, 0.242, 0.416, cream)
}

function gingham(parent: Group) {
  const map = texture(128, (c) => {
    c.fillStyle = '#ffeed6'
    c.fillRect(0, 0, 128, 128)
    c.fillStyle = 'rgba(237,119,99,.43)'
    c.fillRect(0, 0, 64, 128)
    c.fillRect(0, 0, 128, 64)
    for (let n = 0; n < 128; n += 4) {
      c.fillStyle = 'rgba(255,255,255,.15)'
      c.fillRect(n, 0, 1, 128)
      c.fillRect(0, n, 128, 1)
    }
  })
  // Bend a single continuous piece of gingham over the front of the bench.
  const path = [
    [-1.68, -0.815],
    [1.68, -0.815],
    [1.735, -0.817],
    [1.764, -0.837],
    [1.771, -0.878],
    [1.77, -1.378],
    [1.804, -1.712],
  ]
  const positions: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  let length = 0
  for (let i = 0; i < path.length; i++) {
    const [z, y] = path[i]
    if (i > 0) length += Math.hypot(path[i - 1][0] - z, path[i - 1][1] - y)
    positions.push(-1.07, y, z, 1.07, y, z)
    uv.push(0, length / 0.357, 6, length / 0.357)
    const a = i * 2
    if (i) faces.push(a - 2, a, a - 1, a - 1, a, a + 1)
  }
  const fabric = new BufferGeometry()
  fabric.setAttribute('position', new Float32BufferAttribute(positions, 3))
  fabric.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  fabric.setIndex(faces)
  fabric.computeVertexNormals()
  part(parent, fabric, new MeshStandardMaterial({ map, roughness: 1 }))
  for (let i = -7; i <= 7; i++) ball(parent, cream, i * 0.14, -1.711, 1.795, 0.071, 0.068, 0.04)
}

function lanterns(parent: Group) {
  for (const side of [-1, 1]) {
    const p = group(parent, side * 2.49, 1.756, -2.36)
    rod(p, 0x8c5a35, [0, 0.183, 0], [0, 0.391, -0.472], 0.016)
    ball(p, 0xffb735, 0, 0, 0, 0.167, 0.224, 0.165)
    for (const s of [-1, 1]) {
      ball(p, 0xaa6533, 0, 0.198 * s, 0, 0.113, 0.046, 0.114)
      ball(p, 0xf5c05c, 0, 0.258 * s, 0, 0.043, 0.045, 0.043)
    }
  }
}

function garland(parent: Group) {
  const points: [number, number, number][] = []
  rod(parent, 0x9f6b36, [0, 2.316, -2.189], [0, 2.719, -2.83], 0.013)
  ball(parent, 0xf2a343, 0, 2.316, -2.189, 0.071, 0.071, 0.067)
  for (let i = -14; i <= 14; i++) {
    const x = i * 0.237
    const y = 2.316 - 0.388 * Math.sin((Math.abs(i) * Math.PI) / 14)
    const p: [number, number, number] = [x, y, -2.189]
    if (i > -14) rod(parent, 0x9f6b36, points[points.length - 1], p, 0.011)
    if (i % 2 !== 0) {
      ball(parent, 0xc37838, x, y - 0.025, p[2], 0.042, 0.039, 0.037)
      ball(parent, 0xffdf70, x, y - 0.102, p[2], 0.065, 0.079, 0.062)
    }
    points.push(p)
  }
  return points
}

function sparks(parent: Group) {
  const glow = texture(64, (c) => {
    const fade = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgba(255,255,255,.95)')
    fade.addColorStop(0.26, 'rgba(255,255,255,.46)')
    fade.addColorStop(0.54, 'rgba(255,235,154,.19)')
    fade.addColorStop(1, 'rgba(255,197,95,0)')
    c.fillStyle = fade
    c.fillRect(0, 0, 64, 64)
  })
  const surface = new MeshBasicMaterial({
    map: glow,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const halos = new InstancedMesh(new PlaneGeometry(1, 1), surface, 48)
  halos.frustumCulled = false
  parent.add(halos)
  const light = new Group()
  light.rotation.x = -0.36
  function add(x: number, y: number, z: number, r: number) {
    light.position.set(x, y, z)
    light.scale.setScalar(r)
    light.updateMatrix()
    halos.setMatrixAt(halos.count++, light.matrix)
  }
  const rand = random(442)
  const grains = Array.from({ length: 18 }, () => ({
    x: rand() * 8 - 4,
    y: rand() * 3 - 0.38,
    z: rand() * 1.34 - 1.89,
    offset: rand(),
    speed: 0.063 + 0.091 * rand(),
  }))
  return (time: number, count: number, cord: number[][]) => {
    halos.count = 0
    for (const d of grains) {
      const t = (time * d.speed + d.offset) % 1
      add(d.x + 0.23 * Math.sin(t * tau), d.y + 0.789 * t, d.z, 0.112 * Math.sin(Math.PI * t))
    }
    if (count >= 9) {
      for (const s of [-1, 1]) add(2.49 * s, 1.821, -2.184, 0.879 + 0.06 * Math.sin(time * 1.94 + s))
    }
    if (count >= 11) {
      for (let i = 1; i < cord.length; i += 2) {
        const [x, y, z] = cord[i]
        add(x, y - 0.067, z + 0.085, 0.394 + 0.079 * Math.cos(i * 0.79 + 2.35 * time))
      }
    }
    halos.instanceMatrix.needsUpdate = true
  }
}

function ladybird(p: Group, side: number) {
  const bug = group(p)
  const dark = 0x543632
  shade(bug, 0, 0.007, 0, 0.162, 0.213, 0.37)
  ball(bug, dark, 0, 0.045, 0, 0.087, 0.05, 0.101)
  ball(bug, dark, 0, 0.069, 0.084, 0.071, 0.063, 0.071)
  for (const s of [-1, 1]) {
    ball(bug, 0xe54432, s * 0.044, 0.073, -0.023, 0.047, 0.065, 0.096)
    ball(bug, dark, s * 0.047, 0.136, -0.03, 0.019, 0.009, 0.019)
    ball(bug, dark, s * 0.077, 0.108, 0.014, 0.017, 0.023, 0.017)
    ball(bug, cream, s * 0.032, 0.094, 0.141, 0.009, 0.014, 0.011)
  }
  return (time: number) => {
    const t = 0.467 * time + side
    bug.position.set(side * (1.215 + 0.187 * Math.cos(t)), counterY + 0.013, 0.784 + 0.328 * Math.sin(t))
    bug.rotation.set(
      0.041 * Math.cos(t * 18),
      Math.atan2(-side * 0.187 * Math.sin(t), 0.328 * Math.cos(t)),
      0.073 * Math.sin(16 * t),
      'YXZ',
    )
  }
}

export function conservatory(parent: Group) {
  const fixed = group(parent)
  const moving = group(parent)
  const awards = Array.from({ length: 12 }, () => group(fixed))
  const ends = room(fixed, awards)
  const wide = matchMedia('(min-aspect-ratio: 1/1)')
  ends.visible = wide.matches
  for (const side of [-1, 1, 0]) specimen(fixed, awards, side)
  tools(awards[1])
  wateringCan(awards[5])
  gingham(awards[6])
  lanterns(awards[8])
  const cord = garland(awards[10])
  const bugs = [ladybird(moving, -1), ladybird(moving, 1)]
  const animate = sparks(parent)
  const bead = new SphereGeometry(1, 8, 6)
  fixed.traverse((node) => {
    if (!(node instanceof Mesh && node.geometry instanceof SphereGeometry)) return
    // Soil crumbs, dots of paint and the tiny flower petals already receive
    // ambient occlusion. Keep them out of the extra shadow pass.
    if (Math.max(node.scale.x, node.scale.y, node.scale.z) < 0.11) {
      node.geometry = bead
      node.castShadow = false
    }
  })
  // Rebuild instance attributes only when another commission has been
  // completed. The two ladybirds and a single light buffer move each frame.
  const refresh = batch(fixed, true)
  const upload = batch(moving, true)
  let count = -1
  function show(completed: number) {
    if (count === completed) return
    count = completed
    awards.forEach((g, i) => (g.visible = count > i))
    moving.visible = count >= 3
    refresh()
  }
  function update(time: number, _dt: number) {
    if (ends.visible !== wide.matches) {
      ends.visible = wide.matches
      refresh()
    }
    animate(time, count, cord)
    if (moving.visible) {
      for (const pose of bugs) pose(time)
      upload()
    }
  }
  show(0)
  fixed.traverse((node) => (node.matrixAutoUpdate = false))
  update(0, 0)
  return { show, update }
}
