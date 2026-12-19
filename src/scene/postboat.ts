import { CatmullRomCurve3, Group, SphereGeometry, Vector3 } from 'three'
import { ports, type BoatFrame } from '../mail-types'
import { smooth } from './flowers'
import { batch } from './lighting'
import { cutter, parcelModel } from './postboat-model'
import { group, part, shade } from './primitives'

const tau = Math.PI * 2
const berth = (port: number) => (port === 4 || port === 5 ? -1 : 1)
const docks = ports.map(([x, z], i) => new Vector3(x + 1.714 * berth(i), 0, z + 0.126))
const idle = (i: number) => 0.163 * berth(i)
const mix = (from: number, to: number, t: number) => from + (to - from) * t
const nearest = (a: number, b: number) => b + tau * Math.round((a - b) / tau)

// The map lines end in the centres of the islands. The actual sailing lines
// run between piers and round each headland, in either direction.
const fairways: Record<string, [number, number][]> = {
  '01': [
    [1.425, 3.664],
    [0.624, 2.911],
    [-0.596, 2.481],
  ],
  '12': [
    [-1.974, 0.995],
    [-1.951, -0.949],
  ],
  '23': [
    [-0.529, -2.262],
    [0.527, -2.734],
    [1.397, -3.513],
  ],
  '34': [[1.982, -3.404]],
  '45': [
    [1.946, -1.269],
    [2.185, 0.044],
    [1.986, 1.321],
  ],
  '05': [[1.984, 3.546]],
  '06': [[1.012, 2.455]],
  '16': [
    [-0.429, 2.047],
    [0.592, 1.625],
    [1.366, 1.014],
  ],
  '26': [
    [-0.436, -1.972],
    [0.743, -1.564],
    [1.493, -0.87],
  ],
  '36': [[1.036, -2.332]],
  '46': [[1.556, -1.254]],
  '56': [[1.491, 1.272]],
}
type Pose = { x: number; z: number; yaw: number; speed: number; turn: number }
const sample = (): Pose => ({ x: 0, z: 0, yaw: 0, speed: 0, turn: 0 })
function route(from: number, to: number) {
  const marks = fairways[String(Math.min(from, to)) + Math.max(from, to)] ?? []
  const via = marks.map(([x, z]) => new Vector3(x, 0, z))
  if (from > to) via.reverse()
  const curve = new CatmullRomCurve3([docks[from], ...via, docks[to]])
  const n = 64
  const line = curve.getSpacedPoints(n)
  let heading = idle(from)
  const angles = line.map((_, i) => {
    const b = line[Math.min(n, i + 2)],
      a = line[Math.max(0, i - 2)]
    heading = nearest(heading, Math.atan2(b.x - a.x, b.z - a.z))
    return heading
  })
  const final = nearest(heading, idle(to))
  return (pose: Pose, t: number) => {
    const f = smooth(t, 0.147, 1.111)
    const j = Math.min(n - 1, Math.floor(f * n)),
      a = f * n - j
    pose.x = mix(line[j].x, line[j + 1].x, a)
    pose.z = mix(line[j].z, line[j + 1].z, a)
    const angle = mix(angles[j], angles[j + 1], a)
    const departure = mix(idle(from), angle, smooth(t, 0.05, 0.408))
    pose.yaw = mix(departure, final, smooth(t, 0.78, 1.202))
    pose.speed = 4 * f * (1 - f)
    pose.turn =
      Math.sin(angle - pose.yaw) * 0.635 * smooth(t, 0, 0.149) * (1 - smooth(t, 0.972, 1.173)) +
      pose.speed * Math.sin(angles[Math.min(j + 5, n)] - angles[Math.max(j - 5, 0)])
    // At low speed the long bow swings wider than the beam. Leave room
    // by the quay while turning, then settle back against its outer edge.
    const clearance = 0.05 * smooth(t, 0, 0.159) * (1 - smooth(t, 1.086, 1.247))
    for (const [x, z] of ports) {
      const dx = pose.x - x,
        dz = pose.z - z
      const d = Math.hypot(dx, dz)
      if (d > 2.05) continue
      const along = (dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw)) / d
      const limit = 1.112 + clearance + Math.sqrt(0.3025 + 0.4475 * along * along)
      if (d < limit) {
        pose.x = x + (dx * limit) / d
        pose.z = z + (dz * limit) / d
      }
    }
  }
}

