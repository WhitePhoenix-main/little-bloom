import { arrangeOrder, tieOrder } from './assemble.mjs'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }

const folder = 'qa/service/'
await mkdir(folder, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser

// Check real hit targets as well as tiny three-flower recipes inside their speech bubbles.
function inspect() {
  const issues = []
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  if (document.querySelector('main.counter')) {
    const painted = Array.from(document.querySelectorAll('.counter-pot img')).some(visible)
    if (painted === !!window.qa.profile.shift.outlet) issues.push('wrong plant layer for shop')
  }
  const targets = [
    ...document.querySelectorAll(
      'header button, #settings, #tickets button, nav button, #plots button, .shift-result',
    ),
  ].filter(visible)
  for (const el of targets) {
    const rect = el.getBoundingClientRect()
    const name = el.id || el.className
    if (rect.left < -1 || rect.top < -1 || rect.bottom > innerHeight + 1 || rect.right > innerWidth + 1)
      issues.push('cropped ' + name)
    const middle = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
    // Growth timers are deliberately transparent to taps on the 3D bed.
    if (!el.disabled && !el.contains(middle) && !middle.closest('.shift-result'))
      issues.push('covered ' + name)
  }
  for (const el of document.querySelectorAll('.slip,.pot-label,.map-label')) {
    if (!visible(el)) continue
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      issues.push('overflow ' + el.className + ': ' + el.innerText)
    const rect = el.getBoundingClientRect()
    for (const stamp of el.querySelectorAll(
      '.ingredients i, .sample, .tip-track, .charm-request, .serve-action',
    )) {
      const box = stamp.getBoundingClientRect()
      if (
        box.width < 1 ||
        box.height < 1 ||
        box.left < rect.left ||
        box.right > rect.right ||
        box.top < rect.top ||
        box.bottom > rect.bottom
      )
        issues.push('stamp outside ' + el.innerText)
    }
  }
  return issues
}

// Play a whole level through the station controls. Customer buttons may only serve.
// Game time is stepped via the same loop that drives the 3D scene.
function play() {
  const { profile, advance } = window.qa
  for (let n = 0; n < 1200 && !profile.shift.done; n++) {
    const shift = profile.shift
    if (shift.visit) {
      if (!shift.visit.open) document.getElementById('rare-request').click()
      document.querySelector('[data-forest="decline"]').click()
      continue
    }
    if (shift.blocked) throw Error('Missed a mandatory goal on ' + (shift.state.day + 1))
    if (shift.preparing) {
      advance(40)
      document.getElementById('start-shift').click()
      continue
    }
    const button = (selector) => document.querySelector(selector + ':not([hidden],.approaching):enabled')
    const order = button('#ticket-0')
    if (order) {
      const { tickets, trays } = profile.shift.state
      const { action, charm, paper, ribbon } = order.dataset
      if (action === 'give') order.click()
      if (action === 'charm') {
        button('#fittings button[data-tool="' + charm + '"]').click()
        button('#pad-0').click()
      }
      if (action === 'fold' || action === 'tie') {
        button('#rack-' + (action === 'fold' ? paper : ribbon)).click()
        button('#pad-0').click()
      }
      if (action === 'choose') {
        const i = tickets[0].need.findIndex(
          (n, i) => n > trays[0].packed[i] && button('#pot-' + i + '[data-action=select]'),
        )
        if (i >= 0) {
          const pot = button('#pot-' + i)
          if (pot.getAttribute('aria-pressed') !== 'true') pot.click()
          button('#pad-0[data-action=place]').click()
        }
      }
    }
    for (const action of ['cut', 'keep', 'plant']) button('.pot[data-action="' + action + '"]')?.click()
    advance(0.35)
  }
  if (!profile.shift.done)
    throw Error('Stalled at shop ' + profile.location + ' level ' + profile.shift.state.day)
}

try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const phone = { width: 844, height: 390 }
  const page = await browser.newPage({ viewport: phone, locale: 'ru-RU', hasTouch: true, isMobile: true })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = (name) => page.screenshot({ path: folder + name + '.png', animations: 'disabled' })
  const tap = (id) => page.locator(id).tap()
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const ready = async () => {
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 25000 })
    await page.evaluate(() => document.fonts.ready)
    await step(0)
  }
  const check = async (name) => {
    await shot(name)
    for (const issue of await page.evaluate(inspect)) errors.push(name + ': ' + issue)
  }
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
  await ready()
  await tap('#start-shift')
  await step(balance.counter.walkIn + 0.1)
  assert.equal(await page.locator('.ticket:visible').count(), 1)
  assert.equal(await page.locator('.pad:visible:not(.locked)').count(), 1)
  assert.ok(await page.isVisible('#pad-1.locked .tray-lock'))
  await check('start')
  await tap('#pot-1')
  assert.match(await page.innerText('#panel'), /между попытками/i)
  await tap('#close')
  assert.ok(await page.isVisible('#pot-0 .tap-guide'))
  await tap('#pot-0[data-action=plant]')
  assert.ok(await page.isDisabled('#pot-0'))
  await step(balance.beds[0].seconds + 0.05)
  await tap('#pot-0[data-action=cut]')
  await step(balance.counter.stagger)
  assert.equal(
    await page.locator('.ticket:visible').count(),
    balance.campaign.forest.levels[0].phases[0].seats,
  )
  await check('full-counter')
  await arrangeOrder(page, tap, 0)
  await step(balance.shifts.wrapSeconds + 0.05)
  await tieOrder(page, tap, 0)
  assert.ok(await page.isVisible('#ticket-0 .tap-guide'))
  await tap('#pad-0')
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 0)
  assert.equal(await page.getAttribute('#ticket-0', 'data-action'), 'give')
  await tap('#ticket-0[data-action=give]')
  assert.ok(await page.isHidden('.tap-guide'))
  await step(balance.counter.turnaround + balance.counter.walkIn + 0.1)
  for (let i = 1; i < 3; i++) {
    await arrangeOrder(page, tap, 0)
    await step(balance.shifts.wrapSeconds + 0.1)
    await tieOrder(page, tap, 0)
    await tap('#ticket-0[data-action=give]')
    await step(balance.counter.turnaround + balance.counter.walkIn + 0.1)
  }
  if (await page.isVisible('[data-forest=decline]')) await tap('[data-forest=decline]')
  await check('victory')
  assert.equal(await page.locator('.prize .lit').count(), 3)
  await tap('#collapse')
  await check('folded')
  await tap('.prize')
  await tap('#shift')
  await shot('goals')
  await tap('#level-map')
  assert.match(await page.innerText('[aria-current] .map-progress'), /1\/25/)
  assert.ok(await page.evaluate(() => window.qa.game.paused))
  await shot('map')
  await tap('[aria-current]')
  await ready()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const levels = [
    balance.campaign.forest.levels.length,
    balance.campaign.introLevels,
    ...balance.campaign.shops.map((s) => s.levels.length),
  ]
  for (const [location, count] of levels.entries()) {
    assert.equal(await page.evaluate(() => window.qa.profile.location), location)
    if (location) {
      await step(2)
      await check('shop-' + (location + 1))
    }
    if (location === 2) {
      // The first garden order is two clovers. The second uses both other varieties.
      const [clover, cornflower, buttercup] = balance.campaign.shops[0].flowers
      for (const i of [2, 1, 0]) await tap('#pot-' + i + '[data-action=plant]')
      await step(clover.seconds + 0.06)
      await tap('#pot-0[data-action=cut]')
      await arrangeOrder(page, tap, 0)
      await step(cornflower.seconds - clover.seconds)
      await tap('#pot-1[data-action=cut]')
      await step(buttercup.seconds - cornflower.seconds)
      await tap('#pot-2[data-action=cut]')
      await check('garden-phone')
      await page.setViewportSize({ width: 1366, height: 768 })
      await step(0)
      await check('garden')
      await step(balance.shifts.wrapSeconds + 0.05)
      await tieOrder(page, tap, 0)
      await tap('#ticket-0[data-action=give]')
      await arrangeOrder(page, tap, 1, [2, 1])
      await step(balance.shifts.wrapSeconds + 0.05)
      await tieOrder(page, tap, 1)
      await tap('#ticket-1[data-action=give]')
      await step(0.65)
      await check('garden-service')
      await page.setViewportSize(phone)
      await step(0)
    }
    if (location === 5 || location === 1 || location === 8) {
      for (const [width, height] of [
        [640, 360],
        [568, 320],
        [667, 375],
        [844, 390],
        [1024, 768],
        [1366, 768],
        [1280, 720],
        [1920, 1080],
      ]) {
        await page.setViewportSize({ width, height })
        await step(0)
        await check('counter-' + location + '-' + width)
      }
      await page.setViewportSize(phone)
      await step(0)
    }
    for (let i = 0; i < count; i++) {
      if (location || i) await page.evaluate(play)
      assert.equal(await page.evaluate(() => window.qa.profile.cleared(window.qa.profile.location)), i + 1)
      if (i === count - 1) {
        await step(1)
        await check('finish-' + (location + 1))
      }
      await tap('#next-shift')
      if (i + 1 < count || location + 1 < levels.length) await tap('#start-shift')
    }
    console.log('Shop', location + 1, count, 'levels via pots')
  }
  await shot('complete')
  assert.ok(await page.isVisible('#shop-map'))
  assert.equal(
    (await page.locator('.map-progress .cleared').count()) +
      (await page.evaluate(() => window.qa.profile.cleared(0))),
    levels.reduce((a, b) => a + b),
  )
  assert.deepEqual(errors, [])
  console.log('Chrome', browser.version(), 'hand-laid recipes, touch, awards, goals, map, reduced motion OK')
} finally {
  await browser?.close()
  await server.close()
}
