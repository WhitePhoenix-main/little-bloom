import { Matrix4, Object3D } from 'three'

const tan = 0xf1ad5d,
  cocoa = 0x9b5934,
  biscuit = 0xffdb94,
  cream = 0xfff1cf,
  amber = 0xffb524,
  pine = 0x365966,
  aqua = 0x3bc2d3,
  fruit = 0xf95a56
const accents = [0xf06551, 0x39b8a5, 0xa47ad6]
const soft = [0xffad81, 0xa4ebc6, 0xe6b4ff]
const leaves = [0x87ce53, 0x6abf4c, 0xed9f2d, 0x51a798]
const tau = Math.PI * 2
const sides = [-1, 1]
const pose = new Object3D()

export type Shape = 'ball' | 'dot' | 'box' | 'drum' | 'flared' | 'shadow'
export type Piece = { shape: Shape; paint: number; local: Matrix4 }

// The catalogue contains local transforms and colours only. Instanced meshes
// and vertex buffers are shared by every plot, style and orientation.
export function design(kind: number, season: number, style: number) {
  const parts: Piece[] = []
  const paint = accents[style],
    light = soft[style],
    leaf = leaves[season],
    snow = season === 3
  function add(
    shape: Shape,
    col: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    pose.position.set(x, y, z)
    pose.rotation.set(rx, ry, rz, 'YXZ')
    pose.scale.set(w, h, d)
    pose.updateMatrix()
    parts.push({ shape, paint: col, local: pose.matrix.clone() })
  }
  function orb(c: number, x: number, y: number, z: number, w: number, h = w, d = w, rx = 0, ry = 0, rz = 0) {
    add(Math.max(w, h, d) > 0.262 ? 'ball' : 'dot', c, x, y, z, w, h, d, rx, ry, rz)
  }
  function timber(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    add('box', c, x, y, z, w, h, d, rx, ry, rz)
  }
  function drum(c: number, x: number, y: number, z: number, r: number, h: number, rx = 0) {
    add('drum', c, x, y, z, r, h, r, rx)
  }
  function cap(c: number, x: number, y: number, z: number, r: number, h: number) {
    add('flared', c, x, y, z, r, h, r)
  }
  function shade(w: number, d: number) {
    add('shadow', 0x542711, 0, 0.012, 0, w, 1, d)
  }
  function flower(x: number, y: number, z: number, r: number, col: number) {
    for (let p = 0; p < 5; p++) {
      const a = (tau * p) / 5
      orb(
        col,
        x + Math.sin(a) * r * 0.58,
        y,
        z + Math.cos(a) * r * 0.58,
        r * 0.344,
        r * 0.272,
        r * 0.49,
        0,
        a,
      )
    }
    orb(amber, x, y + 0.037, z, r * 0.44, r * 0.38, r * 0.44)
  }
  function doorstep() {
    // The short chevron on the low mat indicates the public-facing side
    // even when a high backrest would otherwise hide the doorway.
    timber(paint, 0, 0.035, 0.462, 0.706, 0.075, 0.384)
    for (const side of sides) timber(cream, 0.059 * side, 0.083, 0.526, 0.18, 0.027, 0.063, 0, 0.585 * side)
  }
  function paving() {
    const col = [0xffedb5, 0xffd5a5, 0xefecff][style]
    if (style === 0) {
      orb(col, -0.184, 0.049, -0.077, 0.128, 0.018, 0.081)
      orb(col, 0.027, 0.049, -0.19, 0.079, 0.014, 0.066)
      orb(0xf7c789, 0.174, 0.049, 0.166, 0.11, 0.015, 0.065)
    } else if (style === 1) {
      for (const i of [-1, 0, 1]) timber(col, i * 0.194, 0.06, i * 0.08, 0.168, 0.034, 0.39, 0, -0.416)
    } else {
      orb(col, -0.099, 0.051, -0.109, 0.199, 0.027, 0.097)
      orb(col, 0.092, 0.051, 0.129, 0.19, 0.027, 0.104)
    }
  }
  function flowers() {
    shade(0.86, 0.78)
    timber([0xeea65b, 0xde8e58, 0xdf9362][style], 0, 0.119, 0, 1.25, 0.25, 1.08)
    timber(0x935335, 0, 0.214, 0, 1.087, 0.114, 0.927)
    const pos = [
      [-0.301, -0.18],
      [0.256, -0.23],
      [-0.205, 0.21],
      [0.294, 0.169],
    ]
    pos.forEach(([x, z], i) => {
      const h = 0.494 + 0.08 * (1 - (i % 2)) + 0.08 * Number(i === 1)
      const foliage = snow ? 0x65b884 : season === 2 ? 0x84a039 : 0x78b62a
      const bloom = [fruit, season === 2 ? 0xffbe28 : 0xfff9df, 0x9c5ddb][style]
      orb(foliage, x - 0.057, 0.334, z, 0.207, 0.108, 0.188, 0, 0, -0.338)
      orb(0x93d03e, x + 0.092, 0.383, z + 0.053, 0.084, 0.162, 0.09, 0.19, 0, -0.678)
      if (!style) {
        orb(i === 1 ? 0xff5535 : 0xff775c, x, h, z, 0.153, 0.187, 0.144, 0.204)
        for (const s of sides)
          orb(
            i === 0 ? 0xff9573 : bloom,
            x + s * 0.064,
            h + 0.022,
            z + 0.034,
            0.11,
            0.187,
            0.141,
            0.201,
            0,
            -0.139 * s,
          )
      } else if (style === 1) {
        flower(x, h - 0.039, z, 0.222, bloom)
      } else {
        for (const s of sides)
          orb(
            s === 1 ? 0xc287f2 : bloom,
            x + s * 0.063,
            h,
            z,
            0.103,
            s === 1 ? 0.186 : 0.234,
            0.105,
            -0.023,
            0,
            -0.26 * s,
          )
        orb(0xdeabfc, x - 0.11, h + 0.159, z, 0.065)
      }
    })
    if (snow) timber(0xe5faff, -0.29, 0.257, 0.47, 0.519, 0.071, 0.122)
  }
  function tree() {
    shade(0.822, 0.718)
    cap(cocoa, 0, 0.342, 0, 0.172, 0.698)
    orb(0xdb9245, 0, 0.127, 0, 0.179, 0.209, 0.179)
    const shades = [
      [0xb2d638, 0x76c439, 0xf39728, 0x5ca892],
      [0xfa94ae, 0x8acb42, 0xe26535, 0x5cb9a6],
      [0x67bd69, 0x47b57a, 0xbaa72c, 0x3f9189],
    ][style][season]
    if (style === 2) {
      for (let k = 0; k < 3; k++) {
        const r = 0.581 - 0.113 * k,
          y = 0.544 + 0.302 * k
        cap(k === 2 && !snow ? leaf : shades, 0, y, 0, r, 0.393)
        orb(shades, 0, y - 0.167, 0, r, 0.115, r)
        if (snow) cap(0xe4f6fd, 0, y + 0.091, 0, r * 0.82, 0.235)
      }
      orb(snow ? 0xf9fcff : leaf, 0, 1.28, 0, 0.202, 0.178, 0.207)
    } else {
      const blush = style === 0 ? leaf : season === 0 ? 0xffb4c3 : shades
      orb(shades, 0.153, 0.731, 0.029, 0.449, 0.456, 0.456)
      orb(blush, -0.231, 0.724, 0.139, 0.366, 0.402, 0.36)
      orb(shades, -0.16, 0.838, -0.237, 0.388, 0.369, 0.376)
      orb(blush, 0.023, 0.998, 0.066, 0.406, 0.432, 0.406)
      if (style === 1)
        for (const [x, y, z] of [
          [-0.31, 1.064, 0.26],
          [0.31, 0.942, 0.378],
          [0.194, 1.342, 0.188],
          [-0.158, 1.29, -0.258],
        ])
          orb(season === 0 ? cream : season === 2 ? 0xffc72d : fruit, x, y, z, 0.097)
      if (snow) {
        orb(0xe7fbff, -0.284, 1, 0.126, 0.302, 0.145, 0.286)
        orb(0xe7fbff, 0.304, 1.051, 0.078, 0.256, 0.132, 0.271)
        orb(0xf7fcff, 0.014, 1.269, 0.054, 0.36, 0.19, 0.358)
      }
    }
    for (const s of sides) orb(leaf, s * 0.246, 0.089, 0.235, 0.159, 0.138, 0.145)
  }
  function bench() {
    shade(0.816, 0.689)
    doorstep()
    for (const s of sides) {
      timber(cocoa, s * 0.4, 0.162, -0.066, 0.13, 0.32, 0.502)
      timber(cocoa, s * 0.4, 0.409, -0.338, 0.109, 0.533, 0.106, -0.112)
      timber(paint, s * 0.492, 0.389, -0.069, 0.114, 0.14, 0.479)
    }
    for (const z of [-0.207, 0.042]) timber(tan, 0, 0.305, z, 1.113, 0.105, 0.232)
    timber(paint, 0, 0.57, -0.358, 1.155, 0.218, 0.14, -0.146)
    timber(snow ? 0xe5faff : biscuit, 0, 0.714, -0.38, 1.119, 0.089, 0.151)
    timber(light, 0.258, 0.436, -0.139, 0.258, 0.16, 0.265, 0.253, 0.086, -0.111)
    for (const s of sides) orb(0xffcd6c, s * 0.396, 0.583, -0.292, 0.037)
  }
  function pond() {
    shade(0.79, 0.828)
    orb([0x539f83, 0x728eb7, 0xcca47f][style], 0, 0.021, 0, 0.664, 0.085, 0.637)
    orb([0x38c5cd, 0x47bbf3, 0x53cfd9][style], 0, 0.061, 0, 0.607, 0.068, 0.578)
    for (let q = 0; q < 7; q++) {
      const a = q * 0.82 + 0.277
      const r = q % 2 ? 0.13 : 0.093
      orb(
        q % 2 ? 0xe0b886 : snow ? cream : 0x9aa8a6,
        Math.cos(a) * 0.607,
        0.076,
        Math.sin(a) * 0.559,
        r,
        r * 0.75,
        r * 0.888,
      )
    }
    orb(0x61b661, -0.234, 0.137, 0.174, 0.222, 0.036, 0.205)
    orb(0x9bc93f, -0.314, 0.134, -0.131, 0.114, 0.043, 0.115)
    flower(-0.221, 0.218, 0.139, 0.148, [0xff99c4, cream, light][style])
    for (const s of sides) {
      const x = -0.329 + 0.124 * s
      drum(0x76b950, x, 0.177, -0.414, 0.029, 0.28)
      orb(snow ? cream : cocoa, x, 0.347, -0.414, 0.044, 0.105, 0.044)
    }
  }
  function lamp() {
    shade(0.539, 0.51)
    drum(cocoa, 0, 0.089, 0, 0.229, 0.158)
    cap(paint, 0, 0.207, 0, 0.177, 0.142)
    drum(pine, 0, 0.531, 0, 0.084, 0.632)
    drum(biscuit, 0, 0.752, 0, 0.147, 0.102)
    drum(pine, 0, 0.807, 0, 0.252, 0.093)
    orb(0xffec6a, 0, 0.951, 0, 0.247, 0.257, 0.247)
    for (const s of sides) drum(pine, s * 0.183, 0.951, 0.109, 0.022, 0.261)
    cap(paint, 0, 1.171, 0, 0.312, 0.164)
    orb(snow ? 0xf4f9ff : biscuit, 0, 1.264, 0, 0.108)
    orb(0xffac20, 0.174, 0.128, 0.107, 0.079)
  }
  function tea() {
    shade(0.9, 0.843)
    doorstep()
    timber(cocoa, 0, 0.107, -0.121, 1.19, 0.17, 0.81)
    for (const side of sides) timber(tan, side * 0.472, 0.587, -0.29, 0.136, 0.923, 0.14)
    timber(biscuit, 0, 0.321, 0.104, 1.118, 0.246, 0.346)
    timber(paint, 0, 0.288, 0.253, 0.737, 0.234, 0.056)
    timber(cream, 0, 0.469, 0.117, 1.208, 0.113, 0.402)
    drum(paint, 0.227, 0.585, 0.19, 0.116, 0.147)
    drum(cocoa, 0.227, 0.664, 0.19, 0.097, 0.014)
    orb(paint, 0.363, 0.585, 0.19, 0.051)
    orb(0xffc240, -0.211, 0.561, 0.152, 0.162, 0.074, 0.144)
    timber(biscuit, 0, 1.192, -0.406, 1.2, 0.124, 0.145)
    for (let i = -2; i <= 2; i++) {
      const c = i % 2 ? cream : paint
      timber(c, i * 0.249, 1.033, -0.157, 0.266, 0.143, 0.777, 0.367)
      orb(c, i * 0.249, 0.891, 0.188, 0.132, 0.112, 0.103)
    }
    if (snow) timber(0xe6f8ff, -0.087, 1.241, -0.356, 0.889, 0.092, 0.19, 0.197)
    // When the counter faces away the roof hides the mat. Repeat the
    // direction on the centre stripe, following its slope.
    for (const s of sides) timber(cream, s * 0.044, 1.113, -0.128, 0.142, 0.035, 0.065, 0.367, s * 0.59)
  }
  function bridge() {
    const rail = [0xcb6331, 0x36aca4, 0xb67a7b][style]
    for (let q = -3; q <= 3; q++) {
      const top = 0.167 - 0.098 * (q / 3) ** 2
      timber(q % 2 ? tan : biscuit, 0, top - 0.084, q * 0.216, 1.086, 0.164, 0.22, q * 0.068)
    }
    for (const s of sides) {
      for (const k of [-1, 0, 1]) {
        drum(rail, 0.494 * s, 0.146 - 0.058 * Math.abs(k), 0.631 * k, 0.068, 0.463)
        orb(snow ? 0xe6faff : biscuit, 0.494 * s, 0.389 - 0.065 * Math.abs(k), 0.631 * k, 0.081)
      }
      for (const k of sides) timber(rail, 0.494 * s, 0.291, 0.331 * k, 0.107, 0.095, 0.705, k * 0.114)
    }
  }
  function fountain() {
    shade(0.804, 0.794)
    drum(paint, 0, 0.098, 0, 0.607, 0.183)
    drum(0xf6dbaa, 0, 0.198, 0, 0.623, 0.096)
    drum([aqua, 0x45d3c3, 0x6bb2f4][style], 0, 0.245, 0, 0.536, 0.071)
    drum(paint, 0, 0.41, 0, 0.148, 0.339)
    orb(light, 0, 0.554, 0, 0.37, 0.11, 0.37)
    drum(aqua, 0, 0.619, 0, 0.322, 0.059)
    orb(0x82eef7, 0, 0.744, 0, 0.081, 0.224, 0.081)
    orb(cream, 0, 0.914, 0, 0.126, 0.076, 0.126)
    for (let q = 0; q < 4; q++) {
      const a = q * Math.PI * 0.5
      orb(0x8feaff, 0.316 * Math.sin(a), 0.487, 0.316 * Math.cos(a), 0.074, 0.211, 0.081, -0.39, a)
    }
  }
  function hive() {
    shade(0.779, 0.743)
    timber(cocoa, 0, 0.103, 0, 0.839, 0.205, 0.819)
    for (let q = 0; q < 4; q++) {
      const r = 0.443 - 0.019 * q - (q === 3 ? 0.052 : 0)
      orb(q % 2 ? 0xffaf25 : 0xffcd36, 0, 0.23 + 0.159 * q, 0, r, 0.173, r)
    }
    cap(paint, 0, 0.811, 0, 0.332, 0.213)
    orb(snow ? 0xe4faff : light, 0, 0.891, 0, 0.189, 0.11, 0.188)
    orb(0x5e341f, 0, 0.384, 0.404, 0.119, 0.128, 0.063)
    timber(tan, 0, 0.229, 0.44, 0.319, 0.082, 0.318)
    for (const s of sides) orb(leaf, 0.422 * s, 0.097, 0.238, 0.138, 0.176, 0.153)
  }
  ;[() => {}, paving, flowers, tree, bench, pond, lamp, tea, bridge, fountain, hive][kind]()
  return parts
}
