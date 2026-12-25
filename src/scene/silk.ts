import { BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, type ColorRepresentation } from 'three'
const pi = Math.PI
const tau = 2 * pi

// Each petal has volume, with a folded face, a curved spine and a softer
// colour at the tip. Adjacent sections share vertices, including both poles.
type Profile = (t: number, x: number, z: number) => [number, number, number, number, number]
export function sweep(profile: Profile, sides = 16, rows = 15) {
  const points: number[] = [],
    glaze: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= rows; i++) {
    const t = 0.5 - 0.5 * Math.cos((pi * i) / rows)
    const pole = i === 0 || i === rows
    for (let j = 0; j < (pole ? 1 : sides); j++) {
      const a = (tau * j) / sides
      const [x, y, z, tone, glint] = profile(t, pole ? 0 : Math.cos(a), pole ? 0 : Math.sin(a))
      points.push(x, y, z)
      glaze.push(tone, glint)
    }
    if (i === 0) continue
    for (let j = 0; j < sides; j++) {
      const a = (i - 2) * sides + j + 1
      const b = (i - 2) * sides + ((j + 1) % sides) + 1
      if (i === 1) indices.push(0, a + sides, b + sides)
      else if (i === rows) indices.push(a, points.length / 3 - 1, b)
      else indices.push(a, a + sides, b + sides, a, b + sides, b)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('glaze', new Float32BufferAttribute(glaze, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// The tint is per instance. The two coefficients below are the local
// pigment density and the amount of cream at a vein or translucent edge.
export function silk(colour: ColorRepresentation) {
  const material = new MeshStandardMaterial({ color: colour, roughness: 0.65 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 glaze; varying vec2 bloomTone;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bloomTone=glaze;')
    shader.fragmentShader =
      'varying vec2 bloomTone;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb*bloomTone.x, vec3(1.,.945,.84), bloomTone.y);`,
      )
  }
  return material
}

export const round = sweep(
  (t, u, v) => {
    const r = Math.sin(pi * t) ** 0.49
    const x = r * u
    return [
      x * (0.117 + 0.147 * t),
      t * 0.64,
      v * r * 0.091 + 0.063 * x * x + 0.028 * Math.sin(t * tau),
      0.59 + 0.46 * Math.sqrt(t),
      0.39 * t ** 4 + 0.044 * r * (1 + Math.cos(11 * u)),
    ]
  },
  16,
  13,
)
export const pointed = sweep(
  (t, u, v) => {
    const r = Math.sin(pi * t) ** 0.73
    const x = r * u
    return [
      x * (0.212 - 0.102 * t),
      0.708 * t,
      0.061 * r * v + 0.116 * x * x - 0.119 * t ** 3 + 0.043 * Math.sin(pi * t),
      0.48 + 0.68 * t,
      0.49 * t ** 4 + 0.114 * x * x,
    ]
  },
  12,
  12,
)
export const cup = sweep(
  (t, u, v) => {
    const r = Math.sin(pi * t) ** 0.52
    const x = u * r
    const curve = 0.413 * Math.sin(2.42 * t) + 0.12 * t + 0.078 * t ** 6
    return [
      x * (0.306 + t * 0.114),
      t * 1.014,
      curve + r * v * 0.082 - 0.153 * x * x,
      0.52 + 0.54 * Math.sqrt(t),
      0.31 * t ** 5 + 0.038 * r * (1 + Math.cos(14 * u)),
    ]
  },
  20,
  15,
)
