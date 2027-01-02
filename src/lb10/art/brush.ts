// Painting coordinates are in local model units. All poses reuse these primitives,
// from the 32px inventory sprites to the large editor preview.
export type Ink = string | CanvasGradient | CanvasPattern
export type Surface = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export const tau = Math.PI * 2
export const rad = (a: number) => (a * Math.PI) / 180
export const canvas = (w: number, h = w) => {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function mix(from: string, to: string, t: number) {
  const channel = (s: string, i: number) => parseInt(s.substring(i, i + 2), 16)
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(channel(from, i) * (1 - t) + channel(to, i) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export const shine = (color: string, t: number) => mix(color, '#fffcf2', t)
export const shade = (color: string, t: number) => mix(color, '#35071a', t)
export function stops(gradient: CanvasGradient, colors: (string | [number, string])[]) {
  colors.forEach((v, i) =>
    Array.isArray(v) ? gradient.addColorStop(v[0], v[1]) : gradient.addColorStop(i / (colors.length - 1), v),
  )
  return gradient
}
export class Brush {
  constructor(public c: Surface) {
    c.lineJoin = c.lineCap = 'round'
    c.imageSmoothingQuality = 'high'
  }
  linear(x: number, y: number, u: number, v: number, ...colors: (string | [number, string])[]) {
    return stops(this.c.createLinearGradient(x, y, u, v), colors)
  }
  radial(x: number, y: number, r: number, ...colors: (string | [number, string])[]) {
    return stops(this.c.createRadialGradient(x, y, 0, x, y, r), colors)
  }
  within(x: number, y: number, a: number, sx: number, sy: number, draw: () => void) {
    const c = this.c
    c.save()
    c.translate(x, y)
    if (a) c.rotate(rad(a))
    c.scale(sx, sy)
    draw()
    c.restore()
  }
  path(shape: Path2D | string, fill?: Ink, stroke?: Ink, width = 1) {
    const path = typeof shape === 'string' ? new Path2D(shape) : shape
    if (fill) {
      this.c.fillStyle = fill
      this.c.fill(path)
    }
    if (stroke && width > 0) {
      this.c.strokeStyle = stroke
      this.c.lineWidth = width
      this.c.stroke(path)
    }
    return path
  }
  oval(x: number, y: number, w: number, h: number, fill: Ink, stroke?: Ink, width = 1, angle = 0) {
    const p = new Path2D()
    p.ellipse(x, y, w, h, rad(angle), 0, tau)
    return this.path(p, fill, stroke, width)
  }
  stroke(path: string | Path2D, color: Ink, width: number) {
    return this.path(path, undefined, color, width)
  }
  clip(shape: string | Path2D, draw: () => void) {
    this.c.save()
    this.c.clip(typeof shape === 'string' ? new Path2D(shape) : shape)
    draw()
    this.c.restore()
  }
  shadow(blur = 0, y = 0, alpha = 0.46, x = 0) {
    const c = this.c,
      mat = c.getTransform()
    const scale = Math.hypot(mat.a, mat.b)
    c.shadowColor = blur ? 'rgba(62,23,5,' + alpha + ')' : 'transparent'
    c.shadowOffsetX = scale * x
    c.shadowOffsetY = scale * y
    c.shadowBlur = scale * blur
  }
  spark(x: number, y: number, size: number) {
    this.within(x, y, 0, size, size, () =>
      this.path('M0 -1 Q.06 -.05 .8 0 Q.06 .06 0 1 Q-.06 .06 -.8 0 Q-.06 -.06 0 -1', '#fffdef'),
    )
  }
}
export function stamp(size: number, draw: (b: Brush) => void, options?: CanvasRenderingContext2DSettings) {
  const el = canvas(size)
  const ctx = el.getContext('2d', options)!
  ctx.scale(size / 100, size / 100)
  draw(new Brush(ctx))
  return el
}
// One-time sources read repeatedly while composing the landscape.
export const mapSprite = (size: number, draw: (b: Brush) => void) =>
  stamp(size, draw, { willReadFrequently: true })
// Only the terrain pass can run outside the document. No DOM nodes, game
// state or saved data are required for its masks, sprites or background.
export const sheet = (w: number, h = w) =>
  typeof document === 'undefined' ? new OffscreenCanvas(w, h) : canvas(w, h)
export function cached<T>(capacity: number, create: (key: string) => T) {
  const map = new Map<string, T>()
  return (id: string) => {
    const existing = map.get(id)
    if (existing) {
      map.delete(id)
      map.set(id, existing)
      return existing
    }
    const result = create(id)
    if (map.size >= capacity) map.delete(map.keys().next().value!)
    map.set(id, result)
    return result
  }
}
