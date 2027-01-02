import { OrthographicCamera, Vector3 } from 'three'
import { config } from './catalog'
const m = config.world
const clamp = (a: number, b: number, c: number) => Math.max(a, Math.min(c, b))
const limit = (n: number, r: number, side: number, extra = 0) =>
  r * 2 >= side + extra * 2 ? side / 2 : clamp(r - extra, n, side + extra - r)
type Point = { x: number; y: number }
type Position = Point & { zoom: number }
const interpolate = (a: number, b: number, t: number) => a + (b - a) * t
const length = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// Project both geometry and overlay controls through the same orthographic view.
// World units are independent of pixel density. y increases towards the foreground.
export class EstateCamera {
  readonly lens = new OrthographicCamera()
  private world = new Vector3()
  width = 0
  height = 0
  base = 1
  pos = this.overview()
  overview(): Position {
    // At small heights, the action buttons reach the first three beds.
    // Use the spare foreground to raise the estate clear of their touch area.
    const [small, large] = m.shortScreen
    const ratio = this.height ? clamp(0, (large - this.height) / (large - small), 1) : 0
    const y = interpolate(m.center[1], m.height - m.framingHeight / 2, ratio)
    return { x: m.center[0], y, zoom: 1 }
  }
  get scale() {
    return this.base * this.pos.zoom
  }
  resize(w: number, h: number) {
    const adjust = h !== this.height && this.pos.zoom === 1
    this.width = w
    this.height = h
    this.base = Math.max(
      w / (m.width + 2 * m.extra),
      h / m.height,
      Math.min(w / m.width, h / m.framingHeight),
    )
    this.set(adjust ? { ...this.pos, y: this.overview().y } : this.pos)
  }
  set({ x, y, zoom }: Position) {
    zoom = clamp(1, zoom, m.zoomMax)
    const hw = this.width / (this.base * zoom * 2),
      hh = this.height / (this.base * zoom * 2)
    x = limit(x, hw, m.width, m.extra)
    y = limit(y, hh, m.height)
    this.pos = { x, y, zoom }
    const camera = this.lens
    camera.left = -hw
    camera.right = hw
    camera.top = hh
    camera.bottom = -hh
    camera.position.set(x, -y, 1)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  project(x: number, y: number) {
    this.world.set(x, -y, 0).project(this.lens)
    return { x: ((1 + this.world.x) * this.width) / 2, y: ((1 - this.world.y) * this.height) / 2 }
  }
  pan(dx: number, dy: number) {
    const { x, y, zoom } = this.pos
    this.set({ x: x - dx / this.scale, y: y - dy / this.scale, zoom })
  }
  zoomAt(multiplier: number, anchor: Point = { x: this.width / 2, y: this.height / 2 }) {
    const { x, y } = this.pos,
      zoom = clamp(1, this.pos.zoom * multiplier, m.zoomMax)
    const compensation = 1 / this.scale - 1 / (this.base * zoom)
    this.set({
      x: x + (anchor.x - this.width / 2) * compensation,
      y: y + (anchor.y - this.height / 2) * compensation,
      zoom,
    })
  }
  reset() {
    this.set(this.overview())
  }
}

type Visuals = (camera: EstateCamera) => void
export function bindCamera(host: HTMLElement, camera: EstateCamera, show: Visuals) {
  const pointers = new Map<number, Point>()
  const root = host.closest('#bloom')
  let start: Point | undefined,
    dragged = false,
    ignore = 0,
    flight = 0
  const point = (e: PointerEvent | WheelEvent) => {
    const box = host.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  const resize = () => {
    if (!host.clientWidth || !host.clientHeight) return
    camera.resize(host.clientWidth, host.clientHeight)
    show(camera)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  function stop() {
    cancelAnimationFrame(flight)
    flight = 0
  }
  function fly(to = camera.overview()) {
    stop()
    const before = camera.pos,
      now = performance.now()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    function step(t: number) {
      const f = reduced ? 1 : clamp(0, (t - now) / m.travelMs, 1)
      const k = f * f * (3 - 2 * f)
      camera.set({
        x: interpolate(before.x, to.x, k),
        y: interpolate(before.y, to.y, k),
        zoom: interpolate(before.zoom, to.zoom, k),
      })
      show(camera)
      if (f < 1) flight = requestAnimationFrame(step)
      else flight = 0
    }
    step(now)
  }
  function end(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    if (dragged || e.type !== 'pointerup') ignore = performance.now() + m.dragIgnoreMs
    if (!pointers.size) {
      start = undefined
      dragged = false
    }
  }
  function cancelGesture() {
    for (const id of pointers.keys()) {
      try {
        if (host.hasPointerCapture?.(id)) host.releasePointerCapture(id)
      } catch {
        // The browser may already have retired the pointer.
      }
    }
    pointers.clear()
    start = undefined
    dragged = false
  }
  root?.addEventListener('bloom:interrupt', cancelGesture)
  host.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointers.size >= 2) return
    stop()
    if (!pointers.size) {
      start = point(e)
      ignore = 0
      dragged = false
    } else dragged = true
    pointers.set(e.pointerId, point(e))
  })
  host.addEventListener('pointermove', (e) => {
    if (!start || !pointers.has(e.pointerId)) return
    // A mouse can leave the map and be released outside it before it has
    // travelled far enough to acquire capture. Never pan on a later hover.
    if (!(e.buttons & 1)) return end(e)
    const next = point(e)
    if (!dragged && length(start, next) < m.drag) return
    if (!dragged) dragged = true
    try {
      if (!host.hasPointerCapture(e.pointerId)) host.setPointerCapture(e.pointerId)
    } catch {
      return end(e)
    }
    const [a, b] = [...pointers.values()]
    pointers.set(e.pointerId, next)
    const [u, v] = [...pointers.values()]
    if (!b) camera.pan(u.x - a.x, u.y - a.y)
    else {
      const from = mid(a, b),
        to = mid(u, v)
      camera.pan(to.x - from.x, to.y - from.y)
      if (length(a, b) > m.drag) camera.zoomAt(length(u, v) / length(a, b), to)
    }
    show(camera)
  })
  host.addEventListener('pointerup', end)
  host.addEventListener('pointercancel', end)
  host.addEventListener('lostpointercapture', (e) => {
    if (e.target === host) end(e)
  })
  host.addEventListener(
    'click',
    (e) => {
      if (e.detail && (performance.now() < ignore || dragged)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  host.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      stop()
      const units = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? camera.height : 1
      camera.zoomAt(Math.exp(-e.deltaY * units * m.wheel), point(e))
      show(camera)
    },
    { passive: false },
  )
  return {
    fly,
    stop: () => {
      stop()
      observer.disconnect()
      root?.removeEventListener('bloom:interrupt', cancelGesture)
      cancelGesture()
    },
    zoom: (factor: number) => {
      stop()
      camera.zoomAt(factor)
      show(camera)
    },
    pan: (x: number, y: number) => {
      stop()
      camera.pan(x, y)
      show(camera)
    },
  }
}
