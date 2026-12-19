import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { bee } from './bee'
import { cultivar, tints } from './corolla'
import { smooth } from './flowers'
import { batch } from './lighting'
import { ball, group, isContact, mat, texture } from './primitives'

// Local seconds for a single pollination. The two touches, deposit and
// opening all read the same clock, including after a long render frame.
const leftTouch = 0.254
const rightTouch = 0.753
const deposit = 1.122
const resting = 2.15
const wake = (t: number, when: number) => 1 - smooth(Math.abs(t - when), 0.014, 0.161)

function flight(parent: Group) {
  const helper = bee()
  const pivot = group(parent)
  pivot.add(helper.root)
  // The bee flies over the pots. Keep its actual cast shadow and omit the
  // artificial contact patch used when landing on the floor of a shop.
  helper.root.traverse((node) => {
    if (node instanceof Mesh && isContact(node.material)) node.visible = false
  })
  pivot.scale.setScalar(0.543)
  const rise = new Vector3()
  const perch = new Vector3(-1.266, 2.31, 0.369)
  const left = new Vector3(-1.963, 1.781, 0.83)
  const right = new Vector3(1.963, 1.781, 0.83)
  const seed = new Vector3(0, 0.884, 0.904)
  function arc(point: Vector3, from: Vector3, to: Vector3, t: number, height: number) {
    const u = smooth(t, 0, 1)
    const q = Math.sin(Math.PI * u)
    point.lerpVectors(from, to, u)
    point.y += q * height
    point.z -= q * 0.191
    return q
  }
  function trace(point: Vector3, t: number) {
    if (t <= leftTouch) return -arc(point, rise, left, t / leftTouch, 0.089)
    else if (t <= rightTouch)
      return arc(point, left, right, (t - leftTouch) / (rightTouch - leftTouch), 0.618)
    else if (t <= deposit) return -arc(point, right, seed, (t - rightTouch) / (deposit - rightTouch), 0.307)
    else return -arc(point, seed, rise, (t - deposit) / 0.555, 0.422)
  }
  function move(time: number, t: number) {
    rise.set(
      perch.x + Math.sin(time * 1.91) * 0.074,
      perch.y + Math.sin(time * 3.27) * 0.091,
      perch.z + Math.cos(time * 2.13) * 0.084,
    )
    const bank = trace(pivot.position, t)
    const work = Math.max(wake(t, leftTouch), wake(t, rightTouch), wake(t, deposit))
    const yaw =
      0.59 -
      1.43 * smooth(t, 0, 0.192) +
      1.79 * smooth(t, leftTouch, 0.39) -
      1.77 * smooth(t, rightTouch, 0.924) +
      1.41 * smooth(t, 1.262, 1.62)
    helper.pose({ x: 0, y: 0, z: 0, yaw, phase: 'idle', flower: null, target: null, progress: 0 }, time)
    helper.root.position.set(Math.sin(yaw) * 0.575, -0.531, Math.cos(yaw) * 0.575)
    pivot.rotation.set(work * 0.252, 0, -0.214 * bank + 0.061 * Math.cos(time * 2.42))
  }
  return { move, decorate: helper.decorate, trace }
}

function sparkle(parent: Group, colour: number) {
  const star = group(parent)
  star.rotation.x = -0.36
  ball(star, colour, 0, 0, 0, 0.025, 0.107, 0.022)
  ball(star, colour, 0, 0, 0, 0.074, 0.024, 0.022)
  return star
}

function pollen(parent: Group, side: number, trace: ReturnType<typeof flight>['trace']) {
  const origin = new Vector3(2.2 * side, 1.47, 0.351)
  const seed = new Vector3(0, 0.304, 0.539)
  const centre = new Vector3()
  const touch = side < 0 ? leftTouch : rightTouch
  const grains = Array.from({ length: 15 }, () => ball(parent, 0xfff0a3, 0, 0, 0, 0.05, 0.05, 0.05))
  function tint(id: number) {
    const paint = mat(tints[(id >> 1) & 3])
    grains.forEach((g, i) => {
      if (i % 3 !== 2) g.material = paint
    })
  }
  function move(t: number) {
    grains.forEach((g, i) => {
      // Sample an earlier point on the curved flight, not an earlier frame.
      // At low frame rates the pollen still follows the bee to the sprout.
      const sample = t - i * 0.012
      const age = sample - touch
      const scale = smooth(age, -0.023, 0.065) - smooth(sample, deposit + 0.054, deposit + 0.162)
      g.visible = scale > 0
      if (!g.visible) return
      const caught = smooth(age, 0, 0.154)
      const falling = smooth(sample, deposit - 0.107, deposit + 0.118)
      trace(centre, sample)
      centre.x += side * 0.169
      centre.y -= 0.231
      centre.z += 0.153
      centre.lerp(origin, 1 - caught).lerp(seed, falling)
      const a = i * 2.4 + age * 10
      const radius = !i ? 0 : (1 - 0.56 * caught + falling * 0.6) * (0.239 + 0.106 * Math.sin(a * 2))
      g.position.set(
        centre.x + Math.cos(a) * radius,
        centre.y + Math.sin(a) * radius,
        centre.z + 0.4 * radius * Math.cos(i * 3.4),
      )
      const size = (i === 0 ? 0.119 : i % 3 === 1 ? 0.058 : 0.036) * scale
      g.scale.setScalar(size)
    })
  }
  return { tint, move }
}

