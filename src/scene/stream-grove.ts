import { CylinderGeometry, Group, InstancedMesh, Mesh, SphereGeometry } from 'three'
import { ball, group, mat, random, rod } from './primitives'

// Grass on the terraces, grass on the banks, leaves in shadow, sunlit
// leaves, crown, crown tip, stones and water. Keep the crops legible even
// in the dusk chapter by using a lighter turf on the playable island.
export const banks = [
  [0xbddd65, 0x9aca4b, 0x559332, 0x9ac837, 0x93bd32, 0xc3df4d, 0xd8b38a, 0x47c6d4],
  [0xabe19b, 0x81cc80, 0x418952, 0x77bd55, 0x63b449, 0xb4dc59, 0xe7b99f, 0x41c1b6],
  [0x8ddda5, 0x57b884, 0x24896b, 0x73c565, 0x54b885, 0x9ada6d, 0x9fb8a4, 0x2aafc9],
  [0x9ac579, 0x5f9a69, 0x287a61, 0x8fc84d, 0x23795c, 0x66ae5b, 0x9fa49c, 0x489fc1],
  [0xf8d270, 0xe8a548, 0x938a26, 0xe2ba32, 0xec6026, 0xff9e2b, 0xc69268, 0x37b9b8],
  [0x8bb8b4, 0x506fa0, 0x2c727c, 0x48beb3, 0x386393, 0x55c4c0, 0x9392b1, 0x3780c6],
]

const tau = Math.PI * 2
const ramp = (z: number, start: number, end: number) => {
  const u = Math.max(0, Math.min(1, (z - start) / (end - start)))
  return u * u * (3 - 2 * u)
}

// The three falls line up with the retaining walls. The two arms reunite
// below the plots and wind back towards the centre of the valley.
export function waterline(z: number) {
  return 1.2 - 0.81 * ramp(z, -4.6, -4.13) - 0.55 * ramp(z, -1.35, -0.81) - 0.55 * ramp(z, 1.22, 1.76)
}
export function shore(side: number, z: number) {
  const t = ramp(z, 5.05, 8.6) + ramp(z, -5.86, -9.1)
  const width = 5.91 + 0.31 * Math.cos(z * 1.47) + 0.16 * Math.cos(z * 2.45 + side)
  return side * (width - 4.38 * t) + (0.25 + 1.46 * t) * Math.sin(z * 0.84 + 1.6)
}

function daisy(p: Group, x: number, y: number, z: number, color: number, scale = 1) {
  const bloom = group(p, x, y, z)
  bloom.scale.setScalar(scale)
  bloom.rotation.x = 0.54
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    ball(bloom, color, Math.sin(a) * 0.117, 0, Math.cos(a) * 0.117, 0.078, 0.058, 0.102).rotation.y = a
  }
  ball(bloom, 0xffb620, 0, 0.063, 0, 0.089, 0.066, 0.089)
}

function tuft(p: Group, shade: number, green: number) {
  for (let i = -2; i <= 2; i++) {
    const leaf = ball(p, i % 2 ? shade : green, 0.124 * i, 0.13, 0.079 * (i % 2), 0.081, 0.213, 0.085)
    leaf.rotation.set(i % 2 ? 0.36 : -0.14, 0, -0.45 * i)
  }
}

function apples(p: Group) {
  ball(p, 0xc28146, 0, 0.192, 0, 0.413, 0.19, 0.383)
  rod(p, 0xe6a45e, [0, 0.233, 0], [0, 0.322, 0], 0.427)
  rod(p, 0x995834, [0, 0.103, 0], [0, 0.147, 0], 0.39)
  for (let i = 0; i < 6; i++) {
    const x = i === 5 ? 0 : Math.sin(i * 1.257) * 0.236
    const z = i === 5 ? 0 : Math.cos(i * 1.257) * 0.223
    const y = i === 5 ? 0.553 : 0.394
    ball(p, i % 3 ? 0xf7543d : 0xffac20, x, y, z, 0.146, 0.148, 0.148)
    ball(p, 0x6da432, x + 0.052, y + 0.15, z, 0.084, 0.043, 0.036).rotation.z = 0.57
  }
}

