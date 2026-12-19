import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  MeshStandardMaterial,
  TubeGeometry,
  Vector3,
} from 'three'
import { smooth } from './flowers'
import { ball, group, part, shade } from './primitives'

export const tints = [0xffbf29, 0xff6275, 0x47bcf4, 0xa474ee]
const colours = [
  // Two tones of the same pigment across successive whorls.
  [0xff9a0d, 0xffcd28],
  [0xf5395a, 0xff6875],
  [0x1d8ae5, 0x42c4ff],
  [0x813bd9, 0xae76fa],
]
const pi = Math.PI
const tau = 2 * pi

// Each petal has volume, with a folded face, a curved spine and a softer
// colour at the tip. Adjacent sections share vertices, including both poles.
type Profile = (t: number, x: number, z: number) => [number, number, number, number, number]
function sweep(profile: Profile, sides = 16, rows = 15) {
  const points: number[] = [],
    glaze: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= rows; i++) {
    const t = 0.5 - 0.5 * Math.cos((pi * i) / rows)
    const pole = i === 0 || i === rows
    for (let j = 0; j < (pole ? 1 : sides); j++) {
      const a = (tau * j) / sides
      const [x, y, z, tone, glint] = profile(t, pole ? 0 : Math.cos(a), pole ? 0 : Math.sin(a))
      points.push(x, y, z)
      glaze.push(tone, glint)
    }
    if (i === 0) continue
    for (let j = 0; j < sides; j++) {
      const a = (i - 2) * sides + j + 1
      const b = (i - 2) * sides + ((j + 1) % sides) + 1
      if (i === 1) indices.push(0, a + sides, b + sides)
      else if (i === rows) indices.push(a, points.length / 3 - 1, b)
      else indices.push(a, a + sides, b + sides, a, b + sides, b)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('glaze', new Float32BufferAttribute(glaze, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// The tint is per instance. The two coefficients below are the local
// pigment density and the amount of cream at a vein or translucent edge.
function silk(colour: number) {
  const material = new MeshStandardMaterial({ color: colour, roughness: 0.65 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 glaze; varying vec2 bloomTone;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bloomTone=glaze;')
    shader.fragmentShader =
      'varying vec2 bloomTone;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb*bloomTone.x, vec3(1.,.945,.84), bloomTone.y);`,
      )
  }
  return material
}
const petalTints = colours.map(([outer, inner]) => [silk(outer), silk(inner)])
const greens = [0x489c44, 0x69b842, 0x8bc836, 0xa0ce34].map(silk)

const round = sweep(
  (t, u, v) => {
    const r = Math.sin(pi * t) ** 0.49
    const x = r * u
    return [
      x * (0.117 + 0.147 * t),
      t * 0.64,
      v * r * 0.091 + 0.063 * x * x + 0.028 * Math.sin(t * tau),
      0.59 + 0.46 * Math.sqrt(t),
      0.39 * t ** 4 + 0.044 * r * (1 + Math.cos(11 * u)),
    ]
  },
  16,
  13,
)
const pointed = sweep(
  (t, u, v) => {
    const r = Math.sin(pi * t) ** 0.73
    const x = r * u
    return [
      x * (0.212 - 0.102 * t),
      0.708 * t,
      0.061 * r * v + 0.116 * x * x - 0.119 * t ** 3 + 0.043 * Math.sin(pi * t),
      0.48 + 0.68 * t,
      0.49 * t ** 4 + 0.114 * x * x,
    ]
  },
  12,
  12,
)
const cup = sweep(
  (t, u, v) => {
    const r = Math.sin(pi * t) ** 0.52
    const x = u * r
    const curve = 0.413 * Math.sin(2.42 * t) + 0.12 * t + 0.078 * t ** 6
    return [
      x * (0.306 + t * 0.114),
      t * 1.014,
      curve + r * v * 0.082 - 0.153 * x * x,
      0.52 + 0.54 * Math.sqrt(t),
      0.31 * t ** 5 + 0.038 * r * (1 + Math.cos(14 * u)),
    ]
  },
  20,
  15,
)
const blade = sweep(
  (t, u, v) => {
    const r = Math.sin(pi * t) ** 0.7
    const x = r * u
    const rib = Math.exp(-u * u * 45) * r
    return [
      x * 0.211,
      t * 0.732,
      r * v * 0.074 + 0.105 * x * x - 0.105 * t ** 3 + 0.031 * rib,
      0.53 + 0.58 * t,
      0.159 * rib + 0.054 * t ** 4,
    ]
  },
  16,
  12,
)
const stem = new TubeGeometry(
  new CatmullRomCurve3([
    new Vector3(0, -0.02, 0),
    new Vector3(-0.027, 0.32, 0.026),
    new Vector3(0.038, 0.73, 0.013),
    new Vector3(0, 1, 0),
  ]),
  14,
  0.058,
  12,
)

const roundedDew = sweep(
  (t, u, v) => {
    const r = Math.sin(t * pi) ** 0.65 * (1.39 - t * 1.3)
    return [r * u, t * 2.45 - 1, r * v, 0.79 + 0.24 * t, 0.34 * t]
  },
  12,
  12,
)
const crystal = sweep(
  (t, u, v) => [u, t * 2.96 - 1.48, v * 0.71, 0.57 + 0.66 * t, 0.47 * t ** 3],
  6,
  2,
).toNonIndexed()
crystal.computeVertexNormals()
const nectar = silk(0xff9b0c)
const ice = silk(0x10e4b7)

// The same scent is legible in a front-facing flower and in the mouth of a tulip.
function perfume(parent: Group, mint: boolean) {
  const root = group(parent)
  const heart = group(root)
  const base = mint ? 0x158e81 : 0xe67b18
  const front = mint ? 0x39e6ba : 0xffb21a
  ball(heart, base, 0, 0, 0, 0.262, 0.262, 0.121)
  ball(heart, front, 0, 0, 0.067, 0.209, 0.209, 0.136)
  for (let i = 0; i < (mint ? 6 : 12); i++) {
    const axis = group(heart)
    axis.rotation.z = (tau * i) / (mint ? 6 : 12)
    if (mint) {
      part(axis, crystal, ice, 0, 0.17, 0.118).scale.set(0.077, 0.088, 0.073)
    } else {
      ball(axis, 0xffdf53, 0, 0.228, 0.062, 0.052, 0.052, 0.051)
    }
  }
  if (mint) {
    const jewel = part(heart, crystal, ice, 0, 0, 0.211)
    jewel.scale.set(0.135, 0.113, 0.092)
    jewel.rotation.y = 0.34
  }
  ball(
    heart,
    mint ? 0xcdfff0 : 0xffed91,
    -0.054,
    0.061,
    mint ? 0.265 : 0.189,
    0.046,
    0.032,
    0.019,
  ).rotation.z = 0.59
  const ornaments = [-1, 1].map((s) => {
    const charm = group(root)
    part(charm, mint ? crystal : roundedDew, mint ? ice : nectar)
    ball(charm, 0xffffe7, -0.308, 0.145, mint ? 0.531 : 0.737, 0.196, 0.284, 0.129).rotation.z = -0.43
    charm.rotation.z = s * (mint ? 0.172 : 0.055)
    return charm
  })
  const gleam = group(heart, -0.105, 0.119, mint ? 0.259 : 0.167)
  ball(gleam, 0xffffe8, 0, 0, 0, 0.015, 0.078, 0.013)
  ball(gleam, 0xffffe8, 0, 0, 0, 0.062, 0.014, 0.013)
  return { root, heart, ornaments, gleam }
}

function corolla(parent: Group) {
  const root = group(parent)
  const face = group(root)
  // Each whorl opens at its own rate, rotating at the attachment point.
  function whorl(
    shape: number,
    count: number,
    scale: number,
    radius: number,
    depth: number,
    offset: number,
    slope: number,
    inner: boolean,
  ) {
    const ring = group(face)
    const goblet = shape === 1
    const pieces = Array.from({ length: count }, (_, i) => {
      const axis = group(ring)
      const angle = ((i + offset) * tau) / count
      if (goblet) axis.rotation.y = angle
      else axis.rotation.z = angle
      const petal = part(
        axis,
        [round, cup, pointed][shape],
        petalTints[0][0],
        0,
        goblet ? depth : radius,
        goblet ? radius : depth,
      )
      petal.scale.setScalar(scale)
      if (goblet) petal.scale.y *= 1 - 0.176 * Math.cos(angle)
      return { petal, phase: i * 2.4 }
    })
    function tint(active: number, colour: number) {
      ring.visible = shape === active
      if (ring.visible) for (const { petal } of pieces) petal.material = petalTints[colour][Number(inner)]
    }
    function bloom(t: number, time: number) {
      if (!ring.visible) return
      for (const { petal, phase } of pieces) {
        const delay = 0.053 * (1 + Math.cos(phase)) + (inner ? 0.141 : 0)
        const p = smooth(t, delay, delay + 0.753)
        const flutter = 0.03 * Math.cos(phase) + 0.023 * Math.sin(time * 2.28 + phase)
        const closed = goblet ? -0.482 : 1.353
        petal.rotation.x = closed * (1 - p) + (slope + flutter) * p - 0.128 * Math.sin(p * pi)
      }
    }
    return { tint, bloom }
  }
  const rings = [
    whorl(0, 8, 0.901, 0.091, -0.097, 0.5, 0.019, false),
    whorl(0, 8, 1, 0.105, -0.029, 0, 0.079, true),
    whorl(1, 5, 1, 0.039, 0, 0.5, 0.107, true),
    whorl(1, 4, 0.798, 0.01, 0.068, 0, -0.089, false),
    whorl(2, 8, 1, 0.071, -0.122, 0, 0.116, false),
    whorl(2, 8, 0.872, 0.058, -0.046, 0.5, 0.356, true),
    whorl(2, 8, 0.638, 0.046, -0.01, 0, 0.607, true),
  ]
  const aromas = [perfume(face, false), perfume(face, true)]
  let shape = 0,
    aroma = aromas[0]
  function choose(id: number) {
    shape = Math.floor(id / 8)
    const colour = (id >> 1) % 4
    for (const ring of rings) ring.tint(shape, colour)
    aroma = aromas[id % 2]
    for (const scent of aromas) scent.root.visible = scent === aroma
    aroma.root.position.set(0, shape === 1 ? 0.791 : 0, [0.047, 0.102, 0.192][shape])
    aroma.root.rotation.x = shape === 1 ? -0.461 : 0
    aroma.heart.scale.setScalar(shape === 1 ? 0.85 : 1)
  }
  function pose(bud: number, open: number, time: number, touch: number) {
    root.visible = bud > 0
    if (!root.visible) return
    const goblet = shape === 1
    const unfurl = smooth(open, 0.07, 0.94)
    const nod = 0.036 * Math.sin(time * 2.21) + touch * 0.096
    face.rotation.x = (goblet ? 0.242 : -1.32 + unfurl * 0.92) + nod
    face.rotation.z = 0.044 * Math.sin(time * 1.87 + shape)
    root.scale.setScalar(bud * (0.508 + 0.492 * unfurl + 0.097 * Math.sin(pi * unfurl)))
    for (const ring of rings) ring.bloom(open, time)
    aroma.root.scale.setScalar(Math.max(0.001, smooth(open, 0.39, 0.91)))
    aroma.gleam.scale.setScalar(Math.max(0.001, Math.cos(3.21 * time) ** 9))
    aroma.gleam.rotation.z = time * 1.86
    aroma.ornaments.forEach((g, i) => {
      const t = time * 2.77 + i * pi
      const s = i ? 1 : -1
      const h = 0.019 * Math.sin(t)
      g.position.set(
        s * (goblet ? 0.374 : 0.39),
        (goblet ? -0.109 : -0.244) + h + s * 0.046,
        goblet ? 0.413 : 0.125,
      )
      g.scale.setScalar((0.091 + s * 0.008 + 0.006 * Math.cos(t)) * smooth(open, 0.53, 0.97))
    })
  }
  return { root, choose, pose }
}

export function cultivar(parent: Group, x: number, z: number, size: number) {
  const pot = group(parent, x, 0, z)
  const plant = group(pot)
  pot.scale.setScalar(size)
  shade(pot, 0, 0.008, 0, 0.413, 0.317, 0.433)
  const stalk = part(plant, stem, 0x6daa36)
  const head = corolla(plant)
  const foliage = [-1, 1, -1, 1].map((s, i) => {
    const stemLeaf = group(plant)
    const leaf = part(stemLeaf, blade, greens[i])
    if (i === 2) {
      ball(stemLeaf, 0x96edbb, 0.029, 0.442, 0.11, 0.066, 0.065, 0.058)
      ball(stemLeaf, 0xf9ffdc, 0.023, 0.471, 0.154, 0.021, 0.019, 0.014)
      ball(stemLeaf, 0xc3f4ac, -0.067, 0.317, 0.106, 0.03, 0.031, 0.027)
    }
    return { stemLeaf, leaf, s }
  })
  let height = 0,
    shape = 0
  function choose(id: number) {
    const valid = id >= 0
    shape = valid ? Math.floor(id / 8) : 0
    height = valid ? (shape === 1 ? 0.975 : 1.374) : 0
    if (valid) head.choose(id)
    for (const [i, { leaf }] of foliage.entries()) {
      // Tulips carry long upright blades. The broad, lower leaves of a
      // dahlia leave room for the bottom points of its star.
      leaf.scale.x = (i < 2 ? 0.86 : 1) * (shape === 1 ? 0.841 : 1)
      leaf.material = greens[id > 0 && id % 2 === 1 ? Math.max(0, i - 1) : i]
    }
  }
  function pose(time: number, growth: number, bud: number, open: number, touch: number) {
    const grow = height ? growth : 0
    const phase = time + x * 0.57
    plant.rotation.z = 0.021 * Math.sin(phase * 2.71) - 0.017 * x + 0.058 * Math.sign(x) * touch
    plant.rotation.y = -x * 0.064 + 0.033 * Math.sin(phase * 1.44)
    const y = 0.149 + (height - 0.149) * grow
    stalk.scale.y = y
    head.root.position.y = y
    head.pose(height ? bud : 0, open, phase, touch)
    foliage.forEach(({ stemLeaf, s }, i) => {
      const front = i >= 2
      const wiggle = 0.047 * Math.sin(phase * 3.2 + i * 2.5)
      stemLeaf.visible = front || grow > 0.04
      const tulip = shape === 1
      const spread = front ? 0.694 + (tulip ? 0.172 : 0.326) * grow : tulip ? 0.59 : 0.89
      stemLeaf.position.set(-0.018, front ? 0.097 : 0.058 + 0.183 * grow, front ? 0.031 : -0.035)
      stemLeaf.scale.setScalar(front ? 0.481 + 0.544 * grow : (tulip ? 1.097 : 0.768) * grow)
      stemLeaf.rotation.set(front ? 0.246 : -0.542, s * -0.24, -s * spread + wiggle + 0.093)
    })
  }
  return { choose, pose }
}
