import { CylinderGeometry, ExtrudeGeometry, Group, Shape, Sprite, SpriteMaterial, TorusGeometry } from 'three'
import { rosette } from './decor'
import { ball, box, group, part, rod, shade, texture, wood } from './primitives'

const cream = 0xfff1cf
const green = 0x329e94
const coral = 0xff7959
const honey = 0xffb637
const petal = 0xff91b7

function roof(parent: Group) {
  const tile = new Shape()
  tile.moveTo(-0.253, 0)
  tile.lineTo(0.253, 0)
  tile.lineTo(0.253, -0.407)
  tile.bezierCurveTo(0.253, -0.69, -0.253, -0.69, -0.253, -0.407)
  tile.closePath()
  const shingle = new ExtrudeGeometry(tile, {
    depth: 0.071,
    bevelThickness: 0.021,
    bevelSize: 0.021,
    bevelSegments: 2,
    curveSegments: 12,
  })
  box(parent, wood(0xb6753a), 0, 2.811, -0.087, 4.213, 0.12, 1.77, 0.058).rotation.x = 0.285
  for (let i = 0; i < 4; i++) {
    const row = group(parent, 0, [3.231, 3.126, 2.966, 2.769][i], -0.92 + 0.429 * i)
    row.rotation.x = [-1.42, -1.335, -1.218, -1.02][i]
    for (let k = 0; k < 8; k++) {
      part(row, shingle, [0x36b6b3, 0x52c5bc, 0x4abcb1, 0x36b0b4][(k + i) % 4], (k - 3.5) * 0.55)
    }
  }
  box(parent, wood(0xf7ba71), 0, 3.267, -0.864, 4.42, 0.206, 0.253, 0.089)
  // A miniature bouquet carved into a painted, brass-rimmed shop sign.
  const sign = group(parent, 0, 3.46, 0.063)
  sign.rotation.x = -0.295
  part(sign, new CylinderGeometry(0.581, 0.581, 0.131, 36), wood(0xb87535)).rotation.x = Math.PI / 2
  part(sign, new TorusGeometry(0.498, 0.065, 10, 36), honey, 0, 0, 0.067)
  ball(sign, 0x338e88, 0, 0, 0.079, 0.477, 0.477, 0.077)
  for (const s of [-1, 0, 1]) {
    rod(sign, 0xafd765, [-s * 0.073, -0.326, 0.167], [s * 0.202, 0.11, 0.146], 0.032)
    const bloom = group(sign, 0.229 * s, s ? 0.04 : 0.193, s ? 0.187 : 0.255)
    rosette(bloom, s ? 0.143 : 0.174, s === 0 ? cream : s === 1 ? petal : coral)
  }
  for (const s of [-1, 1]) {
    ball(sign, cream, s * 0.083, -0.149, 0.207, 0.115, 0.057, 0.054).rotation.z = s * 0.51
  }
  ball(sign, honey, 0, -0.166, 0.266, 0.058, 0.058, 0.032)
}

function vase(parent: Group, x: number, colour: number) {
  const jar = group(parent, x, 1.014, -0.179)
  shade(jar, 0, 0.008, 0, 0.415, 0.315, 0.44)
  ball(jar, cream, 0, 0.174, 0, 0.224, 0.217, 0.224)
  part(jar, new TorusGeometry(0.16, 0.041, 8, 18), green, 0, 0.338, 0).rotation.x = -Math.PI / 2
  for (const i of [-1, 0, 1]) {
    const spray = group(jar, 0, 0.292, 0)
    spray.rotation.z = -i * 0.528
    const top = i ? 0.417 : 0.54
    rod(spray, 0x79a73c, [0, 0, 0], [0, top, 0], 0.023)
    ball(spray, 0x98c645, i * 0.069, 0.176, 0.027, 0.069, 0.168, 0.049).rotation.z = -i * 0.73
    const bloom = group(spray, 0, top, 0)
    bloom.rotation.x = -0.48
    rosette(bloom, 0.176, i ? colour : cream)
  }
}

