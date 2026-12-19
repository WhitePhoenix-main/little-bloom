import { Group, Vector3 } from 'three'
import { actor } from './craft-cast-actor'
import {
  bark,
  bench,
  block,
  coral,
  cream,
  dot,
  green,
  padX,
  padZ,
  plum,
  products,
  ring,
  sea,
  sides,
  sun,
  surface,
  wood,
} from './craft-cast-props'
import { smooth } from './flowers'
import { batch } from './lighting'
import { group, rod } from './primitives'

function toolRack(parent: Group) {
  const grip = group(parent)
  const [shears, brush, shuttle, paddle, dipper, hammer] = Array.from({ length: 6 }, () => group(grip))
  const blades = sides.map((s) => {
    const blade = group(shears, 0.147, 0, 0)
    ring(blade, coral, -0.183, 0, 0, 0.117)
    dot(blade, 0xbeeaff, 0.101, 0, 0.017 * s, 0.314, 0.048, 0.045)
    return blade
  })
  dot(shears, sun, 0.132, 0, 0.057, 0.063)
  rod(brush, 0x265cc5, [-0.27, 0, 0], [0.364, 0, 0], 0.052)
  rod(brush, sun, [0.302, 0, 0], [0.448, 0, 0], 0.073)
  dot(brush, cream, 0.511, 0, 0, 0.153, 0.088, 0.082)
  dot(brush, plum, 0.61, 0, 0, 0.089, 0.057, 0.062)
  dot(shuttle, bark, 0.102, 0, 0, 0.396, 0.102, 0.117)
  for (const i of [0, 1, 2])
    dot(shuttle, i === 1 ? cream : coral, 0.104 + 0.066 * i, 0, 0, 0.061, 0.116, 0.127)
  rod(paddle, wood, [-0.164, 0, 0], [0.331, 0, 0], 0.061)
  dot(paddle, 0xe37236, 0.403, 0, 0, 0.213, 0.115, 0.08)
  rod(dipper, bark, [-0.174, 0, 0], [0.486, 0, 0], 0.053)
  dot(dipper, sea, 0.525, 0, 0, 0.146, 0.119, 0.149)
  dot(dipper, sun, 0.531, 0.088, 0, 0.117, 0.061, 0.116)
  rod(hammer, bark, [-0.161, 0, 0], [0.489, 0, 0], 0.063)
  block(hammer, wood, 0.479, 0, 0, 0.196, 0.404, 0.22)
  for (const s of sides) block(hammer, 0x377da4, 0.479, 0.173 * s, 0, 0.225, 0.082, 0.241)
  return (station: number, at: Vector3, angle: number, stroke: number, busy: number, release: number) => {
    grip.children.forEach((v, i) => (v.visible = i === station))
    grip.position.copy(at)
    grip.rotation.set(-0.56 + 0.38 * busy, -0.121, angle, 'YXZ')
    const putDown = smooth(release, 0, 0.133)
    grip.position.x += (-1.026 - grip.position.x) * putDown
    grip.position.y += (0.844 - grip.position.y) * putDown
    grip.position.z += (1.169 - grip.position.z) * putDown
    grip.rotation.x += (-1.571 - grip.rotation.x) * putDown
    grip.rotation.z += (-1.031 - grip.rotation.z) * putDown
    blades.forEach((blade, i) => (blade.rotation.z = sides[i] * (0.411 - 0.357 * stroke * busy)))
  }
}

