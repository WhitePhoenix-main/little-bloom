import { Group, TorusGeometry } from 'three'
import { ball, group, part, rod, shade } from './primitives'
import {
  beam,
  cup,
  daisy,
  hoop,
  jar,
  tuft,
  cream,
  gold,
  walnut,
  oak,
  pine,
  coral,
  teal,
  tau,
} from './craft-street-parts'
import type { Profile } from '../profile'
import type { CounterFrame } from '../counter'
import { charmSet, purchased, type Charm, type BouquetTrim } from '../florist-tools'
import { extraPins } from './charms'
import { onShopChange, shopIndex, shopTheme } from './theme'

type Model = (root: Group) => void
const bone = 0xfff9e3
const pool = 0x66daf5
const ring = new TorusGeometry(0.114, 0.043, 8, 24)

function bee(g: Group) {
  g.rotation.z = -0.22
  for (const s of [-1, 1]) {
    ball(g, bone, 0.26 * s, 0.19, 0, 0.32, 0.62, 0.12).rotation.z = -s * 0.49
    ball(g, bone, 0.44 * s, 0.05, 0, 0.39, 0.22, 0.14)
  }
  ball(g, gold, 0, -0.13, 0.18, 0.686, 0.469, 0.28)
  for (const x of [-0.28, 0.09]) ball(g, walnut, x, -0.13, 0.21, 0.108, 0.47 - x * x, 0.293)
  ball(g, walnut, 0.42, -0.035, 0.413, 0.069, 0.074, 0.033)
}

function hive(g: Group) {
  for (let i = 0; i < 5; i++) {
    const r = 0.42 - 0.014 * i * i
    ball(g, i % 2 ? 0xf89829 : 0xffbb29, 0, 0.127 + i * 0.155, 0, r, 0.137, r)
  }
  ball(g, walnut, 0, 0.282, 0.381, 0.139, 0.162, 0.061)
  beam(g, oak, 0, 0.137, 0.411, 0.39, 0.062, 0.197)
  daisy(g, bone, 0, 0.859, 0.057, 0.738)
}

function glasshouse(g: Group) {
  beam(g, pine, 0, 0.085, 0, 1.14, 0.182, 0.87)
  beam(g, 0x55cabc, 0, 0.421, 0, 1.052, 0.551, 0.761)
  for (const s of [-1, 1]) {
    const roof = group(g, 0, 0.804, s * 0.233)
    roof.rotation.x = s * 0.57
    beam(roof, 0x8cdfcf, 0, 0, 0, 1.181, 0.068, 0.546)
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.265
      beam(g, cream, x, 0.408, s * 0.372, 0.047, 0.564, 0.067)
      beam(roof, bone, x, 0.029, 0, 0.052, 0.061, 0.553)
    }
    beam(g, cream, 0, 0.64, s * 0.452, 1.194, 0.062, 0.067)
  }
  rod(g, cream, [-0.594, 0.969, 0], [0.594, 0.969, 0], 0.044)
  daisy(g, 0xff679d, 0, 0.984, 0.039, 1.032)
}

function wheel(g: Group) {
  const rim = group(g, 0, 0.436)
  for (const s of [-1, 1]) {
    hoop(rim, oak, 0, 0, s * 0.137, 0.369).rotation.x = 0
    for (let i = 0; i < 4; i++)
      beam(rim, oak, 0, 0, s * 0.137, 0.036, 0.706, 0.069).rotation.z = (i * Math.PI) / 4
  }
  for (let i = 0; i < 8; i++) {
    const axis = group(rim)
    axis.rotation.z = (tau * i) / 8
    beam(axis, pine, 0, 0.397, 0, 0.126, 0.066, 0.399)
  }
  rod(rim, walnut, [0, 0, -0.26], [0, 0, 0.251], 0.103)
  ball(rim, gold, 0, 0, 0.262, 0.086, 0.086, 0.047)
  return rim
}

