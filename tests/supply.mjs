import { arrangeOrder, tieOrder } from './assemble.mjs'
import { finishLocation } from './finish-location.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const folder = 'qa/supply/'
await mkdir(folder, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    viewport: { width: 1280, height: 720 },
  })
  page.setDefaultTimeout(7500)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  const step = (t) => page.evaluate((t) => window.qa.advance(t), t)
  const tap = (selector) => page.locator(selector).tap()
  const ready = async () => {
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 20000 })
    await page.evaluate(() => document.fonts.ready)
    await step(0)
  }
  const open = async (query) => {
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa' + query)
    await ready()
  }
  const shot = async (name, width = 1280, height = 720) => {
    await page.setViewportSize({ width, height })
    await step(0)
    await page.screenshot({ path: folder + name + '.png', animations: 'disabled' })
    const bad = await page.evaluate(() =>
      Array.from(document.querySelectorAll('nav button:enabled,#camera,header button:enabled'))
        .filter((el) => {
          const b = el.getBoundingClientRect()
          return (
            b.width &&
            (b.left < 0 ||
              b.right > innerWidth + 1 ||
              !el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)))
          )
        })
        .map((el) => el.id || el.textContent),
    )
    assert.deepEqual(bad, [], name)
  }
  const state = () =>
    page.evaluate(() => {
      const { game, shift } = window.qa.profile
      return {
        coins: game.coins,
        pending: shift.pending,
        stock: game.beds.map((_, i) => shift.available(game, i)),
        served: shift.state.served,
        tickets: shift.state.tickets,
        combo: shift.state.comboLeft,
      }
    })
  await open('')
  await tap('#start-shift')
  await step(1.6)
  await tap('#camera')
  assert.ok((await page.isHidden('#tickets')) && (await page.isHidden('#register')))
  await shot('sow')
  await tap('#garden-stock button:first-child')
  await step(1.45)
  await shot('sprouts', 844, 390)
  await step(3.3)
  await shot('harvest')
  assert.equal((await state()).stock[0], balance.shifts.stemsAtHarvest)
  await step(35)
  await shot('stock', 844, 390)
  const stored = await state()
  assert.equal(stored.coins, 0)
  assert.equal(stored.stock[0], balance.shifts.basket)
  assert.equal(stored.served, 0)
  await tap('#camera')
  await arrangeOrder(page, tap, 0)
  await step(balance.shifts.wrapSeconds + 0.05)
  await tieOrder(page, tap, 0)
  await shot('bouquet')
  const packed = await state()
  assert.equal(packed.stock[0], stored.stock[0] - 1)
  await tap('#camera')
  await step(35)
  await shot('waiting')
  const waiting = await state()
  assert.equal(waiting.coins, 0)
  assert.equal(waiting.served, 0)
  assert.deepEqual(waiting.tickets, packed.tickets)
  await tap('#camera')
  await tap('#ticket-0')
  await step(0.35)
  await shot('sale')
  const paid = await state()
  assert.equal(paid.served, 1)
  assert.equal(paid.coins, 0)
  assert.ok(paid.pending > 0)
  await tap('#camera')
  await step(42)
  assert.equal((await state()).combo, paid.combo)
  assert.equal((await state()).coins, paid.coins)
  await tap('#improve')
  assert.match(await page.innerText('#panel'), /между попытками/i)
  await tap('#close')
  await tap('#camera')
  await page.evaluate(finishLocation, true)
  await tap('#next-shift')
  assert.ok((await state()).coins >= paid.pending)
  await tap('#start-shift')
  await page.evaluate(finishLocation, true)
  await tap('#next-shift')
  // The shop supplies tulips after level two at no cost.
  const funds = (await state()).coins
  await tap('#prepare-garden')
  await step(25)
  const grown = await state()
  assert.equal(grown.coins, funds)
  assert.ok(grown.stock[1] > 0)
  await tap('#garden-note')
  await tap('#start-shift')
  await step(1.7)
  assert.equal((await state()).stock[1], grown.stock[1])
  assert.ok(await page.isVisible('#pot-1[data-action=select]'))
  await open('&preview=forest&tools&view=garden')
  assert.ok(await page.isVisible('#garden-stock'))
  await step(4)
  await shot('forest')
  await shot('forest-phone', 844, 390)
  await shot('small', 640, 360)
  await shot('wide', 568, 320)
  await open('&preview=mail&tools')
  await tap('#start-shift')
  await tap('#camera')
  await shot('mail')
  await shot('mail-phone', 844, 390)
  await open('&preview=lake')
  await tap('#start-shift')
  await tap('#camera')
  const before = await state()
  await step(60)
  assert.equal((await state()).coins, before.coins)
  await shot('lake')
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    'garden supply, manual sale, tips, tulip unlock, three gardens and four sizes passed',
  )
} finally {
  await browser?.close()
  await server.close()
}
