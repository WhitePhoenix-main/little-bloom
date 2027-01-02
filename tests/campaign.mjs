import { arrangeOrder, tieOrder } from './assemble.mjs'
import { deferGift, pressHud } from './hud.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer, classicDist } from './legacy-server.mjs'
import { finishLocation } from './finish-location.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const folder = 'qa/campaign/'
await mkdir(folder, { recursive: true })
const { introLevels, shops } = balance.campaign
const levels = [
  balance.campaign.forest.levels.length,
  introLevels,
  ...shops.map((shop) => shop.levels.length),
]
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const errors = []
  const desktop = { width: 1366, height: 768 },
    phone = { width: 844, height: 390 }
  const page = await browser.newPage({ viewport: desktop, hasTouch: true, locale: 'ru-RU' })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const act = (selector) => pressHud(page, selector, 'tap')
  const advance = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const current = () => page.evaluate(() => window.qa.profile.location)
  async function ready() {
    await page
      .waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 25000 })
      .catch(async (error) => {
        console.error(
          await page.evaluate(() => ({
            text: document.body.innerText.slice(0, 400),
            dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id),
          })),
        )
        throw error
      })
    await page.evaluate(() => document.fonts.ready)
    await advance(0)
  }
  async function shot(name) {
    await page.screenshot({ path: folder + name + '.png', animations: 'disabled' })
    const over = await page.evaluate(() => {
      const elements = [
        ...document.querySelectorAll(
          'header button,nav button,#tickets .ticket,.shift-result,#settings,#sun-time',
        ),
      ].filter((e) => e.getBoundingClientRect().width)
      const problems = []
      for (const [i, e] of elements.entries()) {
        const b = e.getBoundingClientRect()
        if (b.left < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1)
          problems.push(e.id || e.className)
        for (const other of elements.slice(i + 1)) {
          if (e.contains(other)) continue
          const c = other.getBoundingClientRect()
          if (
            Math.min(b.right, c.right) > Math.max(b.left, c.left) + 1 &&
            Math.min(b.bottom, c.bottom) > Math.max(b.top, c.top) + 1
          )
            problems.push([e.id || e.className, other.id || other.className])
        }
      }
      return problems
    })
    assert.deepEqual(over, [], name)
  }
  await page.goto(url)
  await ready()
  await act('#open-map')
  assert.equal(await page.locator('#shop-map button[data-shop]:enabled').count(), 1)
  await shot('start-map')
  await act('#close-map')
  await act('#start-shift')
  assert.equal(await current(), 0)
  for (const [i, n] of levels.entries()) {
    assert.equal(await current(), i)
    const shop = shops[i - 2]
    if (shop) {
      // Plant while the last two guests are still approaching, before automatic sowing.
      await advance(balance.counter.walkIn + balance.counter.stagger + 0.1)
      assert.equal(await page.locator('#rank strong').textContent(), shop.name[0])
      assert.equal(
        (await page.getAttribute('#ticket-0', 'aria-label')).split(' · ')[0],
        shop.recipes[shop.levels[0].orders[0]].name[0],
      )
      if (i === 8) {
        for (const [width, height] of [
          [640, 360],
          [667, 375],
          [844, 390],
          [740, 640],
          [1024, 768],
        ]) {
          await page.setViewportSize({ width, height })
          await advance(0)
          await shot('festival-' + width)
        }
        await page.setViewportSize(desktop)
        await advance(0)
      }
      for (let bed = 0; bed < 3; bed++) {
        await act('#pot-' + bed)
      }
      await advance(Math.min(...shop.flowers.map((f) => f.seconds)) + 0.09)
      await shot('shop-' + (i + 1))
      if (i === 4 || i === 8) {
        await advance(
          Math.max(...shop.flowers.map((f) => f.seconds)) - Math.min(...shop.flowers.map((f) => f.seconds)),
        )
        await shot('flowers-' + (i + 1))
      }
      if (i === 2) {
        if (await page.isVisible('#pot-0[data-action="cut"]')) await act('#pot-0')
        await act('#ticket-0')
        await arrangeOrder(page, act, 0)
        assert.equal(await page.getAttribute('#ticket-0', 'data-action'), 'wrap')
        await advance(0.4)
        const before = await page.evaluate(() => window.qa.profile.shift.state)
        await act('#open-map')
        await act('[data-shop="0"]')
        assert.equal(await current(), 0)
        await advance(6)
        await act('#open-map')
        await act('[data-shop="2"]')
        await page.reload()
        await ready()
        const after = await page.evaluate(() => window.qa.profile.shift.state)
        // A newly stocked variety can start another guest's tip window on return.
        // The shop that was left behind must never consume any of that time.
        const patience = await page.evaluate(() => window.qa.profile.shift.patience)
        assert.deepEqual(
          after.tickets,
          before.tickets.map((t) =>
            t.patience === null && t.need.every((n, k) => n <= after.stock[k]) ? { ...t, patience } : t,
          ),
        )
        assert.deepEqual(after.trays, before.trays)
        assert.ok(after.stock.every((count, i) => count >= before.stock[i]))
        assert.ok(after.stock.some((count, i) => count > before.stock[i]))
        assert.equal(after.revenue, before.revenue)
        await advance(2)
        await tieOrder(page, act, 0)
        await act('#ticket-0')
        assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 1)
      }
      if (i === 4 || i === 8) {
        await act('#orders')
        await shot('menu-' + (i + 1))
        assert.ok(await page.locator('#contents').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
        await act('#close')
      }
    }
    for (let j = 0; j < n; j++) {
      await page.evaluate(finishLocation, true)
      assert.equal(await page.evaluate((i) => window.qa.profile.cleared(i), i), j + 1)
      if (j === 0 && shop) {
        // The results cover the register. Use their Equipment button.
        await act('#get-gear')
        const item = shop.equipment.findIndex((e) => e.cost <= Math.min(...shop.equipment.map((e) => e.cost)))
        const id = '#equip-' + item
        if (i === 2 || i === 5) await shot('gear-' + (i + 1))
        assert.ok(await page.isEnabled(id))
        await act(id)
        assert.ok(await page.evaluate((item) => window.qa.game.installed[item], item))
      }
      if (j === n - 1) {
        if (i === 1 || i === 4 || i === 8) await shot('finish-' + (i + 1))
        if (i < levels.length - 1) assert.ok(await page.evaluate((i) => window.qa.profile.unlocked(i + 1), i))
      }
      await act('#next-shift')
      if (j + 1 < n || i + 1 < levels.length) {
        assert.ok(await page.isVisible('#preparation'))
        assert.equal(await page.evaluate(() => window.qa.profile.shift.state.tickets.length), 0)
        await act('#start-shift')
      }
      if (i === 2 && j === 0) {
        await advance(3.5)
        const index = await page.evaluate(() => window.qa.game.installed.indexOf(true))
        assert.ok(index >= 0 && index < 3)
        const before = await page.evaluate(() => window.qa.game.coins)
        const action = shop.equipment[index].action
        const pick = '#fittings [data-tool="' + action + '"]'
        if (balance.counter.charmSets[action])
          assert.equal(
            await page.locator('#charms button:visible').count(),
            balance.counter.charmSets[action].length,
          )
        await act(pick)
        assert.ok(await page.isVisible('#toast'))
        assert.equal(await page.innerText('#toast'), await page.getAttribute(pick, 'aria-label'))
        assert.equal(await page.evaluate(() => window.qa.game.coins), before)
        await shot('installed-gear')
      }
    }
    console.log('Passed shop', i + 1, 'levels', n)
    if (i === 2) {
      await page.setViewportSize(phone)
      await advance(0)
      await act('#open-map')
      await shot('phone-map')
      await act('#close-map')
    }
    if (i === 5) await page.setViewportSize(desktop)
  }
  await shot('final-map')
  const total = levels.reduce((a, b) => a + b, 0)
  assert.ok((await page.innerText('.map-total')).includes(total + '/' + total))
  await act('#close-map')
  // Transfer all nine tills into the standalone build, isolated from the web profile.
  await act('#wallet')
  const download = page.waitForEvent('download')
  await act('#export')
  const file = await (await download).path()
  await act('#dismiss')
  await ready()
  const offline = await browser.newPage({ offline: true, viewport: phone, locale: 'ru-RU' })
  offline.on('pageerror', (e) => errors.push(e.message))
  await offline.goto(pathToFileURL(classicDist + '/Little-Bloom.html').href)
  await deferGift(offline)
  await offline.locator('#wallet').click()
  await offline.locator('#save-file').setInputFiles(file)
  await offline.locator('#confirm-load').click({ timeout: 8000 })
  await offline.locator('main.outlet').waitFor()
  await offline.reload()
  await offline.locator('main.outlet').waitFor()
  assert.equal(await offline.textContent('#rank strong'), shops.at(-1).name[0])
  await pressHud(offline, '#open-map')
  assert.ok((await offline.innerText('.map-total')).includes(total + '/' + total))
  await offline.close()
  await act('#free-shift')
  assert.equal(await page.innerText('#plan-title'), 'Смена 1')
  await act('#start-shift')
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.day), levels.at(-1))
  await page.reload()
  await ready()
  assert.equal(await current(), levels.length - 1)
  await act('#open-map')
  await act('[data-shop="2"]')
  await act('#free-shift')
  await act('#start-shift')
  await advance(30)
  await page.setViewportSize(phone)
  await advance(0)
  await act('#settings')
  await act('#en')
  await act('#resume')
  await ready()
  assert.equal(await page.textContent('#rank strong'), shops[0].name[1])
  await shot('phone-en')
  await act('#open-map')
  await act('[data-shop="0"]')
  assert.equal(await current(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Chrome',
    browser.version(),
    total,
    'levels. Returning to a wrapped order, gear, free play, reload, en, map OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
