import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { group, part, rod } from './primitives'

const tau = Math.PI * 2
const red = 0xff4c3b,
  cream = 0xfff9df,
  ink = 0x342136,
  brass = 0xffbb29,
  sea = 0x10768c
const bead = new SphereGeometry(1, 10, 7)
const round = new SphereGeometry(1, 18, 12)
const cushion = new RoundedBoxGeometry(1, 1, 1, 1, 0.136)

function dot(parent: Group, colour: number, x: number, y: number, z: number, w: number, h = w, d = w) {
  const m = part(parent, w > 0.17 ? round : bead, colour, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function plank(
  parent: Group,
  colour: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const m = part(parent, cushion, colour, x, y, z)
  m.scale.set(w, h, d)
  return m
}

// Continuous rounded hull, with the bow higher and narrower than the stern.
function hull(parent: Group) {
  const sections = [
    [-0.18, 0.52, 0x184d68],
    [-0.08, 0.771, 0x1e526e],
    [0.015, 0.846, 0x144e70],
    [0.023, 0.853, 0xe03033],
    [0.137, 0.967, 0xff4630],
    [0.149, 0.984, 0xff643f],
    [0.157, 0.989, cream],
    [0.183, 0.995, cream],
    [0.192, 1, sea],
    [0.241, 1, 0x168c9c],
    [0.249, 1.005, 0xe68c30],
    [0.261, 1.024, 0xfab146],
    [0.301, 1.028, 0xffc864],
    [0.326, 1, 0xffdf8d],
    [0.329, 0.909, 0xffeda1],
    [0.313, 0.874, 0xf7b964],
    [0.26, 0.867, 0xb85b28],
    [0.251, 0.82, 0xe59547],
    [0.249, 0.013, 0xffc56f],
  ]
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = []
  const n = 40
  for (const [k, [h, s, c]] of sections.entries()) {
    const tint = new Color(c)
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        t = Math.cos(a)
      const w = Math.sin(a) * (0.568 - 0.071 * t - 0.064 * t * t)
      const z = 0.874 * t
      positions.push(s * w, h + 0.079 * Math.max(0, t) ** 4 * s * s, s * z)
      colors.push(tint.r, tint.g, tint.b)
      if (!k) continue
      const b = (k - 1) * n + i,
        r = (k - 1) * n + ((i + 1) % n)
      indices.push(b, r, b + n, r, r + n, b + n)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const surface = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }))
  surface.castShadow = surface.receiveShadow = true
  parent.add(surface)
  for (const side of [-1, 1]) {
    const life = group(parent, side * 0.55, 0.26, -0.119)
    life.rotation.y = (side * Math.PI) / 2
    life.rotation.x = -0.496
    for (let i = 0; i < 8; i++) {
      const slice = part(life, new TorusGeometry(0.127, 0.049, 7, 5, tau / 8 + 0.006), i % 2 ? red : cream)
      slice.rotation.z = (i * tau) / 8
    }
    for (const z of [-0.54, 0.493]) dot(parent, brass, side * 0.403, 0.335, z, 0.043)
  }
  for (const z of [0.08, 0.32, 0.56]) {
    plank(parent, 0xffc579, 0, 0.248, z, 0.842 - z * 0.393, 0.053, 0.227)
  }
  // An anchor inlay leaves the empty deck distinct from a single letter.
  const hatch = group(parent, 0, 0.278, 0.39)
  hatch.rotation.x = -Math.PI * 0.5
  rod(hatch, sea, [0, -0.153, 0], [0, 0.089, 0], 0.024)
  rod(hatch, sea, [-0.093, 0.043, 0], [0.093, 0.043, 0], 0.021)
  dot(hatch, sea, 0, 0.117, 0, 0.062, 0.063, 0.021)
  dot(hatch, brass, 0, 0.117, 0.018, 0.024)
  for (const s of [-1, 1]) {
    rod(hatch, sea, [0, -0.14, 0], [s * 0.142, -0.047, 0], 0.023)
    dot(hatch, sea, s * 0.132, -0.051, 0, 0.039, 0.037, 0.023)
  }
  const mast = group(parent, -0.363, 0.295, -0.52)
  rod(mast, 0xa65a28, [0, 0, 0], [0, 0.668, 0], 0.025)
  dot(mast, brass, 0, 0.687, 0, 0.054)
  const pennant = group(mast, 0, 0.534, 0)
  for (let i = 0; i < 3; i++) {
    plank(pennant, i === 1 ? cream : red, -0.056 - 0.101 * i, 0.015 * i, 0, 0.122, 0.221 - 0.039 * i, 0.048)
  }
  return pennant
}

