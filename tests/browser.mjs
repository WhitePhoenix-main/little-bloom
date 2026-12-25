import { serveUntil } from './serve-until.mjs'
import { arrangeOrder, tieOrder } from './assemble.mjs'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../BALANCE.json' with { type: 'json' }

const viewports = { landscape: { width: 1366, height: 768 }, portrait: { width: 390, height: 844 } }
const results = { scenarios: {} }
const visibleTabs = process.argv.includes('--tabs')

async function visibilityTest(page) {
  const [cover] = await Promise.all([
    page.context().waitForEvent('page'),
    page.evaluate(() => {
      window.open('about:blank', '_blank')
    }),
  ])
  await cover.bringToFront()
  const native = await page.evaluate(() => document.hidden)
  // Headless Chromium may keep all of its tabs visible.
  if (!native) {
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }
  const hidden = await page.evaluate(() => {
    const { game, advance } = window.qa
    const before = game.time
    advance(2)
    return { paused: game.paused, elapsed: game.time - before, coins: game.coins }
  })
  await cover.close()
  await page.bringToFront()
  if (!native) {
    await page.evaluate(() => {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }
  assert.deepEqual(hidden, { paused: true, elapsed: 0, coins: 0 })
  assert.equal(await page.evaluate(() => document.hidden || window.qa.game.paused), false)
  return native ? 'background tab' : 'simulated document.hidden + visibilitychange'
}

async function runScenario(browser, url, name, viewport) {
  const touch = name === 'portrait'
  const report = (results.scenarios[name] = {
    viewport,
    deviceScaleFactor: 1,
    input: touch ? 'emulated touch' : 'mouse',
    errors: [],
    warnings: [],
    sales: [],
  })
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: touch,
    isMobile: touch,
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => report.errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') report.errors.push(message.text())
    if (message.type() === 'warning') report.warnings.push(message.text())
  })
  const open = async () => {
    await page.goto(url)
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
    await page.evaluate(() => document.fonts.ready.then(() => window.qa.advance(0)))
    if (await page.isVisible('#start-shift')) await page.locator('#start-shift').click()
    await page.locator('#camera').click()
  }
  const advance = (seconds) => page.evaluate((dt) => window.qa.advance(dt), seconds)
  const click = ({ x, y }) => {
    assert.ok(x > 0 && x < viewport.width && y > 0 && y < viewport.height, 'target outside viewport')
    return touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
  }
  const bed = async (index, edge = false) =>
    click(await page.evaluate(([i, outer]) => window.qa.point(i, outer), [index, edge]))
  const button = async (id) => {
    const box = await page.locator('#' + id).boundingBox()
    assert.ok(
      box &&
        box.width &&
        box.height &&
        box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= viewport.width &&
        box.y + box.height <= viewport.height,
      id + ' clipped',
    )
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const capture = async (phase) => {
    const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
    assert.deepEqual(size, viewport)
    const progress = (await page.locator('main.counter').count()) ? 'shift' : 'rank'
    for (const id of [(await page.isVisible('#orders')) ? 'orders' : 'camera', progress, 'improve'])
      await button(id)
    if (await page.isVisible('#panel')) {
      await button('close')
      assert.equal(
        await page.locator('#contents').evaluate((el) => el.scrollWidth > el.clientWidth),
        false,
        phase + ' overflows',
      )
      await page.evaluate(() =>
        Promise.all(
          document
            .getElementById('panel')
            .getAnimations()
            .map((a) => a.finished),
        ),
      )
    }
    await page.screenshot({ path: 'qa/shifts/forest/' + name + '-' + phase + '.png' })
  }
  const state = () =>
    page.evaluate(() => {
      const {
        coins,
        earned,
        sales,
        harvests,
        dew,
        order,
        ordersDone,
        rank,
        time,
        upgrades,
        complete,
        gifts,
      } = window.qa.game
      return {
        coins,
        earned,
        sales,
        harvests,
        dew,
        order,
        ordersDone,
        rank,
        time,
        upgrades,
        complete,
        gifts,
      }
    })
  const press = async (id) => {
    const el = page.locator('#' + id)
    assert.ok(await el.isEnabled(), id + ' disabled')
    if (touch) await el.tap({ timeout: 3500 })
    else await el.click({ timeout: 3500 })
  }
  const counter = async () => {
    if (await page.isHidden('#tickets')) await press('camera')
  }
  const garden = async () => {
    if (await page.isHidden('#garden-stock')) await press('camera')
  }
  const saveFor = async (item) => {
    await counter()
    const price = await page.evaluate(serveUntil, { item })
    await garden()
    return price
  }
  const buy = async (item) => {
    const cost = await saveFor(item)
    const before = await state()
    await press('improve')
    const key = typeof item === 'number' ? 'upgrade-' + item : item
    await press(key)
    const after = await state()
    assert.equal(after.coins, before.coins - cost)
    assert.equal(after.upgrades, before.upgrades + 1)
    report.sales.push({ purchase: key, cost, ...after })
  }
  try {
    await open()
    report.device = await page.evaluate(() => {
      const gl = [...document.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).find(Boolean)
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        userAgent: navigator.userAgent,
        gpu: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      }
    })
    await capture('start')
    await bed(2, true)
    assert.ok(await page.locator('#upgrade-2').isDisabled())
    await press('close')
    await bed(0, true)
    await advance(0.75)
    await bed(0, true)
    assert.equal(await page.evaluate(() => window.qa.game.beds[0].remaining), balance.beds[0].seconds - 0.75)
    await page.evaluate(() => {
      const { game: g, profile, advance } = window.qa
      for (let j = 0; j < 800 && g.bear.phase !== 'give'; j++) profile.tick(0.025, false)
      if (g.bear.phase !== 'give' || g.bear.flower !== 0) throw Error('First handoff missed')
      advance(0)
    })
    report.visibility = await visibilityTest(page)
    await advance(0.75)
    assert.equal((await state()).coins, 0)
    assert.equal((await state()).sales, 0)
    await counter()
    const action = (selector) => press(selector.slice(1))
    await arrangeOrder(page, action, 0)
    await advance(balance.shifts.wrapSeconds + 0.1)
    await tieOrder(page, action, 0)
    await press('ticket-0')
    const first = await state()
    assert.equal(first.coins, balance.beds[0].prices[0] + balance.shifts.tip)
    assert.equal(first.sales, 0)
    report.first = first
    await saveFor(0)
    const funds = (await state()).coins
    await press('improve')
    await capture('shop')
    await press('upgrade-0')
    assert.equal((await state()).coins, funds - balance.beds[0].costs[1])
    await counter()
    await page.evaluate(serveUntil, { item: 1, dew: 1 })
    await garden()
    await capture('ready-to-buy')
    if (touch) await page.locator('#garden-stock button').nth(1).tap()
    else await bed(1, true)
    await press('upgrade-1')
    assert.ok(await page.evaluate(() => window.qa.game.beds[1].phase === 'growing'))
    await counter()
    await press('orders')
    await capture('orders')
    await press('order-0')
    assert.equal((await state()).order, 0)
    await garden()
    const drops = (await state()).dew
    assert.ok(drops >= 1)
    await press('dew')
    await bed(1, true)
    assert.equal((await state()).dew, drops - 1)
    assert.equal(await page.evaluate(() => window.qa.game.beds[1].dew), true)
    await advance(1)
    assert.equal(await page.locator('.water .time').innerText(), '4 с')
    await capture('water')
    await buy('speed')
    await buy('hire')
    await counter()
    await page.evaluate(serveUntil, { order: true })
    assert.deepEqual((await state()).ordersDone, [0])
    await buy(2)
    await counter()
    await press('orders')
    await press('order-2')
    await buy(1)
    await buy('auto')
    assert.ok(await page.locator('.invite').isVisible())
    await capture('invitation')
    await press('close')
    const beforeAuto = await state()
    await advance(30)
    assert.equal((await state()).coins, beforeAuto.coins)
    assert.equal((await state()).sales, 0)
    assert.ok((await state()).harvests > 0)
    assert.ok(await page.evaluate(() => window.qa.game.hired))
    await capture('team')
    for (let n = 0; n < 10; n++) {
      const i = await page.evaluate(() => {
        const g = window.qa.game
        return g.beds.map((_, i) => i).sort((a, b) => g.cost(a) - g.cost(b))[0]
      })
      await buy(i)
    }
    const final = await state()
    assert.equal(final.upgrades, 17)
    assert.equal(final.complete, true)
    assert.equal(final.rank, 5)
    const total =
      balance.beds.flatMap((b) => b.costs).reduce((a, b) => a + b, 0) +
      balance.hireCost +
      balance.autoCost +
      balance.speedCost
    assert.equal(final.earned - final.coins, total)
    await advance(4)
    await capture('complete')
    await press('continue')
    await counter()
    for (
      let n = 0;
      n < balance.orders.length && (await state()).ordersDone.length < balance.orders.length;
      n++
    ) {
      if ((await state()).order === null) {
        await press('orders')
        await press('order-' + (await page.evaluate(() => window.qa.game.availableOrders[0])))
      }
      await page.evaluate(serveUntil, { order: true })
    }
    report.finished = await state()
    assert.equal(report.finished.ordersDone.length, balance.orders.length)
    assert.equal(report.finished.gifts, balance.gifts.length)
    await garden()
    await advance(15)
    await capture('final')
    await press('dew')
    assert.ok(await page.isVisible('#garden-stock'))
    assert.equal(await page.locator('#plots .stocked').count(), balance.beds.length)
    await capture('watering')
    await press('dew')
    report.render = await page.evaluate(async () => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
      window.qa.live(true)
      await frame()
      const start = await frame()
      let end = start,
        frames = 0
      do {
        end = await frame()
        frames++
      } while (end - start < 2500)
      window.qa.live(false)
      return {
        frames,
        milliseconds: Math.round(end - start),
        fps: +((1000 * frames) / (end - start)).toFixed(1),
      }
    })
    assert.deepEqual(report.errors, [])
    console.log(name, report.device.gpu, report.render, report.visibility)
  } finally {
    await context.close()
  }
}

await mkdir('qa/shifts/forest', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  browser = await chromium.launch({
    channel: 'chrome',
    headless: !visibleTabs,
    ignoreDefaultArgs: [
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
  results.chrome = browser.version()
  for (const [name, viewport] of Object.entries(viewports)) {
    await runScenario(browser, url, name, viewport)
  }
  results.passed = true
} catch (error) {
  results.passed = false
  results.failure = error.message
  throw error
} finally {
  await browser?.close()
  await server.close()
  await writeFile('qa/shifts/forest/results.json', JSON.stringify(results, null, 2) + '\n')
}