function letter(g: Group) {
  beam(g, cream, 0, 0, 0, 1.756, 1.216, 0.235)
  for (const s of [-1, 1]) {
    rod(g, oak, [s * 0.788, 0.505, 0.12], [0, -0.093, 0.12], 0.039)
    rod(g, pine, [s * 0.788, -0.505, 0.12], [s * 0.209, 0.059, 0.12], 0.034)
  }
  ball(g, coral, 0, -0.109, 0.149, 0.225, 0.225, 0.085)
  ball(g, gold, 0, -0.098, 0.197, 0.107, 0.107, 0.066)
}

function mailbox(g: Group) {
  rod(g, oak, [0, 0, 0], [0, 0.786, 0], 0.103)
  beam(g, pine, 0, 0.624, 0, 0.764, 0.101, 0.666)
  beam(g, 0xf45c43, 0, 0.913, 0, 0.699, 0.602, 0.61)
  beam(g, 0xff8a66, 0, 1.211, 0, 0.782, 0.112, 0.681)
  beam(g, walnut, 0, 1.069, 0.301, 0.495, 0.071, 0.062)
  const seal = group(g, 0, 0.847, 0.316)
  seal.scale.setScalar(0.208)
  letter(seal)
  rod(g, cream, [0.36, 0.923, 0], [0.36, 1.488, 0], 0.029)
  beam(g, teal, 0.458, 1.409, 0, 0.248, 0.164, 0.065)
}

function scissors(g: Group) {
  for (const s of [-1, 1]) {
    const blade = group(g)
    blade.rotation.z = s * 0.43
    ball(blade, 0xb7d4da, 0, 0.184, s * 0.023, 0.068, 0.279, 0.033)
    rod(blade, teal, [0, 0, 0], [0, -0.203, 0], 0.047)
    part(blade, ring, teal, 0, -0.306, 0)
  }
  ball(g, gold, 0, 0, 0.039, 0.075, 0.075, 0.044)
}

function spool(g: Group) {
  for (const y of [0.072, 0.63]) rod(g, pine, [0, y - 0.058, 0], [0, y + 0.058, 0], 0.389)
  const tint = shopTheme()?.color ?? 0xef637b
  for (let i = 0; i < 5; i++) {
    ball(g, tint, 0, 0.183 + i * 0.097, 0, 0.335, 0.113, 0.335)
  }
  rod(g, oak, [0, 0.681, 0], [0, 0.744, 0], 0.136)
  ball(g, walnut, 0, 0.745, 0, 0.076, 0.012, 0.076)
  beam(g, cream, 0, 0.369, 0.33, 0.149, 0.441, 0.022)
}

function fountain(g: Group) {
  for (const [h, r] of [
    [0.109, 0.5],
    [0.429, 0.265],
  ]) {
    cup(g, 0xe9bf91, 0, h - 0.085, 0, r, 0.144)
    ball(g, pool, 0, h + 0.053, 0, r * 0.946, 0.049, r * 0.946)
    hoop(g, cream, 0, h + 0.059, 0, r)
    for (let i = 0; i < 4; i++) {
      const flow = group(g, 0, h + 0.27, 0)
      flow.rotation.y = (Math.PI * i) / 2
      ball(flow, pool, 0, -0.078, r * 0.494, 0.038, 0.153, 0.044).rotation.x = -0.862
    }
  }
  rod(g, pine, [0, 0, 0], [0, 0.581, 0], 0.081)
  ball(g, pool, 0, 0.687, 0, 0.084, 0.188, 0.084)
  ball(g, 0xbcf6ff, 0, 0.92, 0, 0.047, 0.059, 0.047)
}

