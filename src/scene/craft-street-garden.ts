import { ClampToEdgeWrapping, Group, MeshStandardMaterial, PlaneGeometry } from 'three'
import { ball, group, part, random, rod, shade, texture } from './primitives'
import {
  basket,
  beam,
  candle,
  coral,
  cream,
  cup,
  daisy,
  flags,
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

function meadow(root: Group) {
  const map = texture(1024, (ctx) => {
    const rand = random(898)
    ctx.scale(32, 32)
    ctx.translate(16, 16)
    const field = ctx.createRadialGradient(0, 0, 3, 0, 0, 14)
    field.addColorStop(0, '#c7e965')
    field.addColorStop(0.4, '#a8d844')
    field.addColorStop(1, '#68bd60')
    ctx.fillStyle = field
    ctx.fillRect(-16, -16, 32, 32)
    function circle(x: number, z: number, r: number, c: string) {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(x, z, r, 0, tau)
      ctx.fill()
    }
    for (let i = 0; i < 2630; i++)
      circle(
        rand() * 26 - 13,
        rand() * 26 - 13,
        0.052 + rand() ** 3 * 0.139,
        i % 2 ? '#7dbd4a3b' : '#f9ff9f4d',
      )
    for (let k = 0; k < 2; k++) {
      const c = k ? '#ffdc97' : '#dfb772'
      const d = k ? 0 : 0.082
      for (let j = 0; j <= 32; j++) {
        const z = j - 16
        circle(0, z, d + 2.335 + 0.079 * Math.cos(z), c)
      }
      for (const sign of [-1, 1]) {
        for (let j = -1; j <= 1; j++) {
          const z = 3.85 * j
          circle(sign * 2.801, z + 0.222, 1.76 + d, c)
          circle(sign * 3.794, z + 0.312, 1.502 + d, c)
        }
        circle(sign * 1.17, 6.664, 2.25 + d, c)
      }
    }
    for (let i = 0; i < 2930; i++) {
      const x = rand() * 4.349 - 2.17
      const z = rand() * 26 - 13
      circle(x, z, 0.017 + rand() * 0.03, i % 3 ? '#d992421d' : '#fff9df5c')
    }
    for (let j = -16; j <= 16; j++) {
      const sign = j % 2 ? 1 : -1
      for (let i = 0; i < 3; i++) {
        const x = sign * (1.747 - rand() * 0.424)
        const z = j + rand() * 0.36
        ctx.save()
        ctx.translate(x, z)
        ctx.rotate(rand() * 0.7 - 0.35)
        ctx.fillStyle = i % 2 ? '#fff5ce80' : '#e19a4232'
        ctx.beginPath()
        ctx.roundRect(-0.23, -0.145, 0.468, 0.282, 0.112)
        ctx.fill()
        ctx.restore()
      }
    }
  })
  map.wrapS = map.wrapT = ClampToEdgeWrapping
  map.repeat.setScalar(4)
  map.offset.set(-1.5, -1.5)
  const material = new MeshStandardMaterial({ map, roughness: 0.98 })
  const grass = part(root, new PlaneGeometry(128, 128), material)
  grass.rotation.x = -Math.PI * 0.5
  grass.castShadow = false
  return material
}

function hedge(p: Group, x: number, z: number, s: number, flower: boolean) {
  const bush = group(p, x, 0, z)
  bush.scale.setScalar(s)
  shade(bush, 0, 0.009, 0, 0.981, 0.722, 0.38)
  for (let i = -1; i <= 1; i++)
    tuft(
      bush,
      i === 0 ? 0x88c738 : leaf,
      0.411 * i,
      i === 0 ? 0.296 : 0.251,
      0,
      0.376,
      i === 0 ? 0.471 : 0.336,
      0.463,
    )
  if (flower)
    for (let j = -1; j <= 1; j++)
      daisy(bush, j ? 0xffefbd : 0xff9aa3, j * 0.397, j ? 0.519 : 0.71, 0.228, 0.598)
}
function tree(p: Group, x: number, z: number, s: number, flower: boolean) {
  const tree = group(p, x, 0, z)
  tree.scale.setScalar(s)
  shade(tree, 0, 0.009, 0, 1.059, 1.147, 0.38)
  rod(tree, oak, [0, 0, 0], [0.117, 1.189, 0.068], 0.191)
  for (const sign of [-1, 1]) rod(tree, oak, [0, 0.512, 0], [sign * 0.536, 1.125, 0.079], 0.092)
  const colors = flower ? [0xff7992, 0xffa19e, 0xffcdae] : [0x76b831, 0xa7d739, 0xc0e352]
  for (let j = 0; j < 4; j++) {
    const a = (j * tau) / 4 + 0.368
    ball(
      tree,
      colors[j % 2],
      0.472 * Math.sin(a),
      1.236 + 0.104 * Math.cos(a),
      0.471 * Math.cos(a),
      0.608,
      0.644,
      0.607,
    )
  }
  ball(tree, colors[2], 0.031, 1.835, -0.026, 0.769, 0.756, 0.749)
  if (flower) {
    daisy(tree, 0xfff1cc, -0.29, 2.249, 0.476, 0.866)
    daisy(tree, cream, 0.696, 1.716, 0.592, 0.593)
  }
}
function arbor(p: Group, life: Group) {
  const pennants: Group[] = []
  for (const s of [-1, 1]) {
    beam(p, oak, s * 1.761, 0.868, -6.291, 0.221, 1.768, 0.224)
    basket(p, 1.721 * s, 0, -5.854, 0.864)
    hedge(p, 2.201 * s, -6.287, 0.926, false)
  }
  for (let j = -5; j <= 5; j++) {
    const h = 1.391 + j * j * 0.013
    const c = [0xff823e, teal, cream, coral, gold][(j + 5) % 5]
    pennants.push(flags(life, c, 0.319 * j, h, -6.288))
    rod(
      p,
      walnut,
      [0.319 * j - 0.174, h - 0.013 * j, -6.303],
      [0.319 * j + 0.174, h + 0.013 * j, -6.303],
      0.031,
    )
  }
  return (time: number, wind: boolean) => {
    for (const [j, flag] of pennants.entries()) {
      flag.rotation.z =
        (wind ? 0.68 : 0.073) + Math.sin(time * (wind ? 7 : 2.8) - j * 0.74) * (wind ? 0.191 : 0.093)
      flag.rotation.x = -0.24 + 0.154 * Math.cos(time * 3.1 - j * 0.6)
    }
  }
}
function fence(p: Group, x: number, z: number) {
  beam(p, pine, x, 0.449, z, 0.127, 0.16, 2.235)
  for (const side of [-0.792, 0, 0.792]) {
    beam(p, 0xe39c4d, x, 0.364, z + side, 0.213, 0.743, 0.464)
    tuft(p, 0xffd480, x, 0.736, z + side, 0.111, 0.065, 0.217)
  }
}
function square(p: Group, life: Group) {
  const fountain = group(p, 0, 0, 6.997)
  shade(fountain, 0, 0.01, 0, 1.752, 1.791, 0.38)
  cup(fountain, 0xc48756, 0, 0, 0, 1.226, 0.344)
  hoop(fountain, cream, 0, 0.34, 0, 1.188)
  tuft(fountain, 0x39caca, 0, 0.363, 0, 1.121, 0.068, 1.116)
  cup(fountain, cream, 0, 0.318, 0, 0.29, 0.562)
  cup(fountain, 0xe4ac65, 0, 0.788, 0, 0.533, 0.192)
  hoop(fountain, cream, 0, 0.956, 0, 0.534)
  tuft(fountain, teal, 0, 0.981, 0, 0.539, 0.082, 0.524)
  const droplets = Array.from({ length: 18 }, () => tuft(life, 0x9af8ee, 0, 0, 0, 0.051, 0.098, 0.052))
  return (time: number) => {
    for (const [j, m] of droplets.entries()) {
      const a = (j * tau) / 6
      const t = (time * 1.367 + j / 18) % 1
      const r = 0.139 + t * 0.785
      m.position.set(Math.sin(a) * r, 1.054 + t * 1.48 - t * t * 2.153, 6.997 + Math.cos(a) * r)
      m.rotation.set(Math.PI * 0.5 - Math.atan2(1.48 - 4.306 * t, 0.785), a, 0, 'YXZ')
    }
  }
}

export function gardens(root: Group, still: Group, life: Group) {
  const ground = meadow(root)
  const breeze = arbor(still, life)
  const flow = square(still, life)
  const rand = random(4882)
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 4; i++) {
      fence(still, s * 5.919, 2.352 * i)
      hedge(still, s * (5.78 - rand() * 0.412), i * 2.358, 0.831 + rand() * 0.278, i % 2 !== 0)
      tree(still, s * (6.991 + rand() * 0.281), 2.355 * i, 1.159 + rand() * 0.324, i === -1 || i === 2)
    }
    for (const z of [-6.777, 7.165, 9.641]) {
      tree(still, s * (4.253 + rand() * 0.479), z, z === 7.165 ? 0.872 : 1.215, z === 7.165)
      hedge(still, s * 2.78, z + 0.09, 1, false)
    }
    for (const j of [-2, -1, 0, 1]) {
      const z = (j + 0.5) * 3.85
      hedge(still, s * 4.204, z, 0.832, true)
      hedge(still, s * 2.68, z - 0.163, 0.627, false)
      daisy(still, cream, s * 3.043, 0.389, z + 0.096, 0.627)
    }
    {
      const lamp = group(still, 2.219 * s, 0, 6.915)
      rod(lamp, walnut, [0, 0, 0], [0, 1.273, 0], 0.084)
      cup(lamp, oak, 0, 0, 0, 0.197, 0.279)
      beam(lamp, 0xffe68b, 0, 1.335, 0, 0.412, 0.577, 0.423)
      for (const h of [1.052, 1.639]) beam(lamp, teal, 0, h, 0, 0.514, 0.115, 0.514)
      tuft(lamp, gold, 0, 1.782, 0, 0.095, 0.096, 0.096)
      hedge(still, 1.976 * s, 7.383, 0.878, true)
    }
  }
  return { ground, flow, breeze }
}

