import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game, type Vec } from '../src/sim'
import { arrange, bedWidth, bedDepth, bedYaw } from '../src/layout'

function clearance(p: Vec, center: Vec, w: number, d: number, yaw: number) {
  const x = p.x - center.x,
    z = p.z - center.z
  const dx = Math.abs(x * Math.cos(yaw) - z * Math.sin(yaw)) - w / 2
  const dz = Math.abs(x * Math.sin(yaw) + z * Math.cos(yaw)) - d / 2
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0))
}
for (const portrait of [false, true])
  test('walking clearances in ' + (portrait ? 'portrait' : 'landscape'), () => {
    const layout = arrange(portrait)
    const game = new Game(layout)
    const gaps = [Infinity, Infinity, Infinity, Infinity]
    game.beds.forEach((bed, i) => {
      bed.level = 1
      game.plant(i)
    })
    for (let i = 0; i < 60 * 30; i++) {
      game.tick(1 / 60)
      const b = game.bear
      const guests = game.customers
      for (const { at } of layout.beds) {
        gaps[0] = Math.min(gaps[0], clearance(b, at, bedWidth, bedDepth, bedYaw(portrait)))
      }
      for (const p of [b, ...guests])
        gaps[1] = Math.min(gaps[1], clearance(p, layout.stall, 4.12, 1.66, -0.45))
      for (const [j, p] of guests.entries()) {
        for (const q of guests.slice(j + 1)) gaps[2] = Math.min(gaps[2], Math.hypot(p.x - q.x, p.z - q.z))
        gaps[3] = Math.min(gaps[3], Math.hypot(b.x - p.x, b.z - p.z))
      }
    }
    assert.ok(gaps[0] > 0.5, 'walked into a planter')
    assert.ok(gaps[1] > 0.58, 'walked into the stall')
    assert.ok(gaps[2] > 1.15, 'customers collided')
    assert.ok(gaps[3] > 1.55, 'worker and customer collided')
  })
