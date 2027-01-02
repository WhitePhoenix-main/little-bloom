import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

// Release scenarios deliberately avoid any test-only object, simulation hook,
// fixture or imported save. Read the actual browser journal after real input.
export const release = process.env.LB_BUILD || 'dist'
export const portable = release + '/Little-Bloom.html'
export const releaseQuery = '?qa&fixture=orders&clock=manual&lang=en&ads=success'
const touchPages = new WeakSet()
export const screen = (page) => page.locator('#bloom>.screen:last-child')
export const at = (page, name) =>
  page.locator('#bloom>.screen:last-child[data-page="' + name + '"]').waitFor({ state: 'visible' })
export const find = (page, act, id) =>
  screen(page).locator('[data-act="' + act + '"]' + (id === undefined ? '' : '[data-id="' + id + '"]'))
export async function press(page, act, id) {
  const button = find(page, act, id).first()
  if (touchPages.has(page)) await button.tap()
  else await button.click()
}
export async function journal(page) {
  const current = await page.evaluate(() => {
    const records = ['little-bloom:17:a', 'little-bloom:17:b'].map((k) => JSON.parse(localStorage.getItem(k)))
    return records.filter(Boolean).sort((a, b) => b.revision - a.revision)[0]
  })
  assert.equal(current?.version, 17)
  assert.ok(current.revision > 0)
  return current
}
export async function loaded(page) {
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 20000 })
  await screen(page).waitFor({ state: 'attached' })
  const exposed = await page.evaluate(async () => {
    await document.fonts.ready
    // An element named "bloom" can be exposed as a Window named property.
    const element = document.getElementById('bloom')
    return !!(window.qa || window.stepBloom || window.mockBloom || (window.bloom && window.bloom !== element))
  })
  assert.equal(exposed, false, 'Release must not expose the QA driver')
}
export async function launch(page) {
  await at(page, 'world')
  await press(page, 'prepare', '1')
  await at(page, 'prepare')
  await press(page, 'launch', '1.0')
  await at(page, 'counter')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  const imageLayers = await page.evaluate(async () =>
    Promise.all(
      ['.sb-room', '.sb-sprite'].map(async (selector) => {
        const value = getComputedStyle(document.querySelector(selector)).backgroundImage
        const src = /^url\("(.+)"\)$/.exec(value)?.[1]
        if (!src) return false
        const image = new Image()
        image.src = src
        await image.decode()
        return image.naturalWidth > 0 && image.naturalHeight > 0
      }),
    ),
  )
  assert.deepEqual(
    imageLayers,
    [true, true],
    'Both the room and the equipment must be present in the rendered counter',
  )
  await page.locator('.sb-total:text-is("0/3")').waitFor()
}
export async function wrap(page) {
  await page.locator('.sb-well[data-stock="1"] [data-act="stem"][data-id="daisy.white"]').waitFor()
  await press(page, 'stem', 'daisy.white')
  await page.locator('.sb-board.sb-filled').waitFor()
  await press(page, 'paper', 'cream')
  await page.locator('.sb-board.sb-working').waitFor()
}
export async function deliver(page, n) {
  await page.locator('.sb-board.sb-filled:not(.sb-working)').waitFor()
  await press(page, 'ribbon', 'red')
  const ticket = page.locator('.sb-order.sb-match').first()
  await ticket.waitFor()
  if (touchPages.has(page)) await ticket.tap()
  else await ticket.click()
  if (n < 3) await page.locator('.sb-total:text-is("' + n + '/3")').waitFor()
  else await at(page, 'result')
}
export async function frame(page, dir, name) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await page.screenshot({ path: dir + '/' + name + '.png' })
}
export async function withRelease(label, check) {
  const dir = 'qa/lb10/' + label
  await mkdir(dir, { recursive: true })
  const browser = await chromium.launch({ channel: process.env.LB_BROWSER ?? 'chrome', headless: true })
  const report = { browser: browser.version(), build: release, passed: false, errors: [] }
  const create = async (options = {}) => {
    const page = await browser.newPage({
      locale: 'ru-RU',
      viewport: { width: 1366, height: 768 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
      ...options,
    })
    page.setDefaultTimeout(10000)
    if (options.hasTouch) touchPages.add(page)
    page.setDefaultNavigationTimeout(25000)
    page.on('pageerror', (error) => report.errors.push(error.message.slice(0, 320)))
    page.on('console', (message) => {
      if (message.type() === 'error') report.errors.push(message.text().slice(0, 320))
    })
    return page
  }
  try {
    await check({ dir, report, create, browser })
    assert.deepEqual(report.errors, [])
    report.passed = true
  } catch (error) {
    report.failure = error.stack?.slice(0, 2000)
    throw error
  } finally {
    await browser.close()
    await writeFile(dir + '/results.json', JSON.stringify(report, null, 2) + '\n')
  }
}

if (import.meta.main)
  await withRelease('portable', async ({ create, dir, report }) => {
    const source = await readFile(portable, 'utf8')
    report.bytes = Buffer.byteLength(source)
    assert.ok(!source.includes('id="portal-sdk"'))
    assert.ok(!/<script\b[^>]*\ssrc="/.test(source))
    const page = await create({
      offline: true,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
    const network = []
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url())
    })
    page.on('requestfailed', (r) => report.errors.push(r.url().slice(0, 120)))
    await page.goto(pathToFileURL(portable).href + releaseQuery)
    await loaded(page)
    await page.locator('#rotate:modal').waitFor()
    assert.equal(await page.locator('#bloom').evaluate((node) => node.inert), true)
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#rotate:modal').isVisible())
    await frame(page, dir, 'rotate')
    await page.setViewportSize({ width: 844, height: 390 })
    await page.locator('#rotate').waitFor({ state: 'hidden' })
    await at(page, 'world')
    assert.equal(await page.locator('html').getAttribute('lang'), 'ru')
    assert.equal((await journal(page)).snapshot.attempts, 0)
    await frame(page, dir, 'world')
    await press(page, 'settings')
    await press(page, 'language')
    await press(page, 'music')
    await press(page, 'saves')
    await at(page, 'recovery')
    for (const action of ['save-export', 'save-import', 'save-now'])
      assert.equal(await find(page, action).count(), 1)
    await press(page, 'save-now')
    await page.reload()
    await loaded(page)
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem('little-bloom:settings')).music),
      false,
    )
    await launch(page)
    await wrap(page)
    await press(page, 'pause')
    await at(page, 'pause')
    const frozen = (await journal(page)).snapshot.run
    assert.equal(frozen.tray.job, 'paper')
    assert.ok(frozen.tray.left > 0)
    await frame(page, dir, 'paused-wrap')
    await page.waitForTimeout(1700)
    assert.deepEqual((await journal(page)).snapshot.run, frozen)
    await page.reload()
    await loaded(page)
    await at(page, 'counter')
    assert.equal((await journal(page)).snapshot.run.attempt, frozen.attempt)
    await deliver(page, 1)
    await frame(page, dir, 'first-delivery')
    for (let n = 2; n <= 3; n++) {
      await wrap(page)
      await deliver(page, n)
    }
    const won = (await journal(page)).snapshot
    assert.equal(won.cleared, 1)
    assert.equal(won.payout.served, 3)
    assert.equal(won.payout.coins, 30)
    assert.equal(won.coins, 30)
    assert.equal(won.lastSettlement, 1)
    assert.equal(won.run, undefined)
    await frame(page, dir, 'result')
    await page.reload()
    await loaded(page)
    await at(page, 'result')
    const after = (await journal(page)).snapshot
    assert.deepEqual(after.payout, won.payout)
    assert.equal(after.coins, won.coins)
    await press(page, 'end-home')
    await at(page, 'world')
    await find(page, 'prepare', '2').waitFor()
    await frame(page, dir, 'next-day')
    assert.deepEqual(network, [])
    Object.assign(report, {
      network,
      pausedJob: frozen.tray.job,
      remaining: frozen.tray.left,
      reloads: 3,
      served: won.payout.served,
      coins: after.coins,
    })
    console.log(
      'Offline HTML · touch, rotation, EN, mute, interrupted wrapping, 3 deliveries and reloads, 30 coins',
    )
  })
