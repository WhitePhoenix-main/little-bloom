import { Group, SphereGeometry, TorusGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { group, part, rod, shade } from './primitives'

export const cream = 0xfff3cf,
  sun = 0xffb025,
  coral = 0xff5348,
  ink = 0x321f26,
  green = 0x8dbd35,
  mint = 0x61cb98,
  sea = 0x0aa7bc,
  plum = 0x9963ef,
  wood = 0xe8994e,
  bark = 0xa65729
export const tau = Math.PI * 2
export const sides = [-1, 1]

const bead = new SphereGeometry(1, 10, 7)
const round = new SphereGeometry(1, 18, 12)
const tile = new RoundedBoxGeometry(1, 1, 1, 1, 0.16)
const donut = new TorusGeometry(1, 0.21, 6, 20)
const smile = new TorusGeometry(1, 0.25, 6, 10, Math.PI)

export function dot(p: Group, c: number, x: number, y: number, z: number, w: number, h = w, d = w) {
  const m = part(p, Math.max(w, h, d) > 0.27 ? round : bead, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function block(p: Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const m = part(p, tile, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function ring(p: Group, c: number, x: number, y: number, z: number, r: number, arc = false) {
  const m = part(p, arc ? smile : donut, c, x, y, z)
  m.scale.setScalar(r)
  return m
}
export function blossom(p: Group, c: number, x: number, y: number, z: number, r: number) {
  const g = group(p, x, y, z)
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5
    dot(g, c, 0.58 * r * Math.sin(a), 0.58 * r * Math.cos(a), 0, 0.41 * r, 0.49 * r, 0.29 * r).rotation.z = -a
  }
  dot(g, sun, 0, 0, 0.24 * r, 0.39 * r)
  return g
}

export function bow(p: Group, c: number, x: number, y: number, z: number, r: number) {
  const b = group(p, x, y, z)
  for (const s of sides) {
    dot(b, c, s * r * 0.5, 0, 0, 0.56 * r, 0.6 * r, 0.34 * r).rotation.z = s * 0.48
    block(b, c, s * r * 0.38, -r * 0.55, 0, 0.42 * r, 0.87 * r, r * 0.29).rotation.z = 0.62 * s
  }
  dot(b, sun, 0, 0, r * 0.3, r * 0.36)
  return b
}

export const padX = -0.13,
  surface = 0.82,
  padZ = 1.15
export function bench(parent: Group) {
  shade(parent, 0, 0.023, 0.8, 2, 1.58, 0.44)
  block(parent, 0x378b7f, 0, 0.029, 0.71, 3.54, 0.038, 2.95)
  block(parent, cream, 0, 0.044, 0.71, 3.48, 0.027, 2.89)
  block(parent, 0x60bba1, 0, 0.06, 0.71, 3.32, 0.023, 2.74)
  for (const s of sides) {
    for (const z of [0.68, 1.54]) {
      const x = s * 1.25
      shade(parent, x, 0.082, z, 0.32, 0.32, 0.44)
      block(parent, bark, x, 0.35, z, 0.29, 0.62, 0.27)
      block(parent, wood, x, 0.19, z, 0.32, 0.11, 0.31)
    }
    block(parent, bark, s * 1.25, 0.25, 1.12, 0.18, 0.16, 0.85)
    dot(parent, sun, s * 1.21, 0.52, 1.626, 0.059, 0.059, 0.024)
  }
  block(parent, bark, 0, 0.51, 1.11, 2.72, 0.24, 1.02)
  block(parent, wood, 0, 0.654, 1.11, 2.98, 0.15, 1.25)
  block(parent, 0xffc073, 0, 0.712, 1.11, 3.03, 0.099, 1.28)
  const mat = group(parent, padX, 0.776, padZ)
  block(mat, 0xf87555, 0, -0.007, 0.04, 1.18, 0.023, 1.14)
  block(mat, 0xf87555, 0, -0.159, 0.596, 1.18, 0.331, 0.049)
  for (const s of sides) {
    block(mat, cream, s * 0.474, -0.156, 0.621, 0.071, 0.326, 0.032)
    block(mat, cream, s * 0.474, 0, 0.05, 0.071, 0.024, 1.15)
    dot(mat, sun, s * 0.474, -0.325, 0.595, 0.063)
  }
  blossom(mat, cream, 0, -0.158, 0.623, 0.148)
  dot(mat, 0x814128, 0, 0.009, 0, 0.483, 0.029, 0.469)
  dot(mat, 0xffde90, 0, 0.019, 0, 0.457, 0.025, 0.443)
  const shadow = shade(mat, 0, 0.046, 0, 0.367, 0.292, 0.44)
  // Place the stationery on the side opposite the working hand.
  const jar = group(parent, 1.19, 0.76, 1.427)
  rod(jar, sea, [0, 0, 0], [0, 0.292, 0], 0.144)
  ring(jar, 0x87dfcf, 0, 0.3, 0, 0.142).rotation.x = -Math.PI * 0.5
  for (const [i, c] of [coral, cream, sun].entries()) {
    const x = (i - 1) * 0.067
    const to: [number, number, number] = [x * 2.15, i === 1 ? 0.637 : 0.535, x]
    rod(jar, c, [0, 0.15, 0], to, 0.036)
    dot(jar, bark, ...to, 0.041, 0.093, 0.041)
  }
  for (const i of [0, 1, 2]) {
    const paper = block(parent, [coral, sea, cream][i], 0.827, 0.783 + 0.033 * i, 1.427, 0.358, 0.042, 0.334)
    paper.rotation.y = -0.32 + i * 0.22
  }
  blossom(parent, coral, 0.837, 0.878, 1.439, 0.122).rotation.x = -Math.PI * 0.5
  return shadow
}

function floral(p: Group, id: number) {
  const leaves = id === 1
  if (id === 0) {
    rod(p, green, [0, 0.02, 0], [0, 0.581, 0], 0.042)
    dot(p, coral, 0, 0.603, 0, 0.187, 0.242, 0.159)
    for (const s of sides) {
      dot(p, s === 1 ? coral : 0xff8774, s * 0.106, 0.586, 0.073, 0.135, 0.221, 0.111).rotation.z = -s * 0.443
      dot(p, green, s * 0.122, 0.237, 0.019, 0.081, 0.217, 0.078).rotation.z = -s * 0.662
    }
    return
  }
  if (id === 3) {
    p.rotation.x = -0.83
    p.position.y = 0.251
    ring(p, green, 0, 0, 0, 0.282)
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5
      blossom(p, i % 2 ? cream : coral, 0.281 * Math.cos(a), 0.281 * Math.sin(a), 0.045, 0.128)
    }
    bow(p, sea, 0, -0.267, 0.07, 0.155)
    return
  }
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.185,
      y = i === 1 ? 0.607 : 0.503
    rod(p, green, [0, 0.01, 0], [x, y, 0], 0.032)
    if (leaves) dot(p, i === 1 ? 0x2aae6e : green, x, y - 0.114, 0, 0.123, 0.234, 0.068).rotation.z = -x * 3.1
    else blossom(p, [cream, coral, plum][i], x, y, 0, 0.176).rotation.x = -0.531
  }
  for (const s of sides) {
    dot(p, leaves ? 0x50c85c : green, s * 0.176, 0.265, 0.074, 0.091, 0.238, 0.052).rotation.z = -s * 0.946
  }
  if (id === 2) {
    dot(p, 0xffc363, 0, 0.172, 0.051, 0.23, 0.166, 0.144)
    bow(p, coral, 0, 0.239, 0.201, 0.174)
  } else ring(p, sun, 0, 0.127, 0, 0.103).rotation.x = -Math.PI / 2
}

function pigments(p: Group, id: number) {
  if (id === 6) {
    p.rotation.x = -0.865
    p.position.y = 0.222
    block(p, coral, 0, 0, 0, 0.782, 0.565, 0.073)
    block(p, cream, 0, 0, 0.028, 0.701, 0.492, 0.043)
    blossom(p, coral, -0.123, 0.013, 0.064, 0.175)
    for (let j = 0; j < 3; j++) block(p, sea, 0.164, 0.099 - j * 0.089, 0.057, 0.225, 0.03, 0.021)
    return
  }
  const perfume = id === 5
  const c = perfume ? 0xf663bc : 0x534ad7
  if (perfume) {
    dot(p, c, 0, 0.242, 0, 0.294, 0.259, 0.21)
    rod(p, 0xff9bdd, [0, 0.402, 0], [0, 0.586, 0], 0.093)
    ring(p, sun, 0, 0.507, 0, 0.1).rotation.x = -Math.PI * 0.5
    dot(p, sun, 0, 0.618, 0, 0.133, 0.093, 0.086)
  } else {
    rod(p, cream, [0, 0.012, 0], [0, 0.394, 0], 0.262)
    ring(p, sea, 0, 0.378, 0, 0.249).rotation.x = -Math.PI * 0.5
    dot(p, c, 0, 0.396, 0, 0.219, 0.034, 0.22)
    dot(p, c, -0.095, 0.346, 0.247, 0.057, 0.136, 0.041)
  }
  blossom(p, perfume ? cream : c, 0.041, 0.224, perfume ? 0.208 : 0.266, 0.12)
}

function textile(p: Group, id: number) {
  if (id === 7) {
    for (let j = 0; j < 3; j++) {
      block(p, [plum, cream, 0xf68db3][j], 0, 0.078 + j * 0.133, 0, 0.71, 0.164, 0.446).rotation.y = j * 0.117
    }
    block(p, sun, 0, 0.223, 0, 0.129, 0.464, 0.513)
  } else if (id === 8) {
    rod(p, wood, [0, 0, 0], [0, 0.553, 0], 0.157)
    for (const y of [0.052, 0.51]) dot(p, sun, 0, y, 0, 0.254, 0.056, 0.254)
    rod(p, coral, [0, 0.089, 0], [0, 0.471, 0], 0.202)
    bow(p, coral, 0, 0.287, 0.225, 0.209)
  } else {
    rod(p, bark, [-0.264, 0, 0], [-0.264, 0.817, 0], 0.036)
    dot(p, sun, -0.264, 0.827, 0, 0.074)
    for (let i = 0; i < 3; i++) {
      block(p, coral, -0.156 + i * 0.198, 0.498 + 0.027 * Math.sin(i * 2), 0, 0.23, 0.405 - i * 0.04, 0.078)
    }
    dot(p, sun, 0.026, 0.519, 0.063, 0.071)
  }
}

function clay(p: Group, id: number) {
  if (id === 12) {
    p.rotation.set(-0.71, 0, Math.PI / 4)
    p.position.y = 0.363
    block(p, sea, 0, 0, 0, 0.625, 0.625, 0.108)
    block(p, cream, 0, 0, 0.052, 0.538, 0.539, 0.041)
    blossom(p, mint, 0, 0, 0.074, 0.211)
    return
  }
  const tall = id === 11
  const c = tall ? 0x298bd9 : 0xe3783e
  dot(p, c, 0, tall ? 0.218 : 0.174, 0, 0.29, tall ? 0.226 : 0.177, 0.286)
  const y = tall ? 0.639 : 0.361,
    r = tall ? 0.153 : 0.261
  if (tall) rod(p, c, [0, 0.292, 0], [0, y, 0], 0.124)
  ring(p, tall ? sea : sun, 0, y, 0, r).rotation.x = -Math.PI * 0.5
  dot(p, tall ? ink : bark, 0, y, 0, r * 0.892, 0.032, r * 0.892)
  if (tall) blossom(p, cream, 0, 0.212, 0.274, 0.127)
}

function light(p: Group, id: number) {
  const lantern = id === 15
  const h = lantern ? 0.482 : id === 13 ? 0.455 : 0.35
  const r = id === 13 ? 0.176 : 0.243
  rod(p, id === 14 ? plum : 0xffe684, [0, 0.017, 0], [0, h, 0], r)
  for (const y of [0.029, h]) {
    ring(p, lantern ? coral : sun, 0, y, 0, r).rotation.x = -Math.PI * 0.5
  }
  if (lantern) {
    for (const s of sides) rod(p, bark, [s * 0.22, 0, 0.09], [s * 0.22, h, 0.09], 0.035)
    dot(p, coral, 0, h + 0.029, 0, 0.302, 0.117, 0.297)
    ring(p, sun, 0, h + 0.165, 0, 0.126)
  } else {
    dot(p, coral, 0, h + 0.132, 0, 0.091, 0.15, 0.082).rotation.z = -0.233
    dot(p, sun, 0, h + 0.105, 0.038, 0.071, 0.096, 0.07)
    if (id === 14) blossom(p, cream, 0, h * 0.5, r, 0.112)
  }
}

function carpentry(p: Group, id: number) {
  if (id === 16) {
    for (let i = 0; i < 3; i++) {
      block(p, i % 2 === 0 ? wood : bark, 0, 0.057 + 0.113 * i, 0, 0.796, 0.124, 0.423).rotation.y = 0.206 * i
    }
    for (const s of sides) block(p, cream, 0.21 * s, 0.17, 0, 0.083, 0.38, 0.547)
  } else if (id === 17) {
    rod(p, bark, [0, 0, 0], [0, 0.55, 0], 0.062)
    block(p, wood, 0, 0.466, 0, 0.861, 0.362, 0.112)
    blossom(p, cream, -0.192, 0.469, 0.074, 0.138)
    block(p, bark, 0.131, 0.471, 0.073, 0.267, 0.06, 0.032)
    for (const s of sides)
      block(p, bark, 0.24, 0.477 + s * 0.051, 0.073, 0.177, 0.058, 0.032).rotation.z = -s * 0.738
  } else if (id === 18) {
    for (const i of [-1, 0, 1]) {
      const wing = group(p, i * 0.274, 0, 0.072 * Math.abs(i))
      wing.rotation.y = -i * 0.537
      block(wing, bark, 0, 0.326, 0, 0.309, 0.651, 0.073)
      block(wing, i ? mint : sea, 0, 0.335, 0.017, 0.24, 0.516, 0.064)
      blossom(wing, cream, 0, 0.344, 0.05, 0.088)
    }
  } else {
    block(p, bark, 0, 0.346, 0, 0.895, 0.692, 0.187)
    block(p, 0x233d7f, 0, 0.345, 0.098, 0.854, 0.637, 0.048)
    for (const s of sides) dot(p, coral, s * 0.338, 0.37, 0.135, 0.129, 0.323, 0.082)
    for (let i = -2; i <= 2; i++)
      dot(p, i % 2 === 0 ? coral : cream, 0.161 * i, 0.656, 0.137, 0.127, 0.108, 0.076)
    block(p, sun, 0, 0.065, 0.132, 0.926, 0.106, 0.133)
    blossom(p, sun, 0, 0.335, 0.13, 0.143)
  }
}

// All models stand on the same origin. The bench and both pairs of paws
// follow this single point throughout the hand-off.
export function products(parent: Group) {
  const root = group(parent)
  const all = Array.from({ length: 20 }, (_, id) => {
    const g = group(root)
    const build =
      id < 4 ? floral : id < 7 ? pigments : id < 10 ? textile : id < 13 ? clay : id < 16 ? light : carpentry
    build(g, id)
    g.visible = false
    return g
  })
  let last = -1
  return {
    root,
    use: (id: number) => {
      if (id === last) return
      if (all[last]) all[last].visible = false
      if (all[id]) all[id].visible = true
      last = id
    },
  }
}
