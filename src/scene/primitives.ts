import {
  CanvasTexture,
  Color,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  CylinderGeometry,
  TorusGeometry,
  Vector3,
  RepeatWrapping,
  SRGBColorSpace,
  type Object3D,
  type ColorRepresentation,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Paint = ColorRepresentation | Material
type Point = [number, number, number]
const palette = new Map<string, MeshStandardMaterial>()
const sphere = new SphereGeometry(1, 24, 16)
const bead = new SphereGeometry(1, 12, 9)
const cylinder = new CylinderGeometry(1, 1, 1, 14)
const blocks = new Map<string, RoundedBoxGeometry>()
const rings = new Map<string, TorusGeometry>()

// Keep the full-detail mesh for restoring the high preset. Custom sculpted faces
// and transformed meshes must never be reconstructed from their parameters.
type Geometry = Mesh['geometry']
const simplified = new WeakMap<Geometry, Geometry>()
const originals = new WeakMap<Geometry, Geometry>()
const simplify = new WeakMap<Geometry, () => Geometry>()
simplify.set(sphere, () => new SphereGeometry(1, 16, 11))
simplify.set(bead, () => new SphereGeometry(1, 9, 6))
simplify.set(cylinder, () => new CylinderGeometry(1, 1, 1, 9))
export function detail(source: Geometry, compact: boolean) {
  const original = originals.get(source) ?? source
  const construct = simplify.get(original)
  if (!compact || !construct) return original
  const cached = simplified.get(original)
  if (cached) return cached
  const mesh = construct()
  originals.set(mesh, original)
  simplified.set(original, mesh)
  return mesh
}
const up = new Vector3(0, 1, 0)
export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

export function group(parent: Object3D, x = 0, y = 0, z = 0) {
  const g = new Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

export function mat(color: ColorRepresentation) {
  const key = new Color(color).getHexString()
  if (!palette.has(key)) {
    const surface = new MeshStandardMaterial({ color, roughness: 0.88 })
    surface.onBeforeCompile = (shader) => {
      // Soft fibre highlights on grazing edges turned towards the afternoon sun.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float grazing=pow(1.-clamp(normal.z,0.,1.),2.7);
        float sunward=max(0.,dot(normal,vec3(-.72,.69,.0)));
        outgoingLight+=grazing*(.07+.32*sunward)*sqrt(diffuseColor.rgb)*vec3(1.,.86,.62);
        #include <opaque_fragment>
      `,
      )
    }
    palette.set(key, surface)
  }
  return palette.get(key)!
}

export function texture(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!)
  const map = new CanvasTexture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  map.colorSpace = SRGBColorSpace
  return map
}
const grains = new Map<boolean, CanvasTexture>()
export function wood(color: ColorRepresentation, vertical = false) {
  const key = 'wood' + color + vertical
  if (!palette.has(key)) {
    if (!grains.has(vertical)) {
      grains.set(
        vertical,
        texture(512, (c) => {
          const rand = random(376)
          c.fillStyle = '#fcfaf7'
          c.fillRect(0, 0, 512, 512)
          if (vertical) {
            c.translate(512, 0)
            c.rotate(Math.PI / 2)
          }
          for (let i = 0; i < 580; i++) {
            const y = rand() * 512
            const x = rand() * 540 - 85
            c.beginPath()
            c.moveTo(x, y)
            c.bezierCurveTo(x + 55, y + rand() * 5, x + 125, y - 3, x + rand() * 340 + 140, y + rand() * 4)
            c.strokeStyle = i % 2 ? 'rgba(255,255,255,.62)' : 'rgba(181,104,46,.115)'
            c.lineWidth = 0.4 + rand() ** 3 * 5
            c.stroke()
          }
        }),
      )
    }
    palette.set(key, new MeshStandardMaterial({ color, map: grains.get(vertical), roughness: 0.8 }))
  }
  return palette.get(key)!
}
export function part(parent: Object3D, geo: Mesh['geometry'], paint: Paint, x = 0, y = 0, z = 0) {
  // Ribbons, rings and straps often have identical dimensions on multiple characters.
  if (geo instanceof TorusGeometry) {
    const { radius, tube, radialSegments, tubularSegments, arc } = geo.parameters
    const key = [radius, tube, radialSegments, tubularSegments, arc].join()
    if (!rings.has(key)) {
      rings.set(key, geo)
      simplify.set(
        geo,
        () =>
          new TorusGeometry(
            radius,
            tube,
            Math.min(7, radialSegments),
            Math.min(tubularSegments, radius > 0.3 ? 32 : 20),
            arc,
          ),
      )
    }
    geo = rings.get(key)!
  }
  const mesh = new Mesh(geo, paint instanceof Material ? paint : mat(paint))
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = !mesh.material.transparent
  parent.add(mesh)
  return mesh
}
export function ball(
  parent: Object3D,
  paint: Paint,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
) {
  const mesh = part(parent, Math.max(rx, ry, rz) > 0.185 ? sphere : bead, paint, x, y, z)
  mesh.scale.set(rx, ry, rz)
  return mesh
}
export function box(
  parent: Object3D,
  paint: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r: number,
) {
  const key = [w, h, d, r].join()
  if (!blocks.has(key)) {
    const original = new RoundedBoxGeometry(w, h, d, 3, r)
    blocks.set(key, original)
    simplify.set(original, () => new RoundedBoxGeometry(w, h, d, r > 0.106 ? 2 : 1, r))
  }
  return part(parent, blocks.get(key)!, paint, x, y, z)
}
export function rod(parent: Object3D, paint: Paint, from: Point, to: Point, r: number) {
  const a = new Vector3(...from),
    b = new Vector3(...to)
  const mesh = part(parent, cylinder, paint)
  mesh.position.addVectors(a, b).multiplyScalar(0.5)
  mesh.scale.set(r, a.distanceTo(b), r)
  mesh.quaternion.setFromUnitVectors(up, b.sub(a).normalize())
  return mesh
}
const contact = texture(96, (c) => {
  const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.38, 'rgba(255,255,255,.68)')
  g.addColorStop(0.72, 'rgba(255,255,255,.17)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 96, 96)
})
const plane = new PlaneGeometry(2, 2)
const shadows = new Map<number, MeshBasicMaterial>()
export function isContact(material: Material) {
  return material instanceof MeshBasicMaterial && material.map === contact
}
export function shade(
  parent: Object3D,
  x: number,
  y: number,
  z: number,
  rx: number,
  rz: number,
  opacity: number,
) {
  if (!shadows.has(opacity))
    shadows.set(
      opacity,
      new MeshBasicMaterial({
        color: 0x63280b,
        map: contact,
        transparent: true,
        depthWrite: false,
        opacity,
      }),
    )
  const mesh = part(parent, plane, shadows.get(opacity)!, x, y, z)
  mesh.rotation.x = -Math.PI / 2
  mesh.scale.set(rx, rz, 1)
  return mesh
}
