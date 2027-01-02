import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EstateCamera } from '../src/lb10/estateCamera'
import { config } from '../src/lb10/catalog'
const m = config.world
const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-6, String(x) + ' ≠ ' + y)
test('D · orthographic camera keeps scenery behind every corner at every supported aspect', () => {
  for (const [w, h] of [
    [568, 320],
    [844, 390],
    [1024, 768],
    [1440, 810],
    [1920, 1080],
    [2800, 750],
  ]) {
    const c = new EstateCamera()
    c.resize(w, h)
    for (const zoom of [-1, 1, 1.3, 1.9, 20]) {
      for (const x of [-5000, 0, 1200, 7000])
        for (const y of [-3000, 720, 2300]) {
          c.set({ x, y, zoom })
          const upper = c.project(-m.extra, 0),
            lower = c.project(m.width + m.extra, m.height)
          assert.ok(upper.x <= 0.001 && upper.y <= 0.001)
          assert.ok(lower.x >= w - 0.001 && lower.y >= h - 0.001)
          assert.ok(c.pos.zoom >= 1 && c.pos.zoom <= m.zoomMax)
          const center = c.project(c.pos.x, c.pos.y)
          near(center.x, w / 2)
          near(center.y, h / 2)
        }
    }
    c.reset()
    for (const [x, y] of [m.home, ...m.shops, ...m.beds, ...m.decor]) {
      const anchor = c.project(x, y)
      assert.ok(
        anchor.x > 0 && anchor.x < w && anchor.y > 0 && anchor.y < h,
        JSON.stringify({ w, h, x, y, anchor }),
      )
    }
  }
})
test('D · zoom is anchored to the finger or cursor, pan is measured in CSS pixels', () => {
  const c = new EstateCamera()
  c.resize(1024, 768)
  const p = c.project(845, 812)
  c.zoomAt(1.7, p)
  const q = c.project(845, 812)
  near(p.x, q.x)
  near(p.y, q.y)
  c.pan(52, -31)
  const r = c.project(845, 812)
  near(r.x, q.x + 52)
  near(r.y, q.y - 31)
  c.resize(1440, 810)
  near(c.pos.zoom, 1.7)
})
