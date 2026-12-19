import {
  CatmullRomCurve3,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three'
import { ball, box, group, mat, part, shade } from './primitives'
import { daisy, makeFlower, smooth } from './flowers'
import { balance, type Bear, type Bee, type Customer } from '../sim'
import { approach, arrange } from '../layout'

type Species = 'bear' | 'rabbit' | 'raccoon'
const sides = [-1, 1]
const mint = 0x91d79f,
  ink = 0x382420,
  honey = 0xe49b49,
  biscuit = 0xffdbac,
  toffee = 0x948378
const cream = 0xffe6bf
const coats = { bear: honey, rabbit: cream, raccoon: toffee }
const up = new Vector3(0, 1, 0)
const direction = new Vector3()
const tau = 2 * Math.PI
const smileArc = new TorusGeometry(0.06, 0.016, 6, 12, Math.PI)
const stepWide = { x: 0.28, z: 0.74, from: arrange(false).beds[2].stand.z }
const stepNarrow = { x: 1.13, z: 1.18, from: arrange(true).beds[2].stand.z }

function curve(parent: Object3D, paint: number, r: number, points: number[][]) {
  const path = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)))
  part(parent, new TubeGeometry(path, 16, r, 8), paint)
  for (const p of [points[0], points[points.length - 1]]) ball(parent, paint, p[0], p[1], p[2], r, r, r)
}

function apron(body: Group) {
  const fabric = mat(mint).clone()
  fabric.side = DoubleSide
  const skirt = new LatheGeometry(
    [
      [0.64, 0.42],
      [0.663, 0.435],
      [0.665, 0.46],
      [0.625, 0.675],
      [0.577, 0.894],
    ].map(([r, y]) => new Vector2(r, y)),
    40,
    -1.23,
    2.46,
  )
  part(body, skirt, fabric).scale.z = 0.923
  ball(body, mint, 0, 0.91, 0, 0.61, 0.112, 0.56)
  const belt = part(body, new TorusGeometry(0.556, 0.066, 12, 52), mint, 0, 0.906, 0)
  belt.rotation.x = Math.PI / 2
  belt.scale.y = 0.931
  const panel = box(body, mint, 0, 1.095, 0.478, 0.625, 0.493, 0.111, 0.055)
  panel.rotation.x = -0.3
  const bow = group(body, 0, 0.906, -0.604)
  for (const s of sides) {
    curve(body, mint, 0.052, [
      [s * 0.21, 1.24, 0.45],
      [s * 0.357, 1.45, 0.14],
      [s * 0.37, 1.36, -0.17],
      [s * 0.24, 0.94, -0.47],
    ])
    ball(body, 0xffd06a, s * 0.218, 1.245, 0.502, 0.042, 0.042, 0.029)
    const loop = part(bow, new TorusGeometry(0.128, 0.057, 10, 24), mint, s * 0.156, 0.047, 0.064)
    loop.scale.y = 0.67
    loop.rotation.z = s * 0.43
    ball(bow, mint, s * 0.105, -0.141, 0.042, 0.07, 0.217, 0.047).rotation.z = s * 0.55
  }
  ball(bow, 0xa6e4a4, 0, 0, 0, 0.107, 0.102, 0.087)
  const pocket = box(body, 0xa2e5ad, 0, 0.699, 0.578, 0.45, 0.251, 0.108, 0.054)
  pocket.rotation.x = -0.18
  daisy(group(body, 0, 0.71, 0.64), 0.25)
  return bow
}