function hive(p: Group) {
  rod(p, 0xb66b2b, [0, 0.018, 0], [0, 0.14, 0], 0.45)
  for (let i = 0; i < 5; i++) {
    const r = 0.43 - i * i * 0.013
    ball(p, i % 2 ? 0xffb829 : 0xffcc48, 0, 0.198 + 0.137 * i, 0, r, 0.132, r)
  }
  ball(p, 0x8d5627, 0, 0.35, 0.407, 0.128, 0.132, 0.038)
  ball(p, 0x653627, 0, 0.338, 0.427, 0.101, 0.107, 0.033)
  ball(p, 0xe18523, 0, 0.235, 0.417, 0.188, 0.042, 0.104)
  daisy(p, 0.13, 0.79, 0.091, 0xfffae8, 0.77)
}

function accent(p: Group, region: number) {
  const [, , shade, green] = banks[region]
  if (region === 0) {
    daisy(p, -0.127, 0.305, 0.048, 0xfffbe6)
    daisy(p, 0.154, 0.244, 0.105, 0xfffbe6, 0.7)
  } else if (region === 1) {
    for (const side of [-1, 1]) {
      ball(p, side < 0 ? 0xf44e44 : 0xff9a32, side * 0.159, 0.231, 0.14, 0.172, 0.163, 0.174)
      ball(p, shade, side * 0.201, 0.406, 0.142, 0.087, 0.04, 0.039).rotation.z = side * 0.46
    }
  } else if (region === 2) {
    for (let i = -1; i <= 1; i++) {
      const tip = i === 0 ? 0.928 : 0.72
      rod(p, shade, [0.104 * i, 0, 0], [0.196 * i, tip + 0.21, 0], 0.025)
      ball(p, 0xaf5c29, 0.185 * i, tip, 0, 0.069, 0.185, 0.069).rotation.z = -i * 0.111
      ball(p, green, i * 0.147, 0.283, 0.128, 0.069, 0.301, 0.061).rotation.z = -i * 0.26
    }
  } else if (region === 3) {
    for (const side of [-1, 1]) {
      const cap = group(p, side * 0.199, 0, 0.092)
      cap.scale.setScalar(side < 0 ? 1 : 0.66)
      cap.rotation.z = -side * 0.147
      ball(cap, 0xffddb5, 0, 0.245, 0, 0.161, 0.27, 0.16)
      ball(cap, 0xffefd7, 0, 0.37, 0, 0.318, 0.095, 0.312)
      ball(cap, side < 0 ? 0xe94933 : 0xf58d20, 0, 0.46, 0, 0.331, 0.231, 0.331)
      for (let i = 0; i < 5; i++)
        ball(
          cap,
          0xffedda,
          0.208 * Math.sin(1.257 * i),
          0.635,
          0.208 * Math.cos(1.257 * i),
          0.05,
          0.031,
          0.05,
        )
      ball(cap, 0xfff3d9, 0, 0.685, 0, 0.081, 0.033, 0.081)
    }
  } else if (region === 4) {
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8
      ball(p, i % 2 ? 0xff9320 : 0xf97919, 0.19 * Math.sin(a), 0.255, 0.19 * Math.cos(a), 0.172, 0.254, 0.172)
    }
    rod(p, 0x765030, [0, 0.37, 0], [0.047, 0.604, 0], 0.052)
    ball(p, 0x80a431, -0.081, 0.51, 0.046, 0.146, 0.043, 0.094).rotation.z = -0.34
  } else {
    for (let i = -1; i <= 1; i++) {
      const crystal = group(p, i * 0.136, 0.061, 0.093)
      crystal.rotation.z = -i * 0.409
      crystal.scale.setScalar(i ? 0.7 : 1)
      const color = i ? 0xaf91ff : 0x78fbff
      rod(crystal, color, [0, 0, 0], [0, 0.601, 0], 0.127)
      ball(crystal, 0xd3ffff, 0, 0.581, 0, 0.126, 0.14, 0.126)
    }
  }
}

