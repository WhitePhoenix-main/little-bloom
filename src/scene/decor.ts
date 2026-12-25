import {
  CatmullRomCurve3,
  ExtrudeGeometry,
  Group,
  Shape,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { ball, box, group, mat, part, rod, shade, texture } from './primitives'
import { fittings, seedDrive } from './branch-props'
import { onShopChange } from './theme'

const gold = 0xffbb39
const mint = 0x69c994
const cream = 0xffefc6
const coral = 0xff7959
const lavender = 0xb38aec

// A pressed flower motif shared by the planter medallions and the roof garden.
export function rosette(parent: Group, radius: number, colour: number) {
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5
    ball(
      parent,
      colour,
      -Math.sin(a) * radius * 0.55,
      Math.cos(a) * radius * 0.55,
      0,
      radius * 0.395,
      radius * 0.49,
      radius * 0.27,
    ).rotation.z = a
  }
  ball(parent, gold, 0, 0, radius * 0.19, radius * 0.36, radius * 0.36, radius * 0.25)
}

function bunting(root: Group) {
  const rail = group(root, 0, 0.79, 0.84)
  rod(rail, cream, [-1.96, 0, 0], [1.96, 0, 0], 0.027)
  const shape = new Shape()
  shape.moveTo(-0.154, 0)
  shape.lineTo(0.154, 0)
  shape.lineTo(0.154, -0.145)
  shape.quadraticCurveTo(0.154, -0.18, 0.126, -0.202)
  shape.lineTo(0.037, -0.288)
  shape.quadraticCurveTo(0, -0.327, -0.037, -0.288)
  shape.lineTo(-0.126, -0.202)
  shape.quadraticCurveTo(-0.154, -0.18, -0.154, -0.145)
  shape.closePath()
  const cloth = new ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelSegments: 2,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  })
  const flags = Array.from({ length: 9 }, (_, i) => {
    const flag = group(rail, (i - 4) * 0.426, 0, 0)
    part(flag, cloth, [mint, cream, coral, gold][i % 4])
    ball(flag, gold, 0, -0.028, 0.036, 0.024, 0.024, 0.016)
    return flag
  })
  return { rail, flags }
}

function lights(root: Group) {
  const cord = group(root, 0, 2.92, 0.943)
  const halo = new SpriteMaterial({
    transparent: true,
    depthWrite: false,
    map: texture(64, (c) => {
      const glow = c.createRadialGradient(32, 32, 1, 32, 32, 32)
      glow.addColorStop(0, 'rgba(255,255,194,.96)')
      glow.addColorStop(0.31, 'rgba(255,227,96,.49)')
      glow.addColorStop(1, 'rgba(255,197,58,0)')
      c.fillStyle = glow
      c.fillRect(0, 0, 64, 64)
    }),
  })
  const points = Array.from({ length: 9 }, (_, i) => {
    const t = (i - 4) / 4
    return new Vector3(1.95 * t, 0.245 * (t * t - 1), 0)
  })
  const line = new CatmullRomCurve3(points)
  part(cord, new TubeGeometry(line, 24, 0.017, 6), 0xa86233)
  const bulbs = points.map(({ x, y }, i) => {
    const hanger = group(cord, x, y, 0)
    ball(hanger, gold, 0, -0.042, 0, 0.053, 0.064, 0.053)
    ball(hanger, i % 2 ? 0xffb03f : 0xffcb49, 0, -0.141, 0, 0.095, 0.108, 0.095)
    ball(hanger, 0xfffcd3, 0, -0.154, 0.031, 0.082, 0.091, 0.082)
    if (i > 0 && i < points.length - 1) {
      const glow = new Sprite(halo)
      glow.position.set(0.056, -0.069, 0.126)
      glow.scale.set(0.485, 0.485, 1)
      hanger.add(glow)
    }
    return hanger
  })
  return { cord, bulbs }
}