const smile = new TorusGeometry(0.043, 0.011, 5, 8, Math.PI)
const cheeks = [0xe99a47, 0x9a8072, 0xffe6c1]
const jackets = [0x4ab79d, 0xffb232, 0xfd614e]
function skipper(parent: Group, crew: number) {
  const fur = cheeks[crew]
  const raccoon = crew === 1,
    rabbit = crew === 2
  const body = group(parent, 0, 0.271, -0.304)
  dot(body, jackets[crew], 0, 0.151, 0, 0.283, 0.271, 0.231)
  dot(body, rabbit ? sea : red, 0, 0.322, 0.032, 0.271, 0.085, 0.244)
  const face = group(body, 0, 0.544, 0.018)
  dot(face, fur, 0, 0, 0, 0.381, 0.325, 0.302)
  if (raccoon) dot(face, 0xffdeb4, 0, -0.041, 0.19, 0.33, 0.222, 0.147)
  const pair = [-1, 1].map((side) => {
    const ear = group(face, side * (rabbit ? 0.16 : 0.274), rabbit ? 0.207 : 0.216, -0.02)
    if (rabbit) {
      dot(ear, fur, 0, 0.184, 0, 0.096, 0.253, 0.086)
      dot(ear, 0xff9689, 0, 0.201, 0.06, 0.053, 0.174, 0.046)
    } else {
      dot(ear, fur, 0, 0.026, 0, 0.127, 0.129, 0.085)
      dot(ear, raccoon ? 0x4c3736 : 0xb15b28, 0, 0.026, 0.057, 0.083, 0.086, 0.038)
    }
    const patch = group(face, side * 0.159, 0.006, raccoon ? 0.315 : 0.271)
    patch.rotation.y = side * 0.39
    if (raccoon)
      dot(patch, 0x514041, 0.015 * side, -0.012, -0.015, 0.139, 0.111, 0.044).rotation.z = -side * 0.31
    const eye = group(patch, 0, 0.012, raccoon ? 0.029 : 0)
    dot(eye, 0x291e22, 0, 0, 0, 0.042, 0.053, 0.033)
    dot(eye, 0xffffff, -0.009, 0.018, 0.028, 0.013)
    const joy = part(patch, smile, ink, 0, -0.006, raccoon ? 0.044 : 0.03)
    dot(
      patch,
      rabbit ? 0xff8a77 : 0xff9a64,
      0.069 * side,
      -0.068,
      raccoon ? 0.019 : -0.032,
      0.073,
      0.044,
      0.024,
    )
    const arm = group(body, side * 0.205, 0.214, 0.054)
    dot(arm, jackets[crew], 0, 0, 0.08, 0.102, 0.107, 0.145)
    dot(arm, fur, 0, 0.006, 0.201, 0.095, 0.092, 0.105)
    return { ear, eye, joy, arm, side }
  })
  const muzzle = group(face, 0, -0.057, raccoon ? 0.323 : 0.28)
  dot(muzzle, 0xffdfad, 0, 0, 0, 0.127, 0.098, 0.067)
  dot(muzzle, ink, 0, 0.038, 0.061, 0.043, 0.033, 0.026)
  const mouth = part(muzzle, smile, ink, 0, -0.007, 0.065)
  mouth.rotation.z = Math.PI
  mouth.scale.setScalar(0.77)
  const cap = group(face, 0, 0.245, 0.076)
  cap.rotation.x = -0.21
  dot(cap, 0x173e64, 0, 0, 0.075, 0.196, 0.036, 0.152)
  dot(cap, cream, 0, 0.061, 0, 0.216, 0.089, 0.147)
  dot(cap, 0x137ba2, 0, 0.008, 0, 0.195, 0.034, 0.156)
  dot(cap, brass, 0, 0.038, 0.151, 0.041, 0.045, 0.016)
  const wheel = group(body, 0, 0.19, 0.266)
  part(wheel, new TorusGeometry(0.163, 0.029, 7, 18), 0x9c4620)
  for (let i = 0; i < 3; i++) {
    const bar = group(wheel)
    bar.rotation.z = (i * tau) / 6
    rod(bar, 0xc57836, [0, -0.175, 0], [0, 0.175, 0], 0.018)
  }
  dot(wheel, brass, 0, 0, 0.024, 0.052)
  function move(
    time: number,
    speed: number,
    turn: number,
    wave: number,
    cheer: number,
    happy: boolean,
    look: number,
  ) {
    const idle = Math.sin(3.2 * time)
    body.position.y = 0.265 + 0.01 * idle + cheer * 0.142
    body.rotation.z = 0.022 * idle - 0.12 * turn
    face.rotation.set(
      -0.766 + 0.27 * speed + 0.065 * idle - 0.084 * cheer,
      look + 0.089 * idle,
      0.029 * idle - 0.091 * turn,
      'YXZ',
    )
    wheel.rotation.set(-0.33, 0, 0.41 * turn)
    const blink = Math.max(0.06, 1 - (Math.cos(time * 2.35 + 1) * 0.5 + 0.5) ** 65)
    for (const { ear, eye, joy, arm, side } of pair) {
      ear.rotation.z = -side * ((rabbit ? 0.401 : 0.171) + 0.119 * cheer + 0.096 * idle)
      ear.rotation.x = -0.37 * speed + 0.08 * Math.sin(6 * time + side)
      eye.scale.y = blink
      eye.visible = !happy
      joy.visible = happy
      const raise = side === 1 ? Math.max(wave, cheer) : cheer
      arm.position.x = side * (0.205 + 0.14 * raise)
      arm.rotation.set(
        -0.081 - 0.49 * raise + 0.19 * turn * side,
        side * (-0.16 + 1.546 * raise),
        side * 0.36 * raise * Math.sin(20 * time),
        'YXZ',
      )
    }
  }
  return { body, move }
}