function accessories(body: Group, kind: Species) {
  if (kind === 'bear') return apron(body)
  const color = kind === 'rabbit' ? 0xff7059 : 0xffbc41
  const strap = group(body)
  strap.rotation.z = -0.66
  const belt = part(strap, new TorusGeometry(0.592, 0.057, 9, 38), color, -0.65, 0.85, 0)
  belt.rotation.x = Math.PI / 2
  belt.scale.y = 0.9
  const bag = group(body, 0, 0.78, 0)
  bag.rotation.y = kind === 'rabbit' ? 0.22 : 1.95
  box(bag, color, 0, 0, 0.543, 0.61, 0.505, 0.237, 0.109)
  box(bag, kind === 'rabbit' ? 0xff8566 : 0xffca4f, 0, 0.112, 0.62, 0.602, 0.259, 0.151, 0.072)
  ball(bag, 0xffdb70, 0, 0.006, 0.716, 0.085, 0.085, 0.041)
  return bag
}
function face(head: Group, kind: Species) {
  const fur = coats[kind],
    rabbit = kind === 'rabbit',
    raccoon = kind === 'raccoon'
  // Widen the cheeks near the base, tapering the temples.
  const shape = new SphereGeometry(1, 44, 32)
  const pos = shape.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    pos.setXYZ(i, pos.getX(i) * (1 - 0.134 * y), y, pos.getZ(i) * (1 - 0.115 * y))
  }
  shape.computeVertexNormals()
  const skull = part(head, shape, fur)
  skull.scale.set(0.862, 0.717, 0.706)
  const ears: Group[] = [],
    eyes: { eye: Group; smile: Mesh }[] = []
  if (raccoon) ball(head, biscuit, 0, -0.093, 0.439, 0.746, 0.517, 0.362)
  for (const s of sides) {
    const ear = group(head, s * (rabbit ? 0.32 : 0.575), rabbit ? 0.529 : 0.484, -0.036)
    ears.push(ear)
    if (rabbit) {
      ball(ear, cream, 0, 0.343, 0, 0.225, 0.565, 0.184)
      ball(ear, 0xffac94, 0, 0.373, 0.125, 0.122, 0.406, 0.084)
    } else {
      ball(ear, fur, 0, 0.047, -0.021, 0.239, 0.252, 0.148)
      ball(ear, raccoon ? 0x684d40 : 0xb46632, 0, 0.046, 0.078, 0.152, 0.162, 0.065)
      const rim = part(ear, new TorusGeometry(0.162, 0.069, 14, 30), fur, 0, 0.046, 0.076)
      rim.scale.y = 1.065
    }
    const patch = group(head, s * 0.342, -0.011, raccoon ? 0.746 : 0.647)
    patch.rotation.y = s * 0.357
    if (raccoon) ball(patch, 0x614d43, 0.045 * s, -0.031, -0.018, 0.283, 0.257, 0.081).rotation.z = -s * 0.39
    const eye = group(patch, 0, 0.039, raccoon ? 0.052 : 0)
    const smile = part(patch, smileArc, ink, 0, 0.019, raccoon ? 0.08 : 0.032)
    smile.name = kind + '-smile'
    eyes.push({ eye, smile })
    ball(eye, 0x30201c, 0, 0, 0, 0.068, 0.084, 0.051)
    ball(eye, 0xfffcf4, -0.014, 0.033, 0.044, 0.02, 0.02, 0.012)
    const blush = ball(
      head,
      rabbit ? 0xffb18a : 0xff9967,
      s * 0.516,
      -0.158,
      raccoon ? 0.651 : 0.541,
      0.148,
      0.135,
      0.041,
    )
    blush.rotation.y = s * 0.55
    blush.rotation.x = 0.24
  }
  const muzzle = group(head, 0, -0.117, raccoon ? 0.773 : 0.661)
  ball(muzzle, rabbit ? 0xffeed5 : biscuit, 0, 0, 0, 0.255, 0.221, 0.142)
  ball(muzzle, ink, 0, 0.092, 0.139, 0.083, 0.061, 0.049)
  curve(muzzle, ink, 0.012, [
    [0, 0.07, 0.14],
    [0, 0.015, 0.15],
    [0, -0.022, 0.146],
  ])
  for (const s of sides)
    curve(muzzle, ink, 0.014, [
      [0, -0.021, 0.146],
      [0.037 * s, -0.067, 0.138],
      [0.09 * s, -0.075, 0.125],
      [0.13 * s, -0.044, 0.121],
    ])
  return { ears, eyes, muzzle }
}