function counter(parent: Group) {
  shade(parent, 0, 0.009, 0, 2.87, 1.34, 0.44)
  box(parent, wood(0xcd8841), 0, 0.462, 0, 3.98, 0.897, 1.39, 0.082)
  box(parent, wood(0xc78852, true), 0, 1.883, -0.634, 3.91, 2.04, 0.216, 0.043)
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 0.396
    box(parent, wood(i % 2 ? 0x48aeaa : 0x5abbab, true), x, 0.458, 0.71, 0.391, 0.823, 0.131, 0.036)
    box(parent, wood(i % 2 ? 0xe1a66b : 0xe9ae6f, true), x, 1.886, -0.512, 0.393, 2.03, 0.118, 0.034)
  }
  for (const s of [-1, 1]) {
    box(parent, wood(0xe4a063, true), s * 1.891, 1.863, -0.308, 0.245, 2.13, 0.624, 0.076)
    box(parent, cream, s * 1.927, 0.449, 0.642, 0.172, 0.856, 0.318, 0.063)
  }
  const buoy = group(parent, 2.14, 1.73, -0.297)
  buoy.rotation.y = 1.306
  part(buoy, new TorusGeometry(0.286, 0.086, 10, 36), cream)
  const band = new TorusGeometry(0.286, 0.091, 10, 8, Math.PI / 4)
  for (let i = 0; i < 4; i++) part(buoy, band, coral).rotation.z = (i * Math.PI) / 2 + 0.29
  box(parent, wood(0xf8c385), 0, 0.916, 0, 4.21, 0.198, 1.697, 0.093)
  box(parent, cream, 0, 0.114, 0.751, 3.927, 0.135, 0.13, 0.048)
  const till = group(parent, -1.47, 1.016, 0.47)
  shade(till, 0, 0.004, 0, 0.578, 0.401, 0.37)
  box(till, green, 0, 0.114, 0, 0.713, 0.223, 0.531, 0.087)
  box(till, cream, 0, 0.238, 0, 0.726, 0.123, 0.564, 0.055)
  box(till, honey, 0, 0.351, -0.11, 0.174, 0.13, 0.143, 0.037)
  const screen = group(till, 0, 0.521, -0.112)
  screen.rotation.x = -0.31
  box(screen, cream, 0, 0, 0, 0.601, 0.329, 0.168, 0.064)
  box(screen, 0x73caa4, 0, 0, 0.085, 0.484, 0.216, 0.058, 0.027)
  for (let i = -1; i <= 1; i++)
    ball(till, i === 1 ? honey : coral, i * 0.128, 0.307, 0.113, 0.053, 0.027, 0.049)
  vase(parent, 1.369, petal)
  vase(parent, -0.818, coral)
  const spool = new CylinderGeometry(0.127, 0.127, 0.205, 18)
  for (const i of [0, 1]) {
    const reel = group(parent, 1.074 + 0.311 * i, 1.016, 0.483)
    part(reel, spool, i ? green : coral, 0, 0.128, 0)
    for (const y of [0.023, 0.243]) part(reel, spool, cream, 0, y, 0).scale.set(1.134, 0.173, 1.134)
    ball(reel, 0xc17a42, 0, 0.263, 0, 0.049, 0.009, 0.049)
  }
}

function windowBox(parent: Group) {
  const trough = group(parent, 0, 0.414, 0.836)
  box(trough, wood(0xcb8440), 0, 0, 0, 2.84, 0.253, 0.307, 0.09)
  box(trough, cream, 0, 0.099, 0, 2.923, 0.103, 0.344, 0.047)
  for (let i = -5; i <= 5; i++) {
    ball(trough, i % 2 ? 0x92be39 : 0xb8da4f, i * 0.244, 0.223, 0, 0.093, 0.165, 0.078).rotation.z =
      i % 2 ? 0.71 : -0.8
    if (i % 2 !== 0) {
      const flower = group(trough, i * 0.239, 0.275, 0.097)
      flower.rotation.x = -0.49
      rosette(flower, 0.141, i % 3 ? cream : coral)
    }
  }
  return trough
}

