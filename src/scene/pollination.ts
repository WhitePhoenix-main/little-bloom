import { Group, Mesh } from 'three'
import type { TrailLevel } from '../trail-types'
import { bee } from './bee'
import { smooth } from './flowers'
import { batch } from './lighting'
import { arrow, blooms, halo, incline, models, tray, wind } from './pollination-models'
import { ball, box, group, isContact, mat, shade } from './primitives'

const leaves = [
  [0xace260, 0x9dd757],
  [0xb7e787, 0x9cd879],
  [0x93e2ac, 0x77d6a5],
  [0xb5dc74, 0xa2d26c],
  [0xd2df69, 0xbada60],
  [0x90d6ab, 0x72c8ab],
]
const syrup = 0xf07916,
  honey = 0xffef79
const visitedTile = mat(0xffbf55),
  hintTile = mat(0xffc7cf)
const tau = Math.PI * 2
const last = (path: readonly number[]) => path[path.length - 1]

function patch(parent: Group, shapes: ReturnType<typeof models>) {
  const root = group(parent)
  const turf = box(root, 0xaee561, 0, -0.125, 0, 0.962, 0.25, 0.962, 0.123)
  const glyph = group(root)
  const symbols: Record<string, Mesh> = {}
  for (const [char, form] of Object.entries(shapes.forms)) {
    const model = new Mesh(form, shapes.paint)
    model.visible = false
    model.castShadow = model.receiveShadow = true
    symbols[char] = model
    glyph.add(model)
  }
  const eddy = new Mesh(shapes.ripple, shapes.paint)
  eddy.position.y = 0.196
  root.add(eddy)
  const knot = group(root)
  ball(knot, syrup, 0, 0.046, 0, 0.184, 0.056, 0.184)
  ball(knot, honey, 0, 0.079, 0, 0.127, 0.056, 0.127)
  const bridge = group(root)
  box(bridge, syrup, 0, 0.043, 0.5, 0.303, 0.078, 1, 0.039)
  box(bridge, honey, 0, 0.079, 0.5, 0.179, 0.063, 1, 0.031)
  const shadeSpot = shade(root, 0, 0.004, 0.03, 0.5, 0.413, 0.31)
  return { root, turf, glyph, eddy, symbols, knot, bridge, shadeSpot, colour: mat(0xaee561), gathered: -100 }
}

function spark(parent: Group, colour: number) {
  const g = group(parent)
  g.rotation.x = -incline
  ball(g, colour, 0, 0, 0, 0.033, 0.106, 0.03)
  ball(g, colour, 0, 0, 0, 0.08, 0.033, 0.03)
  return g
}

function pointer(parent: Group) {
  const ring = group(parent)
  halo(ring, 0xf5347b, 0.424, 0.057)
  halo(ring, 0xfffbef, 0.429, 0.026).position.y = 0.047
  for (let i = 0; i < 4; i++) {
    const star = spark(ring, 0xfffbec)
    const a = (i * Math.PI) / 2 + Math.PI / 4
    star.position.set(Math.sin(a) * 0.467, 0.113, Math.cos(a) * 0.467)
  }
  return ring
}

function flyer(parent: Group) {
  const helper = bee()
  const pose = group(parent)
  pose.add(helper.root)
  // The shop's floor shadow is placed relative to a carried stem. The board
  // is seen from above and the bee circles about its own centre of mass.
  helper.root.traverse((node) => {
    if (node instanceof Mesh && isContact(node.material)) node.visible = false
  })
  const drop = shade(parent, 0, 0.134, 0, 0.402, 0.313, 0.43)
  let heading = 0
  function fly(
    x: number,
    z: number,
    time: number,
    dt: number,
    dx: number,
    dz: number,
    lift: number,
    scale: number,
    turn: number,
    arrival: number,
  ) {
    const idle = 0.21 * Math.sin(time * 1.87)
    heading += ((dx ? dx * 0.94 : idle) - heading) * (1 - Math.exp(-dt * 16))
    helper.pose(
      { x: 0, z: 0, y: 0, yaw: heading, phase: 'idle', flower: null, target: null, progress: 0 },
      time,
    )
    helper.root.position.set(Math.sin(heading) * 0.575, -0.531, Math.cos(heading) * 0.575)
    const height = 0.499 + lift + 0.597 * arrival
    pose.position.set(x, height, z + 0.251 + 0.088 * arrival)
    pose.rotation.set(-0.556 + dz * lift * 0.57, turn, -0.191 * heading + 0.047 * Math.sin(3 * time), 'YXZ')
    pose.scale.setScalar(Math.max(scale, 0.001) * 0.61)
    pose.visible = scale > 0.02
    drop.position.set(x, 0.139, z)
    drop.visible = pose.visible && arrival < 0.55
  }
  return { fly, decorate: helper.decorate, reset: () => (heading = 0) }
}