const foam = new SphereGeometry(1, 8, 5)
function wake(parent: Group) {
  const trail = Array.from({ length: 38 }, (_, i) => {
    const blob = part(parent, foam, i % 3 ? 0xfffef2 : 0xb1faff)
    blob.castShadow = blob.receiveShadow = false
    return blob
  })
  const past = sample()
  const contact = shade(parent, 0, 0.019, 0, 0.847, 1.131, 0.52)
  return (now: Pose, sail: ReturnType<typeof route> | null, time: number, t: number, level: number) => {
    contact.position.set(now.x, level + 0.017, now.z)
    contact.rotation.set(-Math.PI / 2, now.yaw, 0, 'YXZ')
    trail.forEach((v, i) => {
      const side = i % 2 ? 1 : -1,
        k = i >> 1
      const p = (time * 1.52 + k * 0.377) % 1
      const salt = k < 5
      const age = Math.max(0, k - 5) * 0.021
      if (!salt && sail && side === -1) sail(past, t - age)
      const here = salt || !sail ? now : past
      const strength = here.speed
      v.visible = salt || strength > 0.03
      if (!v.visible) return
      const w = side * (salt ? 0.443 + 0.206 * p : 0.373 + age * 1.604)
      const d = salt ? 0.453 - 0.982 * p : -0.563 - 0.689 * age
      const sin = Math.sin(here.yaw),
        cos = Math.cos(here.yaw)
      v.position.set(
        here.x + cos * w + sin * d,
        level + 0.021 + (salt ? 0.45 * strength * p * (1 - p) : 0),
        here.z - sin * w + cos * d,
      )
      v.rotation.y = here.yaw - side * 0.32
      const size = salt
        ? (0.031 + 0.055 * strength) * Math.sin(p * Math.PI)
        : (0.093 - age * 0.241) * strength
      v.visible = size > 0.001
      v.scale.set(size, 0.033 + size * 0.22, size * (salt ? 1.27 : 2.86))
    })
  }
}

function stars(parent: Group) {
  const sparks = Array.from({ length: 17 }, (_, i) => {
    const star = group(parent)
    for (const s of [-1, 1]) {
      const bead = part(star, foam, i % 3 ? 0xffda28 : 0xfff9d1)
      bead.scale.set(s < 0 ? 0.042 : 0.139, s > 0 ? 0.042 : 0.173, 0.032)
      bead.castShadow = bead.receiveShadow = false
    }
    return star
  })
  return (t: number, port: number, won: boolean, sent: boolean) => {
    sparks.forEach((star, i) => {
      const p = (t - 1.153 - i * 0.004) / 0.423
      star.visible = (won || (sent && i < 7)) && p > 0 && p < 1
      if (!star.visible) return
      const a = i * 2.39 + p * 0.17
      const r = won ? 0.411 + p * 1.04 : 0.239 + p * 0.544
      star.position.set(
        (won ? docks[port].x : ports[port][0] + berth(port) * 0.782) + Math.sin(a) * r,
        0.514 + 0.792 * p,
        docks[port].z + Math.cos(a) * r,
      )
      star.rotation.set(-0.94, 0, a + p * 1.79)
      star.scale.setScalar(Math.sin(Math.PI * p) * (won ? 1 : 0.72))
    })
  }
}