function tail(body: Group, kind: Species) {
  const base = group(body, 0, 0.577, -0.407)
  if (kind === 'raccoon') {
    // Each coloured ring follows the same ellipsoid.
    for (let i = 0; i < 5; i++) {
      const surface = new SphereGeometry(1, 24, 7, 0, tau, (i * Math.PI) / 5, Math.PI / 5)
      part(base, surface, i % 2 ? 0xc2a083 : 0x705a4d, 0, 0.526, 0).scale.set(0.316, 0.726, 0.321)
    }
  } else {
    ball(base, kind === 'rabbit' ? 0xfff6df : honey, 0, 0, -0.13, 0.185, 0.186, 0.157)
  }
  return base
}

function reach(arm: Mesh, from: Vector3, to: Vector3) {
  arm.position.lerpVectors(from, to, 0.5)
  arm.scale.y = from.distanceTo(to) * 0.5 + 0.179
  arm.quaternion.setFromUnitVectors(up, direction.subVectors(to, from).normalize())
}

export function animal(kind: Species) {
  const bear = kind === 'bear'
  const rabbit = kind === 'rabbit'
  const scale = bear ? 1.074 : 0.764
  const fur = coats[kind]
  const root = new Group()
  root.scale.setScalar(scale)
  const shoulders = group(root)
  const torso = group(shoulders)
  const body = group(torso)
  ball(body, fur, 0, 0.891, 0, 0.575, 0.674, 0.512)
  ball(body, fur, 0, 0.689, 0, 0.571, 0.493, 0.522)
  const accessory = accessories(body, kind)
  const restYaw = accessory.rotation.y
  const plume = tail(body, kind)
  const head = group(body, 0, 1.974, 0.025)
  const { eyes, ears, muzzle } = face(head, kind)
  const feet = sides.map((s) => {
    const foot = group(root, s * 0.292, 0, 0)
    ball(foot, fur, 0, 0.27, 0, 0.228, 0.296, 0.214)
    ball(foot, fur, 0, 0.185, 0.093, 0.239, 0.19, 0.279)
    return { foot, contact: shade(root, s * 0.292, 0.018, 0, 0.417, 0.412, 0.48) }
  })
  shade(root, 0, 0.013, 0, 0.936, 0.636, 0.32)
  const arms = sides.map(() => ball(shoulders, fur, 0, 0, 0, 0.199, 0.4, 0.197))
  const hands = sides.map(() => ball(shoulders, fur, 0, 0, 0, 0.151, 0.156, 0.155))
  const grip = group(shoulders)
  grip.name = kind + '-grip'
  const flowers = [0, 1, 2].map((n) => makeFlower(grip, n).root)
  const shoulder = new Vector3(),
    wrist = new Vector3()
  const strideLength = bear ? 1.58 : 1.47
  const contactPoint = new Vector3()
  function pose(
    a: Bear | Customer,
    worker: Bear | Bee,
    time: number,
    front: boolean,
    delight = 0,
    portrait = false,
  ) {
    root.position.set(a.x, 0, a.z)
    root.rotation.y = a.yaw
    const seed = 'id' in a ? 1.77 + a.id * 2.7 : 0
    const reaching = worker.phase === 'pick' && bear
    const selling = worker.phase === 'give' && (bear || front)
    const p = worker.progress
    // Keep both pairs of paws at the same point for a few frames around contact.
    const release = balance.contact + 0.032
    const stretch =
      reaching || selling ? smooth(p, 0.046, balance.contact - 0.032) - smooth(p, release, 1) : 0
    const holding = a.flower !== null
    const carry = holding ? 1 : stretch
    const free = 1 - stretch
    // At the top planter, step back with the cut stem to keep the ears in
    // frame and the till visible. Rejoin the original path before handoff.
    const step = portrait ? stepNarrow : stepWide
    const retreat = bear && worker.target === 2 && holding
    const recover = retreat && reaching ? Math.max(0, (p - release) / (1 - release)) : 0
    const lead = smooth(recover, 0, 0.8),
      follow = smooth(recover, 0.2, 1)
    const rejoin = Math.min(1, Math.abs(a.z - step.from) / 1.58)
    const offset = !retreat ? 0 : reaching ? (lead + follow) * 0.5 : 1 - smooth(rejoin, 0, 1)
    root.position.x += step.x * offset
    root.position.z += step.z * offset
    let distance = a.distance
    if (offset && a.walking) {
      // Follow the tangent of the adjusted path as the two routes merge.
      const dz = Math.cos(a.yaw)
      const slope = (-6 * rejoin * (1 - rejoin) * Math.abs(dz)) / 1.58
      root.rotation.y = Math.atan2(Math.sin(a.yaw) + step.x * slope, dz + step.z * slope)
      distance += offset * (portrait ? -1.35 : 0.77)
    }
    const heading = root.rotation.y
    const beat = distance / (strideLength * scale)
    const walk = a.stride
    const wave = Math.sin(beat * tau) * walk
    const sway = Math.cos(beat * tau) * walk
    const breathing = Math.sin(time * 2.54 + seed)
    const bob = (1 - Math.cos(beat * 2 * tau)) * 0.033 * walk
    // paidAt follows the individual buyer through the turn and walk out of the shop.
    const paid = 'paidAt' in a && a.paidAt !== null ? time - a.paidAt : -1
    const react = smooth(paid, 0.08, 0.38) - smooth(paid, 0.69, 1.16)
    const sniff = rabbit ? react : 0
    const twitch = sniff * Math.sin(28 * paid)
    const inspect = kind === 'raccoon' ? react : 0
    const joy = bear ? delight * free : 0
    const hop = joy * (1 - carry) * (1 - walk) * 0.157
    // Keep the stem clear of the muzzle even when the path points directly at the camera.
    const facing = Math.cos(heading)
    const uphill = bear && holding ? smooth(-facing, 0.2, 0.87) * free : 0
    const aside = holding ? smooth(facing, 0.1, 0.92) * free * (kind === 'raccoon' ? -1 : 1) : 0
    shoulders.rotation.y = -1.06 * uphill + (portrait ? 0 : 0.94 * offset * smooth(-Math.sin(a.yaw), 0, 0.84))
    const bow = stretch * (reaching ? 0.247 : bear ? 0.065 : -0.084)
    const lift =
      bob + 0.018 * breathing + hop + joy * 0.068 + inspect * 0.058 - (reaching ? 0.128 * stretch : 0)
    torso.position.set(-0.056 * wave, lift, 0)
    body.rotation.set(bow + 0.052 * walk - 0.045 * joy, -0.105 * sway, 0.047 * wave)
    body.position.z = -0.62 * body.rotation.x - (reaching ? 0.142 * stretch : 0)
    head.rotation.x =
      -0.249 +
      0.027 * breathing +
      0.046 * sway +
      bow * 0.27 +
      0.211 * sniff +
      0.033 * twitch +
      0.12 * inspect -
      0.127 * joy
    const look = bear ? 0.704 - (reaching ? 0.27 : 0.14) * stretch : 0.328 + 0.235 * stretch
    head.rotation.y =
      -Math.sin(heading) * look +
      0.055 * Math.sin(time * 1.63 + seed) +
      0.26 * uphill +
      0.068 * sway -
      0.34 * inspect
    head.rotation.z = -0.03 + 0.032 * breathing - 0.066 * wave + 0.23 * inspect + 0.084 * joy
    muzzle.position.y = -0.117 + 0.023 * twitch
    plume.rotation.x = -1.05 + 0.123 * Math.sin(time * 3 + seed) + 0.154 * sway + 0.265 * inspect
    plume.rotation.z = 0.21 * wave + 0.42 * inspect * Math.sin(paid * 9)
    if (bear) accessory.rotation.set(0.33 * walk + 0.19 * sway + 0.47 * joy, 0, -0.34 * wave)
    else {
      accessory.position.y = 0.78 - 0.52 * bob
      accessory.rotation.set(0.068 * sway, restYaw + 0.183 * wave, 0.095 * sway)
    }
    const blink = Math.max(0, 1 - Math.abs(((time + seed) % 4.21) - 2.6) / 0.099)
    const smile = smooth(Math.max(joy, sniff), 0.52, 0.9)
    for (let j = 0; j < 2; j++) {
      const side = sides[j]
      const ear = ears[j]
      ear.rotation.z =
        -side * ((rabbit ? 0.278 : 0.421) + 0.036 * breathing + 0.085 * wave - 0.19 * sniff + 0.22 * joy) +
        0.182 * inspect
      ear.rotation.x = -0.11 + 0.124 * wave - 0.096 * sway + (j ? 0.24 : 0.09) * sniff + 0.055 * twitch
      const { eye, smile: arc } = eyes[j]
      eye.visible = smile < 0.88
      eye.scale.y = (1 + 0.21 * inspect) * (1 - 0.96 * Math.max(blink, smile))
      arc.visible = smile > 0.12
      arc.scale.y = 0.85 * smile
      // The supporting paw counters the forward motion exactly during stance.
      // During swing the toes push off, pass the body and lift before landing.
      const { foot, contact } = feet[j]
      const phase = (beat + j / 2) % 1
      const swing = Math.max(0, 2 * phase - 1)
      const clearance = Math.sin(swing * Math.PI) ** 2 * walk
      const roll = 0.32 * Math.sin(tau * swing) * walk
      foot.position.x = side * 0.292
      foot.position.z = (0.25 - phase + smooth(swing, 0, 1)) * strideLength * walk
      foot.position.y = 0.224 * clearance + 0.125 * Math.max(0, roll) + hop
      if (recover) {
        const stagger = (side * (lead - follow) * 0.5) / scale
        foot.position.x += stagger * (step.x * facing - step.z * Math.sin(a.yaw))
        foot.position.z += stagger * (step.z * facing + step.x * Math.sin(a.yaw))
        foot.position.y += 0.16 * Math.sin(Math.PI * (j ? lead : follow))
      }
      foot.rotation.set(roll, side * (0.102 + 0.095 * clearance), 0)
      contact.position.x = foot.position.x
      contact.position.z = foot.position.z + 0.055
      const shadow = 0.441 - 0.178 * clearance - hop * 0.81
      contact.scale.set(shadow, shadow, 1)
    }
    if (reaching) contactPoint.set(0, 0.715, approach - 0.85)
    if (selling) {
      // The bee flies by its grip. The bear approaches with a fixed arm extension.
      // Convert the seller's grip to the customer's frame before blending.
      contactPoint.set(-0.178, 0.91, 1.053)
      if (!bear) {
        if ('y' in worker) contactPoint.set(0, worker.y, 0)
        else contactPoint.applyAxisAngle(up, worker.yaw)
        contactPoint.x += worker.x - a.x
        contactPoint.z += worker.z - a.z
        contactPoint.applyAxisAngle(up, -a.yaw)
      }
    }
    grip.position.set(
      0.303 * aside - 0.266 * inspect - 0.038 * wave,
      (bear ? 1.054 : 1.1) + lift * 0.42 + 0.16 * react + 0.027 * twitch,
      0.883 + 0.071 * sniff + 0.119 * inspect,
    )
    if (stretch) grip.position.lerp(contactPoint.multiplyScalar(1 / scale), stretch)
    const tilt = (0.33 + 0.046 * wave + 0.26 * uphill - 0.079 * sniff) * free
    const yaw = heading + shoulders.rotation.y
    grip.rotation.set(tilt, -yaw, 0.045 * sway - 0.235 * aside + 0.183 * inspect * Math.sin(8 * paid))
    if (selling) grip.rotateX(0.42 * stretch)
    for (let j = 0; j < 2; j++) {
      const s = sides[j]
      const swing = (0.346 * sway + 0.087) * s
      const greet = front && j ? (1 - walk) * smooth(-Math.sin(a.yaw), 0.88, 0.98) : 0
      wrist.set(
        s * (0.574 - 0.22 * greet + 0.237 * joy),
        0.813 + lift * 0.61 + 0.37 * greet + 0.73 * joy,
        0.229 + swing + 0.389 * greet,
      )
      shoulder.copy(grip.position)
      shoulder.x += s * 0.155
      wrist.lerp(shoulder, carry)
      shoulder
        .set(s * 0.444, 1.217, 0.11)
        .applyQuaternion(body.quaternion)
        .add(body.position)
        .add(torso.position)
      hands[j].position.copy(wrist)
      reach(arms[j], shoulder, wrist)
    }
    flowers.forEach((f, i) => {
      f.visible = a.flower === i
      if (!f.visible) return
      const size = 1 + (1 / scale - 1) * stretch
      f.scale.setScalar(size)
      f.position.y = -0.265 * size
    })
  }
  return { root, pose }
}