function rooftop(root: Group) {
  const garden = group(root, 0, 3.168, -0.311)
  for (const side of [-1, 1]) {
    // Keep the sign and its large white daisy visible above the canopy.
    for (let i = 0; i < 8; i++) {
      const leaf = ball(
        garden,
        i % 2 ? 0x83b83b : 0xb2d44b,
        side * (0.447 + 0.194 * i),
        0.105,
        0,
        0.115,
        0.217,
        0.103,
      )
      leaf.rotation.set(0.24, 0, -0.73 * side + (i % 2 ? 1.07 * side : 0))
    }
    for (const [i, colour] of [coral, cream, lavender].entries()) {
      const bloom = group(garden, side * (0.65 + 0.461 * i), i === 1 ? 0.239 : 0.163, 0.103)
      bloom.rotation.set(-0.435, 0.22, 0.46 * i)
      rosette(bloom, i === 1 ? 0.242 : 0.202, colour)
    }
  }
  return garden
}

function ribbons(root: Group) {
  const bows = group(root)
  const loop = new TorusGeometry(0.141, 0.065, 9, 24)
  for (const side of [-1, 1]) {
    const knot = group(bows, side * 1.876, 2.81, 0.997)
    knot.rotation.z = side * -0.13
    for (const s of [-1, 1]) {
      const ear = part(knot, loop, mint, s * 0.151, 0.058, 0)
      ear.rotation.z = s * 0.379
      ear.scale.y = 0.723
      ball(knot, mint, s * 0.121, -0.201, -0.018, 0.072, 0.243, 0.045).rotation.z = s * 0.44
    }
    ball(knot, 0x89e2a8, 0, 0, 0.033, 0.117, 0.118, 0.074)
    ball(knot, gold, 0, 0, 0.104, 0.076, 0.076, 0.04)
  }
  return bows
}

function seeder(root: Group) {
  const pot = group(root, -0.65, 1, 0.541)
  shade(pot, 0, 0.004, 0, 0.456, 0.353, 0.4)
  const base = box(pot, mint, 0, 0.146, 0, 0.5, 0.286, 0.42, 0.091)
  onShopChange(base, (shop) => (base.material = mat(shop?.color ?? mint)))
  box(pot, cream, 0, 0.288, 0, 0.544, 0.1, 0.444, 0.046)
  ball(pot, 0xad6332, 0, 0.307, 0, 0.221, 0.079, 0.178)
  ball(pot, gold, 0, 0.136, 0.214, 0.067, 0.067, 0.031)
  const sprout = group(pot, 0, 0.344, 0)
  rod(sprout, 0x75b143, [0, 0, 0], [0, 0.186, 0], 0.028)
  for (const s of [-1, 1]) {
    ball(
      sprout,
      s === 1 ? 0x99cc40 : 0x79b544,
      s * 0.11,
      0.219 + s * 0.038,
      0,
      0.082,
      0.164,
      0.073,
    ).rotation.z = -s * 0.974
  }
  return { pot, sprout, drive: seedDrive(pot) }
}

export function decor() {
  const root = new Group()
  const { rail, flags } = bunting(root)
  const { cord, bulbs } = lights(root)
  const garden = rooftop(root)
  const bows = ribbons(root)
  const { pot, sprout, drive } = seeder(root)
  const placeTools = fittings(root)
  function pose(rank: number, auto: boolean, time: number, installed?: boolean[]) {
    placeTools(installed)
    rail.visible = rank >= 2
    cord.visible = rank >= 3
    garden.visible = rank >= 4
    bows.visible = rank >= 5
    pot.visible = auto
    if (rail.visible) flags.forEach((f, i) => (f.rotation.x = -0.24 - 0.134 * Math.sin(time * 2.85 + i)))
    if (cord.visible) bulbs.forEach((b, i) => (b.rotation.z = 0.127 * Math.sin(time * 1.76 + i * 0.931)))
    if (auto) {
      sprout.rotation.y = time * 2.2
      drive(time)
    }
  }
  return { root, pose }
}
