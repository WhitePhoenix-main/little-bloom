import type { Group } from 'three'
import { ball, group, rod, shade } from './primitives'
import {
  basket,
  beam,
  candle,
  coral,
  cream,
  cup,
  daisy,
  gold,
  hoop,
  jar,
  leaf,
  oak,
  pine,
  tau,
  teal,
  tuft,
  violet,
  walnut,
} from './craft-street-parts'

const roofs = [coral, 0x338ec9, violet, 0xdf6743, gold, 0x329d79]
const accents = [0xffb48a, 0x6fdadf, 0xf5a3d8, 0xff9a55, 0xffda54, 0x6dc560]
type Motion = (time: number, progress: number) => void

function counter(p: Group) {
  for (const s of [-1, 1]) {
    beam(p, oak, s * 1.014, 0.82, -0.342, 0.227, 1.51, 0.213)
    beam(p, pine, s * 1.014, 0.37, 0.474, 0.21, 0.484, 0.194)
  }
  beam(p, oak, 0, 0.333, 0.462, 2.025, 0.385, 0.169)
  beam(p, pine, 0, 0.577, 0.27, 2.409, 0.163, 1.044)
  beam(p, walnut, 0, 0.44, -0.386, 2.116, 0.41, 0.13)
}

function awning(p: Group, i: number) {
  const canopy = group(p, 0, 1.666, -0.336)
  canopy.rotation.x = 0.417
  beam(canopy, oak, 0, -0.157, 0, 2.322, 0.187, 0.846)
  for (let j = -3; j <= 3; j++) {
    const c = j % 2 === 0 ? roofs[i] : i === 0 ? cream : accents[i]
    beam(canopy, c, j * 0.355, 0, 0, 0.37, 0.182, 1.187)
    tuft(canopy, c, j * 0.355, -0.065, 0.492, 0.182, 0.155, 0.174)
  }
  beam(canopy, pine, 0, -0.059, -0.563, 2.681, 0.27, 0.234)
}

function florist(p: Group, living: Group): Motion {
  counter(p)
  awning(p, 0)
  const sign = daisy(living, 0xfffcde, 0, 1.901, -0.183, 1.76)
  for (const s of [-1, 1]) {
    tuft(p, leaf, 0.347 * s, 1.81, -0.245, 0.164, 0.319, 0.108).rotation.z = -s * 1.09
    basket(p, s * 0.822, 0.662, 0.492, 0.696)
    daisy(p, cream, s * 1.113, 0.749, 0.651, 0.68)
  }
  const bowl = group(living, 0, 0.662, 0.755)
  cup(bowl, teal, 0, 0, 0, 0.32, 0.294)
  hoop(bowl, gold, 0, 0.277, 0, 0.324)
  for (let i = -1; i <= 1; i++) {
    tuft(bowl, leaf, i * 0.192, 0.432, 0.021, 0.131, 0.271, 0.124).rotation.z = -i * 1.021
    daisy(bowl, i === 0 ? 0xff6592 : cream, i * 0.243, i === 0 ? 0.767 : 0.567, 0.088, 0.869)
  }
  return (time, t) => {
    const swing = Math.sin(t * Math.PI)
    sign.rotation.y = 0.097 * Math.sin(time * 1.43) + t * tau
    bowl.position.y = 0.662 + swing * 0.372
    bowl.rotation.z = swing * 0.273 * Math.sin(t * tau)
  }
}

