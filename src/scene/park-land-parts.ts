import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { bevelledBlock } from './park-kit-block'
import { mat } from './primitives'

export const cream = 0xfff0cc,
  mint = 0x13ba9e,
  coral = 0xf7525c,
  walnut = 0xb46632,
  pine = 0xeaa454,
  honey = 0xffb019,
  ice = 0xe9f9ff
export const tau = Math.PI * 2

// Foliage and buildings are submitted once per geometry, including the
// changes between seasons. A cell edit does not touch any of these buffers.
function instances(
  root: Group,
  geometry: BufferGeometry,
  count: number,
  kind: 'main' | 'detail' | 'animated' = 'main',
) {
  const paint = mat(0xffffff)
  const mesh = new InstancedMesh(geometry, paint, count)
  const moving = kind === 'animated'
  mesh.frustumCulled = false
  mesh.castShadow = kind === 'main'
  mesh.receiveShadow = !moving
  root.add(mesh)
  const color = new Color()
  const matrix = new Matrix4()
  const angles = new Euler()
  const rot = new Quaternion()
  const position = new Vector3()
  const size = new Vector3()
  mesh.count = 0
  mesh.setColorAt(0, color)
  if (moving) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
  }
  function add(
    c: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    tilt = 0,
    spin = 0,
    roll = 0,
  ) {
    if (mesh.count >= count) throw new Error('Park scenery capacity')
    matrix.compose(
      position.set(x, y, z),
      rot.setFromEuler(angles.set(tilt, spin, roll, 'YXZ')),
      size.set(rx, ry, rz),
    )
    mesh.setMatrixAt(mesh.count, matrix)
    mesh.setColorAt(mesh.count++, color.setHex(c))
  }
  return {
    add,
    clear() {
      mesh.count = 0
    },
    flush() {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) return
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    },
  }
}

export function builders(root: Group) {
  const ball = instances(root, new SphereGeometry(1, 12, 8), 300)
  const tiny = instances(root, new SphereGeometry(1, 7, 5), 700, 'detail')
  const timber = instances(root, bevelledBlock(), 310)
  const motion = instances(root, new SphereGeometry(1, 6, 4), 156, 'animated')
  const set = [ball, tiny, timber]
  return {
    ball: ball.add,
    bead: tiny.add,
    box: timber.add,
    motion,
    reset() {
      for (const part of set) part.clear()
    },
    finish() {
      for (const part of set) part.flush()
    },
  }
}
export type Builders = ReturnType<typeof builders>
