import {
  AdditiveBlending,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  type Material,
} from 'three'
import { ball, group, mat, part, random, rod, texture } from './primitives'

const tau = Math.PI * 2
const themes = [
  // Ground, distant ground, foliage in shade, foliage in sun, canopy, highlights.
  [0xb4dc69, 0x7bbf58, 0x559d3c, 0x9aca47, 0x9ac838, 0xc3e055],
  [0x93d9a1, 0x65b098, 0x378f6d, 0x7aca75, 0xfb91a2, 0xffc1c3],
  [0x64ded3, 0x1c98b9, 0x30896b, 0x83c247, 0x88ce4a, 0xb3df68],
  [0x7cbb77, 0x317875, 0x2d8464, 0x78b651, 0x35895b, 0x78bc4f],
  [0xf8cf69, 0xca8244, 0x989235, 0xd3be38, 0xf17832, 0xffb93c],
  [0x4863a2, 0x312f70, 0x20567a, 0x50adae, 0x468093, 0x62baa6],
]

// Keep the GPU buffers across puzzles. Build the poses in local space so the
// parent can move the entire board without invalidating the scenery.
function instances(parent: Group) {
  const template = new Group()
  const large = ball(template, 0xffffff, 0, 0, 0, 1, 1, 1).geometry
  const small = ball(template, 0xffffff, 0, 0, 0, 0.1, 0.1, 0.1).geometry
  const stick = rod(template, 0xffffff, [0, 0, 0], [1, 0, 0], 1).geometry
  const mote = new SphereGeometry(1, 8, 6)
  const disc = new PlaneGeometry(1, 1)
  const shine = new MeshBasicMaterial({ color: 0xffffff })
  const glow = new MeshBasicMaterial({
    color: 0xffe98a,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    map: texture(64, (c) => {
      const aura = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      aura.addColorStop(0, 'rgba(255,255,255,.92)')
      aura.addColorStop(0.45, 'rgba(255,255,255,.27)')
      aura.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = aura
      c.fillRect(0, 0, 64, 64)
    }),
  })
  function pool(
    geometry: Mesh['geometry'],
    capacity: number,
    cast: boolean,
    paint: Material = mat(0xffffff),
  ) {
    const mesh = new InstancedMesh(geometry, paint, capacity)
    mesh.frustumCulled = false
    mesh.castShadow = cast
    mesh.receiveShadow = paint instanceof MeshStandardMaterial
    mesh.count = 0
    parent.add(mesh)
    return mesh
  }
  const crowns = pool(large, 120, true)
  const leaves = pool(small, 384, true)
  const detail = pool(mote, 512, false)
  const wood = pool(stick, 64, true)
  const animals = pool(small, 160, true)
  const lights = pool(mote, 64, false, shine)
  const halos = pool(disc, 64, false, glow)
  const moving = [animals, lights, halos]
  for (const mesh of moving) mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  const objects = [crowns, leaves, detail, wood, ...moving]
  const poses: { mesh: InstancedMesh; index: number; source: Mesh }[] = []
  function prepare(fixed: Group, active: Group, maxX: number) {
    poses.length = 0
    for (const mesh of objects) mesh.count = 0
    function upload(root: Group, dynamic: boolean) {
      root.updateMatrixWorld()
      root.traverse((shape) => {
        if (!(shape instanceof Mesh)) return
        // In a narrow portrait view the horizontal flanks lie outside the
        // frame. Allow for long shadows cast from the left before pruning.
        if (!dynamic && Number.isFinite(maxX)) {
          const m = shape.matrixWorld.elements
          const width = Math.hypot(m[0], m[4], m[8])
          const top = m[13] + Math.hypot(m[1], m[5], m[9])
          if (m[12] - width > maxX || m[12] + width + Math.max(0, top) * 0.67 < -maxX) return
        }
        const radius = Math.max(shape.scale.x, shape.scale.y, shape.scale.z)
        let mesh = detail
        if (shape.geometry === disc) mesh = halos
        else if (shape.material === shine) mesh = lights
        else if (dynamic) mesh = animals
        else if (shape.geometry === stick) mesh = wood
        else if (radius > 0.42 || (radius > 0.31 && shape.scale.y < 0.08)) mesh = crowns
        else if (radius > 0.116) mesh = leaves
        const index = mesh.count++
        if (index >= mesh.instanceMatrix.count) throw Error('Glade instance buffer exhausted')
        mesh.setMatrixAt(index, shape.matrixWorld)
        if (mesh !== halos) mesh.setColorAt(index, shape.material.color)
        if (dynamic) poses.push({ mesh, index, source: shape })
      })
    }
    upload(fixed, false)
    upload(active, true)
    for (const mesh of objects) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  function update(active: Group) {
    active.updateMatrixWorld()
    for (const { mesh, index, source } of poses) mesh.setMatrixAt(index, source.matrixWorld)
    for (const mesh of moving) if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
  }
  function lamp(parent: Group, x: number, y: number, z: number, r: number) {
    const sparkle = group(parent, x, y, z)
    ball(sparkle, shine, 0, 0, 0, r, r, r)
    const haze = part(sparkle, disc, glow, 0, 0.01, 0)
    haze.rotation.x = -1.05
    haze.scale.setScalar(12 * r)
    return sparkle
  }
  return { prepare, update, lamp }
}

const css = (hex: number) => '#' + hex.toString(16).padStart(6, '0')
const span = 24

// Soft shadows and scattered flecks on the ground share a single colour map.
// The texture is repainted only on a change of chapter or board dimensions.
function terrain(parent: Group) {
  const side = 1024
  const map = texture(side, () => {})
  map.repeat.set(4, 4)
  map.offset.set(0.5, 0.5)
  const material = new MeshStandardMaterial({ map, roughness: 1 })
  const plane = part(parent, new PlaneGeometry(span * 4, span * 4), material)
  plane.rotation.x = -Math.PI / 2
  plane.castShadow = false
  const c = (map.image as HTMLCanvasElement).getContext('2d')!
  const unit = side / span
  c.setTransform(unit, 0, 0, unit, side / 2, side / 2)
  function eddies(x: number, z: number, r: number) {
    c.save()
    c.strokeStyle = 'rgba(190,252,255,.39)'
    c.lineCap = 'round'
    c.lineWidth = 0.025
    c.beginPath()
    c.ellipse(x, z, 0.81 * r, 0.63 * r, 0, 0.18, 2.38)
    c.stroke()
    c.beginPath()
    c.ellipse(x, z, 0.94 * r, 0.89 * r, 0, 3.54, 4.87)
    c.stroke()
    c.restore()
  }
  function shadow(x: number, z: number, w: number, d: number, opacity: number) {
    c.save()
    c.translate(x, z)
    c.scale(w, d)
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, 'rgba(47,30,31,' + opacity + ')')
    gradient.addColorStop(1, 'rgba(47,30,31,0)')
    c.fillStyle = gradient
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  function paint(chapter: number, h: number, water: boolean) {
    const rand = random(6415 + chapter)
    const [center, edge] = themes[chapter]
    const bg = c.createRadialGradient(0, 0, h * 0.9, 0, 0, 10)
    bg.addColorStop(0, css(center))
    bg.addColorStop(1, css(edge))
    c.fillStyle = bg
    c.fillRect(-12, -12, 24, 24)
    if (water) {
      c.save()
      c.lineCap = 'round'
      for (let i = 0; i < 320; i++) {
        const x = 18 * rand() - 9,
          z = 18 * rand() - 9
        const w = 0.41 + 0.84 * rand()
        c.lineWidth = 0.018 + 0.073 * rand()
        c.strokeStyle = i % 3 ? 'rgba(181,255,255,.14)' : 'rgba(18,73,137,.12)'
        const bend = rand() * 0.32 - 0.16
        c.beginPath()
        c.moveTo(x, z)
        c.bezierCurveTo(x + w * 0.28, z - bend, x + w * 0.67, z + bend, x + w, z + 0.02)
        c.stroke()
      }
      c.restore()
    } else {
      // The soft sandy footpath curves around the clearing behind the shrubs.
      c.save()
      c.lineCap = 'round'
      for (const sign of [-1, 1]) {
        c.beginPath()
        c.moveTo(-2.87 * sign, sign * 10)
        c.bezierCurveTo(
          -sign * (h + 1.78),
          sign * (h + 1.52),
          sign * (h + 0.52),
          sign * (h + 3.26),
          sign * (h + 1.13),
          sign * h,
        )
        c.bezierCurveTo(
          sign * (h + 1.53),
          sign * (h - 0.97),
          sign * (h + 1.94),
          -0.47 * sign,
          sign * (h + 4),
          -0.34 * sign,
        )
        c.lineWidth = 1.36
        c.strokeStyle = chapter === 3 ? 'rgba(237,201,125,.31)' : 'rgba(255,225,164,.74)'
        c.stroke()
      }
      c.restore()
    }
    if (chapter === 1 || chapter === 4) {
      for (let i = 0; i < 240; i++) {
        const x = 14 * rand() - 7,
          z = 14 * rand() - 7
        c.fillStyle = chapter === 1 ? 'rgba(255,215,221,.67)' : 'rgba(217,107,31,.38)'
        c.beginPath()
        c.ellipse(x, z, 0.03, 0.063, rand() * tau, 0, tau)
        c.fill()
      }
    }
    for (let i = 0; i < 1300; i++) {
      const x = 22 * rand() - 11,
        z = 22 * rand() - 11
      const broad = i < 250
      const r = broad ? 0.15 + rand() ** 2 * 0.96 : 0.018 + rand() * 0.04
      c.fillStyle = broad
        ? i % 2
          ? 'rgba(255,255,205,.053)'
          : 'rgba(0,72,94,.045)'
        : i % 2
          ? 'rgba(255,255,206,.25)'
          : 'rgba(16,87,68,.10)'
      c.beginPath()
      c.ellipse(x, z, r, water ? r * 0.21 : r * 0.84, water ? 0 : rand(), 0, tau)
      c.fill()
    }
    c.save()
    c.shadowColor = water ? 'rgba(4,32,66,.81)' : 'rgba(62,34,11,.70)'
    c.shadowBlur = unit * 0.37
    c.shadowOffsetY = unit * 0.07
    c.fillStyle = 'rgba(37,34,19,.78)'
    const rim = h + 0.135
    c.beginPath()
    c.roundRect(-rim, -rim, 2 * rim, 2 * rim, 0.23)
    c.fill()
    c.restore()
    map.needsUpdate = true
  }
  return { paint, shadow, eddies }
}

type Motion = (time: number) => void

export function glade(parent: Group) {
  const scene = group(parent, 0, -0.425, 0)
  const ground = terrain(scene)
  const batches = instances(scene)
  const active = new Group()
  const motions: Motion[] = []
  const narrow = matchMedia('(max-aspect-ratio: 3/5) and (min-height: 520px)')
  let trimmed = narrow.matches
  let currentSize = 0,
    currentChapter = -1
  function show(size: number, chapter: number) {
    if (currentChapter === chapter && currentSize === size && trimmed === narrow.matches) return
    trimmed = narrow.matches
    currentSize = size
    currentChapter = chapter
    motions.length = 0
    active.clear()
    const scale = 0.53 + 0.09 * size
    scene.scale.setScalar(scale)
    const h = (size * 0.5) / scale
    const fixed = new Group()
    const night = chapter === 5
    const water = chapter === 2 || night
    const rand = random(8031 + 37 * chapter)
    const [, , shade, leaf, crown, sun] = themes[chapter]
    const { shadow } = ground
    ground.paint(chapter, h, water)

    function bush(x: number, z: number, s: number) {
      const p = group(fixed, x, 0, z)
      p.scale.setScalar(s)
      shadow(x, z, 1.3 * s, 0.96 * s, 0.53)
      ball(p, shade, 0, 0.15, 0, 0.61, 0.33, 0.5)
      for (let i = 0; i < 5; i++) {
        const a = (i * tau) / 5
        const r = 0.31 + 0.1 * rand()
        ball(p, i % 2 ? shade : leaf, 0.47 * Math.sin(a), 0.19, 0.43 * Math.cos(a), r, r * 1.14, r * 0.93)
      }
      ball(p, leaf, -0.09, 0.49, -0.01, 0.44, 0.36, 0.41)
      const berries = chapter === 4 ? 0xf66c2d : chapter === 3 ? 0x6979cb : 0xf36661
      for (const [a, b] of [
        [0.194, 0.127],
        [0.056, 0.211],
        [0.046, 0.043],
      ]) {
        ball(p, berries, a, 0.817 - 1.6 * (a * a + b * b), b, 0.083, 0.086, 0.084)
      }
    }
    function tree(x: number, z: number, s: number) {
      const p = group(fixed, x, 0, z)
      p.scale.setScalar(s)
      shadow(x, z, 1.16 * s, 0.96 * s, 0.49)
      rod(p, 0xb36a37, [0, -0.015, 0], [0.06, 1.54, 0], 0.218)
      for (let i = 0; i < 4; i++) {
        const a = (i * tau) / 4 + 0.63
        const base = group(p)
        base.rotation.y = a
        ball(base, 0xb66e38, 0, 0.055, 0.17, 0.142, 0.163, 0.22)
        const r = 0.57 + 0.13 * rand()
        ball(base, i % 2 ? sun : crown, 0, 1.21 + 0.19 * rand(), 0.514, r, r * 1.02, r)
      }
      ball(p, crown, 0, 1.77, 0, 0.813, 0.683, 0.786)
      if (chapter === 1) {
        for (let i = 0; i < 4; i++)
          flower(p, Math.sin(i * 1.71) * 0.58, 2.238, Math.cos(i * 1.71) * 0.58, 0.78, 0xffeee6)
      }
    }
    function flower(p: Group, x: number, y: number, z: number, s: number, color: number) {
      const bloom = group(p, x, y, z)
      bloom.scale.setScalar(s)
      bloom.rotation.set(0.31, rand(), 0.21)
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5
        const petal = ball(bloom, color, 0.112 * Math.sin(a), 0.012, 0.112 * Math.cos(a), 0.082, 0.054, 0.1)
        petal.rotation.y = a
      }
      ball(bloom, 0xffb612, 0, 0.063, 0, 0.086, 0.073, 0.086)
    }
    function fence(x: number, z: number, yaw: number, length: number) {
      const p = group(fixed, x, 0, z)
      p.rotation.y = yaw
      for (let i = -1; i < 2; i++) {
        const a = i * length
        rod(p, 0xc58245, [a, 0, 0], [a, 0.751, 0], 0.111)
        ball(p, 0xf1ad65, a, 0.75, 0, 0.111, 0.066, 0.111)
      }
      for (const y of [0.23, 0.55]) rod(p, 0xe29d55, [-length, y, 0], [length, y, 0], 0.074)
    }
    function spread(x: number, z: number, s: number, accent = true) {
      const p = group(fixed, x, 0, z)
      p.scale.setScalar(s)
      shadow(x, z, 0.85 * s, 0.53 * s, 0.38)
      for (let i = -2; i <= 2; i++) {
        const blade = ball(p, i % 2 ? shade : leaf, i * 0.17, 0.117, 0.086 * rand(), 0.097, 0.231, 0.094)
        blade.rotation.set(0.18 + rand() * 0.53, 0, -i * 0.41)
      }
      if (chapter === 3 && accent) {
        for (const [a, b, r] of [
          [-0.11, 0, 1],
          [0.316, 0.15, 0.61],
        ]) {
          const cap = group(p, a, 0, b)
          cap.scale.setScalar(r)
          cap.rotation.z = a
          ball(cap, 0xffe7ac, 0, 0.236, 0, 0.156, 0.32, 0.159)
          ball(cap, 0xffefd0, 0, 0.396, 0, 0.341, 0.116, 0.341)
          ball(cap, r < 1 ? 0xf3812f : 0xdc4935, 0, 0.52, 0, 0.374, 0.256, 0.374)
          for (let i = 0; i < 5; i++) {
            const t = (i * tau) / 5
            ball(cap, 0xffedc4, Math.sin(t) * 0.23, 0.712, Math.cos(t) * 0.23, 0.062, 0.032, 0.062)
          }
          ball(cap, 0xffedd7, 0, 0.771, 0, 0.079, 0.028, 0.079)
        }
      } else if (chapter === 4 && accent) {
        const g = group(p, 0, 0.27, 0)
        for (let i = 0; i < 7; i++) {
          const a = (tau * i) / 7
          ball(g, i % 2 ? 0xf37823 : 0xff8e26, 0.181 * Math.sin(a), 0, 0.181 * Math.cos(a), 0.17, 0.264, 0.17)
        }
        rod(g, 0x96602c, [0, 0.15, 0], [-0.046, 0.373, 0.02], 0.046)
        ball(g, 0x83a135, 0.079, 0.288, 0.02, 0.127, 0.039, 0.08).rotation.z = 0.39
      } else {
        flower(p, -0.16, 0.34, -0.03, 1.08, chapter === 1 ? 0xff94a0 : 0xfff8de)
        flower(p, 0.16, 0.3, 0.087, 0.79, 0xfff8e6)
      }
    }
    function butterfly(x: number, z: number, phase: number) {
      const body = group(active)
      ball(body, 0x743c26, 0, 0, 0, 0.033, 0.036, 0.13)
      const wings = [-1, 1].map((side) => {
        const wing = group(body)
        const color = chapter === 1 ? 0x75bbed : chapter === 4 ? 0xf9e47a : 0xff9358
        ball(wing, color, side * 0.116, 0, 0.061, 0.137, 0.03, 0.105).rotation.y = -side * 0.43
        ball(wing, 0xffcd54, side * 0.094, 0, -0.076, 0.099, 0.022, 0.079)
        ball(wing, 0xfff2b1, side * 0.16, 0.024, 0.094, 0.035, 0.01, 0.036)
        return wing
      })
      motions.push((t) => {
        const a = t * 0.66 + phase
        body.position.set(
          x + 0.424 * Math.sin(a),
          0.75 + 0.212 * Math.sin(2.4 * a),
          z + 0.53 * Math.cos(2 * a),
        )
        body.rotation.set(
          -0.09,
          Math.atan2(0.424 * Math.cos(a), -1.06 * Math.sin(2 * a)),
          0.16 * Math.sin(a),
          'YXZ',
        )
        wings[0].rotation.z = -0.42 - 0.59 * Math.sin(24 * t + phase)
        wings[1].rotation.z = -wings[0].rotation.z
      })
    }
    // Keep falling petals and fireflies outside the playable square, including
    // their projected motion towards the upper edge when they gain height.
    function drift() {
      const fall = chapter === 1 || chapter === 4
      const count = night ? 30 : fall ? 23 : 14
      for (let i = 0; i < count; i++) {
        const a = (h + 1.23) * (rand() * 2 - 1)
        const b = h + 1.28 + rand() * 2.38
        const x = i % 4 === 0 ? -b : i % 4 === 1 ? b : a
        const z = i % 4 === 2 ? -b : i % 4 === 3 ? b : a
        const phase = rand(),
          speed = 0.084 + rand() * 0.12
        const p = group(active)
        if (fall) {
          const color = chapter === 1 ? (i % 2 ? 0xff9cae : 0xffdee1) : i % 2 ? 0xe96035 : 0xffcb25
          ball(p, color, 0, 0, 0, 0.059, 0.022, 0.091)
        } else batches.lamp(p, 0, 0, 0, night ? 0.041 : 0.022)
        motions.push((t) => {
          const age = (phase + t * speed) % 1
          const angle = age * tau + phase * 6
          const height = fall ? 1.87 * (1 - age) : 0.59 + 0.34 * Math.cos(2 * angle)
          p.position.set(x + 0.3 * Math.cos(angle), height, z + 0.27 * Math.sin(angle) + 0.57 * height)
          p.scale.setScalar(0.016 + 0.98 * Math.sin(Math.PI * age))
          if (fall) p.rotation.set(3 * angle, angle, 0.49 * Math.sin(angle))
        })
      }
    }
    function reeds(x: number, z: number, s: number) {
      shadow(x, z, s * 0.95, s * 0.61, 0.48)
      const p = group(fixed, x, 0, z)
      p.scale.setScalar(s)
      for (let i = -1; i <= 1; i++) {
        const stalk = group(p, i * 0.2, 0, Math.abs(i) * 0.07)
        stalk.rotation.z = -i * 0.19
        const tip = 1.13 - Math.abs(i) * 0.28
        rod(stalk, shade, [0, 0, 0], [0, tip, 0], 0.024)
        ball(stalk, night ? 0x8c5287 : 0xaf6336, 0, tip, 0, 0.076, 0.212, 0.076)
        ball(stalk, leaf, 0.08, 0.28, 0.1, 0.079, 0.399, 0.061).rotation.z = -0.23
        ball(stalk, leaf, -0.063, 0.18, 0.139, 0.054, 0.308, 0.052).rotation.z = 0.34
      }
    }
    function lotus(x: number, z: number, s: number) {
      ground.eddies(x, z, s)
      const p = group(fixed, x, 0.033, z)
      p.scale.setScalar(s)
      p.rotation.y = rand() * tau
      shadow(x, z, 0.83 * s, 0.76 * s, 0.5)
      ball(p, shade, 0.29, -0.016, -0.366, 0.344, 0.04, 0.371)
      ball(p, leaf, -0.416, -0.005, -0.221, 0.321, 0.035, 0.298)
      ball(p, crown, 0, 0.04, 0, 0.51, 0.061, 0.464)
      for (let i = 0; i < 10; i++) {
        const petal = group(p)
        petal.rotation.y = (tau * i) / 10
        const inner = i % 2 === 0
        const color = night ? (inner ? 0xffccfa : 0xbba7ff) : inner ? 0xffe6eb : 0xff92ae
        ball(petal, color, 0, inner ? 0.222 : 0.172, inner ? 0.117 : 0.177, 0.073, 0.065, 0.167).rotation.x =
          inner ? -0.83 : -0.4
      }
      ball(p, 0xffca41, 0, 0.266, 0, 0.112, 0.091, 0.112)
      if (night) batches.lamp(p, 0, 0.344, 0, 0.053)
    }
    function lantern(x: number, z: number, s: number) {
      ground.eddies(x, z, s * 0.82)
      const p = group(fixed, x, 0, z)
      p.scale.setScalar(s)
      shadow(x, z, 0.79 * s, 0.69 * s, 0.63)
      ball(p, 0x753959, 0, 0.05, 0, 0.424, 0.095, 0.395)
      ball(p, 0xe39c4d, 0, 0.119, 0, 0.325, 0.075, 0.313)
      ball(p, 0xfa7a2c, 0, 0.329, 0, 0.252, 0.286, 0.252)
      for (let i = 0; i < 6; i++) {
        const a = (i * tau) / 6
        ball(p, 0xffc442, 0.12 * Math.sin(a), 0.364, 0.12 * Math.cos(a), 0.144, 0.251, 0.144)
      }
      ball(p, 0x953460, 0, 0.592, 0, 0.192, 0.076, 0.192)
      ball(p, 0xf5a348, 0, 0.671, 0, 0.063, 0.071, 0.063)
      const aura = batches.lamp(active, x, 0.648 * s, z, 0.119 * s)
      motions.push((t) => aura.scale.setScalar(0.93 + 0.081 * Math.sin(2 * t + z)))
    }
    function duck(x: number, z: number, s: number, phase: number, depth = 0.57) {
      const p = group(active)
      p.scale.setScalar(s)
      ball(p, 0xffcf46, 0, 0.104, 0, 0.219, 0.176, 0.304)
      ball(p, 0xffdf53, 0, 0.325, 0.129, 0.19, 0.192, 0.183)
      ball(p, 0xff842e, 0, 0.296, 0.302, 0.109, 0.051, 0.098)
      for (const sign of [-1, 1]) {
        ball(p, 0xffb52b, sign * 0.169, 0.144, -0.055, 0.084, 0.093, 0.162).rotation.x = 0.34
        ball(p, 0x412634, sign * 0.114, 0.369, 0.27, 0.024, 0.031, 0.023)
        ball(p, 0xffffff, sign * 0.115, 0.379, 0.29, 0.007, 0.01, 0.006)
        ball(p, 0xd7fffb, sign * 0.244, 0.021, -0.231, 0.025, 0.014, 0.194).rotation.y = -sign * 0.31
      }
      motions.push((t) => {
        const a = 0.43 * t + phase
        p.position.set(x + 0.68 * Math.cos(a), 0.014 + 0.022 * Math.sin(t * 3.1), z + depth * Math.sin(a))
        p.rotation.set(
          0.039 * Math.sin(3 * t),
          Math.atan2(-0.68 * Math.sin(a), depth * Math.cos(a)),
          0.072 * Math.cos(2.6 * t),
          'YXZ',
        )
      })
    }
    function ripples() {
      for (let i = 0; i < 64; i++) {
        const x = 17 * rand() - 8.5,
          z = 17 * rand() - 8.5
        if (Math.abs(x) < h + 0.46 && Math.abs(z) < h + 0.46) continue
        const period = 0.68 + rand() * 0.85
        const glint = ball(
          active,
          night ? 0x7d92da : 0xb7f7f3,
          x,
          0.012,
          z,
          0.1 + 0.19 * rand(),
          0.015,
          0.026,
        )
        motions.push((t) => {
          const a = t * period + i
          glint.position.x = x + 0.193 * Math.sin(a)
          glint.scale.x = 0.014 + 0.218 * (0.5 + 0.5 * Math.cos(a))
        })
      }
    }
    if (!water) {
      for (const sign of [-1, 1]) {
        fence(sign * (h + 2.56), -sign * 0.28, 1.36, 0.98 + h * 0.42)
        fence(-sign * 0.51, sign * (h + 3.46), -0.19, 1.9)
        tree(sign * (h + 2.51), sign * h * 0.66, 1.15)
        tree(sign * (h * 0.88 + 0.15), sign * (h + (sign > 0 ? 3.9 : 2.08)), 1.02)
        tree(-sign * (h + 4.65), sign * h * 0.32, 1.44)
        bush(-sign * (h + 1.93), sign * 0.66 * h, 1.14)
        bush(sign * (h * 0.81), -sign * (h + 1.74), 0.93)
        bush(sign * (h + 3.7), sign * h * 0.31, 1.24)
        bush(sign * (h + 1.21), sign * (h + 1.62), 1.01)
        bush(sign * 0.86, sign * (h + 5.25), 1.47)
        spread(sign * (h + 1.04), sign * h * 0.65, 0.93, false)
        spread(-sign * (h + 1.05), sign * h * 0.38, 1.01)
        spread(sign * (h * 0.72), sign * (h + 1.04), 1)
        spread(-sign * 0.57, sign * (h + 2.31), 1.06, false)
        spread(sign * (h + 3.56), -sign * h * 0.81, 1.2)
        for (let i = 0; i < 4; i++) {
          const x = sign * (h + 0.78 + rand() * 0.34),
            z = (i - 1.6) * h * 0.59
          const r = 0.105 + rand() * 0.11
          shadow(x, z, r * 1.63, r * 1.27, 0.39)
          ball(fixed, i % 2 ? 0xb7af8f : 0xe6ca9e, x, 0.012, z, r, r * 0.62, r * 0.76)
        }
      }
      butterfly(-h - 1.46, 0.174, 0.26)
      butterfly(0.28, h + 1.56, 1.67)
    } else {
      for (const sign of [-1, 1]) {
        reeds(sign * (h + 2.31), -sign * h * 0.76, 1.22)
        reeds(-sign * (h * 0.93), sign * (h + 2.59), 1.04)
        lotus(sign * (h + 1.26), -sign * h * 0.59, 0.87)
        lotus(-sign * (h + 1.79), -sign * (h + 0.84), 1.12)
        lotus(sign * h * 0.68, sign * (h + 1.26), 0.91)
        lotus(-sign * (h + 4.17), -sign * h * 0.38, 1.25)
        lotus(-sign * 0.91, sign * (h + 4.18), 1.31)
        if (night) {
          lantern(sign * (h + 1.71), sign * 0.38 * h, 1.24)
          lantern(sign * (h + 2.67), sign * 0.54 * h, 0.75)
          lantern(-sign * 0.6, sign * (h + 1.41), 1.04)
          lantern(sign * 0.33, sign * (h + 2.31), 0.69)
        }
      }
      if (!night) {
        // The portrait action bar covers the foot of the pond. Keep the
        // ducklings on a shallower circuit just beyond the far edge.
        const centre = trimmed ? 0.46 * h : 0.84 * h + 0.32
        duck(centre, -h - 1.31, 1.12, 0.91, 0.35)
        duck(centre, -h - 1.31, 0.76, -0.98, 0.35)
        duck(-h - 2.12, -0.28, 1.18, 0.91)
        duck(h + 2.12, 0.28, 0.96, 2.77)
      }
      ripples()
    }
    drift()
    for (const pose of motions) pose(0)
    batches.prepare(fixed, active, trimmed ? h + 0.98 : Infinity)
  }
  function update(time: number, _dt: number) {
    if (trimmed !== narrow.matches && currentSize) show(currentSize, currentChapter)
    for (const pose of motions) pose(time)
    batches.update(active)
  }
  return { show, update }
}
