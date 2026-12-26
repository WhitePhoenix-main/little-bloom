import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../BALANCE.json' with { type: 'json' }
import { arrangeOrder, tieOrder } from './assemble.mjs'

const output = 'qa/cleanup/mobile'
const portrait = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }
const server = await createServer({
  cacheDir: 'node_modules/.vite-mobile',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser
try {
  await mkdir(output, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: portrait, locale: 'ru-RU', isMobile: true, hasTouch: true })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const tap = (selector) => page.locator(selector).tap()
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const shot = (name) => page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' })
  const sale = () =>
    page.evaluate(() => {
      const { game, shift } = window.qa.profile
      return {
        stock: shift.available(game, 0),
        coins: game.coins,
        pending: shift.pending,
        served: shift.state.served,
      }
    })
  const rotate = async (size) => {
    await page.setViewportSize(size)
    await page.waitForFunction(({ width, height }) => innerWidth === width && innerHeight === height, size)
    await step(0)
  }

  await page.goto(server.resolvedUrls.local[0] + '?qa')
  await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
  await page.evaluate(() => document.fonts.ready)
  await tap('#start-shift')
  await tap('#camera')
  const bed = '#garden-stock button:first-child'
  await tap(bed)
  await step(balance.beds[0].seconds + 0.05)
  await shot('garden-portrait')
  await tap(bed + '.ready')
  const { stemsAtHarvest, handCutExtra, recipes, wrapSeconds, tip } = balance.shifts
  const harvest = stemsAtHarvest + handCutExtra
  assert.deepEqual(await sale(), { stock: harvest, coins: 0, pending: 0, served: 0 })

  await tap('#camera')
  await arrangeOrder(page, tap, 0)
  // Rotate mid-wrap. Neither the bouquet nor the remaining stock should reset.
  await rotate(landscape)
  await step(wrapSeconds + 0.05)
  await tieOrder(page, tap, 0)
  await step(balance.shifts.flightMs / 1000)
  const stems = recipes[0][0][0]
  const stock = harvest - stems
  assert.deepEqual(await sale(), { stock, coins: 0, pending: 0, served: 0 })
  await shot('bouquet-landscape')
  await rotate(portrait)
  await tap('#ticket-0[data-action=give]')
  await step(balance.counter.handoff)
  const coins = stems * balance.beds[0].prices[0] + tip
  assert.deepEqual(await sale(), { stock, coins: 0, pending: coins, served: 1 })
  await shot('sale-portrait')
  assert.deepEqual(errors, [])
  console.log(browser.version(), 'mobile harvest, rotation during wrapping and first sale passed', output)
} finally {
  await browser?.close()
  await server.close()
}