function letter(p: Group) {
  plank(p, cream, 0, 0, 0, 0.342, 0.232, 0.057)
  for (const s of [-1, 1]) rod(p, 0xd78d48, [s * 0.147, 0.087, 0.031], [0, -0.012, 0.031], 0.011)
  dot(p, red, 0, -0.02, 0.04, 0.05, 0.044, 0.017)
}
export function parcelModel(parent: Group) {
  const root = group(parent)
  const envelope = group(root, 0, 0.067, 0)
  envelope.rotation.x = -1.24
  letter(envelope)
  const bouquet = group(root)
  dot(bouquet, 0xffc656, 0, 0.106, 0, 0.126, 0.112, 0.112)
  for (const s of [-1, 1])
    dot(bouquet, 0x68af3d, s * 0.113, 0.113, 0.067, 0.067, 0.126, 0.069).rotation.z = -s * 0.69
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    const head = group(bouquet, 0.099 * Math.cos(a), 0.193, 0.088 * Math.sin(a))
    for (let j = 0; j < 5; j++)
      dot(
        head,
        [0xff4366, 0xff9b37, 0xb970f9][i],
        0.058 * Math.cos((j * tau) / 5),
        0,
        0.058 * Math.sin((j * tau) / 5),
        0.05,
      )
    dot(head, brass, 0, 0.024, 0, 0.041)
  }
  const vase = group(root)
  dot(vase, 0x239cf7, 0, 0.142, 0, 0.139, 0.146, 0.139)
  dot(vase, 0x49dafc, 0, 0.253, 0, 0.092, 0.083, 0.092)
  dot(vase, 0x325ad8, 0, 0.321, 0, 0.116, 0.032, 0.116)
  dot(vase, 0x28318c, 0, 0.342, 0, 0.078, 0.017, 0.078)
  dot(vase, cream, 0, 0.145, 0.131, 0.043)
  const box = group(root)
  plank(box, 0xdd7330, 0, 0.126, 0, 0.286, 0.245, 0.282)
  for (const z of [-0.102, 0, 0.102]) plank(box, 0xf0983b, 0, 0.225, z, 0.303, 0.065, 0.092)
  for (const s of [-1, 1]) plank(box, 0xffe7a1, 0.082 * s, 0.141, 0, 0.046, 0.273, 0.317)
  const kinds = [envelope, bouquet, vase, box]
  return { root, select: (id: number) => kinds.forEach((v, i) => (v.visible = i === id)) }
}

export function cutter(parent: Group) {
  const root = group(parent)
  const flag = hull(root)
  const crew = [0, 1, 2].map((n) => skipper(root, n))
  function select(index: number) {
    crew.forEach((v, i) => (v.body.visible = i === index))
    return crew[index].move
  }
  return { root, flag, select }
}
