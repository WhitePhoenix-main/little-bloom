import { Group, Vector3 } from 'three'
import { group, rod, shade } from './primitives'
import { smooth } from './flowers'
import {
  block,
  blossom,
  bow,
  coral,
  cream,
  dot,
  ink,
  mint,
  plum,
  ring,
  sea,
  sides,
  sun,
} from './craft-cast-props'

const up = new Vector3(0, 1, 0)
const fur = [0xffe6c6, 0x948078, 0xffd5a5, 0xba652d, 0x7d777a, 0xe3934e, 0xe79239]
const coat = [0x81bf50, 0x297ccc, 0xdf6bab, 0x2aaeac, 0x237aa1, 0x276e84, mint]
const biscuits = 0xffdaa4

function costume(head: Group, hero: number) {
  switch (hero) {
    case 0:
      blossom(head, coral, 0.459, 0.492, 0.328, 0.278).rotation.y = 0.512
      break
    case 1: {
      const hat = group(head, 0.065, 0.593, 0.073)
      hat.rotation.z = 0.174
      dot(hat, 0x82255d, 0, 0, 0, 0.445, 0.13, 0.396)
      dot(hat, 0xdb2b53, 0, 0.073, 0.047, 0.55, 0.164, 0.436)
      dot(hat, 0x982455, 0, 0.216, 0.043, 0.082, 0.062, 0.07)
      break
    }
    case 2:
      bow(head, plum, 0.451, 0.535, 0.331, 0.337).rotation.set(0, 0.37, -0.31)
      break
    case 3: {
      const scarf = group(head, 0, 0.539, 0.012)
      scarf.rotation.set(-0.146, 0, 0.046)
      dot(scarf, sea, 0, 0, 0, 0.672, 0.145, 0.506)
      dot(scarf, 0x51d5be, 0, 0.096, -0.058, 0.602, 0.164, 0.509)
      bow(scarf, sea, 0.541, 0.026, 0.29, 0.196)
      for (const x of [-0.24, 0, 0.24]) dot(scarf, cream, x, 0.04, 0.48 - 0.279 * Math.abs(x), 0.041)
      break
    }
    case 4: {
      const cap = group(head, 0, 0.567, 0.125)
      dot(cap, 0x143065, 0, -0.041, 0.22, 0.511, 0.073, 0.469)
      dot(cap, sea, 0, 0.062, 0.019, 0.466, 0.153, 0.391)
      dot(cap, cream, 0, 0.175, 0, 0.565, 0.189, 0.457)
      dot(cap, sun, 0, 0.128, 0.433, 0.099, 0.098, 0.047)
      break
    }
    case 5:
      for (const s of sides) {
        const glass = group(head, s * 0.307, 0.028, 0.645)
        glass.rotation.y = s * 0.352
        ring(glass, 0x3c2731, 0, 0, 0.018, 0.197)
        rod(glass, ink, [s * 0.18, 0.018, 0.022], [s * 0.413, 0.044, -0.189], 0.032)
      }
      rod(head, ink, [-0.115, 0.026, 0.733], [0.115, 0.026, 0.733], 0.027)
      break
  }
}