export function pollination(parent: Group) {
  // Allocate the largest board once. Moving between chapters only changes
  // instance data, including which of the shared sculptures a cell displays.
  const root = group(parent)
  const frame = tray(root)
  const shapes = models()
  const tiles = Array.from({ length: 36 }, () => patch(root, shapes))
  const helper = flyer(root)
  const mark = pointer(root)
  const entrance = group(root)
  halo(entrance, 0xffb019, 0.414, 0.062)
  halo(entrance, 0xfff9ab, 0.419, 0.03).position.y = 0.052
  const gust = group(root)
  arrow(gust)
  const glints = Array.from({ length: 5 }, () => spark(root, 0xffffe7))
  const dust = Array.from({ length: 24 }, (_, i) =>
    spark(root, [0xffffed, 0xffbc22, 0xffdf62, 0xffffea][i % 4]),
  )
  const upload = batch(root, true)
  let level: TrailLevel
  let finish = 0
  const route: number[] = []
  let hop: { to: number; back: boolean; portal: boolean; phase: number } | null = null
  let wonAt = -100,
    burstAt = -100,
    burstTile = 0
  const pos = (i: number) => tiles[i].root.position
  function show(next: TrailLevel, chapter: number) {
    level = next
    const { cells, size } = level
    frame(size)
    finish = cells.indexOf('H')
    route.length = 0
    hop = null
    burstAt = wonAt = -100
    helper.reset()
    tiles.forEach((tile, i) => {
      tile.root.visible = i < cells.length
      if (!tile.root.visible) return
      const col = i % size,
        row = Math.floor(i / size),
        centre = (size - 1) / 2
      tile.root.position.set(col - centre, 0, row - centre)
      tile.gathered = -100
      const char = cells[i]
      const direction = wind.indexOf(char)
      const token = direction < 0 ? char : '^'
      for (const key in tile.symbols) tile.symbols[key].visible = key === token
      tile.eddy.visible = char === 'P'
      tile.colour = mat(
        char === '#'
          ? 0x75915d
          : char === 'P'
            ? 0x62c5bc
            : direction >= 0
              ? 0x81d8cb
              : leaves[chapter][(col + row) % 2],
      )
      tile.glyph.rotation.set(
        0,
        char === '.' ? Math.sin(i * 1.16) * 0.285 : direction < 0 ? 0 : (-Math.PI * direction) / 2,
        0,
      )
    })
  }

  function move(path: readonly number[], time: number, dt: number) {
    if (!route.length) {
      // Showing a saved puzzle must not replay all previous flights and effects.
      route.push(...path)
      return
    }
    let remaining = dt
    while (remaining > 0) {
      let shared = 0
      while (shared < path.length && route[shared] === path[shared]) shared++
      const backlog = route.length + path.length - 2 * shared
      const back = shared < route.length
      const target = back ? route[route.length - 2] : path[shared]
      if (!hop) {
        if (!backlog) return
        const portal = level.cells[last(route)] === 'P' && level.cells[target] === 'P'
        hop = { to: target, back, portal, phase: 0 }
      }
      // During a fast drag still visit each corner. Shorten queued flights
      // instead of cutting through rocks or drawing across a portal.
      const speed = (hop.portal ? 3.65 : 5.86) + 10 * Math.max(0, backlog - 1)
      // Rewind an interrupted flight *before* committing its flower or exit.
      if (hop.to !== target || hop.back !== back) {
        const step = Math.min(hop.phase, remaining * speed)
        hop.phase -= step
        remaining -= step / speed
        if (hop.phase > 0) return
        hop = null
        continue
      }
      const step = Math.min(1 - hop.phase, remaining * speed)
      hop.phase += step
      remaining -= step / speed
      if (hop.phase < 1) return
      const { to } = hop
      if (back) {
        tiles[route.pop()!].gathered = -100
        burstAt = wonAt = -100
      } else {
        route.push(to)
        const contact = time - remaining
        if (blooms.includes(level.cells[to])) tiles[to].gathered = contact
        if (blooms.includes(level.cells[to]) || to === finish || hop.portal) {
          burstAt = contact
          burstTile = to
        }
        if (to === finish) wonAt = contact
      }
      hop = null
    }
  }

  function update(path: readonly number[], hint: number, time: number, dt: number) {
    move(path, time, dt)
    const { cells } = level
    const at = last(route)
    const to = hop?.to ?? at
    const won = at === finish
    const p = hop?.phase ?? 0
    const warp = hop?.portal
    const turn = warp ? p * tau : won ? smooth(time - wonAt, 0.04, 0.81) * tau : 0
    const phase = warp ? Number(p > 0.5) : smooth(p, 0, 1)
    const from = pos(at),
      dest = pos(to)
    const dx = dest.x - from.x,
      dz = dest.z - from.z
    const arc = Math.sin(p * Math.PI)
    const victory = won ? Math.sin(Math.PI * smooth(time - wonAt, 0, 0.93)) : 0
    let missing = false
    for (let i = 0; i < cells.length; i++) {
      const tile = tiles[i],
        char = cells[i]
      const index = route.indexOf(i)
      const visited = index >= 0
      const flower = blooms.includes(char)
      if (flower && !visited) missing = true
      const windCell = wind.includes(char)
      const carried = visited && (flower || char === '.' || windCell)
      const elapsed = time - tile.gathered
      tile.turf.material = hint === i ? hintTile : visited ? visitedTile : tile.colour
      tile.glyph.visible = !carried || elapsed < 0.22
      tile.shadeSpot.visible = tile.glyph.visible && char !== '.' && char !== 'S'
      if (tile.glyph.visible) {
        const pulse = i === hint ? 0.06 * Math.sin(5.1 * time) : 0
        const pop = carried ? 1 - smooth(elapsed, 0, 0.22) : 1 + pulse
        tile.glyph.scale.setScalar(char === 'P' && visited ? 0.765 : pop)
        tile.glyph.position.y = flower ? 0.019 * (1 + Math.sin(2.84 * time + i)) : char === 'P' ? 0.04 : 0
        if (flower) tile.glyph.rotation.z = 0.053 * Math.sin(time * 2.26 + i * 0.97)
      }
      if (char === 'P') {
        tile.eddy.rotation.y = time * (visited ? 0.72 : 2.31) + (warp ? p * tau : 0)
        tile.eddy.position.y = visited ? 0.202 : 0.236
        tile.eddy.scale.setScalar(visited ? 0.765 : 1)
      }
      tile.knot.visible = visited && char !== 'P'
      tile.bridge.visible = false
    }
    function connect(a: number, b: number, factor: number) {
      if (cells[a] === 'P' && cells[b] === 'P') return
      const bridge = tiles[a].bridge
      bridge.visible = factor > 0.001
      bridge.scale.z = factor
      bridge.rotation.y = Math.atan2(pos(b).x - pos(a).x, pos(b).z - pos(a).z)
    }
    for (let i = 1; i < route.length; i++)
      connect(route[i - 1], route[i], i === route.length - 1 && hop?.back ? 1 - phase : 1)
    if (hop && !hop.back) connect(at, to, phase)
    // Glints travel only along existing bridges. There is no diagonal link
    // between water lilies, even for long, winding routes.
    glints.forEach((star, i) => {
      const u = ((time * 1.68) % 7) + i * 7
      const a = route[Math.floor(u)],
        b = route[Math.floor(u) + 1]
      const t = u % 1
      star.visible = b !== undefined && tiles[a].bridge.visible && t <= tiles[a].bridge.scale.z
      if (!star.visible) return
      star.position.lerpVectors(pos(a), pos(b), t)
      star.position.y = 0.163
      star.scale.setScalar(0.35 + 0.49 * Math.sin(Math.PI * t))
    })
    mark.visible = hint >= 0
    if (mark.visible) {
      mark.position.copy(pos(hint))
      mark.position.y = 0.151 + 0.04 * Math.sin(time * 5.1)
      mark.scale.setScalar(1 + 0.052 * Math.sin(time * 5.1))
    }
    entrance.visible = !missing && hint !== finish
    if (entrance.visible) {
      entrance.position.copy(pos(finish))
      entrance.position.y = 0.077
      entrance.scale.setScalar(1 + 0.043 * Math.sin(time * 6.3))
    }
    const direction = wind.indexOf(cells[at])
    gust.visible = direction >= 0 && !hop
    if (gust.visible) {
      const angle = (-Math.PI * direction) / 2
      const offset = 0.437 + Math.sin(time * 6.2) * 0.033
      // Bring the arrow to the top of the cell and compensate the screen
      // displacement due to height. Never hide a downward exit under a paw.
      gust.position.set(
        from.x - offset * Math.sin(angle),
        0.762,
        from.z + 0.451 - (offset * Math.cos(angle)) / Math.sin(incline),
      )
      gust.rotation.y = angle
      gust.scale.setScalar(0.69)
    }
    helper.fly(
      from.x + dx * phase,
      from.z + dz * phase,
      time,
      dt,
      warp ? 0 : dx,
      warp ? 0 : dz,
      (warp ? -0.23 : 0.213) * arc + 0.286 * victory,
      warp ? Math.abs(Math.cos(Math.PI * p)) : 1,
      turn,
      won ? 1 - phase : to === finish ? phase : 0,
    )
    const age = time - burstAt
    dust.forEach((star, i) => {
      const t = (age - (i % 4) * 0.031) / (won ? 1.04 : 0.46)
      star.visible = t > 0 && t < 1 && (won || i < 9)
      if (!star.visible) return
      const origin = pos(burstTile)
      const angle = i * 2.4 + t * 0.39
      const radius = 0.19 + Math.sqrt(t) * (won ? 0.94 : 0.482)
      star.position.set(
        origin.x + Math.cos(angle) * radius,
        0.332 + Math.sin(Math.PI * t) * (won ? 1.03 : 0.42),
        origin.z + Math.sin(angle) * radius,
      )
      star.scale.setScalar((0.79 + (i % 3) * 0.245) * Math.sin(Math.PI * t))
      star.rotation.z = angle + t
    })
    upload()
  }
  return { show, update, decorate: helper.decorate }
}