function dyer(p: Group, living: Group): Motion {
  counter(p)
  awning(p, 1)
  const brush = group(p, 0, 1.914, -0.25)
  brush.rotation.set(-0.761, 0, -0.893)
  rod(brush, walnut, [0, -0.68, 0], [0, 0.301, 0], 0.089)
  rod(brush, gold, [0, 0.12, 0], [0, 0.312, 0], 0.161)
  tuft(brush, cream, 0, 0.483, 0, 0.192, 0.261, 0.191)
  tuft(brush, 0xf66db8, 0, 0.577, 0, 0.194, 0.188, 0.196)
  for (let i = 0; i < 3; i++) {
    const color = [coral, 0xf6df38, teal][i]
    const strip = beam(p, color, -0.989 + i * 0.264, 1.057, 0.154, 0.26, 0.803, 0.116)
    strip.rotation.x = -0.113
    jar(p, color, 0.738 + i * 0.211, 0.658, 0.47 + (i - 1) ** 2 * 0.187, 0.129, 0.326 + i * 0.081)
  }
  const vat = group(p, 0, 0.131, 0.876)
  cup(vat, 0x7d4780, 0, 0, 0, 0.577, 0.657)
  for (const h of [0.12, 0.5]) hoop(vat, oak, 0, h, 0, 0.481 + h * 0.124)
  hoop(vat, cream, 0, 0.664, 0, 0.568)
  tuft(vat, 0xea499a, 0, 0.68, 0, 0.538, 0.101, 0.528)
  const bath = group(living, 0, 0.833, 0.873)
  rod(bath, walnut, [0.087, -0.121, 0], [0.347, 0.664, 0], 0.075)
  tuft(bath, pine, 0.347, 0.671, 0, 0.095, 0.102, 0.097)
  const bubbles = Array.from({ length: 6 }, (_, i) =>
    tuft(bath, i % 2 ? 0xff9bc5 : 0xffe6f4, 0, 0, 0, 0.08, 0.08, 0.08),
  )
  return (time, t) => {
    bath.rotation.y = time * 0.873 + t * tau * 2
    for (const [i, m] of bubbles.entries()) {
      const a = i * 2.383
      const u = (time * 0.789 + t * 2 + i / 6) % 1
      m.position.set(Math.sin(a) * 0.35, u * (0.366 + 0.627 * Math.sin(t * Math.PI)), Math.cos(a) * 0.319)
      m.scale.setScalar(Math.sin(Math.PI * u) * (0.058 + i * 0.009))
    }
  }
}

function spool(p: Group, x: number, y: number, z: number, c: number, s: number) {
  const body = group(p, x, y, z)
  body.scale.setScalar(s)
  rod(body, c, [0, -0.241, 0], [0, 0.241, 0], 0.217)
  for (const h of [-0.241, 0.241]) rod(body, pine, [0, h - 0.053, 0], [0, h + 0.053, 0], 0.266)
  hoop(body, cream, 0, 0.049, 0, 0.211).rotation.x = 1.214
  return body
}

function weaver(p: Group, living: Group): Motion {
  counter(p)
  beam(p, 0x834da1, 0, 1.62, -0.515, 2.576, 0.277, 1.031).rotation.x = 0.31
  for (let j = -3; j <= 3; j++) {
    const x = j * 0.36
    tuft(p, j % 2 ? 0xdf98e9 : violet, x, 1.604, -0.386, 0.228, 0.213, 0.726).rotation.x = 0.29
    if (Math.abs(j) < 3) {
      const strand = group(p, x, 1.403, 0.062)
      strand.rotation.x = -0.571
      for (let i = -1; i <= 1; i++)
        rod(strand, i === 0 ? cream : 0xffd294, [0.105 * i, 0, 0], [0.105 * i, -0.931, 0], 0.033)
      beam(strand, j % 2 ? 0xe15199 : violet, 0, -0.771, 0, 0.364, 0.594, 0.087)
      beam(strand, cream, 0, -0.731, 0.045, 0.36, 0.065, 0.037)
    }
  }
  const sign = spool(living, 0, 1.921, 0.03, 0xe85290, 1.467)
  sign.rotation.set(-0.851, 0, 0.65)
  const shuttle = group(living, 0, 1.088, 0.447)
  tuft(shuttle, oak, 0, 0, 0, 0.394, 0.093, 0.149)
  rod(shuttle, 0xf7a8ef, [-0.135, 0, 0], [0.135, 0, 0], 0.121)
  rod(p, oak, [-1.056, 0.643, 0.668], [1.056, 0.643, 0.668], 0.089)
  for (const s of [-1, 1]) spool(p, 1.123 * s, 0.882, 0.551, s === 1 ? teal : coral, 0.866)
  return (time, t) => {
    sign.rotation.z = 0.65 + 0.126 * Math.sin(time * 1.089) + t * tau
    shuttle.position.x = 0.644 * Math.sin(time * 1.829 + t * 3 * tau)
    shuttle.position.y = 1.074 + 0.042 * Math.cos(time * 1.829 + t * 3 * tau)
  }
}

