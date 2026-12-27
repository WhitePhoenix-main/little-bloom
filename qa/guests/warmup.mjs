import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../../BALANCE.json' with { type: 'json' }

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
const { walkIn, stagger, guests } = balance.counter
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  for (const [width, height] of [
    [800, 360],
    [844, 390],
  ]) {
    const page = await browser.newPage({
      locale: 'ru-RU',
      viewport: { width, height },
      reducedMotion: 'no-preference',
    })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
    await page.waitForSelector('#start-shift')
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => window.qa.advance(3.5))
    // A mouse click would leave the cursor over a pot, animating the hover
    // filter during the pixel comparison even with the simulation stopped.
    await page.locator('#start-shift').press('Enter')
    const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
    // Let the real animation callback paint one phase at a time without
    // introducing a separate code path for launching the shift.
    const frame = () =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            window.qa.live(true)
            requestAnimationFrame(() => {
              window.qa.live(false)
              resolve(document.querySelector('main').classList.contains('warming-guests'))
            })
          }),
      )
    const state = () => page.evaluate(() => [window.qa.game.time, window.qa.profile.shift.state])
    const before = await state()
    const count = guests.walk.warmupFramesPerPose
    for (let i = 0; i < 2 * count; i++) {
      assert.equal(await frame(), true)
      assert.deepEqual(await state(), before)
      if (i !== count - 1 && i !== 2 * count - 1) continue
      const phase = i < count ? 'face' : 'profile'
      const path = 'qa/guests/warm-' + phase + '-' + width + '.png'
      const visible = await page.screenshot({ path })
      const hidden = await page.screenshot({ style: '.counter-guests, #tickets {display:none!important}' })
      // Compositor rounding at the fractional desk edge may change a
      // channel by one. Check actual RGB values instead of PNG bytes.
      const maxDelta = await page.evaluate(
        async (images) => {
          const canvas = document.createElement('canvas')
          canvas.width = innerWidth
          canvas.height = innerHeight
          const ctx = canvas.getContext('2d')
          const [a, b] = await Promise.all(
            images.map(async (source) => {
              const img = new Image()
              img.src = 'data:image/png;base64,' + source
              await img.decode()
              ctx.drawImage(img, 0, 0)
              return ctx.getImageData(0, 0, innerWidth, innerHeight).data
            }),
          )
          return a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0)
        },
        [visible.toString('base64'), hidden.toString('base64')],
      )
      assert.ok(maxDelta <= 1, 'Unexpected colour change of ' + maxDelta + ' at ' + path)
      if (i === count - 1) {
        await page.locator('#shift').click()
        assert.ok(await page.evaluate(() => window.qa.game.paused))
        await frame()
        await page.locator('#hide-shift').click()
        await page.waitForFunction(() => !window.qa.game.paused)
      }
    }
    assert.equal(await frame(), false)
    assert.equal(await page.locator('#tickets').evaluate((e) => e.inert), false)
    const seats = balance.shifts.tickets
    assert.equal(await page.locator('.ticket.approaching').count(), seats)
    assert.equal(await page.evaluate(() => window.qa.game.time), before[0])
    await step(walkIn - 0.01)
    assert.equal(await page.locator('.ticket.approaching').count(), seats)
    await step(0.02)
    for (let arrived = 1; arrived <= seats; arrived++) {
      if (arrived > 1) await step(stagger)
      assert.equal(await page.locator('.ticket.approaching').count(), seats - arrived)
    }
    await page.screenshot({ path: 'qa/guests/open-' + width + '.png', animations: 'disabled' })
    assert.equal(await frame(), false)
    assert.deepEqual(errors, [])
    console.log(width, height, 'both warmup paints fully covered, pause, clock and stagger OK')
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