function festival(parent: Group) {
  const warm = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    map: texture(128, (c) => {
      const falloff = c.createRadialGradient(64, 64, 0, 64, 64, 64)
      falloff.addColorStop(0, '#fff')
      falloff.addColorStop(0.5, 'rgba(255,255,255,0.65)')
      falloff.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = falloff
      c.fillRect(0, 0, 128, 128)
    }),
  })
  const halo = new Mesh(new PlaneGeometry(3.43, 3.43), warm)
  halo.rotation.x = -0.36
  parent.add(halo)
  const glints = [0xffe969, 0xfffcf0, 0xffffe0, 0xffd92b].map((c) => sparkle(parent, c))
  const motes = Array.from({ length: 27 }, (_, i) => {
    const paint = [0xffe125, 0xffffe8, 0xffca32][i % 3]
    return i % 2 ? sparkle(parent, paint) : ball(parent, paint, 0, 0, 0, 0.032, 0.032, 0.032)
  })
  let active = false
  function tint(id: number) {
    active = id >= 0
    warm.color.setHex(id % 2 ? 0x7affcf : 0xffca53)
  }
  function move(t: number, time: number) {
    const bloom = smooth(t, 1.304, 1.806)
    halo.visible = active && bloom > 0
    warm.opacity = 0.39 * Math.sin(bloom * Math.PI) + bloom * (0.092 + 0.016 * Math.sin(time * 2.92))
    halo.scale.setScalar(0.47 + 0.53 * bloom)
    halo.position.set(0, 0.586 + 0.771 * bloom, -0.285)
    glints.forEach((star, i) => {
      const p = time * 2.08 + i * 2.4
      const size = 0.947 * Math.max(0, Math.cos(p)) ** 4
      star.visible = active && bloom === 1 && size > 0.03
      if (!star.visible) return
      const angle = 0.63 + (i * Math.PI) / 2 + 0.26 * Math.sin(time * 1.53 + i)
      star.position.set(1.044 * Math.cos(angle), 1.84 + 0.931 * Math.sin(angle), 0.876)
      star.rotation.z = angle + time * 1.12
      star.scale.setScalar(size)
    })
    motes.forEach((m, i) => {
      const launch = 1.143 + (i % 6) * 0.087
      const p = (t - launch) / 0.562
      m.visible = p > 0 && p < 1
      if (!m.visible) return
      const a = i * 2.4 + p * 0.62
      const r = (0.183 + Math.sqrt(p) * 0.926) * (1 + 0.134 * Math.sin(i))
      const h = 0.37 + 1.24 * smooth(launch, 1.143, 1.53) + 0.67 * p
      m.position.set(Math.cos(a) * r, h + Math.sin(a) * r * 0.857, 0.89 + 0.294 * Math.cos(i))
      const size = Math.sin(p * Math.PI) * (0.751 + (i % 5) * 0.115)
      m.scale.setScalar(i % 2 ? size : size * 0.045)
      m.rotation.z = a
    })
  }
  return { tint, move }
}

export function cultivars(parent: Group) {
  const root = group(parent)
  const left = cultivar(root, -2.2, 0, 1)
  const right = cultivar(root, 2.2, 0, 1)
  const seed = cultivar(root, 0, 0.42, 1.23)
  const helper = flight(root)
  const a = pollen(root, -1, helper.trace),
    b = pollen(root, 1, helper.trace)
  const burst = festival(root)
  const upload = batch(root, true)
  let elapsed = resting
  function show(l: number, r: number, result: number, animate: boolean) {
    left.choose(l)
    right.choose(r)
    seed.choose(result)
    a.tint(l)
    b.tint(r)
    burst.tint(result)
    elapsed = animate && result >= 0 ? 0 : resting
  }
  function update(time: number, dt: number) {
    const t = (elapsed = Math.min(resting, elapsed + dt))
    left.pose(time, 1, 1, 1, wake(t, leftTouch))
    right.pose(time, 1, 1, 1, wake(t, rightTouch))
    seed.pose(time, smooth(t, 1.117, 1.62), smooth(t, 1.174, 1.581), (t - 1.293) / 0.812, 0)
    helper.move(time, t)
    a.move(t)
    b.move(t)
    burst.move(t, time)
    upload()
  }
  return { show, update, decorate: helper.decorate }
}