function kiln(p: Group, living: Group): Motion {
  const clay = 0xe77341
  const oven = group(p, 0.258, 0, -0.279)
  ball(oven, clay, 0, 0.553, 0, 1.057, 1.164, 0.841)
  cup(oven, 0xb14e38, 0, 0.152, 0, 1.079, 0.246)
  const arch = group(oven, 0, 0.703, 0.704)
  arch.rotation.x = -0.202
  tuft(arch, pine, 0, 0.04, 0, 0.669, 0.643, 0.159)
  tuft(arch, 0x642e32, 0, -0.037, 0.073, 0.539, 0.529, 0.172)
  for (let j = -2; j <= 2; j++) {
    const a = j * 0.559
    beam(
      arch,
      j % 2 ? 0xe65d33 : 0xff9358,
      0.603 * Math.sin(a),
      0.045 + 0.612 * Math.cos(a),
      0.1,
      0.333,
      0.206,
      0.28,
    ).rotation.z = -a
  }
  const chimney = group(p, 0.705, 0, -0.555)
  cup(chimney, 0xc35336, 0, 1.188, 0, 0.3, 0.756)
  hoop(chimney, pine, 0, 1.898, 0, 0.301)
  tuft(chimney, 0x5b3931, 0, 1.944, 0, 0.229, 0.029, 0.223)
  const smoke = Array.from({ length: 3 }, () => tuft(living, cream, 0, 0, 0, 0.15, 0.15, 0.15))
  const flame = group(living, 0.251, 0.574, 0.678)
  flame.userData.glow = 1.071
  for (let j = -1; j <= 1; j++) {
    tuft(flame, 0xff7233, j * 0.149, 0, 0, 0.134, j ? 0.205 : 0.343, 0.102).rotation.z = j * 0.32
    tuft(flame, 0xffdf36, j * 0.137, -0.025, 0.093, 0.094, j ? 0.15 : 0.249, 0.069)
  }
  jar(p, 0xf8805f, 1.102, 0.139, 0.54, 0.238, 0.688)
  const wheel = group(living, -0.642, 0.189, 0.591)
  cup(wheel, walnut, 0, 0, 0, 0.468, 0.282)
  hoop(wheel, pine, 0, 0.296, 0, 0.479)
  jar(wheel, 0x28bfb4, 0, 0.297, 0, 0.391, 0.951)
  hoop(wheel, teal, 0.3, 0.965, 0, 0.156).rotation.x = 0
  daisy(wheel, cream, 0, 0.792, 0.348, 0.694)
  return (time, t) => {
    wheel.rotation.y = Math.sin(0.864 * time) * 0.526 + t * tau * 2
    flame.scale.y = 0.886 + 0.152 * Math.cos(time * 9.748) + 0.24 * Math.sin(t * Math.PI)
    for (const [j, m] of smoke.entries()) {
      const u = (time * 0.474 + j / 3 + t) % 1
      m.position.set(0.705 + u * 0.536, 1.941 + u * 0.773, -0.558)
      m.scale.setScalar(0.165 * Math.sin(Math.PI * u))
    }
  }
}

function chandler(p: Group, living: Group): Motion {
  counter(p)
  for (let i = 0; i < 3; i++) {
    const r = 1.245 - i * 0.293
    tuft(p, i === 1 ? 0xffc124 : 0xff9f21, 0, 1.379 + i * 0.227, -0.336, r, 0.291, r * 0.574)
  }
  for (let j = -3; j <= 3; j++) {
    const x = 0.311 * j
    tuft(p, 0xffeb74, x, 1.366, 0.285 - 0.04 * j * j, 0.224, 0.198 - (j % 2) * 0.072, 0.157)
  }
  const flames = [candle(living, 0, 1.937, -0.337, cream, 0.272, 0.181)]
  for (let j = -2; j <= 2; j++) {
    flames.push(
      candle(
        living,
        j * 0.41,
        0.659,
        0.573 + (j % 2) * 0.074,
        [0xf57155, teal, cream, violet, gold][j + 2],
        j % 2 ? 0.288 : 0.488,
        0.154,
      ),
    )
  }
  return (time, t) => {
    for (const [j, m] of flames.entries()) {
      m.rotation.z = Math.sin(time * 5.58 + j) * 0.139
      m.scale.y =
        0.973 +
        0.114 * Math.cos(time * 4.716 + j) +
        Math.sin(Math.PI * t) * (0.615 + 0.583 * Math.sin(j + time * 15))
    }
  }
}

