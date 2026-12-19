import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  type Material,
} from 'three'
import { parkPitch, parkX, parkZ, type ParkFrame } from '../park-types'
import { bevelledBlock } from './park-kit-block'
import { design, type Piece, type Shape } from './park-kit-design'
import { parkPaths } from './park-kit-paths'
import { texture } from './primitives'

const limit = 7 * 7,
  tau = Math.PI * 2
const duration = 0.37
const keys: Shape[] = ['dot', 'ball', 'drum', 'box', 'flared', 'shadow']
type Counts = Record<Shape, number>
const counts = (): Counts => ({ dot: 0, ball: 0, drum: 0, box: 0, flared: 0, shadow: 0 })
function catalog() {
  // Compute capacity against every legal combination. Even an all-flower
  // layout on a full-size canvas never needs to grow a GPU buffer.
  const max = counts()
  const models: Piece[][] = []
  for (let season = 0; season < 4; season++)
    for (let style = 0; style < 3; style++)
      for (let kind = 0; kind <= 10; kind++) {
        const recipe = design(kind, season, style)
        const size = counts()
        for (const p of recipe) max[p.shape] = Math.max(max[p.shape], ++size[p.shape])
        models.push(recipe)
      }
  return { models, max }
}

function pools(root: Group, max: Counts) {
  const pebble = new SphereGeometry(1, 8, 5)
  const clay = new MeshStandardMaterial({ roughness: 0.82 })
  function pool(geo: BufferGeometry, n: number, paint: Material = clay, cast = true) {
    const mesh = new InstancedMesh(geo, paint, n * limit)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = cast
    mesh.receiveShadow = paint === clay
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    root.add(mesh)
    return mesh
  }
  const falloff = texture(64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,.89)')
    g.addColorStop(0.52, 'rgba(255,255,255,.37)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
  const glow = pool(
    new PlaneGeometry(1, 1),
    1,
    new MeshBasicMaterial({
      color: 0xffb147,
      map: falloff,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    false,
  )
  const motes = pool(pebble, 6, clay, false)
  const shadow = pool(
    new PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    max.shadow,
    new MeshBasicMaterial({
      map: falloff,
      transparent: true,
      opacity: 0.37,
      depthWrite: false,
    }),
    false,
  )
  const solids: Record<Shape, InstancedMesh> = {
    dot: pool(pebble, max.dot, clay, false),
    ball: pool(new SphereGeometry(1, 12, 7), max.ball),
    box: pool(bevelledBlock(), max.box),
    drum: pool(new CylinderGeometry(1, 1, 1, 14), max.drum),
    flared: pool(new CylinderGeometry(0.47, 1, 1, 13), max.flared),
    shadow,
  }
  // Allocate the colour attributes before the first draw, even when the
  // player enters an empty park. No new shader variant on the first edit.
  const white = new Color()
  for (const m of [motes, ...Object.values(solids)]) m.setColorAt(0, white)
  return { solids, glow, motes }
}
function flush(mesh: InstancedMesh, repaint: boolean, start = 0, end = mesh.count) {
  if (end <= start) return
  const matrices = mesh.instanceMatrix
  // A second edit may arrive before the first draw. Keep the union of
  // pending ranges, then upload only the settling objects on later frames.
  const pending = matrices.updateRanges[0]
  if (pending) {
    const last = Math.max(pending.start + pending.count, 16 * end)
    pending.start = Math.min(pending.start, 16 * start)
    pending.count = last - pending.start
  } else matrices.addUpdateRange(16 * start, 16 * (end - start))
  matrices.needsUpdate = true
  if (repaint && mesh.instanceColor) {
    const colors = mesh.instanceColor
    colors.clearUpdateRanges()
    colors.addUpdateRange(0, 3 * mesh.count)
    colors.needsUpdate = true
  }
}

function tile() {
  return {
    model: -1,
    kind: 0,
    turn: 0,
    elapsed: duration,
    placement: new Matrix4(),
    origin: new Matrix4(),
    base: counts(),
  }
}
type Tile = ReturnType<typeof tile>

function moving(motes: InstancedMesh, glow: InstancedMesh) {
  const color = new Color(),
    shape = new Matrix4(),
    heading = new Matrix4(),
    out = new Matrix4()
  const billboard = new Matrix4().makeRotationX(-parkPitch)
  let paint = false
  function dot(parent: Matrix4, c: number, x: number, y: number, z: number, r: number, h = r, d = r) {
    shape.makeScale(r, h, d).setPosition(x, y, z)
    motes.setMatrixAt(motes.count, out.multiplyMatrices(parent, shape))
    if (paint) motes.setColorAt(motes.count, color.setHex(c))
    motes.count++
  }
  return function update(slot: Tile, time: number, repaint: boolean) {
    paint = repaint
    switch (slot.kind) {
      case 5: {
        const a = time * 1.6
        const x = 0.136 + Math.sin(a) * 0.115
        const z = 0.245 * Math.cos(a)
        heading
          .makeRotationY(Math.atan2(0.245 * Math.sin(a), 0.115 * Math.cos(a)))
          .setPosition(x, 0.119, z)
          .premultiply(slot.placement)
        dot(heading, 0xff8844, 0, 0, 0, 0.105, 0.036, 0.065)
        dot(heading, 0xfff9ba, 0, 0.024, 0, 0.03, 0.022, 0.059)
        dot(heading, 0xff9f61, -0.104, 0, 0.016 * Math.sin(a * 7), 0.042, 0.025, 0.047)
        for (let i = 0; i < 2; i++)
          dot(
            slot.placement,
            0xafebff,
            0.143 + i * 0.154,
            0.137,
            -0.147,
            0.091 + 0.061 * Math.cos(time * 3 + i),
            0.016,
            0.031,
          )
        break
      }
      case 6: {
        // Face the camera even when the lamp itself has been turned.
        const el = slot.placement.elements
        const size = (1.285 + Math.sin(time * 2.7) * 0.069) * el[5]
        shape.makeScale(size, size, size).multiply(billboard)
        shape.setPosition(el[12], el[13] + 1.266 * el[5], el[14] + 0.208 * el[5])
        glow.setMatrixAt(glow.count++, shape)
        break
      }
      case 7: {
        for (let i = 0; i < 2; i++) {
          const t = (time * 0.687 + i * 0.5) % 1
          const r = 0.052 * Math.sin(Math.PI * t)
          dot(
            slot.placement,
            0xfff5dc,
            0.223 + 0.065 * Math.sin(t * 5),
            0.67 + t * 0.447,
            0.294 + 0.091 * t,
            r,
            r * 1.165,
            r,
          )
        }
        break
      }
      case 9: {
        for (let i = 0; i < 6; i++) {
          const t = (time * 1.263 + i * 0.655) % 1
          const a = (i * tau) / 6
          const r = 0.093 + 0.345 * t
          const y = 0.876 + 0.341 * t - 0.954 * t * t
          dot(
            slot.placement,
            i % 2 ? 0xa8efff : 0x7be6fc,
            r * Math.cos(a),
            y,
            r * Math.sin(a),
            0.046,
            0.072,
            0.046,
          )
        }
        break
      }
      case 10: {
        const a = time * 2.19,
          x = 0.542 * Math.cos(a),
          z = 0.536 * Math.sin(a)
        const y = 0.976 + 0.103 * Math.sin(a * 1.71)
        heading
          .makeRotationY(-a - Math.PI / 2)
          .setPosition(x, y, z)
          .premultiply(slot.placement)
        dot(heading, 0xffc62c, 0, 0, 0, 0.114, 0.092, 0.084)
        dot(heading, 0x542a2f, 0, 0, 0, 0.043, 0.096, 0.088)
        dot(heading, 0x543225, 0.077, 0, 0, 0.064)
        const flap = 0.034 * Math.sin(time * 32)
        dot(heading, 0xfff4e3, -0.05, 0.066 + flap, 0.073, 0.061, 0.043, 0.084)
        dot(heading, 0xfff4e3, -0.05, 0.066 + flap, -0.073, 0.061, 0.043, 0.084)
      }
    }
  }
}

export function parkKit(root: Group) {
  const paths = parkPaths(root, limit)
  const { models, max } = catalog()
  const { solids, glow, motes } = pools(root, max)
  const animate = moving(motes, glow)
  const tiles = Array.from({ length: limit }, tile)
  const cursor = counts(),
    color = new Color(),
    transform = new Matrix4()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let index = -1,
    count = 0,
    repaint = true,
    frozen = false
  function place(t: Tile, build: boolean) {
    if (t.elapsed >= duration) t.placement.copy(t.origin)
    else {
      const k = t.elapsed / duration
      const spring = Math.exp(-4.64 * k) * Math.cos(8 * k) * (1 - k)
      const width = 1 - 0.386 * spring
      const height = 1 - 0.696 * spring
      transform.makeScale(width, height, width)
      t.placement.multiplyMatrices(t.origin, transform)
    }
    for (const key of keys) {
      if (build) t.base[key] = solids[key].count
      cursor[key] = t.base[key]
    }
    for (const p of models[t.model]) {
      const m = solids[p.shape]
      const at = cursor[p.shape]++
      m.setMatrixAt(at, transform.multiplyMatrices(t.placement, p.local))
      if (build) {
        m.setColorAt(at, color.setHex(p.paint))
        m.count++
      }
    }
    if (!build) for (const key of keys) flush(solids[key], false, t.base[key], cursor[key])
  }
  function update(time: number, dt: number) {
    const freeze = reduced.matches
    if (freeze && frozen && !repaint) return
    frozen = freeze
    glow.count = motes.count = 0
    for (let i = 0; i < count; i++) {
      const t = tiles[i]
      if (!t.kind) continue
      if (t.elapsed < duration && (dt > 0 || freeze)) {
        t.elapsed = freeze ? duration : Math.min(duration, t.elapsed + dt)
        place(t, false)
      }
      if (t.kind >= 5) animate(t, (freeze ? 0 : time) + i * 0.768, repaint)
    }
    flush(motes, repaint)
    flush(glow, false)
    repaint = false
  }
  function show(frame: ParkFrame) {
    const { w, h, cells, season } = frame
    const reset = index !== frame.index || cells.length !== count
    index = frame.index
    count = cells.length
    let dirty = reset
    for (let i = 0; i < count; i++) {
      const slot = tiles[i],
        c = cells[i]
      const model = (season * 3 + c.style) * 11 + c.kind
      if (!reset && model === slot.model && slot.turn === c.turn) continue
      dirty = true
      slot.model = model
      slot.kind = c.kind
      slot.turn = c.turn
      slot.elapsed = !reset && i === frame.changed && !reduced.matches ? 0 : duration
      const z = parkZ(i, w, h) + (c.kind === 3 ? 0.135 : c.kind === 6 ? 0.106 : 0)
      slot.origin.makeRotationY((-c.turn * Math.PI) / 2).setPosition(parkX(i, w), 0, z)
    }
    if (!dirty) return
    repaint = true
    paths(frame)
    for (const key of keys) solids[key].count = 0
    for (let i = 0; i < count; i++) if (tiles[i].kind) place(tiles[i], true)
    for (const key of keys) flush(solids[key], true)
  }
  return { show, update }
}
