import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Shape,
  TorusGeometry,
} from 'three'
import { rosette } from './decor'
import { ball, box, group, part, rod, shade, wood } from './primitives'

const cream = 0xfff1cf
const coral = 0xff6e58
const gold = 0xffbe38
const mint = 0x53c99d

function post(root: Group, height: number, radius: number) {
  const pole = group(root)
  shade(pole, 0, 0.06, 0, 0.41, 0.34, 0.4)
  rod(pole, wood(0xd29151, true), [0, 0, 0], [0, height, 0], radius)
  for (const i of [-1, 0, 1]) {
    ball(pole, i ? 0x91bc3b : 0xb5d646, i * 0.12, 0.13, 0.08, 0.082, 0.162, 0.072).rotation.z = -i * 0.93
  }
  return pole
}

function pinwheel(root: Group) {
  const pole = post(root, 1.03, 0.045)
  const wheel = group(pole, 0, 1.03, 0.07)
  wheel.rotation.x = -0.41
  const sail = new Shape()
  sail.moveTo(0, 0)
  sail.lineTo(-0.174, 0.289)
  sail.quadraticCurveTo(-0.198, 0.336, -0.144, 0.348)
  sail.lineTo(0.097, 0.41)
  sail.quadraticCurveTo(0.141, 0.422, 0.134, 0.375)
  sail.quadraticCurveTo(0.119, 0.13, 0, 0)
  const blade = new ExtrudeGeometry(sail, {
    depth: 0.023,
    bevelSize: 0.011,
    bevelThickness: 0.011,
    bevelSegments: 2,
  })
  for (const [i, colour] of [coral, mint, gold, 0xb48de9].entries()) {
    const vane = group(wheel)
    vane.rotation.z = (i * Math.PI) / 2
    part(vane, blade, colour).rotation.y = -0.47
    ball(vane, cream, -0.042, 0.154, 0.027, 0.047, 0.146, 0.036).rotation.z = 0.355
  }
  ball(wheel, cream, 0, 0, 0.06, 0.104, 0.104, 0.06)
  ball(wheel, gold, 0, 0, 0.114, 0.07, 0.07, 0.041)
  return { pole, wheel }
}

function birdhouse(root: Group) {
  const mount = group(root)
  const pole = post(mount, 0.85, 0.073)
  const house = group(mount)
  box(house, wood(0xffcb78, true), 0, 0.243, 0, 0.599, 0.544, 0.5, 0.068)
  box(house, wood(0xde8f46), 0, -0.012, 0, 0.71, 0.099, 0.631, 0.043)
  for (const s of [-1, 1]) {
    box(house, coral, s * 0.174, 0.54, 0, 0.476, 0.121, 0.681, 0.053).rotation.z = -s * 0.55
  }
  ball(house, cream, 0, 0.331, 0.239, 0.151, 0.151, 0.032)
  ball(house, 0x663724, 0, 0.331, 0.252, 0.115, 0.115, 0.03)
  rod(house, 0xb86c38, [0, 0.087, 0.227], [0, 0.087, 0.542], 0.038)
  const bird = group(house, 0, 0.11, 0.465)
  ball(bird, 0x55b8d7, 0, 0.12, 0, 0.128, 0.133, 0.132)
  ball(bird, cream, 0, 0.083, 0.065, 0.084, 0.08, 0.08)
  for (const s of [-1, 1]) {
    ball(bird, 0x4398cc, s * 0.111, 0.09, -0.032, 0.048, 0.064, 0.095)
    ball(bird, 0x472d28, s * 0.058, 0.169, 0.101, 0.019, 0.021, 0.017)
  }
  ball(bird, gold, 0, 0.132, 0.142, 0.038, 0.027, 0.047)
  return { mount, pole, house, bird }
}

// One fabric panel, slightly inflated between its seams. Reuse it around the envelope.
function gore() {
  const points: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= 16; i++) {
    const angle = 2.85 * (1 - i / 16)
    const height = 0.566 * Math.cos(angle)
    for (let k = 0; k <= 6; k++) {
      const a = ((k / 6 - 0.5) * Math.PI) / 4
      const r = (0.482 + 0.13 * height + 0.027 * Math.cos(4 * a)) * Math.sin(angle)
      points.push(r * Math.sin(a), height, r * Math.cos(a))
      if (i && k) {
        const n = i * 7 + k
        indices.push(n - 8, n - 7, n, n - 8, n, n - 1)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function balloon(root: Group) {
  const craft = group(root)
  const panel = gore()
  for (let i = 0; i < 8; i++) {
    part(craft, panel, i % 2 ? cream : coral).rotation.y = (i * Math.PI) / 4
  }
  ball(craft, gold, 0, 0.55, 0, 0.099, 0.044, 0.099)
  ball(craft, mint, 0, -0.53, 0, 0.168, 0.067, 0.168)
  const flower = group(craft, 0, 0.168, 0.485)
  flower.rotation.x = -0.29
  rosette(flower, 0.183, cream)
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      rod(craft, 0x905837, [x * 0.106, -0.47, z * 0.106], [x * 0.116, -0.82, z * 0.116], 0.013)
    }
  }
  part(craft, new CylinderGeometry(0.179, 0.133, 0.201, 16), 0xcf7943, 0, -0.897, 0)
  const weave = new TorusGeometry(0.173, 0.031, 7, 20)
  for (let i = 0; i < 3; i++) {
    const ring = part(craft, weave, i ? 0xe7a652 : gold, 0, -0.798 - i * 0.076, 0)
    ring.rotation.x = -Math.PI / 2
    ring.scale.setScalar(1 - i * 0.092)
  }
  return craft
}

export function gifts() {
  const root = new Group()
  const spinner = pinwheel(root)
  const nest = birdhouse(root)
  const craft = balloon(root)
  function pose(count: number, portrait: boolean, time: number) {
    spinner.pole.visible = count >= 1
    nest.mount.visible = count >= 2
    craft.visible = count >= 3
    if (spinner.pole.visible) {
      spinner.pole.position.set(portrait ? -2.46 : -1.98, 0, portrait ? 0.54 : 6.57)
      spinner.wheel.rotation.z = -time * 1.81 - 0.62 * Math.sin(1.7 * time)
    }
    if (nest.mount.visible) {
      // The middle fence post supports the house in the wide garden.
      nest.mount.position.set(portrait ? 2.3 : 0.79, 0, portrait ? 9.73 : 7.62)
      nest.mount.rotation.y = -0.34
      nest.pole.visible = portrait
      nest.house.position.y = portrait ? 0.83 : 1.032
      nest.bird.rotation.y = 0.48 * Math.sin(time * 2.03)
      nest.bird.position.y = 0.114 + 0.079 * Math.max(0, Math.sin(time * 1.81)) ** 15
    }
    if (craft.visible) {
      const drift = Math.sin(time * 1.24)
      craft.scale.setScalar(portrait ? 1 : 0.92)
      craft.position.set(
        (portrait ? -2.48 : -5.39) + 0.096 * drift,
        (portrait ? 1.62 : 1.27) + 0.104 * Math.sin(time * 1.99),
        portrait ? -3.49 : -1.32,
      )
      craft.rotation.set(-0.087, 0.126 * Math.cos(time), -0.092 * drift)
    }
  }
  return { root, pose }
}
