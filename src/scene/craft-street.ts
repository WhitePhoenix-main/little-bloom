import {
  AdditiveBlending,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three'
import { batch } from './lighting'
import { group, mat, random, texture } from './primitives'
import { gardens, souvenir } from './craft-street-garden'
import { beam, coral, cream, gold, hoop, leaf, tau, teal, tuft, violet } from './craft-street-parts'
import { storefront } from './craft-street-shops'

function plot(parent: Group, i: number) {
  const side = i % 2 ? 1 : -1
  const p = group(parent, side * 3.45, 0, (Math.floor(i / 2) - 1) * 3.85)
  p.rotation.y = -side * 0.137
  // Keep the high crests below the labels of the previous row.
  if (i >= 2) {
    p.position.z += 0.369
    p.scale.set(1, 0.824, 0.858)
  }
  return p
}

// One soft billboard per light keeps the fireflies visible on the dark lawn.
function evening(root: Group) {
  const aura = texture(64, (ctx) => {
    const color = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    color.addColorStop(0, 'rgba(255,255,170,1)')
    color.addColorStop(0.24, 'rgba(255,223,105,.51)')
    color.addColorStop(0.63, 'rgba(255,177,49,.16)')
    color.addColorStop(1, 'rgba(255,195,66,0)')
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 64, 64)
  })
  const glows = new InstancedMesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      map: aura,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
    64,
  )
  glows.frustumCulled = false
  glows.instanceMatrix.setUsage(DynamicDrawUsage)
  root.add(glows)
  const matrix = new Matrix4()
  const facing = new Matrix4().makeRotationX(-0.785)
  function light(x: number, y: number, z: number, size: number) {
    matrix
      .makeScale(size, size, size)
      .multiply(facing)
      .setPosition(x, y + 0.13, z + 0.13)
    glows.setMatrixAt(glows.count++, matrix)
  }
  return {
    glows,
    night(t: number) {
      glows.count = 0
      for (const sign of [-1, 1]) light(sign * 2.219, 1.412, 6.915, 1.923 + 0.095 * Math.sin(t * 5 + sign))
    },
    light,
  }
}

function season(p: Group, root: Group) {
  const rand = random(870)
  const lanterns = evening(root)
  const lights: { shop: Object3D; at: Vector3; size: number }[] = []
  for (const shop of p.children)
    shop.traverse((m) => {
      if (m.userData.glow) lights.push({ shop, at: m.getWorldPosition(new Vector3()), size: m.userData.glow })
    })
  const tones = [cream, 0xff99b4, 0xabebff, leaf, 0xffeb49, 0xfffa68]
  const speeds = [0.141, 0.272, 1.81, 0.511, 0.163, 0.213, 0.351]
  const particles = Array.from({ length: 48 }, (_, i) => ({
    point: tuft(p, cream, 0, 0, 0, 0.052, 0.04, 0.05),
    x: rand() * 14 - 7,
    z: rand() * 17 - 8.5,
    delay: rand(),
    speed: 0.839 + rand() * 0.271,
    confetti: [coral, teal, violet, gold][i % 4],
  }))
  return {
    show(event: number) {
      lanterns.glows.visible = event === 5
      particles.forEach(({ point, confetti }, i) => {
        point.material = mat(event === 6 ? confetti : tones[event])
        point.visible = i < ([8, 22, 48, 16, 13, 35, 38][event] ?? 0)
      })
    },
    update(event: number, t: number) {
      if (event === 5) {
        lanterns.night(t)
        for (const { shop, at, size } of lights) {
          if (shop.visible)
            lanterns.light(at.x, at.y + 0.073, at.z, size * (1 + 0.073 * Math.cos(t * 5 + at.x)))
        }
      }
      for (const { point, x, z, delay, speed } of particles) {
        if (!point.visible) continue
        const a = t * speed
        const f = (delay + a * speeds[event]) % 1
        const ease = Math.sin(f * Math.PI)
        if (event === 2) {
          point.position.set(x - 0.429 * f, 4.882 * (1 - f), z)
          point.scale.set(0.021, 0.263 * ease, 0.021)
          point.rotation.set(0, 0, -0.099)
        } else if (event === 3) {
          point.position.set(13 * f - 6.5, 1.68 + Math.sin(a * 6), z + Math.sin(a * 5))
          point.rotation.set(a * 6, a * 7, 0)
          point.scale.set(0.139 * ease, 0.069 * ease, 0.046 * ease)
        } else if (event === 6 || event === 1) {
          point.position.set(x + Math.cos(a * 2), 3.42 * (1 - f), z + 0.456 * Math.sin(a * 3.772))
          point.rotation.set(a * 3, a * 4.417, a)
          point.scale.set(0.103 * ease, 0.074 * ease, 0.053 * ease)
        } else {
          point.position.set(
            x + 0.36 * Math.cos(a * 2),
            1.654 + 0.778 * Math.sin(a * 2 + z),
            z + 0.165 * Math.cos(a * 1.578),
          )
          point.scale.setScalar(ease * (event === 5 ? 0.069 : 0.042))
          if (event === 5) lanterns.light(point.position.x, point.position.y, point.position.z, 0.625 * ease)
        }
      }
      if (event === 5) lanterns.glows.instanceMatrix.needsUpdate = true
    },
  }
}

