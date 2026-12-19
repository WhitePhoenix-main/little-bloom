import {
  CatmullRomCurve3,
  Group,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { balance, type Bee } from '../sim'
import { daisy, makeFlower, smooth } from './flowers'
import { ball, group, mat, part, shade } from './primitives'
import { pins } from '../pins'

const honey = 0xffc047,
  cocoa = 0x73432d,
  ink = 0x38221e,
  mint = 0x6ad3aa
const sides = [-1, 1]

function stroke(parent: Group, points: number[][], radius: number, colour: number) {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)))
  part(parent, new TubeGeometry(curve, 12, radius, 8), colour)
}

function face(head: Group) {
  ball(head, honey, 0, 0, 0, 0.527, 0.45, 0.434)
  const muzzle = group(head, 0, -0.085, 0.399)
  ball(muzzle, 0xffe6af, 0, 0, 0, 0.17, 0.124, 0.071)
  stroke(
    muzzle,
    [
      [-0.069, 0.004, 0.064],
      [-0.029, -0.032, 0.07],
      [0, -0.039, 0.07],
      [0.029, -0.032, 0.07],
      [0.069, 0.004, 0.064],
    ],
    0.013,
    ink,
  )
  const pin = group(head, -0.342, 0.29, 0.164)
  pin.rotation.set(-0.51, -0.51, 0.1)
  const original = daisy(pin, 0.327)
  const jewel = group(pin)
  const petals = Array.from({ length: Math.max(...pins.map((p) => p.rays)) }, () =>
    ball(jewel, 0xffffff, 0, 0, 0, 0.055, 0.085, 0.04),
  )
  const centre = ball(jewel, 0xffffff, 0, 0, 0.036, 0.072, 0.072, 0.052)
  const goldEdge = ball(jewel, 0xffbb1d, 0, 0, -0.01, 0.176, 0.176, 0.04)
  const leaves = sides.map((s) => ball(jewel, 0x68bf69, 0.14 * s, -0.09, -0.024, 0.044, 0.096, 0.03))
  function decorate(index: number, gold: boolean) {
    const seed = pins[index]
    original.visible = !seed
    jewel.visible = !!seed
    if (!seed) return
    centre.material = mat(seed.centre)
    goldEdge.visible = gold
    leaves.forEach((leaf, j) => {
      leaf.rotation.z = sides[j] * 0.85
      leaf.material = mat(gold ? 0xffd442 : 0x68bf69)
    })
    petals.forEach((petal, j) => {
      const angle = (Math.PI * 2 * j) / seed.rays
      petal.visible = j < seed.rays
      petal.material = mat(seed.petals)
      petal.scale.x = 0.36 / seed.rays
      petal.position.set(-Math.sin(angle) * 0.103, Math.cos(angle) * 0.103, 0.016)
      petal.rotation.z = angle
    })
  }
  decorate(-1, false)
  const sidesOfFace = sides.map((s) => {
    ball(muzzle, ink, s * 0.069, 0.004, 0.064, 0.013, 0.013, 0.013)
    const antenna = group(head, s * 0.151, 0.385, -0.042)
    stroke(
      antenna,
      [
        [0, 0, 0],
        [s * 0.036, 0.168, 0],
        [s * 0.133, 0.28, 0.033],
      ],
      0.024,
      cocoa,
    )
    ball(antenna, cocoa, s * 0.133, 0.28, 0.033, 0.079, 0.079, 0.079)
    const eye = group(head, s * 0.2, 0.031, 0.397)
    eye.rotation.y = s * 0.34
    ball(eye, ink, 0, 0, 0, 0.053, 0.069, 0.042)
    ball(eye, 0xfffdf5, -0.01, 0.025, 0.037, 0.016, 0.017, 0.01)
    const cheek = ball(head, 0xff8e64, s * 0.302, -0.088, 0.342, 0.087, 0.063, 0.029)
    cheek.rotation.set(0.19, s * 0.547, 0)
    return { eye, antenna }
  })
  return { sidesOfFace, decorate }
}

function coat(body: Group) {
  // The bands follow one ellipsoid so that the silhouette stays smooth in profile.
  const abdomen = group(body, 0, -0.196, -0.233)
  abdomen.rotation.x = 0.99
  const bands = [0, 0.329, 0.477, 0.591, 0.746, 1]
  for (let i = 1; i < bands.length; i++) {
    const shell = new SphereGeometry(
      1,
      32,
      8,
      0,
      Math.PI * 2,
      bands[i - 1] * Math.PI,
      (bands[i] - bands[i - 1]) * Math.PI,
    )
    part(abdomen, shell, i % 2 ? honey : cocoa).scale.set(0.432, 0.633, 0.406)
  }
  const collar = part(abdomen, new TorusGeometry(0.386, 0.073, 12, 36), mint, 0, 0.286, 0)
  collar.rotation.x = Math.PI / 2
  const knot = group(body, -0.394, -0.175, -0.06)
  ball(knot, 0x88e4b6, 0, 0, 0, 0.108, 0.103, 0.112)
  const feet = sides.map((s) => {
    ball(knot, mint, -0.047, s * 0.084, -0.156, 0.062, 0.084, 0.198).rotation.x = 0.47 * s
    return ball(body, cocoa, s * 0.258, -0.591, -0.33, 0.107, 0.12, 0.178)
  })
  return { knot, feet }
}

