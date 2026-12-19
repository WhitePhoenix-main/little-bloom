import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const output = 'qa/stage11/shopping'
await mkdir(output, { recursive: true })
const report = { errors: [], scenarios: [] }
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  for (const [width, height, lang] of [
    [390, 844, 'ru'],
    [320, 568, 'en'],
    [640, 360, 'ru'],
    [1031, 580, 'en'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true })
    const page = await context.newPage()
    page.on('pageerror', (err) => report.errors.push(err.message))
    page.setDefaultTimeout(7500)
    const tap = async (id) => page.locator('#' + id).tap()
    const state = () => page.evaluate(() => window.qa.profile.snapshot())
    const advance = (dt) => page.evaluate((n) => window.qa.advance(n), dt)
    const ready = async () => {
      await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
      await page.evaluate(() => document.fonts.ready)
    }
    const reload = async () => {
      const expected = await state()
      await page.reload()
      await ready()
      assert.deepEqual(await state(), expected)
    }
    const capture = async (name, selector) => {
      if (selector) await page.locator(selector).scrollIntoViewIfNeeded()
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations === 1)
            .map((a) => a.finished.catch(() => {})),
        ),
      )
      // The badge intentionally hangs over the edge of its button. Check its
      // actual bounds and the text boxes separately, including the safe margin.
      const problems = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            '#contents,#contents .deal,#contents .shipment,#contents .dispatch,#options-body,#options,nav button>span,nav button .badge',
          ),
        )
          .filter((n) => {
            const r = n.getBoundingClientRect()
            return (
              n.clientWidth > 0 && (n.scrollWidth > n.clientWidth + 2 || r.left < 0 || r.right > innerWidth)
            )
          })
          .map((n) => n.id || n.className),
      )
      if (problems.length) report.errors.push([name, width, problems])
      await page.screenshot({ path: output + '/' + width + '-' + name + '.png' })
    }
    const earn = async (goal) =>
      page.evaluate((goal) => {
        const { game: g, advance } = window.qa
        while (g.coins < goal && g.time < 4500) {
          g.beds.forEach((_, i) => g.plant(i))
          g.tick(3)
        }
        advance(0)
        if (g.coins < goal) throw Error('Target unreachable')
      }, goal)
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
    await ready()
    if (lang === 'en') {
      await tap('settings')
      await tap('en')
      await tap('resume')
      await ready()
    }
    await tap('improve')
    await tap('pin-1')
    await tap('close')
    await earn(15)
    await tap('improve')
    await capture('goal')
    assert.match(await page.locator('#improve small').innerText(), /15/)
    await reload()
    assert.equal((await state()).goals[0], 1)
    await earn(95)
    assert.match(await page.locator('#improve small').innerText(), /✓/)
    await tap('improve')
    await tap('max')
    assert.equal(await page.locator('#upgrade-1').getAttribute('data-price'), '95')
    await capture('bulk')
    const old = await state()
    await tap('upgrade-1')
    const purchased = await state()
    assert.equal(purchased.forest.coins, old.forest.coins - 95)
    assert.equal(purchased.forest.beds[1].level, 2)
    assert.equal(purchased.goals[0], null)
    await reload()
    await tap('settings')
    await capture('sun')
    await tap('reward')
    await ready()
    await advance(5)
    await reload()
    assert.equal((await state()).sunLeft, 55)
    await earn(145)
    await tap('improve')
    await tap('hire')
    await tap('orders')
    await tap('dew-orders')
    await capture('watering', '#dew-orders')
    await reload()
    assert.equal((await state()).dewMode, 'orders')
    await earn(750)
    await tap('improve')
    await tap('upgrade-2')
    await tap('improve')
    await tap('auto')
    await tap('sail')
    await tap('improve')
    await tap('upgrade-retail')
    await tap('orders')
    await tap('reserve-0')
    await capture('reserve', '#reserve-0')
    await reload()
    assert.equal((await state()).lake.extra.reserve, 0)
    await advance(130)
    assert.deepEqual((await state()).lake.extra.stock, [1, 1, 1])
    await tap('orders')
    await capture('ready', '#reserve-0')
    await tap('send-0')
    assert.deepEqual((await state()).lake.extra.stock, [0, 0, 0])
    await tap('improve')
    await tap('pin-wrap')
    await tap('max')
    const cost = Number(await page.locator('#upgrade-wrap').getAttribute('data-price'))
    await capture('pier-bulk', '#upgrade-wrap')
    const wallet = (await state()).lake.game.coins
    await tap('upgrade-wrap')
    assert.equal((await state()).lake.game.coins, wallet - cost)
    assert.ok((await state()).lake.extra.levels.wrap >= 2)
    await reload()
    await tap('orders')
    await tap('bin-1')
    assert.equal((await state()).lake.extra.reserve, null)
    await tap('close')
    await tap('dew')
    assert.equal((await state()).dewMode, 'orders')
    report.scenarios.push({ width, height, lang, cost, levels: (await state()).lake.extra.levels })
    await context.close()
  }
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(report.scenarios)
} finally {
  await writeFile(output + '/results.json', JSON.stringify(report, null, 2) + '\n')
  await browser?.close()
  await server.close()
}