function star(g: Group) {
  for (let i = 0; i < 5; i++) {
    const arm = group(g)
    arm.rotation.z = (tau * i) / 5
    ball(arm, gold, 0, 0.408, 0, 0.307, 0.549, 0.154)
  }
  ball(g, 0xffcf47, 0, 0, 0.046, 0.512, 0.512, 0.173)
  for (const s of [-1, 1]) ball(g, walnut, s * 0.21, 0.066, 0.206, 0.048, 0.075, 0.033)
  ball(g, coral, 0, -0.116, 0.218, 0.084, 0.044, 0.026)
}

function balloons(g: Group) {
  for (const i of [-1, 0, 1]) {
    const y = i ? 0.897 + i * 0.103 : 1.278
    const x = i * 0.37
    rod(g, bone, [0, 0, 0], [x, y, 0], 0.011)
    const b = group(g, x, y)
    b.rotation.z = -i * 0.229
    ball(b, [gold, 0xf76691, teal][i + 1], 0, 0, 0, 0.268, 0.351, 0.269)
    ball(b, 0xfff7dc, -0.096, 0.19, 0.183, 0.048, 0.078, 0.033).rotation.z = -0.4
  }
  beam(g, oak, 0, 0.104, 0, 0.298, 0.231, 0.263)
}

// The little landmark keeps its place beside the beds in either framing.
export function landmark(parent: Group) {
  const g = group(parent)
  let animate: ((t: number) => void) | undefined
  onShopChange(g, (shop) => {
    g.clear()
    animate = undefined
    if (!shop) return
    shade(g, 0, 0.003, 0, 0.881, 0.626, 0.33)
    if (shopIndex === 0) {
      hive(g)
      const scout = group(g)
      scout.scale.setScalar(0.134)
      bee(scout)
      animate = (t) => {
        scout.position.set(
          0.47 * Math.sin(2.2 * t),
          0.812 + 0.14 * Math.sin(t * 5),
          0.427 * Math.cos(2.2 * t),
        )
        scout.rotation.y = 2.2 * t
      }
    } else if (shopIndex === 1) glasshouse(g)
    else if (shopIndex === 2) {
      for (const z of [-0.223, 0.223]) {
        beam(g, oak, 0, 0.217, z, 0.096, 0.436, 0.061)
        beam(g, pine, 0, 0.067, z, 0.635, 0.114, 0.109)
      }
      const rotor = wheel(g)
      animate = (t) => (rotor.rotation.z = -t * 0.73)
    } else if (shopIndex === 3) {
      ball(g, 0xefbc7a, 0, -0.047, 0, 0.489, 0.147, 0.478)
      hoop(g, 0xb6f4eb, 0, 0, 0, 0.516).scale.z *= 0.37
      mailbox(g)
    } else if (shopIndex === 4) spool(g)
    else if (shopIndex === 5) fountain(g)
    else {
      const stand = group(g)
      balloons(stand)
      animate = (t) => (stand.rotation.z = Math.sin(t * 1.76) * 0.051)
    }
  })
  return (time: number, portrait: boolean) => {
    if (shopIndex < 0) return
    g.position.set(portrait ? -2.559 : -5.282, 0.061, portrait ? -0.513 : -0.326)
    g.rotation.y = 0.361
    g.scale.setScalar((portrait ? 1.22 : 1.415) * [1, 0.857, 1.04, 0.876, 1.112, 1, 0.901][shopIndex])
    animate?.(time)
  }
}