function carpenter(p: Group, living: Group): Motion {
  counter(p)
  for (const s of [-1, 1]) {
    const pitch = group(p, s * 0.629, 1.628, -0.396)
    pitch.rotation.z = -s * 0.473
    beam(pitch, 0x237955, 0, 0, 0, 1.528, 0.268, 1.073)
    for (let i = -1; i <= 1; i++)
      beam(pitch, i ? 0x4abc7b : 0x24a396, 0, 0.089, i * 0.359, 1.527, 0.219, 0.384)
    beam(pitch, pine, 0, -0.036, 0.579, 1.524, 0.182, 0.139)
  }
  const cog = group(living, 0, 2.088, 0.33)
  cog.rotation.x = -0.695
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8
    beam(cog, 0x678081, Math.sin(a) * 0.326, Math.cos(a) * 0.326, 0, 0.147, 0.206, 0.104).rotation.z = -a
  }
  rod(cog, 0x9eb8b7, [0, 0, -0.066], [0, 0, 0.074], 0.333)
  rod(cog, pine, [0, 0, 0.074], [0, 0, 0.129], 0.143)
  rod(cog, walnut, [0, 0, 0.129], [0, 0, 0.143], 0.074)
  for (const [x, y] of [
    [0.692, 0.886],
    [1.043, 0.886],
    [0.859, 1.145],
  ]) {
    rod(p, oak, [x, y, -0.021], [x, y, 0.748], 0.18)
    rod(p, pine, [x, y, 0.748], [x, y, 0.773], 0.136)
    tuft(p, oak, x, y, 0.774, 0.049, 0.048, 0.024)
  }
  beam(p, 0xe59341, -0.412, 0.722, 0.64, 1.274, 0.137, 0.456)
  const hammer = group(living, 0.202, 0.986, 0.716)
  rod(hammer, pine, [0.137, 0, 0], [-0.677, 0, 0], 0.066)
  beam(hammer, 0x57616d, -0.641, 0, 0, 0.229, 0.416, 0.254)
  return (time, t) => {
    cog.rotation.z = time * 0.382 + t * tau
    const strike = Math.sin(3 * Math.PI * t) ** 4
    hammer.rotation.z = -0.026 - (0.672 + 0.108 * Math.sin(time * 2.09)) * (1 - strike)
  }
}

// When a shop is still closed, finished goods and machinery are absent.
function covered(p: Group, i: number) {
  beam(p, oak, 0, 0.463, -0.041, 2.251, 0.662, 1.268)
  for (const s of [-1, 1]) beam(p, pine, s * 0.847, 0.662, -0.077, 0.158, 1.159, 0.179)
  const roll = group(p, 0, 1.059, -0.137)
  roll.rotation.x = 0.331
  for (let j = -3; j <= 3; j++) {
    const c = j % 2 ? 0xffebbe : [0xe6a28e, 0x93bac8, 0xc0aacb, 0xd39872, 0xeab36d, 0x85b69b][i]
    beam(roll, c, 0.335 * j, 0, 0, 0.341, 0.144, 1.463)
    tuft(roll, c, 0.335 * j, -0.108, 0.698, 0.171, 0.187, 0.128)
  }
  const sign = group(p, 0, 1.162, 0.149)
  sign.rotation.x = -0.904
  beam(sign, pine, 0, 0, 0, 0.771, 0.711, 0.157)
  beam(sign, walnut, 0, 0, 0.089, 0.656, 0.573, 0.119)
  hoop(sign, cream, 0, 0.071, 0.224, 0.14).rotation.x = 0
  beam(sign, gold, 0, -0.063, 0.267, 0.372, 0.253, 0.139)
  tuft(sign, walnut, 0, -0.045, 0.331, 0.042, 0.053, 0.025)
  const s = i % 2 ? 1 : -1
  for (let j = -1; j <= 1; j++) {
    const x = s * (0.829 + j * 0.265)
    tuft(p, j ? leaf : 0xb8cd44, x, j ? 0.296 : 0.36, 0.682, 0.265, 0.279, 0.302)
    daisy(p, j ? cream : accents[i], x, j ? 0.529 : 0.609, 0.812, 0.552)
  }
}

const makers = [florist, dyer, weaver, kiln, chandler, carpenter]
export function storefront(still: Group, motion: Group, i: number) {
  shade(still, 0, 0.01, 0, 1.946, 1.748, 0.38)
  beam(still, oak, 0, 0.068, 0.078, 2.701, 0.187, 1.838)
  for (let j = -2; j <= 2; j++)
    beam(still, j % 2 ? pine : 0xe9a456, 0, 0.139, 0.085 + j * 0.381, 2.779, 0.096, 0.372)
  const open = group(still)
  const closed = group(still)
  covered(closed, i)
  const animate = makers[i](open, motion)
  return { open, closed, animate }
}