function sparkles(parent: Group) {
  const accents = [green, plum, coral, 0x377efe, sun, wood]
  const sparks = Array.from({ length: 12 }, (_, i) => {
    const star = group(parent)
    for (const s of sides) {
      const ray = dot(
        star,
        i % 2 ? sun : cream,
        0,
        0,
        0,
        s === 1 ? 0.033 : 0.11,
        s === 1 ? 0.147 : 0.036,
        0.035,
      )
      ray.castShadow = ray.receiveShadow = false
    }
    return star
  })
  const chips = accents.map((c) =>
    Array.from({ length: 6 }, (_, i) => dot(parent, i % 2 ? c : cream, 0, 0, 0, 0.049, 0.097, 0.046)),
  )
  return (t: number, station: number, gift: boolean) => {
    chips.forEach((family, n) =>
      family.forEach((chip, i) => {
        const p = (t - 0.167 - (i % 3) * 0.035 - 0.19 * Math.floor(i / 3)) / 0.294
        chip.visible = !gift && station === n && p > 0 && p < 1
        if (!chip.visible) return
        const a = i * 2.39
        chip.position.set(
          padX + Math.cos(a) * p * 0.52,
          surface + 0.09 + 2 * p * (1 - p),
          padZ + Math.sin(a) * p * 0.46,
        )
        chip.rotation.set(3.12 * p, a, 5.25 * p + a)
      }),
    )
    sparks.forEach((star, i) => {
      const p = (t - (gift ? 0.71 : 0.37) - i * 0.012) / (gift ? 0.695 : 0.382)
      star.visible = (gift || i < 7) && p > 0 && p < 1
      if (!star.visible) return
      const a = i * 2.39 + p * 0.45
      const r = gift ? 0.869 + 0.738 * p : 0.246 + 0.544 * p
      star.position.set(
        (gift ? 0.522 : padX) + Math.cos(a) * r,
        (gift ? 1.339 : 1.074) + p * 0.615,
        (gift ? 0.576 : padZ) + Math.sin(a) * r,
      )
      star.rotation.set(-0.79, 0, a + p * 1.854)
      star.scale.setScalar(Math.sin(p * Math.PI) * (gift ? 1.3 : 1.023))
    })
  }
}

// A different sweep of the working paw for each trade. Contact with the
// mat is timed with the closing shears, the hammer head or the brush tip.
function workPose(station: number, p: number, stroke: number, hand: Vector3) {
  switch (station) {
    case 0:
      hand.set(-0.608, 1.083 - 0.062 * stroke, 1.267)
      return -0.149
    case 1:
      hand.set(-0.724, 1.174, 1.156 + Math.cos(p) * 0.189)
      return -0.427 + 0.043 * stroke
    case 2:
      hand.set(-0.661 + 0.216 * Math.sin(p), 1.031, 1.238)
      return -0.183
    case 3:
      hand.set(-0.64 + 0.067 * stroke, 1.105, 1.117)
      return -0.38
    case 4:
      hand.set(-0.659, 1.066 + 0.215 * stroke, 1.244)
      return -0.162 - 0.729 * stroke
    default:
      hand.set(-0.685, 1.16 - 0.05 * stroke, 1.148)
      return 0.799 - 0.97 * stroke
  }
}

const rest = 2
const duration = 1.55
const ready = new Vector3(padX, surface, padZ)
const handover = new Vector3(0.055, 1.069, 1.126)
const received = new Vector3(0.584, 0.984, 0.956)