export function crest(g: Group) {
  g.rotation.x = -0.282
  if (shopIndex === 0) bee(g)
  if (shopIndex === 1) {
    for (const i of [-1, 0, 1])
      ball(g, i === 0 ? 0x79d78f : 0x489e70, 0.45 * i, 0.134, 0, 0.277, 0.651, 0.147).rotation.z = -i * 0.78
    daisy(g, bone, 0, -0.24, 0.204, 1.656)
  }
  if (shopIndex === 2) {
    const arc = group(g, 0, -0.811)
    arc.scale.setScalar(1.857)
    wheel(arc)
  }
  if (shopIndex === 3) letter(g)
  if (shopIndex === 4) {
    g.scale.multiplyScalar(1.988)
    scissors(g)
  }
  if (shopIndex === 5) {
    for (const i of [0, 1, 2, 3]) {
      const arm = group(g)
      arm.rotation.z = 0.68 + (Math.PI * i) / 2
      ball(arm, [0xff9ca5, 0xabd43b, 0xf0783d, bone][i], 0, 0.477, 0, 0.317, 0.486, 0.157)
    }
    ball(g, gold, 0, 0, 0.159, 0.219, 0.219, 0.121)
  }
  if (shopIndex === 6) star(g)
}

function tipJar(g: Group) {
  jar(g, shopIndex === 6 ? gold : 0x61bfb1, 0, 0, 0, 0.335, 0.638)
  for (let i = 0; i < 3; i++) ball(g, gold, 0.112 * (i - 1), 0.662, 0, 0.108, 0.114, 0.059)
}

function lamp(g: Group) {
  beam(g, teal, 0, 0.064, 0, 0.551, 0.119, 0.359)
  rod(g, pine, [0, 0, 0], [0, 0.74, 0], 0.053)
  cup(g, teal, 0, 0.542, 0, 0.296, 0.201).rotation.z = 0
  ball(g, 0xffdf67, 0, 0.543, 0.119, 0.129, 0.14, 0.129)
}

function tap(g: Group) {
  cup(g, teal, 0, 0, 0, 0.375, 0.172)
  ball(g, shopIndex === 0 ? gold : pool, 0, 0.144, 0, 0.339, 0.066, 0.339)
  rod(g, pine, [-0.221, 0, 0], [-0.221, 0.666, 0], 0.069)
  rod(g, pine, [-0.231, 0.605, 0], [0.143, 0.605, 0], 0.081)
  ball(g, shopIndex === 0 ? gold : pool, 0.133, 0.397, 0, 0.063, 0.094, 0.063)
}

function stamp(g: Group) {
  beam(g, oak, 0, 0.103, 0, 0.621, 0.172, 0.473)
  beam(g, cream, 0, 0.031, 0, 0.577, 0.052, 0.428)
  rod(g, walnut, [0, 0, 0], [0, 0.497, 0], 0.088)
  ball(g, coral, 0, 0.533, 0, 0.192, 0.178, 0.192)
}

function letters(g: Group) {
  for (const x of [-0.159, 0.149]) {
    const card = group(g, x, 0.33, x)
    card.scale.setScalar(0.313)
    card.rotation.z = -x * 1.59
    letter(card)
  }
  beam(g, teal, 0, 0.124, 0, 0.81, 0.274, 0.524)
}

function parcel(g: Group) {
  beam(g, oak, 0, 0.061, 0, 0.807, 0.112, 0.683)
  beam(g, pine, 0, 0.336, 0, 0.662, 0.484, 0.511)
  beam(g, coral, 0, 0.336, 0, 0.083, 0.501, 0.522)
  beam(g, coral, 0, 0.336, 0, 0.67, 0.079, 0.522)
}

function snips(g: Group) {
  const tool = group(g, 0, 0.451, 0)
  tool.rotation.z = -0.33
  scissors(tool)
  cup(g, pine, 0, 0, 0, 0.351, 0.203)
}

function blade(g: Group) {
  beam(g, pine, 0, 0.081, 0, 0.634, 0.169, 0.429)
  const blade = group(g, 0.087, 0.357, 0)
  blade.rotation.z = -0.401
  beam(blade, 0xd3e2e4, 0, -0.038, 0, 0.188, 0.483, 0.051)
  beam(blade, oak, 0, 0.278, 0, 0.142, 0.318, 0.087)
  tuft(blade, gold, 0, 0.288, 0.044, 0.039, 0.039, 0.025)
}

