import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { finishLocation } from './finish-location.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/home/'
await mkdir(dir, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  // Hold the module so the screenshot catches the initial HTML, even with a warm cache.
  const splash = await browser.newPage({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false })
  await splash.goto(url)
  await splash.locator('#loading').screenshot({ path: dir + 'loading.png', animations: 'disabled' })
  await splash.close()
  const page = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    viewport: { width: 1366, height: 768 },
  })
  page.setDefaultTimeout(16000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  const step = (t) => page.evaluate((dt) => window.qa.advance(dt), t)
  const tap = (selector) => page.locator(selector).tap()
  const ready = async () => {
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
    await page.evaluate(() => document.fonts.ready)
    await step(0)
  }
  const open = async (q = '') => {
    await page.goto(url + '?qa' + q)
    await ready()
    assert.ok(await page.isHidden('#loading'))
  }
  const shot = async (name, width, height) => {
    if (width) await page.setViewportSize({ width, height })
    await step(0)
    await page.screenshot({ path: dir + name + '.png', animations: 'disabled' })
    const issues = await page.evaluate(() => {
      const root =
        document.querySelector('dialog[open]') ?? document.querySelector('#panel:not([hidden])') ?? document
      const nodes =
        root === document
          ? '#preparation button, #settings, header button, .plan-board, .bloom-logo, .shift-result'
          : '.book-content, .book-heading, .book-stamp, .book-turn, .goal-card, .map-route, .map-label, .map-heading, #contents, .book-ok'
      const errors = []
      for (const el of root.querySelectorAll(nodes)) {
        const r = el.getBoundingClientRect()
        if (!r.width || getComputedStyle(el).visibility === 'hidden') continue
        const id = el.id || el.className
        if (
          r.left < -2 ||
          r.right > innerWidth + 2 ||
          (el.scrollWidth > el.clientWidth + 3 && !el.matches('.plan-board,.bloom-logo,.shift-result'))
        )
          errors.push('wide: ' + id)
        if (root === document) {
          if (r.top < -1 || r.bottom > innerHeight + 1) errors.push('cropped: ' + id)
          if (
            el.matches('button:enabled') &&
            !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          )
            errors.push('blocked: ' + id)
        }
      }
      return errors
    })
    if (issues.length) errors.push([name, issues])
  }
  const close = () => tap('#book-close')
  const charges = () => page.evaluate(() => window.qa.profile.sunshine)
  await open()
  await shot('home')
  await shot('portrait', 390, 844)
  await tap('[data-stage="2"]')
  await shot('locked')
  assert.ok(await page.isHidden('[data-action="play"]'))
  await close()
  await tap('#plan-goals')
  await shot('goals')
  const time = await page.evaluate(() => window.qa.game.time)
  await step(20)
  assert.equal(await page.evaluate(() => window.qa.game.time), time)
  await page.keyboard.press('Escape')
  await tap('#home-album')
  await shot('album')
  assert.equal(await page.locator('.book-stamp:not(.unseen)').count(), 1)
  await tap('.book-stamp:not(.unseen)')
  assert.match(await page.innerText('#album-hint'), /Рост за/)
  await tap('.book-stamps:has(.book-stamp:not(.unseen)) button:nth-child(2)')
  assert.match(await page.innerText('#album-hint'), /грядку/)
  assert.equal(await page.locator('.book-stamp[aria-pressed=true]').count(), 1)
  await tap('#album-next')
  await tap('#album-next')
  assert.equal(await page.locator('.book-stamp.unseen').count(), 6)
  await shot('future')
  await tap('[data-action="map"]')
  await shot('map-phone')
  await tap('#close-map')
  await tap('#home-sun')
  await shot('sun-empty')
  await tap('[data-action="tasks"]')
  await shot('tasks', 1280, 720)
  assert.equal(await page.locator('[data-award]:enabled').count(), 0)
  await close()
  await tap('#home-upgrades')
  await shot('upgrades')
  await tap('#close')
  await tap('.bloom-step.today')
  await tap('#florist-book [data-action=play]')
  await tap('#shift')
  await shot('pause', 390, 844)
  await tap('#shift-album')
  assert.ok(await page.isVisible('#album-hint'))
  await step(25)
  assert.equal(await page.evaluate(() => window.qa.game.time), time)
  await close()
  await page.setViewportSize({ width: 1280, height: 720 })
  assert.equal(await page.evaluate(() => window.qa.game.paused), false)
  await page.evaluate(finishLocation, true)
  await shot('victory')
  assert.ok(await page.isVisible('#result-tasks'))
  const before = await charges()
  await tap('#result-tasks')
  await shot('claim', 390, 844)
  await tap('[data-award="bouquets"]')
  assert.equal(await charges(), before + balance.milestones.bouquets.sun)
  assert.equal(await page.locator('[data-award="bouquets"]').count(), 0)
  await close()
  assert.ok(await page.isHidden('#result-tasks'))
  await tap('#next-shift')
  await page.reload()
  await ready()
  assert.equal(await charges(), before + balance.milestones.bouquets.sun)
  await tap('#home-tasks')
  assert.ok(await page.isVisible('.goal-card.paid'))
  await tap('[data-book="sun"]')
  await shot('sun')
  await tap('#florist-book [data-action="use"]')
  assert.equal(await charges(), before)
  await step(2)
  assert.equal(await page.evaluate(() => window.qa.profile.sunLeft), balance.sunshine.seconds - 2)
  await tap('#home-upgrades')
  await tap('#upgrade-1')
  await tap('#home-album')
  assert.equal(await page.locator('.book-stamp:not(.unseen)').count(), 5)
  await tap('.book-stamps:last-of-type button:first-child')
  assert.match(await page.innerText('#album-hint'), /за букет/)
  await shot('album-unlocked', 568, 320)
  await close()
  await open('&preview=festival')
  await step(5)
  await shot('festival', 1366, 768)
  await tap('#open-map')
  await shot('map')
  await tap('#close-map')
  await tap('#home-album')
  await shot('festival-album')
  await close()
  await shot('festival-small', 320, 568)
  await tap('#home-tasks')
  await shot('tasks-small')
  await close()
  await shot('festival-wide', 568, 320)
  await tap('#home-album')
  await shot('album-wide')
  await close()
  await tap('#settings')
  await tap('#en')
  await tap('#resume')
  await ready()
  await tap('#home-tasks')
  await shot('tasks-en')
  await close()
  await shot('home-en', 390, 844)
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    'home, goals, claims, reload, boost, album, unlock, visits, map, RU/EN and five viewports OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
