import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  TorusGeometry,
} from 'three'
import { ball, box, group, part, rod, shade, wood } from './primitives'
import { rosette } from './decor'

const tau = Math.PI * 2
const waterY = -0.342
const cream = 0xfff0cc

// Keep the ripples in world space so the lighting, shadows and moving boat share one waterline.
function water(backdrop: Group) {
  const clock = { value: 0 }
  const surface = new MeshStandardMaterial({ color: 0x43bed0, roughness: 0.87 })
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.lakeTime = clock
    const header = 'uniform float lakeTime; varying vec2 lakeXZ;\n'
    shader.vertexShader =
      header +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      lakeXZ = position.xz;
      transformed.y += .017 * sin(2.4 * position.x + position.z + 1.77 * lakeTime)
                    + .012 * cos(3.2 * position.z - 1.43 * lakeTime);`,
      )
    shader.fragmentShader =
      header +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p = lakeXZ;
      float t = lakeTime;
      float ripple = sin(1.7 * p.x + 2.8 * p.y + .94 * t) + cos(2.1 * p.x - p.y - .77 * t);
      float wave = sin(8.5 * p.y + 1.3 * ripple + 1.4 * t) + cos(3.1 * p.x + p.y - t);
      float sun = cos(17.6 * p.y + 1.2 * ripple + 1.15 * t) + .47 * cos(6.7 * p.x + ripple);
      float shallows = .49 + .19 * sin(p.x + .46 * p.y) + .17 * ripple + .067 * wave;
      diffuseColor.rgb *= mix(vec3(.44,.67,.91), vec3(1.23,1.22,1.1), shallows);
      diffuseColor.rgb += vec3(.027,.047,.034) * smoothstep(.71,1.29,wave);
      diffuseColor.rgb += vec3(.34,.32,.28) * smoothstep(1.26,1.48,sun) * smoothstep(.05,1.72,wave);
      `,
      )
  }
  const plane = new PlaneGeometry(64, 64, 128, 128).rotateX(-Math.PI / 2)
  part(backdrop, plane, surface, 0, waterY).castShadow = false
  return clock
}

function reeds(parent: Group, x: number, z: number, size: number) {
  const clump = group(parent, x, waterY, z)
  clump.scale.setScalar(size)
  shade(clump, 0, 0.034, 0, 0.67, 0.5, 0.31)
  for (const i of [-1, 0, 1]) {
    const stalk = group(clump, i * 0.21, -0.09, Math.abs(i) * 0.14)
    stalk.rotation.z = -i * 0.094
    const tip = i === 0 ? 1.14 : 0.85 + i * 0.087
    rod(stalk, 0x709a3a, [0, 0, 0], [0, tip + 0.31, 0], 0.022)
    ball(stalk, 0xab6737, 0, tip, 0, 0.078, 0.231, 0.078)
    for (const s of [-1, 1]) {
      const leaf = ball(stalk, s > 0 ? 0x96c738 : 0xb5d950, s * 0.105, 0.33, 0.09, 0.083, 0.41, 0.057)
      leaf.rotation.set(0.14 + s * 0.13, i * 0.55, -0.34 * s)
    }
  }
}