function rack(index: number, size: number) {
  const last = size === 3 && index === 2
  return new Vector3(
    size === 1 || last ? 0 : (index % 2 ? 1 : -1) * (index < 2 ? 0.172 : 0.153),
    0.325,
    size <= 2 ? 0.386 : index < 2 ? 0.193 : 0.503,
  )
}
const scale = (n: number) => [1, 1.45, 1.094, 0.963, 0.877][n]
function parcel(parent: Group) {
  const model = parcelModel(parent)
  const root = model.root
  const dock = new Vector3()
  let old = 0,
    current = 0,
    end = 0,
    fresh = false,
    unload = false,
    active = false,
    loadDelay = 0,
    sendDelay = 0
  let before = new Vector3(),
    seat = new Vector3(),
    after = new Vector3()
  function show(frame: BoatFrame, from: number, prev: number[], manifest: number[], slot: number) {
    active = slot < manifest.length
    root.visible = active
    if (!active) return
    const id = manifest[slot]
    model.select(id)
    const previous = prev.indexOf(id)
    fresh = previous < 0
    unload = slot >= frame.load.length
    if (!fresh) prev[previous] = -1
    old = scale(prev.length)
    current = scale(manifest.length)
    end = scale(frame.load.length)
    seat = rack(slot, manifest.length)
    after = unload ? seat : rack(slot, frame.load.length)
    before = fresh ? seat : rack(previous, prev.length)
    loadDelay = slot * 0.049
    sendDelay = Math.max(0, slot - frame.load.length) * 0.084
    const port = unload ? frame.at : from
    dock.set(ports[port][0] + berth(port) * 0.856, 0.252, ports[port][1] + 0.286)
  }
  function move(ship: Group, t: number, from: number) {
    if (!active) return
    const onboard = smooth(t, loadDelay, 0.183 + loadDelay)
    const sent = smooth(t, 1.057 + sendDelay, 1.381 + sendDelay)
    root.position
      .lerpVectors(before, seat, onboard)
      .lerp(after, sent)
      .applyQuaternion(ship.quaternion)
      .add(ship.position)
    root.quaternion.copy(ship.quaternion)
    let size = mix(mix(old, current, onboard), unload ? current : end, sent)
    const fly = fresh && onboard < 1 ? 1 - onboard : unload ? sent : 0
    if (fly > 0) {
      const lift = Math.sin(fly * Math.PI)
      if (fresh && onboard < 1) {
        root.position.x = mix(root.position.x, ports[from][0] + berth(from) * 0.856, fly)
        root.position.y = mix(root.position.y, 0.252, fly)
        root.position.z = mix(root.position.z, ports[from][1] + 0.286, fly)
      } else root.position.lerp(dock, fly)
      root.position.y += lift * 0.924
      root.position.z += lift * 0.388
      root.rotateZ(lift * 0.43)
      size = (size + lift * 0.935) * (1 - smooth(fly, 0.87, 1))
    }
    root.scale.setScalar(size)
    root.visible = size > 0.001
  }
  return { show, move }
}

export function postboat(parent: Group) {
  const root = group(parent)
  const ship = cutter(root)
  const ripple = wake(root),
    sparkle = stars(root)
  const cargo = Array.from({ length: 4 }, () => parcel(root))
  const upload = batch(root, true)
  const pose = sample()
  let frame: BoatFrame = { at: 0, crew: 0, load: [], delivered: [], won: false }
  let sail: ReturnType<typeof route> | null = null
  let from = 0,
    elapsed = 2
  let crew = ship.select(0)
  function show(next: BoatFrame, animate: boolean) {
    from = animate ? frame.at : next.at
    sail = from === next.at ? null : route(from, next.at)
    elapsed = animate ? 0 : 2
    crew = ship.select(next.crew)
    const prev = sail ? [...frame.load] : [...next.load]
    const manifest = sail ? [...next.load, ...next.delivered] : next.load
    cargo.forEach((c, i) => c.show(next, from, prev, manifest, i))
    frame = next
  }
  function update(time: number, dt: number, height = 0) {
    const t = (elapsed = Math.min(2, elapsed + dt))
    if (t >= 1.65) sail = null
    if (sail) sail(pose, t)
    else {
      pose.x = docks[frame.at].x
      pose.z = docks[frame.at].z
      pose.yaw = idle(frame.at)
      pose.speed = pose.turn = 0
    }
    const { x, z, yaw, speed, turn } = pose
    const waiting = !sail && t < 1.65 ? Math.sin((Math.PI * t) / 1.65) : 0
    const bob = Math.sin(time * 3.1)
    const pitch = 0.057 * Math.sin(time * 2.51) - speed * (0.11 + 0.034 * Math.cos(23 * time))
    ship.root.position.set(x, height + 0.028 * bob + 0.032 * speed, z)
    ship.root.rotation.set(
      pitch,
      yaw + waiting * 0.139 * Math.sin(t * 4.2),
      0.052 * bob - 0.143 * turn,
      'YXZ',
    )
    ship.flag.rotation.y = -0.434 - speed * 0.89 + 0.142 * Math.sin(time * 11)
    const happy = frame.won && t > 1.17
    const wave = frame.delivered.length ? smooth(t, 0.98, 1.27) - smooth(t, 1.46, 1.635) : 0
    const cheer = happy ? Math.max(0, Math.sin((t - 1.17) * 6.81)) : 0
    crew(
      time,
      speed,
      turn,
      wave,
      cheer,
      happy,
      waiting * 0.633 * Math.sin(t * 6.28) - 0.105 * mix(berth(from), berth(frame.at), smooth(t, 0.18, 0.81)),
    )
    for (const c of cargo) c.move(ship.root, t, from)
    ripple(pose, sail, time, t, height)
    sparkle(t, frame.at, frame.won, frame.delivered.length > 0)
    upload()
  }
  return { show, update }
}