const tools: Model[][] = [
  [tap, hive, tipJar],
  [lamp, glasshouse, spool],
  [tap, snips, spool],
  [stamp, letters, parcel],
  [snips, stamp, spool],
  [tap, fountain, blade],
  [spool, tipJar, blade],
]

// Each automatic planter keeps the rotating shoot as the common signal.
export function seedDrive(pot: Group) {
  const drive = group(pot, 0, 0.154, 0.257)
  let turn: Group | undefined
  onShopChange(drive, (shop) => {
    drive.clear()
    turn = undefined
    if (!shop) return
    if (shopIndex === 0 || shopIndex === 3 || shopIndex === 6) {
      const badge = group(drive)
      badge.scale.setScalar(0.159)
      if (shopIndex === 0) bee(badge)
      if (shopIndex === 3) letter(badge)
      if (shopIndex === 6) {
        star(badge)
        turn = badge
      }
    } else if (shopIndex === 1) {
      for (const x of [-1, 0, 1]) beam(drive, 0xbbeacd, 0.121 * x, 0, 0, 0.085, 0.157, 0.03)
    } else if (shopIndex === 2) {
      const mount = group(drive, 0, -0.149)
      mount.scale.setScalar(0.384)
      turn = wheel(mount)
    } else if (shopIndex === 4) {
      turn = group(drive)
      for (const s of [-1, 1]) {
        const ear = part(turn, ring, gold, 0.086 * s, 0, 0)
        ear.scale.setScalar(0.731)
      }
    } else {
      for (const s of [-1, 1]) {
        ball(drive, walnut, 0.17 * s, -0.067, 0, 0.09, 0.09, 0.047)
        tuft(drive, gold, 0.17 * s, -0.067, 0.04, 0.039, 0.039, 0.021)
      }
    }
  })
  return (time: number) => {
    if (turn) turn.rotation.z = time * 1.034
  }
}

// Model the first three purchases on the worktop. The fourth always
// controls the seed pot on the left, shared with the forest.
export function fittings(parent: Group) {
  const shelf = group(parent)
  let items: Group[] = []
  onShopChange(shelf, (shop) => {
    shelf.clear()
    if (!shop) {
      items = []
      return
    }
    items = tools[shopIndex].map((model, i) => {
      const item = group(shelf, 0.053 + 0.704 * i, 1.006, 0.522)
      item.scale.setScalar(model === glasshouse ? 0.533 : 0.747)
      item.rotation.y = 0.304
      model(item)
      shade(item, 0, 0.004, 0, 0.554, 0.491, 0.36)
      return item
    })
  })
  return (installed?: boolean[]) => items.forEach((g, i) => (g.visible = !!installed?.[i]))
}