function pads(parent: Group, portrait: boolean) {
  const notch = new Shape()
  notch.moveTo(0.04, 0)
  notch.absarc(0, 0, 0.464, 0.193, tau - 0.193)
  notch.closePath()
  const pad = new ExtrudeGeometry(notch, {
    depth: 0.038,
    bevelThickness: 0.017,
    bevelSize: 0.017,
    bevelSegments: 2,
    curveSegments: 18,
  })
  const spots = portrait
    ? [
        [-2.57, -1.72, 0.89],
        [-2.92, -2.61, 0.59],
        [-2.15, -1.05, 0.51],
        [2.26, -8.67, 0.88],
        [1.73, -8.13, 0.53],
        [-2.29, 10.36, 0.83],
        [-1.5, 10.78, 0.57],
        [2.88, 6.52, 0.64],
        [-4.27, 5.25, 1.03],
        [4.23, 9.33, 1.15],
        [3.78, 10.3, 0.73],
      ]
    : [
        [-5.62, -0.32, 0.94],
        [-5.13, -1.23, 0.64],
        [-5.6, 0.89, 0.55],
        [0.46, -3.84, 0.91],
        [1.22, -3.56, 0.62],
        [-2.23, 5.38, 0.89],
        [-1.56, 5.69, 0.57],
        [1.01, 7.21, 0.81],
        [-7.52, 1.56, 0.92],
        [1.89, -8.67, 0.91],
        [2.69, -8.28, 0.59],
        [-3.34, -8.92, 1.19],
        [-2.64, -9.41, 0.61],
        [-5.53, 7.88, 0.89],
        [-4.7, 7.51, 0.62],
      ]
  return spots.map(([x, z, size], i) => {
    const lily = group(parent, x, waterY, z)
    lily.scale.setScalar(size)
    const face = part(lily, pad, i % 2 ? 0x8ac84d : 0x74bb54)
    face.rotation.set(-Math.PI / 2, 0, 4.3 * i - 0.29)
    if (size >= 0.81) {
      for (let k = 0; k < 7; k++) {
        const crown = group(lily, 0, 0.099, 0)
        crown.rotation.y = (k * tau) / 7
        ball(crown, 0xff9aad, 0, 0.077, 0.131, 0.069, 0.149, 0.065).rotation.x = 0.94
        ball(crown, 0xffdae2, 0, 0.117, 0.086, 0.063, 0.126, 0.063).rotation.x = 0.47
      }
      ball(lily, 0xffbd30, 0, 0.246, 0, 0.073, 0.072, 0.073)
    }
    return lily
  })
}

