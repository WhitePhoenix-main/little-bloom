import { arrangeOrder, tieOrder } from './assemble.mjs'
import { pressHud } from './hud.mjs'
import { serveUntil } from './serve-until.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import balance from '../BALANCE.json' with { type: 'json' }
import { createServer } from 'vite'

const output = 'qa/campaign/shopping'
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
    const tap = (id) => pressHud(page, '#' + id, 'tap')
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
    const earn = (coins) => page.evaluate(serveUntil, { coins })
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
    await ready()
    await tap('start-shift')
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
    assert.ok(
      (await page.locator('#improve small').innerText()).includes(String(30 - (await state()).forest.coins)),
    )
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
    await page.evaluate(serveUntil, { item: 'hire' })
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
    assert.ok((await state()).forest.auto)
    await tap('close')
    await tap('open-map')
    await page.locator('[data-shop="1"]').tap()
    await tap('start-shift')
    await tap('improve')
    await tap('upgrade-retail')
    await tap('orders')
    await tap('reserve-0')
    await capture('reserve', '#reserve-0')
    await reload()
    assert.equal((await state()).lake.extra.reserve, 0)
    await advance(130)
    assert.deepEqual((await state()).lake.extra.stock, [3, 3, 3])
    const press = (selector) => page.locator(selector).tap()
    await arrangeOrder(page, press, 0)
    await advance(1)
    await tieOrder(page, press, 0)
    await tap('orders')
    await capture('ready', '#reserve-0')
    await tap('send-0')
    assert.deepEqual((await state()).lake.extra.stock, [2, 2, 2])
    await tap('orders')
    await tap('reserve-0')
    assert.equal((await state()).lake.extra.reserve, null)
    await tap('close')
    const twoLevels = balance.lake.costs.wrap[0] + balance.lake.costs.wrap[1]
    await earn(twoLevels)
    await tap('improve')
    await tap('pin-wrap')
    await tap('max')
    const cost = Number(await page.locator('#upgrade-wrap').getAttribute('data-price'))
    assert.equal(cost, twoLevels)
    await capture('pier-bulk', '#upgrade-wrap')
    const wallet = (await state()).lake.game.coins
    const stars = () => page.evaluate(() => window.qa.game.stars)
    const previous = await stars()
    await tap('upgrade-wrap')
    const rewards = balance.lake.voyages
      .slice(previous, await stars())
      .reduce((coins, v) => coins + v.goal.bonus, 0)
    assert.equal((await state()).lake.game.coins, wallet - cost + rewards)
    assert.ok((await state()).lake.extra.levels.wrap >= 2)
    await reload()
    assert.equal((await state()).lake.extra.reserve, null)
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
