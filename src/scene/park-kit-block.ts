import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

// Most beams are only a few pixels wide. Three vertices per corner give
// smooth bevels with 44 triangles, including the eight cut corners.
export function bevelledBlock() {
  const points: Vector3[] = [],
    normals: number[] = [],
    indices: number[] = []
  for (let corner = 0; corner < 8; corner++) {
    const sign = new Vector3(corner & 1 ? 1 : -1, corner & 2 ? 1 : -1, corner & 4 ? 1 : -1)
    for (let axis = 0; axis < 3; axis++) {
      points.push(new Vector3(0.375, 0.375, 0.375).setComponent(axis, 0.5).multiply(sign))
      normals.push(...new Vector3().setComponent(axis, sign.getComponent(axis)).toArray())
    }
  }
  const u = new Vector3(),
    v = new Vector3()
  function face(i: number, j: number, k: number, l?: number) {
    const outward =
      u.subVectors(points[j], points[i]).cross(v.subVectors(points[k], points[i])).dot(points[i]) > 0
    indices.push(i, outward ? j : k, outward ? k : j)
    if (l !== undefined) indices.push(i, outward ? k : l, outward ? l : k)
  }
  for (let corner = 0; corner < 8; corner++) {
    const base = 3 * corner
    face(base, base + 1, base + 2)
    for (let axis = 0; axis < 3; axis++) {
      const a = (axis + 1) % 3,
        b = (axis + 2) % 3
      if (!(corner & (1 << axis))) {
        const end = base + 3 * (1 << axis)
        face(base + a, base + b, end + b, end + a)
      }
      if (corner === 0 || corner === 1 << axis) {
        const i = base + axis,
          j = i + 3 * (1 << a),
          l = i + 3 * (1 << b)
        face(i, j, j + l - i, l)
      }
    }
  }
  const geo = new BufferGeometry().setFromPoints(points)
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geo.setIndex(indices)
  return geo
}
