// Cover the release route through the actual index, including a delayed room
// and retrying an incomplete response. The whole test uses local Vite assets.
import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

const room = /\/oak-room\.webp(\?.*)?$/
await inBrowser(
  async ({ browser, open, root, folder }) => {
    const page = await browser.newPage({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
      locale: 'ru-RU',
    })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    let release
    const received = new Promise((resolve) => {
      release = resolve
    })
    await page.route(room, async (route) => {
      await received
      await route.continue()
    })
    const hit = (name) =>
      page
        .locator('#bloom>.screen:last-child [data-act="' + name + '"]')
        .first()
        .tap()
    await page.goto(root + 'index.html?qa&lang=ru&clock=manual', { waitUntil: 'commit' })
    await page.waitForFunction(() => window.bloom?.top?.page === 'world' && !window.bloom.locked)
    await hit('prepare')
    await hit('launch')
    await page.locator('#opening-shop').waitFor({ state: 'visible' })
    const snapshot = () =>
      page.evaluate(() => {
        const ui = window.bloom
        return [ui.locked, ui.p.run.elapsed, ui.p.run.tray.stems.length, ui.p.run.score.served]
      })
    assert.deepEqual(await snapshot(), [true, 0, 0, 0])
    await page.screenshot({ path: folder + '/entry-wait.png', timeout: 3000 })
    await page.evaluate(() => window.stepBloom(17))
    await page.touchscreen.tap(420, 338)
    assert.deepEqual(await snapshot(), [true, 0, 0, 0])
    release()
    await page.waitForFunction(() => !window.bloom.locked)
    assert.deepEqual(await snapshot(), [false, 0, 0, 0])
    await page.waitForTimeout(460)
    await page.screenshot({ path: folder + '/entry-loaded.png' })
    await hit('stem')
    assert.deepEqual(await snapshot(), [false, 0, 1, 0])
    await page.close()
    assert.deepEqual(errors, [])
    console.log('Delayed shop entry pauses time and input until the actual room is decoded')

    let bad = true,
      tries = 0
    const c = await open({
      size: [844, 390],
      fixture: 'orders',
      extra: '&clock=manual',
      before: async (page) => {
        await page.route(/\/(oak-room|shop-furnishings|guests-lea)\.webp(\?.*)?$/, async (route) => {
          tries++
          if (bad)
            await route.fulfill({ status: 200, contentType: 'image/webp', body: 'incomplete response' })
          else await route.continue()
        })
      },
    })
    await c.at('counter')
    assert.ok(tries > 0)
    const lea = c.top.locator('.sb-person [data-friend="lea"] img').first()
    await lea.waitFor()
    assert.equal(await lea.evaluate((img) => img.naturalWidth), 0)
    const { read } = player(c)
    const canPlay = await read()
    const previous = tries
    bad = false
    const next = c.page.waitForResponse((r) => room.test(r.url()) && r.ok())
    await c.page.evaluate(() => window.dispatchEvent(new Event('online')))
    await next
    assert.ok(tries > previous)
    assert.ok(await c.page.evaluate(async () => (await import('/src/lb10/shop.ts')).shopReady()))
    assert.deepEqual(await read(), canPlay)
    await lea.evaluate((img) => img.decode())
    assert.ok(await lea.evaluate((img) => img.naturalWidth > 0))
    for (const hook of ['.sb-room', '.sb-sprite']) {
      const image = await c.top
        .locator(hook)
        .first()
        .evaluate((n) => getComputedStyle(n).backgroundImage)
      assert.match(image, /#loaded/, 'The CSS layer must use the successful replacement image')
    }
    await c.shot('entry-recovered', 3350)
    await c.page.close()
    console.log(
      'Incomplete room, furnishings and portraits are retried online and the existing shift survives',
    )
  },
  { folder: 'shop' },
)
