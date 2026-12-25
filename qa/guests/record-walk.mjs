import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../../BALANCE.json' with { type: 'json' }
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import { encode } from './encode.mjs'

// Keep the camera fixed to the stall. Capture each approach on its own clock.
const fps = process.argv.includes('--60fps') ? 60 : 30
const clips = [[], [], [], []]
const { walkIn, stagger, handoff, walkOut } = balance.counter
const arrival = (kind, delay) => ({
  kind,
  start: Math.round(delay * fps),
  duration: Math.ceil((walkIn + 0.8) * fps),
})
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: { width: 1280, height: 1066 },
    reducedMotion: 'no-preference',
  })
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const press = async (target) => {
    await page.locator(target).click()
    await step(0)
  }
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
  await page.waitForSelector('#start-shift')
  await page.evaluate(() => document.fonts.ready)
  await step(3.5)
  await press('#start-shift')
  await page.evaluate(() =>
    Promise.all(Array.from(document.querySelectorAll('.shop-front img'), (i) => i.decode())),
  )
  const desk = await page.locator('.flower-desk').boundingBox()
  const crop = { width: 552, height: 336, y: Math.round(desk.y) - 314 }
  async function shoot(...parts) {
    const count = Math.max(...parts.map((p) => p.start + p.duration))
    for (let frame = 0; frame < count; frame++) {
      const lanes = []
      for (const { kind, start, duration } of parts) {
        if (frame < start || frame >= start + duration) continue
        const lane = kind % 2
        const clip = { ...crop, x: lane ? page.viewportSize().width - crop.width : 0 }
        lanes[lane] ??= await page.screenshot({ clip, type: 'jpeg', quality: 97, animations: 'disabled' })
        clips[kind].push(lanes[lane])
      }
      await step(1 / fps)
    }
  }
  await shoot(...clips.map((_, kind) => arrival(kind, kind * stagger)))
  for (const kind of clips.keys()) {
    const slot = await page.evaluate(
      (id) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === id),
      kind,
    )
    assert.ok(slot >= 0)
    assert.equal(await page.getAttribute('#ticket-' + slot, 'data-lane'), String(kind))
    await arrangeOrder(page, press, slot)
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await step(0.8)
    await press('#ticket-' + slot)
    const leaving = { kind, start: 0, duration: Math.ceil((handoff + walkOut) * fps) }
    await shoot(leaving)
    console.log('Guest', kind, clips[kind].length, 'frames')
  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
} finally {
  await browser?.close()
  await server.close()
}
await encode(clips, fps, fps === 60 ? 'qa/guests/walk-60.mp4' : 'qa/guests/walk.mp4', '552:336:0:0')