export function craftCast(parent: Group) {
  const root = group(parent)
  const shadow = bench(root)
  const artisan = actor(root, -1)
  const guests = Array.from({ length: 6 }, (_, i) => actor(root, i))
  const goods = products(root)
  const tools = toolRack(root)
  const flash = sparkles(root)
  const upload = batch(root, true)
  const paw = new Vector3(),
    target = new Vector3()
  let selected = 0,
    station = 0,
    hero = -1,
    choice = -1,
    requested = 0,
    nextChoice = -1
  let elapsed = rest,
    entered = rest,
    gift = false,
    item = -1
  function clear() {
    item = -1
    elapsed = rest
    gift = false
    station = selected
  }
  function arrive() {
    if (hero !== requested || station !== selected) clear()
    if (hero !== requested) {
      hero = requested
      entered = 0
      guests.forEach((v, i) => (v.root.visible = i === hero))
    }
    choice = nextChoice
  }
  const playing = () => elapsed < (gift ? duration : 0.85)
  function show(guest: number, shop: number, branch: number) {
    requested = guest
    nextChoice = branch
    selected = shop
    // Do not hand a finished order to the following customer if the
    // profile already points to the next chapter.
    if (!playing()) arrive()
  }
  function work(shop: number, product: number) {
    selected = shop
    arrive()
    item = product
    elapsed = 0
    gift = false
  }
  function deliver(product: number) {
    arrive()
    item = product
    elapsed = 0
    gift = true
  }
  function toGrip(x: number, y: number, z: number, weight: number) {
    target.set(x, y, z).add(goods.root.position)
    paw.lerp(target, weight)
  }
  function update(time: number, dt: number) {
    elapsed = Math.min(rest, elapsed + dt)
    if (!playing()) arrive()
    const t = elapsed
    const visitor = guests[hero]
    entered = Math.min(rest, entered + dt)
    const breath = Math.sin(time * 2.68)
    const busy = gift ? 0 : smooth(t, 0, 0.121) - smooth(t, 0.389, 0.685)
    const p = (t - 0.068) * Math.PI * 10
    const stroke = (1 - Math.cos(p)) * 0.5
    const showing = gift ? smooth(t, 0.714, 0.918) - smooth(t, 1.208, 1.55) : 0
    const cheer = gift ? smooth(t, 0.661, 0.848) - smooth(t, 1.161, 1.478) : 0
    const reach = gift ? smooth(t, 0.312, 0.563) : 0
    const give = gift ? smooth(t, 0.104, 0.266) - smooth(t, 0.642, 0.881) : 0
    const hold = gift ? smooth(t, 0.23, 0.588) : 0
    const greet = gift ? 0 : smooth(entered, 0.06, 0.27) - smooth(entered, 0.46, 0.74)
    const lean = gift ? 0 : smooth(t, 0.117, 0.492) - smooth(t, 0.548, 0.917)
    artisan.animate(time, busy * (0.735 + 0.265 * stroke) + 0.6 * give, cheer, cheer, -1, rest)
    visitor.animate(time, 0.533 * lean + 0.593 * (reach - showing), showing, greet, choice, entered)
    const model = goods.root
    model.visible = item >= 0
    goods.use(item)
    shadow.visible = item >= 0 && (gift ? t < 0.46 : t > 0.341)
    model.position.copy(ready)
    if (gift) {
      const take = smooth(t, 0.624, 1.069)
      model.position.lerp(handover, reach).lerp(received, take)
      model.position.y += 0.31 * showing + 0.081 * hold + 0.02 * breath * take
      model.rotation.set(-0.169 * take, -0.214 + take * 0.541, 0.078 * showing)
      model.scale.setScalar(1 - 0.133 * take)
    } else {
      const bloom = smooth(t, 0.272, 0.561)
      model.visible &&= bloom > 0.0001
      model.scale.setScalar(bloom + 0.122 * Math.sin(Math.PI * smooth(t, 0.51, 0.822)))
      const spin = station === 3 ? Math.PI * 4 : 1.06
      model.rotation.set(0, -0.214 - spin * (1 - smooth(t, 0.247, 0.787)), 0)
    }

    // Both sets of paws track the same point during the brief overlap.
    // The guest lifts the object only once the bear has let go.
    const angle = workPose(station, p, stroke, target)
    paw.set(-1.166, 1.019 + 0.026 * breath + 0.45 * cheer, 0.791).lerp(target, busy)
    tools(station, paw, 0.649 + (angle - 0.649) * busy, stroke, busy, gift ? t : 0)
    toGrip(-0.285, 0.137, 0.04, give)
    artisan.left(paw)
    paw.set(-0.469, 1.016 + 0.022 * breath + 0.377 * cheer, 0.731 + 0.147 * busy)
    toGrip(0.096, 0.117, -0.208, give)
    artisan.right(paw)
    paw.set(0.49, 1.015 + 0.01 * breath, 0.726)
    toGrip(-0.094, 0.157, 0.186, hold)
    visitor.left(paw)
    paw.set(1.307 + 0.151 * greet * Math.sin(entered * 26), 0.931 + 0.62 * greet + 0.015 * breath, 0.582)
    toGrip(0.248, 0.137, -0.047, hold)
    visitor.right(paw)
    flash(t, station, gift)
    upload()
  }
  return { show, work, deliver, clear, update }
}