function tree(p: Group, region: number) {
  const [, , shade, , crown, tip] = banks[region]
  rod(p, 0xad6536, [0, -0.19, 0], [0, 1.72, 0], 0.202)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.39
    ball(p, 0xae6734, 0.16 * Math.sin(a), 0.012, 0.16 * Math.cos(a), 0.124, 0.153, 0.209).rotation.y = a
  }
  if (region === 3 || region === 5) {
    for (let i = 0; i < 3; i++) {
      const r = 0.921 - i * 0.176
      const y = 0.893 + i * 0.521
      const color = [shade, crown, tip][i]
      ball(p, color, 0, y, 0, r, 0.359, r)
      ball(p, color, 0, y + 0.185, 0, r * 0.81, 0.59, r * 0.81)
    }
    return
  }
  const willow = region === 2
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6 + 0.173
    const lobe = group(p)
    lobe.rotation.y = a
    const color = i % 3 ? crown : tip
    ball(lobe, color, 0, 1.227 + (i % 2) * 0.24, 0.586, 0.492, willow ? 0.89 : 0.546, 0.504)
    if (willow) ball(lobe, tip, 0.18, 1.04, 0.914, 0.188, 0.737, 0.189)
    if (region === 1) {
      ball(lobe, 0xf94d39, 0, 1.614, 0.974, 0.15, 0.144, 0.139)
      ball(lobe, shade, 0.055, 1.759, 0.953, 0.092, 0.039, 0.058)
    }
  }
  ball(p, tip, 0, 1.832, 0, 0.8, 0.621, 0.777)
}

