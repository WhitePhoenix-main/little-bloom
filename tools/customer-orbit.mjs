// Build time only. Two orthographic observations give the depth of a
// landmark relative to the neck. Rotate the eye sockets, ears, cheeks,
// nose and collar at their own radii, then project the two nearest views
// onto that surface. Don't dissolve two unregistered faces on screen.
export async function renderAtlas({ rows, fronts, layout, guides, outward }) {
  const { w, h, x, columns, frames, tileWidth, tileHeight } = layout
  const scale = w / 200
  function landmarks(g, i) {
    const [dx, dy] = g.origin[i] ?? [0, 0]
    const [l, ly, lw, r, ry, rw] = g.eyes[i]
    const [a, b, c, d] = g.ears[i]
    const [u, v, s, t] = g.cheek[i]
    const [nx, ny] = g.nose[i]
    const points = [
      [a, b],
      [c, d],
      g.brow[i],
      [l, ly],
      [l - lw, ly],
      [l + lw, ly],
      [l, ly - 24],
      [r, ry],
      [r - rw, ry],
      [r + rw, ry],
      [r, ry - 24],
      [nx, ny],
      g.mouth?.[i] ?? [nx - 1, ny + 12],
      [u, v],
      [s, t],
      g.clasp[i],
      [100, 195],
      [51, 228],
      [149, 228],
      [100, 247],
    ]
    if (g.flower) points.push(g.flower[i])
    if (g.buckles) {
      const [x1, y1, x2, y2] = g.buckles[i]
      points.push([x1, y1], [x2, y2])
    }
    return points.map(([px, py]) => [(px + dx) * scale, (py + dy) * scale])
  }

  function project(from, to, angle, t) {
    const sin = Math.sin(angle)
    return from.map(([ax, ay], i) => {
      const [bx, by] = to[i]
      const depth = (bx - x - (ax - x) * Math.cos(angle)) / sin
      const px = x + (ax - x) * Math.cos(t * angle) + depth * Math.sin(t * angle)
      const py = ay + (by - ay) * t
      const z = depth * Math.cos(t * angle) - (ax - x) * Math.sin(t * angle)
      return { px, py, z, dy: by - ay }
    })
  }
  // Sample premultiplied colours. A transparent texel outside an ear must
  // not darken its outline or expose the next guest in the source sheet.
  function sample(data, u, v, out, offset, weight) {
    const ix = Math.floor(u),
      iy = Math.floor(v)
    if (ix < 0 || ix >= w - 1 || iy < 0 || iy >= h - 1) return
    for (let j = 0; j <= 1; j++) {
      for (let i = 0; i <= 1; i++) {
        const pos = ((iy + j) * w + ix + i) * 4
        const a = data[pos + 3] * weight * (1 - Math.abs(u - ix - i)) * (1 - Math.abs(v - iy - j))
        out[offset] += data[pos] * a
        out[offset + 1] += data[pos + 1] * a
        out[offset + 2] += data[pos + 2] * a
        out[offset + 3] += a
      }
    }
  }
  // Fit a coarse depth mesh between the landmarks. Fur has few stable
  // features, so keep its depth close to adjacent vertices. At a silhouette
  // the alpha channel is as useful for registration as the painted edges.
  function surface(a, b, points, t, angle) {
    const spacing = 4,
      cols = Math.ceil(w / spacing) + 1,
      rows = Math.ceil(h / spacing) + 1
    const left = Math.cos(t * angle),
      right = Math.cos((1 - t) * angle)
    const sa = Math.sin(t * angle),
      sb = Math.sin((1 - t) * angle)
    const sum = sa + sb
    const mesh = []
    for (let i = 0; i < rows * cols; i++) {
      const u = (i % cols) * spacing,
        v = Math.floor(i / cols) * spacing
      let z = 0,
        dy = 0,
        total = 0
      for (const p of points) {
        const d = (u - p.px) ** 2 + (v - p.py) ** 2 + 104
        const k = 1 / (d * d)
        z += p.z * k
        dy += p.dy * k
        total += k
      }
      // Protect eye highlights from spurious matches against the edge
      // of the pupil or a second reflection on the same lens.
      const lock = points.slice(3, 11).some((p) => (u - p.px) ** 2 + (v - p.py) ** 2 < 18 ** 2)
      mesh.push({ u, v, z: z / total, dy: dy / total, lock })
    }
    function intensity(data) {
      const field = new Float32Array(w * h)
      for (let i = 0; i < w * h; i++) {
        const j = i * 4
        field[i] = ((data[j] * 0.35 + data[j + 1] * 0.45 + data[j + 2] * 0.2 + 80) * data[j + 3]) / 255
      }
      return field
    }
    const l = intensity(a),
      r = intensity(b)
    // Refine depth and elevation where the same knot, eye rim or ear
    // edge can be observed from both cameras. Regularise between passes.
    for (const step of [8, 6, 4, 3, 2, 1, 1]) {
      const stride = Math.max(2, step)
      for (const p of mesh) {
        const { u, v, z, dy } = p
        let min = Infinity
        if (p.lock && step > 2) {
          p.nextZ = z
          p.nextY = dy
          continue
        }
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const depth = z + (i * step) / sum,
              height = dy + j * step
            const ax = Math.round(x + (u - x) * left - depth * sa)
            const bx = Math.round(x + (u - x) * right + depth * sb)
            const ay = Math.round(v - height * t),
              by = Math.round(v + height * (1 - t))
            let cost = (i * i + j * j) * step * step * 6
            for (let yy = -2 * stride; yy <= 2 * stride; yy += stride) {
              for (let xx = -2 * stride; xx <= 2 * stride; xx += stride) {
                const va = ax + xx < 0 || ax + xx >= w ? 0 : l[(ay + yy) * w + ax + xx] || 0
                const vb = bx + xx < 0 || bx + xx >= w ? 0 : r[(by + yy) * w + bx + xx] || 0
                const diff = va - vb
                cost += Math.min(12000, diff * diff)
              }
            }
            if (cost < min) {
              min = cost
              p.nextZ = depth
              p.nextY = height
            }
          }
        }
      }
      for (let i = 0; i < mesh.length; i++) {
        const p = mesh[i]
        const west = i % cols ? mesh[i - 1] : p,
          east = (i + 1) % cols ? mesh[i + 1] : p
        const north = mesh[i - cols] ?? p,
          south = mesh[i + cols] ?? p
        p.z = (2 * p.nextZ + west.nextZ + east.nextZ + north.nextZ + south.nextZ) / 6
        p.dy = (2 * p.nextY + west.nextY + east.nextY + north.nextY + south.nextY) / 6
      }
    }
    return { mesh, spacing, cols, rows }
  }

  // Fit the surface once at the middle of an arc. All its samples share
  // the same geometry, including the occlusion boundary at the far eye.
  function shade(a, b, model, t, angle) {
    const { mesh, spacing, cols, rows } = model
    const rgba = new Float32Array(w * h * 4)
    const result = new ImageData(w, h)
    const turn = (t - 0.5) * angle
    const sin = Math.sin(turn),
      cos = Math.cos(turn)
    const left = Math.cos(t * angle),
      right = Math.cos((1 - t) * angle)
    const sa = Math.sin(t * angle),
      sb = Math.sin((1 - t) * angle)
    const weight = t * t * (3 - 2 * t)
    for (let py = 0, offset = 0; py < h; py++) {
      for (let px = 0; px < w; px++, offset += 4) {
        // Invert the small rotation to find the point that projects to
        // this pixel. Never leave a hole along the muzzle or ear outline.
        let z = 0,
          dy = 0
        for (let pass = 0; pass < 3; pass++) {
          const u = Math.max(0, Math.min(cols - 1.001, (x + (px - x - z * sin) / cos) / spacing))
          const v = Math.max(0, Math.min(rows - 1.001, (py - dy * (t - 0.5)) / spacing))
          const index = Math.floor(v) * cols + Math.floor(u)
          const fx = u % 1,
            fy = v % 1
          const ul = mesh[index],
            ur = mesh[index + 1],
            ll = mesh[index + cols],
            lr = mesh[index + cols + 1]
          z = (1 - fy) * ((1 - fx) * ul.z + fx * ur.z) + fy * ((1 - fx) * ll.z + fx * lr.z)
          dy = (1 - fy) * ((1 - fx) * ul.dy + fx * ur.dy) + fy * ((1 - fx) * ll.dy + fx * lr.dy)
        }
        const depth = (z - (px - x) * sin) / cos
        sample(a, x + (px - x) * left - depth * sa, py - dy * t, rgba, offset, 1 - weight)
        sample(b, x + (px - x) * right + depth * sb, py + dy * (1 - t), rgba, offset, weight)
        const alpha = rgba[offset + 3]
        if (alpha < 1) continue
        for (let i = 0; i < 3; i++) result.data[offset + i] = rgba[offset + i] / alpha
        // Keep the original edge at a key pose and suppress only the
        // partially occluded texels that appear between two projections.
        const cut = 45 * 4 * t * (1 - t)
        result.data[offset + 3] = ((alpha - cut) * 255) / (255 - 2 * cut)
      }
    }
    return result
  }

  // A near-frontal change can move the nose much farther than a pair
  // of profiles. Parameterise the orbit by visible distance and ease
  // the ends, instead of giving each drawing the same screen time.
  function path(keys) {
    const lengths = keys.slice(1).map((next, i) => {
      const distance = (j) => Math.hypot(next[j][0] - keys[i][j][0], next[j][1] - keys[i][j][1])
      const face = 0.45 * distance(11) + 0.2 * (distance(3) + distance(7))
      const ears = 0.075 * (distance(0) + distance(1))
      return Math.max(6, face + ears)
    })
    const total = lengths.reduce((a, b) => a + b)
    return (frame) => {
      const u = frame / frames
      const ramp = 0.2
      const v = Math.min(u, 1 - u)
      const span = v < ramp ? (v * v) / (2 * ramp) : v - ramp / 2
      const eased = u < 0.5 ? span / (1 - ramp) : 1 - span / (1 - ramp)
      let s = total * (0.2 * u + 0.8 * eased)
      let index = 0
      while (index < lengths.length - 1 && s > lengths[index]) s -= lengths[index++]
      return { index, t: Math.min(1, s / lengths[index]) }
    }
  }

  async function load(url) {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  }
  return Promise.all(
    rows.map(async ([name, strip], row) => {
      const input = await load(strip)
      const output = document.createElement('canvas')
      output.width = columns * tileWidth
      output.height = Math.ceil((2 * frames) / columns) * tileHeight
      const ctx = output.getContext('2d')
      const tile = document.createElement('canvas')
      tile.width = w
      tile.height = h
      const paint = tile.getContext('2d', { willReadFrequently: true })
      paint.drawImage(await load(fronts[row]), 0, 0)
      const neutral = paint.getImageData(0, 0, w, h)
      function bake(g, source, offset) {
        const keys = g.eyes.map((_, i) => landmarks(g, i))
        const orbit = path(keys)
        const angle = Math.PI / (2 * (keys.length - 1))
        const views = [neutral]
        for (let i = 1; i < keys.length; i++) {
          const [dx, dy] = g.origin[i] ?? [0, 0]
          paint.clearRect(0, 0, w, h)
          paint.drawImage(input, (source + i - 1) * w, 0, w, h, dx * scale, dy * scale, w, h)
          views.push(paint.getImageData(0, 0, w, h))
        }
        let current = -1,
          model
        for (let i = 1; i <= frames; i++) {
          const { index, t } = orbit(i)
          const a = views[index].data,
            b = views[index + 1].data
          if (current !== index) {
            current = index
            const mid = project(keys[index], keys[index + 1], angle, 0.5)
            model = surface(a, b, mid, 0.5, angle)
          }
          paint.putImageData(i === frames ? views.at(-1) : shade(a, b, model, t, angle), 0, 0)
          const n = offset + i - 1
          ctx.drawImage(
            tile,
            (n % columns) * tileWidth,
            Math.floor(n / columns) * tileHeight,
            tileWidth,
            tileHeight,
          )
        }
      }
      bake(outward[name], 0, 0)
      bake(guides[name], outward[name].eyes.length - 1, frames)
      return [name, output.toDataURL('image/webp', 0.91).split(',')[1]]
    }),
  )
}