function face(p: Group, id: number, f: number) {
  const bunny = id === 0 || id === 2,
    raccoon = id === 1 || id === 4
  const head = group(p, 0, 1.687, 0.019)
  dot(head, f, 0, 0, 0, 0.794, 0.669, 0.645)
  dot(head, f, 0, -0.094, 0.019, 0.789, 0.564, 0.639)
  if (raccoon) dot(head, biscuits, 0, -0.088, 0.375, 0.667, 0.478, 0.356)
  const details = sides.map((s) => {
    const ear = group(head, s * (bunny ? 0.305 : 0.514), bunny ? 0.487 : 0.465, -0.054)
    if (bunny) {
      dot(ear, f, 0, 0.298, 0, 0.219, 0.546, 0.166)
      dot(ear, 0xff9a8d, 0, 0.335, 0.12, 0.129, 0.406, 0.08)
    } else {
      dot(ear, f, 0, 0.055, -0.02, 0.246, 0.235, 0.156)
      dot(ear, raccoon ? 0x594446 : 0xac5627, 0, 0.057, 0.091, 0.157, 0.157, 0.071)
      ring(ear, f, 0, 0.054, 0.107, 0.173)
    }
    const patch = group(head, s * 0.306, 0.012, raccoon ? 0.676 : 0.601)
    patch.rotation.y = s * 0.357
    if (raccoon) dot(patch, 0x4e3a34, 0.038 * s, -0.032, -0.004, 0.279, 0.232, 0.072).rotation.z = -s * 0.32
    const eye = group(patch, 0, 0.026, raccoon ? 0.064 : 0.005)
    dot(eye, 0x27171a, 0, 0, 0, 0.078, 0.099, 0.057)
    dot(eye, 0xffffff, -0.017, 0.03, 0.046, 0.026, 0.023, 0.013)
    const smile = ring(patch, ink, 0, -0.019, raccoon ? 0.086 : 0.034, 0.074, true)
    dot(
      patch,
      bunny ? 0xff927c : 0xff935e,
      0.176 * s,
      -0.168,
      raccoon ? 0.022 : -0.045,
      0.136,
      0.111,
      0.048,
    ).rotation.set(0.23, 0.18 * s, 0)
    return { s, ear, eye, smile }
  })
  const nose = group(head, 0, -0.095, raccoon ? 0.711 : 0.636)
  dot(nose, bunny ? 0xffefdb : biscuits, 0, 0, 0, 0.236, 0.195, 0.126)
  dot(nose, ink, 0, 0.07, 0.124, 0.081, 0.064, 0.053)
  rod(nose, ink, [0, 0.044, 0.123], [0, -0.016, 0.134], 0.015)
  for (const s of sides)
    ring(nose, ink, s * 0.055, -0.014, 0.125, 0.055, true).rotation.set(0, 0.2 * s, Math.PI)
  costume(head, id)
  const a = blossom(head, 0xffde37, -0.511, 0.407, 0.338, 0.181)
  const b = group(head, -0.514, 0.398, 0.341)
  b.rotation.y = a.rotation.y = -0.481
  dot(b, sea, 0, 0, 0, 0.166, 0.167, 0.074)
  for (let i = 0; i < 5; i++) {
    const a = (2 * Math.PI * i) / 5
    dot(b, cream, 0.062 * Math.sin(a), 0.062 * Math.cos(a), 0.064, 0.043, 0.094, 0.035).rotation.z = -a
  }
  function pose(clock: number, activity: number, happy: number, look: number, wave: number, choice: number) {
    const breath = Math.sin(clock * 2.7)
    a.visible = choice === 0
    b.visible = choice === 1
    head.rotation.set(
      -0.583 + 0.038 * breath + 0.26 * activity - 0.145 * happy,
      look + 0.053 * Math.sin(1.62 * clock),
      -0.021 + 0.025 * breath + 0.111 * happy - 0.08 * wave,
      'YXZ',
    )
    const blink = Math.max(0.069, 1 - (0.5 + 0.5 * Math.cos(clock * 1.94)) ** 85)
    for (const { s, ear, eye, smile } of details) {
      eye.visible = happy < 0.56
      smile.visible = !eye.visible
      eye.scale.y = blink
      ear.rotation.z = -s * ((bunny ? 0.32 : 0.284) + 0.084 * breath + 0.135 * happy) + 0.11 * wave
      ear.rotation.x = -0.14 + 0.093 * Math.sin(4 * clock + s) + 0.128 * activity
    }
  }
  return pose
}