// Build only one chapter at a time. The foliage, tiny details and stones
// reuse the same four buffers across chapter changes and orientation swaps.
export function grove(parent: Group) {
  const prototype = new Group()
  function pool(geometry: Mesh['geometry'], capacity: number, shadow: boolean) {
    const batch = new InstancedMesh(geometry, mat(0xffffff), capacity)
    batch.frustumCulled = false
    batch.castShadow = shadow
    batch.receiveShadow = true
    parent.add(batch)
    return batch
  }
  // The largest crowns are out on the perimeter. Their silhouettes only
  // occupy a few dozen pixels, even on a wide screen.
  const large = pool(new SphereGeometry(1, 15, 10), 320, true)
  const medium = pool(ball(prototype, 0xffffff, 0, 0, 0, 0.1, 0.1, 0.1).geometry, 896, true)
  const detail = pool(new SphereGeometry(1, 8, 5), 1280, false)
  const stakes = pool(new CylinderGeometry(1, 1, 1, 10), 224, true)
  const pools = [large, medium, detail, stakes]
  function show(region: number, portrait: boolean) {
    for (const mesh of pools) mesh.count = 0
    const fixed = new Group()
    const rand = random(1732 + region)
    const [, , shade, leaf, , , stone] = banks[region]
    function plant(x: number, y: number, z: number, scale: number) {
      const p = group(fixed, x, y, z)
      p.scale.setScalar(scale)
      p.rotation.y = 0.44 * rand() - 0.22
      return p
    }
    function rock(x: number, y: number, z: number, s: number) {
      const color = rand() > 0.68 ? 0xd1c2a9 : stone
      ball(fixed, color, x, y, z, s, s * (0.54 + 0.42 * rand()), s * 0.86).rotation.y = rand() * 2.1
    }
    function feature(x: number, y: number, z: number, scale: number) {
      const p = plant(x, y, z, scale)
      if (region === 0) hive(p)
      else if (region === 1) apples(p)
      else {
        tuft(p, shade, leaf)
        accent(p, region)
      }
    }
    for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        const z = (row - 1) * 2.58,
          y = (1 - row) * 0.55
        for (let i = 0; i < 5; i++) {
          const zz = z - 1 + 0.495 * i + 0.056 * rand()
          rock(side * (3.794 + 0.063 * rand()), y - 0.124, zz, 0.228 + rand() * 0.132)
        }
        for (const offset of [-0.87, 0.683]) {
          const p = plant(3.683 * side, y - 0.027, z + offset, 0.62)
          tuft(p, shade, leaf)
          if (offset > 0) accent(p, region)
        }
      }
      for (const x of [1.237, 3.506]) {
        const p = plant(side * x, 0.552, -3.847, 0.769)
        tuft(p, shade, leaf)
        if (x < 2) accent(p, region)
      }
      feature(side * 3.487, 1.236, -4.694, 0.983)
      for (let i = 0; i < 7; i++)
        rock(side * (0.35 + i * 0.551), -0.667, 3.683 + 0.034 * rand(), 0.25 + rand() * 0.114)
      for (let i = 0; i < 6; i++) {
        const z = -5.26 + 2.04 * i + side * 0.188
        const x = shore(side, z)
        const y = waterline(z)
        rock(x, y + 0.04, z, 0.39 + 0.237 * rand())
        rock(x - 0.142 * side, y + 0.01, z + 0.543, 0.242 + 0.132 * rand())
        const p = plant(x - 0.292 * side, y, z - 0.35, 1.22)
        tuft(p, shade, leaf)
        if (i % 2 || region === 2) accent(p, region)
      }
      for (const z of [-6.9, -8.7, 6.76, 8.86]) {
        const x = shore(side, z)
        const y = waterline(z)
        rock(x, y, z, 0.581)
        rock(x - 0.47 * side, y + 0.033, z + side * 0.262, 0.349)
        const p = plant(x - side * 0.848, y - 0.023, z - 0.081, 1.2)
        tuft(p, shade, leaf)
        accent(p, region)
      }
      for (const z of [-5.903 + 0.31 * side, 5.772 + side * 0.287]) {
        const y = waterline(z)
        for (let i = 0; i < 4; i++) {
          const x = (1.318 + (i % 2) * 0.713 + rand() * 0.27) * side
          const zz = z + Math.floor(i / 2) * 0.52
          const r = 0.182 + 0.193 * rand()
          ball(fixed, i % 2 ? leaf : shade, x, y + 0.013, zz, r, 0.042, r * 0.831)
          if (i === 0) daisy(fixed, x, y + 0.123, zz, region === 5 ? 0xf8a1ff : 0xffc3e1, 1.11)
        }
      }
      for (const [x, z, scale] of [
        [7.54, -3.682, 1.28],
        [7.163, 0.383, 0.91],
        [7.48, 4.46, 1.27],
        [9.47, 2.146, 1.093],
        [10.33, -2.626, 1.19],
        [4.23, -8.57, 1.16],
        [5.682, 8.85, 1.178],
        [2.468, 9.91, 1.16],
        [3.845, -11.42, 0.912],
      ]) {
        const zz = z + 0.441 * side + rand() * 0.43
        const xx = side * Math.max(Math.abs(shore(side, zz)) + 0.61, x)
        tree(plant(xx, waterline(zz) + 0.134, zz, scale), region)
      }
      for (const [x, z] of [
        [6.92, 2.27],
        [7.03, -1.721],
        [3.72, -7.39],
        [3.616, 7.59],
      ]) {
        const xx = side * Math.max(Math.abs(shore(side, z)) + 0.47, x)
        const y = waterline(z) + 0.14
        feature(xx, y, z, 1.33)
        const p = plant(xx + 0.53, y, z + 0.29, 1.117)
        tuft(p, shade, leaf)
        if (region < 2) accent(p, region)
      }
    }
    fixed.updateMatrixWorld()
    fixed.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const m = node.matrixWorld.elements
      const radius = Math.max(node.scale.x, node.scale.y, node.scale.z)
      // Include the area casting shadows onto the left edge of the screen.
      if (portrait && (m[12] > 5.37 + radius || m[12] < -6.57 - radius)) return
      const batch =
        node.geometry instanceof CylinderGeometry
          ? stakes
          : radius > 0.451 && node.scale.x > 0.236
            ? large
            : radius > 0.211
              ? medium
              : detail
      const i = batch.count++
      if (i >= batch.instanceMatrix.count)
        throw Error('Stream grove buffer exhausted: ' + pools.indexOf(batch))
      batch.setMatrixAt(i, node.matrixWorld)
      batch.setColorAt(i, node.material.color)
    })
    for (const mesh of pools) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  return show
}
