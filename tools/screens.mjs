import { chromium } from 'playwright-core'
import { createServer } from '../tests/legacy-server.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

import { arrangeOrder, tieOrder } from '../tests/assemble.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const out = 'qa/catalog/screens'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await mkdir(out, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const errors = []
  for (const lang of ['ru', 'en'])
    for (const mobile of [false, true]) {
      const context = await browser.newContext({
        hasTouch: mobile,
        isMobile: mobile,
        deviceScaleFactor: mobile ? 2 : 1,
        viewport: mobile ? { width: 720, height: 405 } : { width: 1600, height: 900 },
      })
      const p = await context.newPage()
      p.on('pageerror', (e) => errors.push(e.message))
      await p.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
      await p.waitForFunction(() => window.qa?.game)
      await p.evaluate(() => document.fonts.ready)
      const tap = (id) => p.locator(id).click()
      const capture = async (name) => {
        const path = out + '/' + lang + '-' + (mobile ? 'mobile-' : 'desktop-') + name + '.jpg'
        const bytes = await p.screenshot({ path, type: 'jpeg', quality: 97 })
        console.log(path, bytes.length)
      }
      if (lang === 'en') {
        await tap('#settings')
        await tap('#en')
        await tap('#resume')
        await p.waitForFunction(() => !window.qa.game.paused)
      }
      const step = (dt) => p.evaluate((t) => window.qa.advance(t), dt)
      await tap('#start-shift')
      await tap('#camera')
      const bed = '#garden-stock button:first-child'
      await tap(bed)
      await step(balance.beds[0].seconds + 0.05)
      await capture('garden')
      await tap(bed + '.ready')
      await tap('#camera')
      await arrangeOrder(p, tap, 0)
      await step(balance.shifts.wrapSeconds + 0.05)
      await tieOrder(p, tap, 0)
      await step(balance.shifts.flightMs / 1000)
      await capture('bouquet')
      await tap('#ticket-0[data-action=give]')
      await step(balance.counter.handoff)
      await p.goto(server.resolvedUrls.local[0] + '?qa&preview=mail&tools')
      await p.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
      await tap('#start-shift')
      await step(balance.counter.walkIn + 3 * balance.counter.stagger + 0.1)
      assert.equal(await p.locator('.ticket:visible').count(), 4)
      await capture('counter')
      await context.close()
    }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
