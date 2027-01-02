import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import balance from '../BALANCE.json' with { type: 'json' }
import { arrangeOrder, tieOrder } from './assemble.mjs'

const output = 'qa/mobile'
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
  const shot = (name) => page.screenshot({ path: output + '/' + name + '.png' })
  const snapshot = () => page.evaluate(() => window.qa.profile.snapshot())
  const prompt = page.locator('#rotate:modal')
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
    await page.waitForFunction(
      ({ width, height }) =>
        innerWidth === width &&
        innerHeight === height &&
        document.querySelector('#rotate').open === width <= height,
      size,
    )
    if (size.width <= size.height) {
      assert.ok(await page.evaluate(() => window.qa.game.paused && document.querySelector('main').inert))
      assert.ok(
        await prompt.evaluate((el) =>
          el.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2)),
        ),
      )
    } else assert.ok(await prompt.isHidden())
  }

  await page.goto(server.resolvedUrls.local[0] + '?qa&welcome')
  await prompt.waitFor()
  await prompt.locator('img').evaluate((img) => img.decode())
  await page.evaluate(() => document.fonts.ready)
  assert.match(await prompt.innerText(), /горизонтально/)
  const phone = prompt.locator('.rotate-phone')
  const pose = (fraction) =>
    phone.evaluate((el, t) => {
      const [turn] = el.getAnimations()
      turn.pause()
      turn.currentTime = t * turn.effect.getTiming().duration
      const style = getComputedStyle(el)
      const matrix = new DOMMatrix(style.transform)
      return {
        angle: Math.round((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI),
        opacity: Number(style.opacity),
      }
    }, fraction)
  assert.deepEqual(await pose(0), { angle: 0, opacity: 1 })
  await shot('rotate-start')
  // The phone must stay upright while fading back in, including the loop boundary.
  const appearing = await pose(0.97)
  assert.ok(appearing.opacity > 0 && appearing.opacity < 1)
  assert.equal(appearing.angle, 0)
  await shot('rotate-appearing')
  for (const t of [0.999, 1, 1.001]) assert.equal((await pose(t)).angle, 0)
  assert.deepEqual(await pose(0.7), { angle: 90, opacity: 1 })
  await shot('rotate-end')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  await page.touchscreen.tap(195, 420)
  await rotate({ width: 768, height: 1024 })
  await shot('rotate-tablet')
  await rotate(landscape)
  assert.ok(await page.isVisible('#welcome[open]'))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !window.qa.game.paused)
  await shot('map')
  await tap('#settings')
  await tap('#en')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await rotate({ width: 320, height: 568 })
  assert.match(await prompt.innerText(), /horizontally/)
  assert.equal(await phone.evaluate((el) => el.getAnimations().length), 0)
  await shot('rotate-reduced')
  await page.keyboard.press('Escape')
  await rotate({ width: 768, height: 768 })
  await rotate(landscape)
  assert.ok(await page.isVisible('#options[open]'))
  assert.ok(await page.evaluate(() => window.qa.game.paused))
  await tap('#ru')
  await tap('#resume')
  await page.waitForFunction(() => !window.qa.game.paused)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await tap('#start-shift')
  await tap('#camera')
  const bed = '#garden-stock button:first-child'
  await tap(bed)
  await step(balance.beds[0].seconds + 0.05)
  await shot('garden')
  await tap(bed + '.ready')
  const { stemsAtHarvest, handCutExtra, recipes, wrapSeconds, tip } = balance.shifts
  const harvest = stemsAtHarvest + handCutExtra
  assert.deepEqual(await sale(), { stock: harvest, coins: 0, pending: 0, served: 0 })

  await tap('#camera')
  await arrangeOrder(page, tap, 0)
  // Time, stock, tips and the partial wrapper must survive a blocked turn.
  const before = await snapshot()
  await rotate(portrait)
  await step(60)
  await page.touchscreen.tap(195, 420)
  await page.keyboard.press('Escape')
  assert.deepEqual(await snapshot(), before)
  await rotate(landscape)
  assert.ok(await page.evaluate(() => !window.qa.game.paused))
  assert.deepEqual(await snapshot(), before)
  await step(wrapSeconds + 0.05)
  await tieOrder(page, tap, 0)
  await step(balance.shifts.flightMs / 1000)
  const stems = recipes[0][0][0]
  const stock = harvest - stems
  assert.deepEqual(await sale(), { stock, coins: 0, pending: 0, served: 0 })
  await shot('bouquet')
  await tap('#ticket-0[data-action=give]')
  await step(balance.counter.handoff)
  const coins = stems * balance.beds[0].prices[0] + tip
  assert.deepEqual(await sale(), { stock, coins: 0, pending: coins, served: 1 })
  await shot('sale')
  assert.deepEqual(errors, [])
  console.log(browser.version(), 'mobile harvest, rotation during wrapping and first sale passed', output)
} finally {
  await browser?.close()
  await server.close()
}