// Each resolution leaves a small landmark by the outer edge of its own shop.
export function souvenir(p: Group, i: number, branch: number) {
  const sign = i % 2 ? 1 : -1
  const stand = group(p, sign * 1.459, 0, 0.13)
  stand.rotation.y = -sign * 0.106
  if (i === 0) {
    if (branch === 0) {
      rod(stand, oak, [0, 0, 0], [0, 1.456, 0], 0.084)
      hoop(stand, leaf, 0, 1.356, 0.095, 0.463).rotation.x = -0.467
      for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7
        daisy(
          stand,
          j % 2 ? cream : coral,
          0.459 * Math.sin(a),
          1.356 + 0.406 * Math.cos(a),
          0.133 + 0.204 * Math.cos(a),
          0.68,
        )
      }
    } else {
      beam(stand, oak, 0, 0.339, 0, 0.774, 0.679, 0.926)
      basket(stand, 0.197, 0.678, -0.209, 1.174)
      basket(stand, -0.221, 0.679, 0.326, 0.835)
    }
  } else if (i === 1 || i === 2 || (i === 5 && branch === 0)) {
    beam(stand, walnut, 0, 0.744, 0, 0.141, 1.501, 0.147)
    beam(stand, pine, 0, 1.394, 0, 1.045, 0.117, 0.164)
    if (i === 2) {
      for (const j of [-1, 0, 1]) {
        const c = j === 0 ? gold : j < 0 ? teal : coral
        if (branch === 1) flags(stand, c, j * 0.298, 1.361, 0.115).scale.y = 1.677
        else beam(stand, c, j * 0.302, 0.965, 0.13, 0.177, 0.818 - j * 0.163, 0.071).rotation.z = 0.125
      }
    } else {
      const board = group(stand, 0, 1, 0.144)
      board.rotation.x = -0.597
      beam(board, i === 5 ? teal : cream, 0, 0, 0, 1.006, 0.761, 0.144)
      if (i === 5) daisy(board, cream, 0, 0, 0.105, 1.051).rotation.x = 1.571
      else if (branch === 0) {
        beam(board, teal, 0, 0, 0.076, 0.826, 0.571, 0.093)
        for (const s of [-1, 1]) rod(board, cream, [s * 0.387, 0.242, 0.147], [0, -0.041, 0.147], 0.038)
        tuft(board, coral, 0, -0.056, 0.184, 0.073, 0.082, 0.035)
      } else {
        for (const j of [-1, 0, 1])
          beam(board, j === 0 ? gold : violet, j * 0.289, 0, 0.074, 0.236, 0.236, 0.094).rotation.z = 0.785
      }
    }
  } else if (i === 3) {
    beam(stand, oak, 0, 0.34, 0, 0.759, 0.651, 0.665)
    if (branch === 0) jar(stand, violet, 0, 0.651, 0, 0.369, 0.98)
    else {
      const wall = group(stand, 0, 1, 0)
      wall.rotation.x = -0.41
      for (const x of [-0.174, 0.174])
        for (const y of [-0.174, 0.174]) {
          beam(wall, cream, x, y, 0, 0.341, 0.341, 0.13)
          beam(wall, x * y > 0 ? teal : coral, x, y, 0.08, 0.191, 0.191, 0.069).rotation.z = 0.785
        }
    }
  } else if (i === 4) {
    beam(stand, pine, 0, 0.333, 0, 0.781, 0.666, 0.743)
    if (branch === 0) {
      candle(stand, 0, 0.674, 0, 0xf387bf, 0.633, 0.25)
      daisy(stand, violet, 0.182, 0.764, 0.167, 0.643)
    } else {
      beam(stand, 0xffe451, 0, 1.041, 0, 0.513, 0.581, 0.483)
      for (const h of [0.748, 1.377]) beam(stand, 0x125d60, 0, h, 0, 0.649, 0.127, 0.585)
      hoop(stand, walnut, 0, 1.495, 0, 0.157).rotation.x = 0
    }
  } else {
    beam(stand, oak, 0, 0.369, 0, 0.924, 0.762, 0.779)
    beam(stand, 0x643a66, 0, 0.979, 0, 0.933, 0.716, 0.11)
    for (const s of [-1, 1]) beam(stand, coral, 0.391 * s, 1.076, 0.12, 0.199, 0.831, 0.226)
    beam(stand, gold, 0, 1.479, 0, 1.06, 0.146, 0.414)
    puppet(stand)
  }
}

function puppet(p: Group) {
  tuft(p, cream, 0, 0.986, 0.291, 0.202, 0.176, 0.169)
  for (const s of [-1, 1]) {
    tuft(p, cream, 0.088 * s, 1.161, 0.263, 0.063, 0.149, 0.063)
    tuft(p, walnut, 0.063 * s, 1.027, 0.442, 0.029, 0.031, 0.023)
  }
}