function selection(p: Group) {
  const marker = group(p)
  for (const band of [0, 1]) {
    const halo = hoop(marker, band ? 0xffef68 : 0xff9b1b, 0, 0.011 + band * 0.024, 0.107, 1)
    halo.scale.set(1.462 + band * 0.059, 1.191 + band * 0.099, 0.563)
  }
  const sparkles = Array.from({ length: 8 }, (_, j) => {
    const star = group(p)
    for (let k = 0; k < 2; k++)
      beam(star, j % 2 ? 0xfffe96 : gold, 0, 0, 0, 0.228, 0.057, 0.044).rotation.z = k * Math.PI * 0.5
    return star
  })
  return {
    marker,
    update(time: number, t: number) {
      marker.scale.setScalar(1 + 0.016 * Math.sin(time * 4) + 0.107 * Math.sin(Math.PI * t))
      for (const [j, g] of sparkles.entries()) {
        const a = (j * tau) / 8
        g.visible = t > 0 && t < 1
        if (!g.visible) continue
        g.position.set(Math.sin(a) * (1 + 1.014 * t), 0.986 + t * 1.362, Math.cos(a) * (1 + t) + 0.236)
        g.rotation.set(-0.785, 0, t * 3 + j * 0.15)
        g.scale.setScalar(Math.sin(Math.PI * t) * 1.334)
      }
    },
  }
}

export function craftStreet(root: Group) {
  const still = group(root),
    actors = group(root)
  const { ground, flow, breeze } = gardens(root, still, actors)
  const shops = Array.from({ length: 6 }, (_, i) => {
    const fixed = plot(still, i)
    const moving = plot(actors, i)
    const shop = storefront(fixed, moving, i)
    const variants = [0, 1].map((j) => {
      const stand = group(shop.open)
      souvenir(stand, i, j)
      return stand
    })
    const highlights = selection(moving)
    return { ...shop, moving, variants, highlights, progress: 1 }
  })
  const weather = season(actors, root)
  const small = new SphereGeometry(1, 9, 6)
  const medium = new SphereGeometry(1, 12, 8)
  for (const g of [still, actors])
    g.traverse((m) => {
      if (!(m instanceof Mesh && m.geometry instanceof SphereGeometry)) return
      const radius = Math.max(m.scale.x, m.scale.y, m.scale.z)
      if (radius > 0.176 && radius < 0.489) m.geometry = small
      else if (radius >= 0.489) m.geometry = medium
      if (radius <= 0.489) m.castShadow = false
    })
  const rebuild = batch(still, false)
  const upload = batch(actors, true)
  // Only batch-owned clones receive the tint. Materials shared by other
  // locations keep their daylight colour on the next visit.
  const surfaces: MeshStandardMaterial[] = []
  for (const g of [still, actors])
    for (const o of g.children)
      if (o instanceof InstancedMesh && o.material instanceof MeshStandardMaterial) surfaces.push(o.material)
  let current = '',
    event = -1
  function show(unlocked: number, selected: number, choices: number[], next: number) {
    shops.forEach((s, i) => {
      s.highlights.marker.visible = selected === i
      if (selected !== i) s.progress = 1
    })
    if (event !== next) {
      event = next
      weather.show(event)
      ground.color.set([0xffffff, 0xfffafa, 0xc0daff, 0xf7ffed, 0xffefcb, 0x7777c0, 0xfff7fa][next])
      const tint = [0xffffff, 0xfffaff, 0xd3e2fe, 0xffffff, 0xfff4dd, 0x9d96db, 0xffffff][next]
      for (const surface of surfaces) surface.color.set(tint)
    }
    // Machine selection and weather never invalidate the static scenery.
    const key = [unlocked, ...choices].join()
    if (key === current) return
    current = key
    shops.forEach((s, i) => {
      s.moving.visible = s.open.visible = i < unlocked
      s.closed.visible = !s.open.visible
      s.variants.forEach((v, j) => (v.visible = choices[i] === j))
    })
    rebuild()
  }
  function work(station: number) {
    const s = shops[station]
    if (s) s.progress = 0
  }
  function update(time: number, dt: number) {
    for (const s of shops) {
      if (!s.moving.visible) continue
      s.progress = Math.min(1, s.progress + dt / 0.971)
      s.animate(time, s.progress)
      s.highlights.update(time, s.progress)
    }
    weather.update(event, time)
    flow(time)
    breeze(time, event === 3)
    upload()
  }
  show(1, 0, [], 0)
  update(0, 0)
  return { show, work, update }
}