export function actor(parent: Group, hero: number) {
  const master = hero < 0
  const id = master ? 6 : hero
  const f = fur[id],
    jacket = coat[id]
  const x = master ? -0.891 : 0.893
  const root = group(parent)
  const body = group(root, x, 0.07, 0)
  const torso = group(body)
  torso.rotation.y = master ? 0.346 : -0.346
  const tail = group(torso, 0, 0.51, -0.457)
  if (id === 1 || id === 4) {
    tail.rotation.z = -0.904
    for (let i = 0; i < 5; i++) {
      const radius = 0.213 + 0.088 * Math.sin(i * 0.801)
      dot(tail, i % 2 ? 0xbfb5ac : 0x544341, 0, i * 0.188, 0, radius, 0.179, radius)
    }
  } else dot(tail, f, 0, 0, -0.051, 0.193)
  for (const s of sides) {
    dot(torso, f, s * 0.264, 0.178, 0.048, 0.213, 0.206, 0.263)
    shade(root, x + s * 0.255, 0.084, 0.013, 0.377, 0.397, 0.44)
  }
  shade(root, x, 0.081, 0, 0.716, 0.53, 0.44)
  dot(torso, f, 0, 0.832, 0, 0.516, 0.633, 0.484)
  dot(torso, jacket, 0, 0.624, 0, 0.551, 0.447, 0.487)
  if (master) {
    block(torso, mint, 0, 0.827, 0.432, 0.606, 0.548, 0.112)
    for (const s of sides) {
      rod(torso, mint, [0.198 * s, 1.009, 0.466], [0.321 * s, 1.307, 0.104], 0.059)
      dot(torso, sun, 0.212 * s, 1.035, 0.492, 0.048)
    }
    blossom(torso, cream, 0, 0.759, 0.5, 0.133)
    bow(torso, mint, -0.352, 0.727, -0.427, 0.228)
  } else {
    dot(torso, jacket, 0, 0.854, 0, 0.56, 0.399, 0.497)
    dot(torso, id === 2 || id === 5 ? plum : id === 4 ? sun : coral, 0, 1.057, 0.011, 0.504, 0.13, 0.499)
    dot(torso, sun, 0, 0.82, 0.487, 0.061)
  }
  const pose = face(body, id, f)
  const origin = new Vector3(),
    shaft = new Vector3()
  const joints = sides.map((s) => {
    const arm = dot(root, f, 0, 0, 0, 0.173, 0.314, 0.173)
    const paw = dot(root, f, 0, 0, 0, 0.154, 0.155, 0.156)
    return (tip: Vector3) => {
      origin
        .set(0.409 * s, 0.992, 0.073)
        .applyQuaternion(torso.quaternion)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      shaft.subVectors(tip, origin)
      arm.scale.y = shaft.length() * 0.5 + 0.116
      arm.position.lerpVectors(origin, tip, 0.5)
      arm.quaternion.setFromUnitVectors(up, shaft.normalize())
      paw.position.copy(tip)
    }
  })
  function animate(time: number, activity: number, joy: number, wave: number, choice: number, enter: number) {
    const clock = time + id * 1.92 + 0.725
    const breathe = Math.sin(clock * 2.7)
    const greet = 1 - smooth(enter, 0, 0.464)
    const hop = joy * 0.173 + greet * 0.518 * (1 - greet)
    body.position.set(
      x + 0.021 * breathe,
      0.079 + 0.021 * breathe + hop - 0.047 * activity,
      0.104 * activity - 0.36 * greet,
    )
    body.rotation.z = (master ? -1 : 1) * (0.034 * activity + 0.047 * joy + 0.023 * wave)
    tail.rotation.x = -0.908 + 0.184 * Math.sin(3.21 * clock) + 0.25 * joy
    const look = (master ? 1 : -1) * (0.33 + 0.17 * activity - 0.176 * wave)
    pose(clock, activity, joy, look, wave, choice)
  }
  return { root, animate, left: joints[0], right: joints[1] }
}
