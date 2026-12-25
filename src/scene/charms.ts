import type { Group } from 'three'
import { ball, group, rod } from './primitives'
import { beam, hoop, cream, walnut, gold, coral, pine, teal, tau } from './craft-street-parts'

// Small reliefs on the ivory medallion. The local z axis points out of the sleeve.
const pink = 0xff427e,
  purple = 0x9b58e9,
  blue = 0x2384ee,
  lime = 0x72cf46,
  dark = 0x502542
const sides = [-1, 1]
function dot(g: Group, c: number, x: number, y: number, z: number, r: number) {
  ball(g, c, x, y, z, r, r, r * 0.55)
}
export const extraPins = {
  acorn(g: Group) {
    g.rotation.z = -0.41
    ball(g, 0xf29936, 0, -0.09, 0, 0.34, 0.43, 0.14)
    ball(g, walnut, 0, 0.21, 0.03, 0.44, 0.19, 0.145)
    rod(g, walnut, [0, 0.28, 0], [0.06, 0.54, 0], 0.06)
    for (const i of [-1, 0, 1]) dot(g, pine, i * 0.19, 0.22, 0.17, 0.044)
  },
  mushroom(g: Group) {
    ball(g, pine, 0, -0.19, 0, 0.23, 0.36, 0.12)
    ball(g, coral, 0, 0.14, 0.02, 0.51, 0.32, 0.16)
    dot(g, cream, -0.04, 0.28, 0.17, 0.106)
    for (const s of sides) dot(g, cream, s * 0.29, 0.094, 0.16, 0.084)
  },
  fish(g: Group) {
    for (const s of sides) ball(g, 0xff8d12, -0.36, 0.124 * s, 0, 0.12, 0.23, 0.073).rotation.z = s * 0.63
    ball(g, 0xff8d12, 0.126, 0, 0, 0.43, 0.282, 0.142)
    for (const x of [-0.055, 0.129]) ball(g, cream, x, 0, 0.014, 0.053, 0.263, 0.141)
    dot(g, dark, 0.336, 0.052, 0.141, 0.053)
  },
  anchor(g: Group) {
    const navy = 0x2159b6
    hoop(g, navy, 0, 0.371, 0, 0.116).rotation.x = 0
    rod(g, navy, [0, -0.415, 0], [0, 0.31, 0], 0.069)
    rod(g, navy, [-0.315, 0.153, 0], [0.315, 0.153, 0], 0.064)
    for (const s of sides) {
      rod(g, navy, [0, -0.408, 0], [0.419 * s, -0.14, 0], 0.073)
      beam(g, navy, 0.398 * s, -0.135, 0, 0.2, 0.2, 0.117).rotation.z = 0.785
    }
    dot(g, gold, 0, 0.15, 0.078, 0.099)
  },
  butterfly(g: Group) {
    for (const s of sides) {
      ball(g, purple, s * 0.262, 0.157, 0, 0.215, 0.365, 0.122).rotation.z = -0.66 * s
      ball(g, 0xca72ff, s * 0.232, -0.227, 0, 0.17, 0.242, 0.085).rotation.z = 0.59 * s
      dot(g, gold, 0.316 * s, 0.197, 0.121, 0.106)
      rod(g, dark, [0, 0.1, 0], [0.155 * s, 0.345, 0], 0.022)
    }
    ball(g, dark, 0, -0.01, 0.107, 0.099, 0.302, 0.084)
  },
  ladybug(g: Group) {
    dot(g, dark, 0, 0.307, 0, 0.224)
    dot(g, 0xf93242, 0, -0.07, 0, 0.432)
    rod(g, dark, [0, -0.468, 0.159], [0, 0.334, 0.159], 0.038)
    for (const x of sides) for (const y of sides) dot(g, dark, 0.176 * x, 0.157 * y - 0.069, 0.208, 0.081)
  },
  cactus(g: Group) {
    const green = 0x36bc65
    ball(g, green, 0, 0, 0, 0.166, 0.495, 0.111)
    for (const s of sides) {
      const y = -s * 0.082
      rod(g, green, [0, y - 0.089, 0], [s * 0.348, y - 0.089, 0], 0.093)
      ball(g, green, s * 0.345, y + 0.064, 0, 0.105, 0.232, 0.078)
    }
    for (const i of [-1, 0, 1]) dot(g, pink, 0.115 * i, 0.457 - 0.055 * i * i, 0.092, 0.102)
  },
  sun(g: Group) {
    for (let i = 0; i < 4; i++) beam(g, 0xf38910, 0, 0, 0, 0.086, 1.083, 0.081).rotation.z = (i * tau) / 8
    dot(g, 0xffcb13, 0, 0, 0.045, 0.36)
    for (const s of sides) dot(g, walnut, s * 0.124, 0.037, 0.24, 0.046)
  },
  lotus(g: Group) {
    for (const i of [-2, -1, 0, 1, 2])
      ball(
        g,
        [0xffb3d9, 0xff6fa4, 0xe73981][Math.abs(i)],
        i * 0.157,
        0.041 - i * i * 0.046,
        0,
        0.157,
        0.407,
        0.085,
      ).rotation.z = -0.528 * i
    dot(g, gold, 0, -0.236, 0.091, 0.119)
  },
  frog(g: Group) {
    ball(g, lime, 0, -0.115, 0, 0.514, 0.342, 0.124)
    for (const s of sides) {
      dot(g, lime, s * 0.245, 0.2, 0, 0.223)
      dot(g, cream, s * 0.245, 0.215, 0.091, 0.155)
      dot(g, dark, s * 0.245, 0.21, 0.174, 0.084)
      dot(g, pink, s * 0.324, -0.116, 0.118, 0.06)
      rod(g, dark, [0, -0.235, 0.133], [s * 0.175, -0.16, 0.133], 0.023)
    }
  },
  feather(g: Group) {
    g.rotation.z = -0.745
    ball(g, blue, 0, 0.059, 0, 0.251, 0.538, 0.096)
    ball(g, 0x6fdcff, -0.1, 0.068, 0.031, 0.168, 0.433, 0.076)
    rod(g, 0x1b5baf, [0, -0.625, 0.117], [0, 0.371, 0.114], 0.031)
    for (const y of [-0.213, -0.048, 0.117]) rod(g, cream, [0, y, 0.102], [0.199, y + 0.118, 0.101], 0.018)
  },
  postage(g: Group) {
    g.rotation.z = 0.179
    beam(g, 0xbc2854, 0, 0, 0, 0.819, 0.976, 0.139)
    beam(g, pink, 0, 0, 0.083, 0.695, 0.811, 0.058)
    for (const s of sides) {
      ball(g, cream, 0.105 * s, 0, 0.115, 0.126, 0.259, 0.074).rotation.z = -s * 0.608
      for (const i of [-1, 0, 1]) dot(g, cream, s * 0.401, i * 0.259, 0.056, 0.046)
    }
  },
  button(g: Group) {
    dot(g, teal, 0, 0, 0, 0.497)
    hoop(g, 0x98ffe8, 0, 0, 0.182, 0.371).rotation.x = 0
    for (const x of sides) for (const y of sides) dot(g, 0x0d5760, 0.131 * x, 0.131 * y, 0.258, 0.088)
  },
  thread(g: Group) {
    g.rotation.z = -0.407
    for (const s of sides) beam(g, pine, 0, 0.346 * s, 0, 0.798, 0.164, 0.149)
    beam(g, purple, 0, 0, 0, 0.599, 0.579, 0.184)
    for (const i of [-1, 0, 1]) beam(g, 0xe0b5ff, 0, i * 0.162, 0.109, 0.56, 0.056, 0.047).rotation.z = 0.166
  },
  kite(g: Group) {
    rod(g, walnut, [0, -0.132, 0], [0.337, -0.435, 0], 0.03)
    beam(g, pink, 0.251, -0.38, 0, 0.181, 0.181, 0.064).rotation.z = 0.75
    const diamond = group(g, -0.035, 0.119, 0)
    beam(diamond, blue, 0, 0, 0, 0.614, 0.614, 0.134).rotation.z = 0.785
    for (const s of sides)
      beam(diamond, gold, s * 0.112, s * 0.112, 0.076, 0.307, 0.307, 0.062).rotation.z = 0.785
    beam(diamond, cream, 0, 0, 0.109, 0.062, 0.76, 0.032)
  },
  maple(g: Group) {
    for (const i of [-2, -1, 0, 1, 2])
      ball(g, 0xff671d, i * 0.145, 0.111 - 0.05 * i * i, 0, 0.132, 0.434 - 0.035 * i * i, 0.086).rotation.z =
        -0.647 * i
    rod(g, walnut, [0, -0.516, 0.082], [0, 0.136, 0.082], 0.029)
  },
  balloon(g: Group) {
    rod(g, walnut, [0, -0.143, 0], [0.071, -0.53, 0], 0.023)
    ball(g, pink, 0, 0.102, 0, 0.377, 0.429, 0.173)
    dot(g, 0xdf205b, 0, -0.32, 0.031, 0.082)
    ball(g, cream, -0.149, 0.226, 0.16, 0.062, 0.125, 0.044).rotation.z = -0.565
  },
  moon(g: Group) {
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.347 - 0.286
      dot(g, purple, 0.046 - 0.358 * Math.cos(a), 0.399 * Math.sin(a), 0, 0.169 - 0.0042 * i * i)
    }
    for (const angle of [0, Math.PI / 2])
      beam(g, gold, 0.277, 0.108, 0.056, 0.096, 0.406, 0.093).rotation.z = angle
  },
}
