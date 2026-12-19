import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three'
import { cellSize, parkX, parkZ, type ParkFrame } from '../park-types'

const extent = cellSize / 2
const radius = 0.465
const sand = [0xffdc98, 0xf2bc95, 0xcac9ec].map((t) => new Color(t))

// Walk around the junction in the XZ plane starting at +X. Each quadrant
// contributes either a cap, a straight bank, or a concave fillet.
type Point = [number, number]
function outline(mask: number) {
  const points: Point[] = []
  for (let side = 0; side < 4; side++) {
    const here = mask & (1 << side),
      next = mask & (1 << ((side + 1) % 4))
    function add(a: number, b: number) {
      if (side === 0) points.push([a, b])
      if (side === 1) points.push([-b, a])
      if (side === 2) points.push([-a, -b])
      if (side === 3) points.push([b, -a])
    }
    if (!here && !next) {
      for (let i = 0; i < 5; i++) {
        const t = (i * Math.PI) / 10
        add(radius * Math.cos(t), radius * Math.sin(t))
      }
    } else {
      add(here ? extent : radius, 0)
      if (here) add(extent, radius)
      if (here && next) {
        const r = 0.145
        for (let i = 0; i <= 4; i++) {
          const t = (i * Math.PI) / 8
          add(radius + r * (1 - Math.sin(t)), radius + r * (1 - Math.cos(t)))
        }
      }
      if (next) add(radius, extent)
    }
  }
  return points
}

function joinMask(frame: ParkFrame, i: number) {
  const { w, cells, terrain } = frame
  const joins = (k: number, axis: number) => {
    const next = cells[k]
    return (
      terrain[k] === 'G' ||
      terrain[k] === 'S' ||
      next?.kind === 1 ||
      (next?.kind === 8 && next.turn % 2 === axis)
    )
  }
  return (
    Number(i % w < w - 1 && joins(i + 1, 1)) +
    2 * Number(joins(i + w, 0)) +
    4 * Number(i % w > 0 && joins(i - 1, 1)) +
    8 * Number(joins(i - w, 0))
  )
}

// A single, pre-sized ribbon buffer for every road in the park. The edge
// coincides with the gate's approach and meets the first bridge plank.
export function parkPaths(root: Group, maxCells: number) {
  const shapes = Array.from({ length: 16 }, (_, i) => outline(i))
  const points = Math.max(...shapes.map((shape) => shape.length))
  const capacity = (1 + points * 2) * maxCells
  const mesh = new BufferGeometry()
  const attrib = () => new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
  const position = attrib(),
    normal = attrib(),
    color = attrib()
  const triangles = new BufferAttribute(new Uint16Array(points * 9 * maxCells), 1).setUsage(DynamicDrawUsage)
  mesh.setAttribute('position', position)
  mesh.setAttribute('normal', normal)
  mesh.setAttribute('color', color)
  mesh.setIndex(triangles)
  mesh.setDrawRange(0, 0)
  const road = new Mesh(mesh, new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }))
  road.frustumCulled = false
  road.receiveShadow = true
  root.add(road)
  const masks = new Int8Array(maxCells).fill(-1)
  let prevW = -1,
    prevH = -1
  return (frame: ParkFrame) => {
    const { w, h, cells } = frame
    let dirty = prevW !== w || prevH !== h
    for (let i = 0; i < cells.length; i++) {
      const next = cells[i].kind === 1 ? joinMask(frame, i) + 16 * cells[i].style : -1
      if (next !== masks[i]) dirty = true
      masks[i] = next
    }
    if (!dirty) return
    prevW = w
    prevH = h
    let p = 0,
      k = 0
    for (let i = 0; i < cells.length; i++) {
      const mask = masks[i]
      if (mask < 0) continue
      const x = parkX(i, w),
        z = parkZ(i, w, h)
      const shade = sand[mask >> 4]
      const border = shapes[mask & 15]
      const start = p++
      position.setXYZ(start, x, 0.048, z)
      normal.setXYZ(start, 0, 1, 0)
      color.setXYZ(start, shade.r, shade.g, shade.b)
      for (let j = 0; j < border.length; j++) {
        const [a, b] = border[j]
        const edgeX = Math.abs(a) === extent,
          edgeZ = Math.abs(b) === extent
        const dx = edgeX ? 0 : Math.sign(a),
          dz = edgeZ ? 0 : Math.sign(b)
        const top = p,
          base = top + 1,
          nxt = start + 1 + 2 * ((j + 1) % border.length)
        position.setXYZ(top, x + a, 0.048, z + b)
        position.setXYZ(base, x + a + dx * 0.032, -0.023, z + b + dz * 0.032)
        color.setXYZ(top, shade.r, shade.g, shade.b)
        color.setXYZ(base, 0.79 * shade.r, 0.68 * shade.g, 0.61 * shade.b)
        normal.setXYZ(top, 0, 1, 0)
        normal.setXYZ(base, dx, 0.32, dz)
        triangles.setXYZ(k, start, nxt, top)
        triangles.setXYZ(k + 3, top, nxt, base)
        triangles.setXYZ(k + 6, base, nxt, nxt + 1)
        p += 2
        k += 9
      }
    }
    mesh.setDrawRange(0, k)
    for (const a of [position, color, normal, triangles]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, a === triangles ? k : p * 3)
      a.needsUpdate = true
    }
  }
}
