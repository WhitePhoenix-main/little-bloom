import { arrangeOrder, tieOrder } from './assemble.mjs'
import { finishLocation } from './finish-location.mjs'
import { pressHud } from './hud.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/preparation/'
await mkdir(dir, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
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
  const tap = (selector) => pressHud(page, selector, 'tap')
  const ready = async () => {
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
    await page.evaluate(() => document.fonts.ready)
    await step(0)
  }
  const open = async (q = '') => {
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa' + q)
    await ready()
  }
  const shot = async (name, width = 1280, height = 720) => {
    await page.setViewportSize({ width, height })
    await step(0)
    await page.screenshot({ path: dir + name + '.png', animations: 'disabled' })
    const bad = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '#preparation button, .plan-board, .plan-awning, .plan-flower span,.plan-labels span, #garden-note, #camera, header button, #settings',
        ),
      ]
        .filter((el) => {
          const b = el.getBoundingClientRect()
          // The tilted wooden frame is a pseudo-element. Check the actual
          // coin and digits against the button, including text overflow.
          const overflow = el.matches('main.counter #wallet')
            ? [...el.querySelectorAll('.coin, #money')].some((item) => {
                const child = item.getBoundingClientRect()
                return child.left < b.left || child.right > b.right || item.scrollWidth > item.clientWidth + 2
              })
            : !el.matches('.plan-board') && el.scrollWidth > el.clientWidth + 2
          return (
            b.width &&
            (b.left < 0 ||
              b.right > innerWidth + 1 ||
              b.top < 0 ||
              b.bottom > innerHeight + 1 ||
              overflow ||
              (el.tagName === 'BUTTON' &&
                !el.disabled &&
                !el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))))
          )
        })
        .map((el) => el.id || el.className || el.textContent),
    )
    if (bad.length) errors.push([name, bad])
  }
  const read = async () => {
    assert.ok(await page.isVisible('#preparation'))
    assert.ok(await page.isHidden('#tickets'))
    assert.equal(await page.evaluate(() => window.qa.profile.shift.state.tickets.length), 0)
    return page
      .locator('.plan-row')
      .evaluateAll((rows) =>
        rows.map((row) =>
          ['.plan-need', '.plan-have', '.plan-missing'].map((id) =>
            Number(row.querySelector(id).textContent.replace('✓', '0')),
          ),
        ),
      )
  }
  await open()
  assert.deepEqual(await read(), [[3, 0, 3]])
  await shot('first')
  await shot('first-phone', 844, 390)
  await tap('#prepare-garden')
  await shot('sow', 844, 390)
  await tap('#garden-stock button:first-child')
  await step(1.5)
  await shot('growing')
  await step(4)
  await tap('#garden-note')
  assert.deepEqual(await read(), [[3, 3, 0]])
  await shot('ready')
  await step(40)
  assert.deepEqual(await read(), [[3, 6, 0]])
  await page.reload()
  await ready()
  assert.deepEqual(await read(), [[3, 6, 0]])
  await tap('#start-shift')
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.tickets.length), 1)
  await step(balance.counter.walkIn + 3 * balance.counter.stagger + 0.1)
  await shot('guests')
  await arrangeOrder(page, tap, 0)
  await step(balance.shifts.wrapSeconds + 0.1)
  await tieOrder(page, tap, 0)
  await tap('#ticket-0')
  await step(0.3)
  await shot('sale')
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 1)
  await page.evaluate(finishLocation, true)
  await tap('#next-shift')
  assert.deepEqual(
    (await read()).map((row) => row[0]),
    [5],
  )
  await tap('#start-shift')
  await page.evaluate(finishLocation, true)
  await tap('#next-shift')
  assert.deepEqual(
    (await read()).map((row) => row[0]),
    [2, 3],
  )
  await shot('tulips', 844, 390)
  await tap('#start-shift')
  await step(1.7)
  await page.reload()
  await ready()
  assert.ok(await page.isHidden('#preparation'))
  await open('&preview=mail')
  assert.deepEqual(await read(), [
    [4, 0, 4],
    [4, 0, 4],
    [6, 0, 6],
  ])
  await shot('mail')
  await shot('mail-phone', 844, 390)
  await tap('#prepare-garden')
  await tap('#garden-stock button:nth-child(3)')
  await step(6)
  await shot('mail-garden', 844, 390)
  await shot('mail-garden-small', 640, 360)
  await shot('mail-garden-wide', 568, 320)
  await tap('#garden-stock button.ready:nth-child(3)')
  await step(2)
  await tap('#camera')
  assert.deepEqual((await read())[2], [6, 4, 2])
  await shot('mail-half')
  await shot('mail-half-phone', 844, 390)
  await tap('#open-map')
  await tap('[data-shop="0"]')
  await tap('#open-map')
  await tap('[data-shop="5"]')
  await read()
  await step(60)
  await shot('mail-ready')
  await open('&preview=craft')
  await shot('craft-small', 640, 360)
  await shot('craft-wide', 568, 320)
  await open('&preview=festival')
  assert.deepEqual(await read(), [
    [6, 0, 6],
    [10, 0, 6],
    [6, 0, 6],
  ])
  await shot('festival')
  await shot('small', 640, 360)
  await shot('wide', 568, 320)
  await shot('square', 740, 640)
  await shot('tablet', 1024, 768)
  await shot('festival-phone', 844, 390)
  await tap('#settings')
  await tap('#en')
  await tap('#resume')
  await ready()
  await shot('english', 844, 390)
  await open('&preview=lake&tools')
  await shot('pier')
  await shot('pier-small', 640, 360)
  await shot('pier-wide', 568, 320)
  await tap('#plan-reserve')
  await tap('#reserve-1')
  await tap('#close')
  assert.deepEqual(
    (await read()).map((row) => row[0]),
    [6, 6, 4],
  )
  await tap('#start-shift')
  await step(1.7)
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.tickets[0].recipe), 1)
  await page.reload()
  await ready()
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    'preparation, harvest, tips, new beds, travel, reload, capacity, priority, RU/EN and six viewports OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