export function bee() {
  const root = new Group()
  const facing = group(root)
  const shadow = shade(facing, 0, 0, -0.76, 0.805, 0.613, 0.235)
  const body = group(facing)
  const { knot, feet } = coat(body)
  const head = group(body, 0, 0.187, 0.014)
  const { sidesOfFace: features, decorate } = face(head)
  const membrane = new MeshStandardMaterial({
    color: 0xd9fbff,
    roughness: 0.43,
    transparent: true,
    opacity: 0.77,
    depthWrite: false,
  })
  const limbs = sides.map((s) => {
    const wing = group(body, s * 0.203, 0.105, -0.429)
    ball(wing, membrane, s * 0.36, 0, -0.131, 0.428, 0.06, 0.205).rotation.y = s * 0.354
    ball(wing, membrane, s * 0.213, 0, -0.341, 0.123, 0.05, 0.27).rotation.y = -s * 0.48
    const paw = ball(facing, cocoa, 0, 0, 0, 0.111, 0.11, 0.11)
    const arm = ball(facing, cocoa, 0, 0, 0, 0.094, 0.224, 0.091)
    return { wing, paw, arm }
  })
  const grip = group(root)
  grip.name = 'helper-grip'
  const flowers = balance.beds.map((_, i) => {
    const flower = makeFlower(grip, i).root
    flower.position.y = -0.265
    return flower
  })
  const up = new Vector3(0, 1, 0),
    shoulder = new Vector3(),
    direction = new Vector3()

  function pose(a: Bee, time: number) {
    const action = a.phase === 'pick' || a.phase === 'give'
    const touch = action ? smooth(a.progress, 0, balance.contact) - smooth(a.progress, balance.contact, 1) : 0
    const hold = a.flower !== null ? 1 : touch
    const carry = 1 - touch
    const axis = Math.cos(a.yaw)
    facing.rotation.y = a.yaw + 0.83 * axis ** 3 * hold * carry
    const drift = Math.sin(time * 4.48),
      sway = Math.sin(time * 3.1)
    const short = a.phase === 'deliver' || a.phase === 'home'
    const flying = short || a.phase === 'toBed' || a.phase === 'return'
    const p = flying ? a.progress : 0
    const flight = Math.sin(Math.PI * smooth(p, 0, 1))
    const bank = (a.phase === 'return' || a.phase === 'deliver' ? -1 : 1) * flight
    // Ease out of the flight arc into a hover. The short hop to the counter
    // needs less height. Both corrections vanish before either transfer.
    const arc = 1.12 * Math.sin(Math.PI * p)
    const height = a.y - arc + flight * (short ? 0.62 : 1.12)
    root.position.set(a.x, height, a.z)
    shadow.position.y = 0.016 - height
    body.position.set(
      0.03 * sway + 0.098 * bank,
      0.531 + 0.057 * drift + 0.067 * touch,
      -0.575 - 0.255 * touch,
    )
    body.rotation.set(0.184 * flight + 0.037 * sway, 0, 0.062 * sway + 0.245 * bank)
    head.rotation.set(
      -0.297 + 0.216 * touch - 0.065 * flight,
      -0.419 * Math.sin(facing.rotation.y) + 0.05 * sway,
      0.05 * drift - 0.163 * bank,
    )
    knot.rotation.set(0.242 * drift + 0.31 * flight, -0.43 * bank, 0)
    const blink = Math.max(0, 1 - Math.abs(((time + 1.14) % 3.87) - 0.75) / 0.105)
    const stroke = time * 29.31 + 0.55 * flight
    const flap = 0.63 + (0.536 + 0.105 * flight) * Math.sin(stroke)
    const sweep = 0.08 + 0.173 * Math.cos(stroke)
    for (let j = 0; j < sides.length; j++) {
      const { antenna, eye } = features[j],
        { wing, arm, paw } = limbs[j],
        s = sides[j]
      eye.scale.y = 1 - 0.97 * blink
      antenna.rotation.set(-0.108 * drift - 0.26 * flight, 0, -s * 0.098 * sway - 0.13 * bank)
      wing.rotation.set(0.37, -s * sweep, s * flap - 0.116 * bank, 'YZX')
      feet[j].rotation.x = -0.53 - 0.5 * flight + 0.14 * s * drift
      feet[j].position.z = -0.33 - 0.127 * flight
      // Extend the mittens towards the stem while the body hovers independently.
      shoulder
        .set(s * 0.325, -0.217, 0.044)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      paw.position.set(s * 0.382, body.position.y - 0.422, 0.17 + body.position.z)
      paw.position.lerp(direction.set(s * 0.13, 0, 0), hold)
      arm.position.lerpVectors(shoulder, paw.position, 0.5)
      arm.scale.y = shoulder.distanceTo(paw.position) * 0.5 + 0.084
      arm.quaternion.setFromUnitVectors(up, direction.subVectors(paw.position, shoulder).normalize())
    }

    // At contact the flower shares the pose of the plant or the customer's grip.
    // During flight tip it away from the face, even when flying towards the camera.
    const lean = 0.54 + 0.034 * sway - 0.09 * flight
    grip.scale.setScalar(1 - 0.13 * carry)
    grip.rotation.set(
      (a.phase === 'give' ? 0.42 * touch : 0) + carry * lean * Math.cos(facing.rotation.y),
      0,
      -carry * lean * Math.sin(facing.rotation.y) - 0.136 * bank,
    )
    flowers.forEach((f, i) => {
      f.visible = a.flower === i
    })
  }
  return { root, pose, decorate }
}