// Sweep a curved cross-section from keel to gunwale. Both ends rise clear of the water.
function hull(profile: number[][]) {
  const points: number[] = [],
    indices: number[] = []
  for (const [radius, height] of profile) {
    for (let k = 0; k <= 48; k++) {
      const a = (k * tau) / 48,
        c = Math.cos(a)
      points.push(
        1.38 * c * radius,
        height + 0.171 * c ** 4 * radius,
        0.52 * Math.sin(a) * radius * (1 - 0.213 * c * c),
      )
      const n = points.length / 3 - 1
      if (n > 48 && k > 0) indices.push(n - 50, n - 1, n, n - 50, n, n - 49)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(points, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function rowboat(actors: Group, portrait: boolean) {
  const location = group(actors, portrait ? 2.21 : -4.54, waterY, portrait ? 8.33 : -4.38)
  const boat = group(location)
  const trim = 0xe4954a
  part(
    boat,
    hull([
      [0.5, -0.16],
      [0.84, -0.042],
      [0.94, 0.087],
      [0.992, 0.25],
    ]),
    0xf06048,
  )
  part(
    boat,
    hull([
      [0.965, 0.155],
      [0.997, 0.223],
      [1, 0.283],
    ]),
    cream,
  )
  part(
    boat,
    hull([
      [0.96, 0.25],
      [0.875, 0.25],
      [0.803, 0.127],
      [0.746, 0.095],
      [0, 0.096],
    ]),
    0xb06a36,
  )
  part(
    boat,
    hull([
      [1, 0.245],
      [1.023, 0.275],
      [1.02, 0.33],
      [0.982, 0.352],
      [0.916, 0.352],
      [0.871, 0.32],
      [0.871, 0.244],
    ]),
    trim,
  )
  for (const x of [-0.46, 0.46]) box(boat, wood(0xf9bd72), x, 0.22, 0, 0.21, 0.094, 0.864, 0.033)
  const flowers = group(boat, -0.48, 0.266, -0.037)
  part(flowers, new CylinderGeometry(0.195, 0.151, 0.222, 16), 0xe08c42, 0, 0.111, 0)
  part(flowers, new TorusGeometry(0.189, 0.029, 8, 18), 0xffbd66, 0, 0.213, 0).rotation.x = -Math.PI / 2
  for (const i of [-1, 0, 1]) {
    const head = group(flowers, i * 0.142, i ? 0.34 : 0.435, i ? 0.058 : -0.021)
    head.rotation.set(-0.74, 0.26 * i, -i * 0.52)
    ball(head, 0x90ba43, 0, -0.109, -0.094, 0.136, 0.143, 0.109)
    rosette(head, 0.137, i ? cream : 0xff856f)
  }
  for (const side of [-1, 1]) {
    const oar = group(boat, 0.53, 0.394 + side * 0.039, side * 0.053)
    oar.rotation.set(0.09, -0.49 * side, -0.04)
    rod(oar, trim, [-0.78, 0, 0], [0.305, 0, 0], 0.035)
    ball(oar, 0xf5b462, 0.492, 0, 0, 0.334, 0.05, 0.108)
    ball(oar, cream, -0.745, 0, 0, 0.081, 0.052, 0.052)
  }
  const wake = part(location, new TorusGeometry(1, 0.019, 5, 52), 0x92e4df)
  wake.rotation.x = -Math.PI / 2
  wake.position.y = 0.016
  return { location, boat, wake }
}

function duckling(parent: Group, portrait: boolean) {
  const duck = group(parent)
  duck.scale.setScalar(portrait ? 0.87 : 0.93)
  const plumage = 0xffc539
  const ripple = part(duck, new TorusGeometry(0.331, 0.013, 5, 32), 0xa2e8e4)
  ripple.rotation.x = -Math.PI / 2
  ripple.position.y = 0.017
  ripple.scale.y = 1.36
  const body = group(duck)
  ball(body, plumage, 0, 0.095, 0, 0.236, 0.191, 0.317)
  ball(body, plumage, 0, 0.171, -0.262, 0.137, 0.094, 0.154).rotation.x = 0.504
  for (const s of [-1, 1]) {
    ball(body, 0xffdc63, s * 0.19, 0.141, -0.062, 0.078, 0.116, 0.165).rotation.x = 0.32
  }
  const head = group(body, 0, 0.338, 0.152)
  ball(head, plumage, 0, 0, 0, 0.209, 0.211, 0.211)
  for (const s of [-1, 1]) {
    ball(head, 0x502e20, s * 0.114, 0.043, 0.168, 0.029, 0.034, 0.026)
    ball(head, cream, s * 0.114, 0.057, 0.189, 0.011, 0.012, 0.01)
    ball(head, 0xff9a62, s * 0.137, -0.008, 0.156, 0.036, 0.022, 0.02)
  }
  ball(head, 0xff862e, 0, -0.021, 0.213, 0.092, 0.042, 0.096)
  return (time: number) => {
    const a = 0.54 * time
    duck.position.set(
      (portrait ? -2.75 : -0.421) + (portrait ? 0.087 : 0.348) * Math.sin(a),
      waterY,
      (portrait ? -0.26 : 5.55) + 0.093 * Math.cos(a),
    )
    duck.rotation.y = 1.094 * Math.cos(a)
    body.position.y = 0.018 * Math.cos(time * 2.43)
    head.rotation.x = -0.093 + Math.max(0, Math.sin(time * 1.04)) ** 8 * 0.84
  }
}

export function lakeWater(backdrop: Group, actors: Group, portrait: boolean) {
  const clock = water(backdrop)
  const clusters = portrait
    ? [
        [-2.86, -3.27, 0.98],
        [2.93, -7.33, 0.82],
        [2.79, 11.38, 1.15],
        [-3.6, 8.35, 1.03],
        [-2.68, -9.41, 1.18],
      ]
    : [
        [-6.02, 1.81, 0.81],
        [1.53, -3.07, 0.72],
        [-2.67, 6.32, 0.68],
        [-6.25, -3.74, 0.88],
        [6.44, -1.35, 1.05],
        [1.59, 8.04, 0.93],
        [-4.32, -8.68, 1.35],
        [4.61, -7.76, 1.12],
        [-6.19, 7.58, 1.31],
      ]
  for (const [x, z, size] of clusters) reeds(backdrop, x, z, size)
  const lilies = pads(actors, portrait)
  const { location, boat, wake } = rowboat(actors, portrait)
  const duck = duckling(actors, portrait)
  function pose(time: number) {
    clock.value = time
    duck(time)
    for (const [i, lily] of lilies.entries()) {
      lily.position.y = waterY + 0.012 * Math.sin(2.32 * time + i * 1.29)
      lily.rotation.z = 0.052 * Math.sin(1.443 * time + i)
    }
    const drift = Math.sin(time * 0.92)
    location.rotation.y = (portrait ? 1.36 : -0.39) + 0.057 * drift
    boat.position.set(0.068 * drift, 0.031 * Math.sin(time * 1.77), 0.028 * Math.cos(time))
    boat.rotation.set(0.057 * Math.sin(1.61 * time), 0, 0.033 * Math.cos(1.9 * time))
    wake.scale.set(1.25, 0.51 + 0.033 * Math.sin(1.77 * time), 1)
  }
  return pose
}