// The counter shows the purchased models in the same order as their buttons.
// The two introductory shops share the default flower theme but have different tools.
function seeder(g: Group) {
  if (shopIndex === 2) {
    wheel(g)
    return
  }
  if (shopIndex === 1 || shopIndex === 3 || shopIndex === 5) {
    beam(g, shopIndex === 3 ? coral : teal, 0, 0.252, 0, 0.84, 0.386, 0.524)
    beam(g, cream, 0, 0.427, 0, 0.9, 0.09, 0.563)
    if (shopIndex === 1)
      for (const x of [-1, 0, 1]) beam(g, 0x71dfdf, x * 0.23, 0.245, 0.268, 0.177, 0.31, 0.069)
    if (shopIndex === 3) {
      const badge = group(g, 0, 0.248, 0.279)
      badge.scale.setScalar(0.212)
      letter(badge)
    }
    if (shopIndex === 5) for (const s of [-1, 1]) ball(g, walnut, s * 0.27, 0.113, 0.271, 0.133, 0.132, 0.066)
  } else {
    jar(g, shopIndex === 0 ? gold : shopIndex === 6 ? 0xff6090 : teal, 0, 0, 0, 0.33, 0.43)
    if (shopIndex === 4) for (const s of [-1, 1]) hoop(g, gold, 0.12 * s, 0.311, 0.319, 0.129).rotation.x = 0
    if (shopIndex === 6) {
      const pin = group(g, 0, 0.236, 0.34)
      pin.scale.setScalar(0.212)
      star(pin)
    }
  }
  for (const s of [-1, 1])
    ball(g, s < 0 ? 0x75b934 : 0x9bd535, s * 0.154, 0.622, 0, 0.146, 0.281, 0.08).rotation.z = -s * 0.79
}
function basket(g: Group) {
  hoop(g, walnut, 0, 0.424, 0, 0.326).rotation.x = 0
  cup(g, oak, 0, 0, 0, 0.442, 0.359)
  for (const i of [0, 1, 2]) hoop(g, pine, 0, 0.107 + i * 0.116, 0, 0.338 + i * 0.047)
  for (const s of [-1, 0, 1]) daisy(g, s === 0 ? bone : coral, 0.215 * s, 0.418, 0, 0.787)
}
function shell(g: Group) {
  for (const i of [-2, -1, 0, 1, 2])
    ball(g, i % 2 ? 0xff9a93 : 0xffc7af, 0.142 * i, 0.05, 0, 0.214, 0.52 - i * i * 0.04, 0.151).rotation.z =
      -i * 0.403
  ball(g, bone, 0, -0.308, 0.115, 0.203, 0.196, 0.12)
}
function leaves(g: Group) {
  for (const s of [-1, 1])
    ball(g, s === 1 ? 0x70c35b : 0x40a45b, s * 0.21, 0.062, 0, 0.234, 0.48, 0.127).rotation.z = -s * 0.57
  ball(g, gold, 0, -0.224, 0.134, 0.184, 0.174, 0.083)
}
function paw(g: Group) {
  cup(g, pine, 0, 0, 0, 0.345, 0.155)
  ball(g, oak, 0, 0.427, 0, 0.315, 0.246, 0.117)
  for (const s of [-1, 0, 1])
    ball(g, walnut, s * 0.228, 0.748 - s * s * 0.1, 0, 0.119, 0.162, 0.117).rotation.z = -s * 0.412
}
export function counterTools(parent: Group) {
  const root = group(parent)
  const shelf = group(root)
  function models(list: (Model | null)[]) {
    return list.flatMap((build, slot) => {
      if (!build) return []
      const g = group(shelf)
      const body = group(g)
      body.rotation.y = 0.176
      const size =
        build === glasshouse ? 0.595 : build === hive || build === fountain || build === seeder ? 0.685 : 0.79
      body.scale.setScalar(size)
      build(body)
      cup(g, oak, 0, -0.103, 0, 0.488, 0.128)
      cup(g, cream, 0, -0.03, 0, 0.467, 0.086)
      shade(g, 0, -0.093, 0, 0.692, 0.592, 0.32)
      return [{ g, body, slot }]
    })
  }
  let sets: ReturnType<typeof models>[] = []
  function rebuild() {
    shelf.clear()
    const shop = shopTheme()
    // The pin case replaces its single model at the counter. Keep the original
    // equipment in the garden and preserve purchase indices for the other tools.
    sets = shop
      ? [
          models(
            [...tools[shopIndex], seeder].map((model, i) =>
              charmSet(shop.equipment[i].action) ? null : model,
            ),
          ),
        ]
      : [models([null, paw, spool, seeder]), models([basket, stamp, null])]
  }
  rebuild()
  onShopChange(shelf, rebuild)
  let unit = 0,
    first = 0
  return {
    arrange(f: CounterFrame) {
      root.visible = !!f.gear
      if (!root.visible) return
      unit = f.gear
      first = (1 - f.slots) * 0.5
      root.position.set(0, 0.115 * f.gearHeight, f.z(f.gearY + (0.222 * f.gearHeight) / f.h))
      shelf.scale.setScalar(f.gearHeight)
    },
    pose(p: Profile, held?: number) {
      if (!root.visible) return
      const active = sets.length === 1 ? 0 : p.location
      let offset = first
      sets.forEach((items, k) =>
        items.forEach(({ g, body, slot: i }) => {
          g.visible = k === active && purchased(p.game, i)
          if (!g.visible) return
          g.position.x = (offset++ * unit) / shelf.scale.x
          body.position.y = held === i ? 0.109 : 0.046
          body.rotation.z = held === i ? -0.174 : 0
        }),
      )
    },
  }
}

