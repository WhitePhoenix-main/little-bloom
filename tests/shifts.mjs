import { arrangeOrder, tieOrder } from './assemble.mjs'
import { pressHud } from './hud.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }

const folder = 'qa/shifts/'
await mkdir(folder, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  console.log(browser.version())
  for (const [mode, width, height] of [
    ['desktop', 1366, 768],
    ['phone', 390, 844],
  ]) {
    const touch = mode === 'phone'
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      locale: 'ru-RU',
    })
    const errors = []
    page.on('pageerror', (e) => {
      console.error(e)
      errors.push(e.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const advance = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
    const ready = async () => {
      await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 10000 })
      await page.evaluate(() => document.fonts.ready)
      await advance(0)
    }
    const click = (selector) => pressHud(page, selector, touch ? 'tap' : 'click', { timeout: 3000 })
    const capture = async (name) => {
      await page.screenshot({ path: folder + mode + '-' + name + '.png', animations: 'disabled' })
    }
    const wallet = () => page.evaluate(() => window.qa.game.coins)
    const ticket = async (i, act) => {
      const key = '#ticket-' + i
      assert.equal(await page.locator(key).getAttribute('data-action'), act)
      await click(key)
    }
    await page.goto(url)
    await ready()
    await click('#start-shift')
    await advance(balance.counter.walkIn + 0.1)
    assert.equal(await page.locator('.ticket:visible').count(), 1)
    assert.ok(await page.isVisible('#pad-1.locked'))
    assert.equal(await page.locator('.charm-request').count(), 0)
    await capture('start')
    await click('#pot-0[data-action=plant]')
    await advance(3.1)
    await capture('harvest')
    if (touch) {
      await click('#pot-0[data-action=cut]')
    }
    await advance(2.4)
    assert.equal(await page.locator('.ticket:visible').count(), balance.shifts.tickets)
    await click('#pot-0[data-action=select]')
    await click('#pad-0[data-action=place]')
    assert.equal(await page.locator('.ticket .serve-action[data-supply]:visible').count(), 1)
    assert.equal(await page.textContent('#ticket-3 .ingredients em'), '2')
    assert.equal(await page.locator('.ticket .order-check:visible').count(), 0)
    await arrangeOrder(page, click, 0)
    assert.equal(await page.locator('.ticket .order-check:visible').count(), 1)
    assert.equal(await page.textContent('#ticket-3 .ingredients em'), '2')
    await advance(0.7)
    await page.reload()
    await ready()
    assert.equal(await page.locator('#ticket-0').getAttribute('data-action'), 'wrap')
    assert.equal(await page.locator('.ticket .order-check:visible').count(), 0)
    await advance(1)
    await tieOrder(page, click, 0)
    await ticket(0, 'give')
    await advance(0.55)
    await capture('delivery')
    // Keep serving from the first tray, even when the remaining guests are
    // at the far ends of the counter. Let the gardener restock the daisies.
    for (const slot of [1, 1, 0]) {
      for (let i = 0; i < 80; i++) {
        const stocked = await page.evaluate((slot) => {
          const { stock, tickets } = window.qa.profile.shift.state
          return tickets[slot].need[0] <= stock[0]
        }, slot)
        if (stocked) break
        await advance(0.25)
      }
      await arrangeOrder(page, click, slot)
      await advance(balance.shifts.wrapSeconds + 0.1)
      await tieOrder(page, click, slot)
      await ticket(slot, 'give')
    }
    await capture('result')
    const box = await page.locator('.shift-result').boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= width, 'shift result cropped')
    assert.equal(await page.evaluate(() => window.qa.profile.shifts.completed), 1)
    const funds = await wallet()
    await click('#new-bed')
    await click('#upgrade-1')
    assert.equal(await wallet(), funds - balance.beds[1].costs[0])
    await click('#next-shift')
    await click('#start-shift')
    await advance(7)
    assert.ok(await page.isVisible('#charm-leaf[data-tool=leaf]'))
    assert.ok(await page.isVisible('#ticket-0[data-charm=leaf] .charm-request'))
    assert.equal(await page.locator('#ticket-1 .charm-request').count(), 0)
    assert.equal(await page.locator('#charms button:visible').count(), 3)
    await capture('tulips')
    await click('#shift')
    assert.equal(await page.evaluate(() => window.qa.game.paused), true)
    await capture('info')
    await click('#resume-shift')
    await page.waitForFunction(() => !window.qa.game.paused)
    const before = await wallet()
    await page.addInitScript(() => {
      const now = Date.now
      Date.now = () => now() + 3600000
    })
    await page.reload()
    await ready()
    const restocked = await page.evaluate(() => window.qa.profile.shift.state.stock)
    assert.equal(await wallet(), before)
    assert.deepEqual(restocked, [balance.shifts.basket, balance.shifts.basket, 0])
    await capture('idle')
    await page.reload()
    await ready()
    assert.equal(await wallet(), before)
    assert.deepEqual(await page.evaluate(() => window.qa.profile.shift.state.stock), restocked)
    assert.ok(await page.isVisible('#charm-leaf[data-tool=leaf]'))
    assert.ok(await page.isVisible('#ticket-0[data-charm=leaf] .charm-request'))
    await page.goto(url + '&preview=lake')
    await ready()
    await click('#start-shift')
    await advance(20)
    await capture('lake')
    if (touch) {
      for (const [w, h] of [
        [844, 390],
        [320, 568],
        [740, 640],
      ]) {
        await page.setViewportSize({ width: w, height: h })
        await advance(0)
        await capture('lake-' + w)
      }
      await page.setViewportSize({ width, height })
    }
    await arrangeOrder(page, click, 0)
    await advance(1)
    await tieOrder(page, click, 0)
    await ticket(0, 'give')
    await page.reload()
    await ready()
    assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 1)
    await arrangeOrder(page, click, 1)
    await advance(1)
    await tieOrder(page, click, 1)
    await ticket(1, 'give')
    for (let i = 0; i < 100 && (await page.isDisabled('#scissors')); i++) await advance(0.2)
    await click('#scissors:enabled')
    assert.ok(await page.evaluate(() => window.qa.game.extra().handPicked > 0))
    await page.reload()
    await ready()
    assert.ok(await page.evaluate(() => window.qa.game.extra().handPicked > 0))
    await page.goto(url + '&preview=festival')
    await ready()
    await click('#start-shift')
    await advance(120)
    await click('#open-map')
    await capture('route')
    await click('[data-shop="1"]')
    assert.equal(await page.evaluate(() => window.qa.profile.location), 1)
    await click('#shift')
    await click('#level-map')
    await click('[data-shop="8"]')
    assert.equal(await page.evaluate(() => window.qa.profile.location), 8)
    await page.reload()
    await ready()
    assert.equal(await page.evaluate(() => window.qa.profile.location), 8)
    assert.deepEqual(errors, [])
    console.log(mode, 'passed, offline stock', restocked)
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