const halo = new SpriteMaterial({
  transparent: true,
  depthWrite: false,
  map: texture(64, (c) => {
    const glow = c.createRadialGradient(32, 32, 1, 32, 32, 32)
    glow.addColorStop(0, 'rgba(255,255,194,.93)')
    glow.addColorStop(0.29, 'rgba(255,215,93,.59)')
    glow.addColorStop(1, 'rgba(255,197,58,0)')
    c.fillStyle = glow
    c.fillRect(0, 0, 64, 64)
  }),
})

function hangingLight(parent: Group, side: number) {
  const lamp = group(parent, side * 1.984, 2.611, 0.713)
  rod(lamp, 0xa74c25, [0, 0, 0], [0, -0.208, 0], 0.023)
  ball(lamp, honey, 0, -0.311, 0, 0.182, 0.238, 0.182)
  ball(lamp, 0xfff891, 0, -0.311, 0.024, 0.168, 0.193, 0.164)
  for (const y of [-0.129, -0.514]) ball(lamp, 0xaf502e, 0, y, 0, 0.139, 0.062, 0.139)
  ball(lamp, coral, 0, -0.597, 0, 0.039, 0.097, 0.039)
  const glow = new Sprite(halo)
  glow.position.set(0.113, -0.232, 0.228)
  glow.scale.set(0.57, 0.538, 1)
  lamp.add(glow)
  return lamp
}

function vines(parent: Group) {
  const bush = group(parent)
  for (const s of [-1, 1]) {
    for (let k = 0; k < 10; k++) {
      const leaf = group(
        bush,
        s * (0.66 + 0.154 * k),
        3.337 - k * 0.009 - 0.079 * Math.max(0, k - 6),
        -0.636 + 0.31 * Math.max(0, k - 6),
      )
      ball(leaf, k % 2 ? 0x90be41 : 0xb2d548, 0, 0.014, 0, 0.124, 0.214, 0.106).rotation.z =
        k % 2 ? s * 0.63 : -s * 0.97
      if (k % 2 === 0) {
        const head = group(leaf, 0, 0.088, 0.082)
        head.rotation.x = -0.41
        rosette(head, k === 4 ? 0.179 : 0.149, k % 4 ? cream : petal)
      }
    }
  }
  return bush
}

function pennant(parent: Group, side: number) {
  const mast = group(parent, side * 2.013, 2.73, 0.121)
  rod(mast, honey, [0, 0, 0], [0, 0.777, 0], 0.029)
  ball(mast, honey, 0, 0.789, 0, 0.07, 0.07, 0.07)
  const cloth = new Shape()
  cloth.moveTo(0, 0)
  cloth.quadraticCurveTo(-0.22, 0.04, -0.477, -0.098)
  cloth.quadraticCurveTo(-0.301, -0.196, 0, -0.246)
  cloth.closePath()
  const flag = group(mast, 0, 0.731, 0)
  part(
    flag,
    new ExtrudeGeometry(cloth, { depth: 0.036, bevelSize: 0.011, bevelThickness: 0.012, bevelSegments: 2 }),
    coral,
  )
  ball(flag, cream, -0.142, -0.101, 0.039, 0.061, 0.062, 0.025)
  return flag
}

export function workshop(parent: Group, extras: Group) {
  counter(parent)
  roof(parent)
  const trough = windowBox(extras)
  const lamps = [-1, 1].map((s) => hangingLight(extras, s))
  const garland = vines(extras)
  const spires = group(extras)
  const flags = [-1, 1].map((s) => pennant(spires, s))
  return (rank: number, time: number) => {
    trough.visible = rank >= 2
    for (const [i, lamp] of lamps.entries()) {
      lamp.visible = rank >= 3
      lamp.rotation.z = 0.161 * Math.sin(time * 1.987 + i)
    }
    garland.visible = rank >= 4
    spires.visible = rank >= 5
    for (const [i, flag] of flags.entries()) flag.rotation.y = 0.136 + 0.285 * Math.sin(time * 2.711 + i)
  }
}