// Pin the local ornament to the side of the sleeve, clear of the ribbon knot.
export function bouquetTrim(bunch: Group) {
  const green = group(bunch, 0, 0.29, -0.13)
  for (const s of [-1, 1]) {
    const stem = group(green)
    stem.rotation.z = s * 0.824
    rod(stem, 0x267253, [0, 0, 0], [0, 1.268, 0], 0.023)
    for (let j = 0; j < 5; j++) {
      const side = j % 2 ? 1 : -1
      ball(
        stem,
        j % 2 ? 0x218b67 : 0x5cca77,
        0.084 * side,
        0.71 + j * 0.14,
        0.018,
        0.079,
        0.186,
        0.047,
      ).rotation.z = -0.74 * side
    }
  }
  const tag = group(bunch, 0.386, 0.362, 0.364)
  green.visible = tag.visible = false
  tag.rotation.z = -0.183
  ball(tag, oak, 0, 0, 0, 0.236, 0.236, 0.044)
  ball(tag, bone, 0, 0.014, 0.026, 0.228, 0.228, 0.051)
  const models: Record<Charm, Model> = {
    ...extraPins,
    leaf: leaves,
    shell,
    bee,
    letter,
    star,
    drop(g) {
      ball(g, pool, 0, -0.073, 0, 0.379, 0.409, 0.172)
      ball(g, pool, 0, 0.201, 0, 0.219, 0.339, 0.122)
      ball(g, bone, -0.12, -0.14, 0.167, 0.077, 0.124, 0.038)
    },
    crystal(g) {
      beam(g, 0x9e6df0, 0, 0, 0, 0.664, 0.664, 0.231).rotation.z = 0.785
      beam(g, pool, -0.042, 0.039, 0.127, 0.398, 0.398, 0.097).rotation.z = 0.785
    },
    seal(g) {
      ball(g, 0xe83961, 0, 0, 0, 0.52, 0.52, 0.102)
      daisy(g, 0xffd146, 0, 0, 0.08, 1.59)
    },
    clover(g) {
      for (const x of [-1, 1])
        for (const y of [-1, 1])
          ball(g, y < 0 ? 0x2da952 : 0x62c543, x * 0.207, y * 0.207, 0, 0.252, 0.252, 0.066)
      ball(g, gold, 0, 0, 0.094, 0.113, 0.113, 0.044)
    },
  }
  // Build just the local reliefs before batching. Forest and lake share a theme.
  const relief = group(tag, 0, 0.015, 0.083)
  let pins: { id: Charm; g: Group }[] = []
  function rebuild() {
    relief.clear()
    const actions = shopTheme()?.equipment.map((tool) => tool.action) ?? ['leaf', 'shell']
    pins = actions
      .flatMap((action) => charmSet(action) ?? [])
      .map((id) => {
        const g = group(relief)
        const model = models[id]
        g.scale.setScalar(model === bee || model === letter || model === star ? 0.214 : 0.35)
        model(g)
        return { id, g }
      })
  }
  rebuild()
  onShopChange(relief, rebuild)
  return (trim?: BouquetTrim) => {
    green.visible = !!trim?.sprigs
    tag.visible = !!trim?.charm
    if (tag.visible) for (const { id, g } of pins) g.visible = trim!.charm === id
  }
}
