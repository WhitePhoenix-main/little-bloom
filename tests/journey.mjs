import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { pathToFileURL } from 'node:url'
import balance from '../BALANCE.json' with { type: 'json' }

const output = 'qa/stage11'
const report = { scenarios: [], errors: [], warnings: [] }
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
const wide = { width: 1366, height: 768 },
  small = { width: 390, height: 844 }
const noteErrors = (page) => {
  page.setDefaultTimeout(7500)
  page.on('pageerror', (e) => report.errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text())
    if (m.type() === 'warning') report.warnings.push(m.text())
  })
}
async function ready(page) {
  await page.waitForFunction(() => window.qa?.game, null, { timeout: 16000 })
  await page.evaluate(() => document.fonts.ready)
}
async function backup(page) {
  await page.locator('#wallet').click()
  const download = page.waitForEvent('download')
  await page.locator('#export').click()
  const stream = await (await download).createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  await page.locator('#dismiss').click()
  await page.waitForFunction(() => !window.qa.game.paused)
  return Buffer.concat(chunks)
}
async function setFile(page, buffer) {
  await page
    .locator('#save-file')
    .setInputFiles({ name: 'Little-Bloom.json', mimeType: 'application/json', buffer })
}
function earnInvite() {
  const { game: g, advance } = window.qa
  for (let n = 0; n < 1200 && !g.auto; n++) {
    g.beds.forEach((_, i) => g.plant(i))
    if (g.order === null && g.availableOrders.length) g.accept(g.availableOrders[0])
    for (const key of [0, 1, 'speed', 'hire', 2, 'auto']) {
      if (typeof key === 'number' && g.beds[key].level >= (key === 0 ? 2 : 1)) continue
      if (g.coins >= g.cost(key)) typeof key === 'number' ? g.upgrade(key) : g.buy(key)
    }
    g.tick(1)
  }
  if (!g.auto) throw Error('Missing invitation')
  advance(0)
}
function playToStar(target) {
  const { game: g, advance } = window.qa
  const stop = g.time + 1800
  while (g.stars < target && g.time < stop) {
    for (const k of ['wrap', 'basket', 'retail']) g.improve(k)
    const best = g.offers.filter((o) => o.ready).sort((a, b) => b.reward - a.reward)[0]
    if (best) g.send(best.id)
    g.tick(10)
  }
  if (g.stars !== target) throw Error('Voyage blocked at ' + g.stars)
  advance(0)
}
async function voyage(url, portrait) {
  const name = portrait ? 'portrait' : 'landscape'
  const context = await browser.newContext({
    viewport: portrait ? small : wide,
    deviceScaleFactor: 1,
    hasTouch: portrait,
    isMobile: portrait,
  })
  const page = await context.newPage()
  noteErrors(page)
  const log = { name, restored: [], ranks: [] }
  report.scenarios.push(log)
  const tap = async (selector) => {
    const button = page.locator(selector)
    if (portrait) await button.tap()
    else await button.click()
  }
  const state = () => page.evaluate(() => window.qa.profile.snapshot())
  const advance = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const capture = async (label) => {
    await page.evaluate(() =>
      Promise.all(
        document
          .getElementById('panel')
          .getAnimations()
          .map((a) => a.finished),
      ),
    )
    if (await page.isVisible('#panel')) {
      assert.ok(
        await page.locator('#contents').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        'menu overflow ' + label,
      )
    }
    await page.screenshot({ path: output + '/' + name + '-' + label + '.png' })
  }
  const reload = async (label) => {
    const before = await state()
    await page.reload()
    await ready(page)
    assert.deepEqual(await state(), before, label + ' changed on reload')
    log.restored.push(label)
  }
  try {
    await page.goto(url)
    await ready(page)
    await tap('.tag:first-child')
    await advance(1.37)
    await reload('growing')
    await page.evaluate(() => {
      const { game: g, advance } = window.qa
      for (let j = 0; j < 800 && g.bear.phase !== 'give'; j++) g.tick(0.025)
      if (g.bear.phase !== 'give') throw Error('No handoff')
      advance(0.2)
    })
    await reload('before-payment')
    assert.equal((await state()).forest.coins, 0)
    await advance(0.49)
    await reload('after-payment')
    await advance(6)
    assert.equal((await state()).forest.coins, 5)
    await page.evaluate(earnInvite)
    await reload('invitation')
    const forest = (await state()).forest
    await tap('#rank')
    await capture('invite')
    await tap('#sail')
    assert.equal((await state()).lake.game.coins, balance.lake.bonus)
    await reload('first-visit')
    await advance(4.5)
    await capture('pier')
    await tap('#improve')
    await capture('upgrades')
    await tap('#upgrade-basket')
    await advance(19.5)
    await tap('#orders')
    await capture('orders')
    await tap('#send-0')
    await advance(0.62)
    await capture('bouquet')
    const afterSend = await state()
    assert.equal(
      afterSend.lake.game.coins,
      balance.lake.bonus - balance.lake.costs.basket[0] + balance.lake.voyages[0].recipes[0].reward,
    )
    assert.deepEqual(afterSend.forest, forest)
    await reload('bouquet-paid')
    await tap('.tag:first-child')
    assert.equal((await state()).lake.extra.keep[0], false)
    await advance(15)
    await capture('retail')
    await reload('special-price')
    assert.ok((await state()).lake.game.coins > afterSend.lake.game.coins)
    await tap('#orders')
    await tap('#bin-0')
    await tap('#close')
    assert.ok((await state()).lake.extra.keep[0])
    await page.evaluate(() => {
      const { game: g, advance } = window.qa
      const end = g.time + 90
      while (g.time < end && g.helper.phase !== 'return') g.tick(0.05)
      if (g.helper.phase !== 'return') throw Error('No flight')
      advance(0)
    })
    const midway = (await state()).lake
    await page.setViewportSize(portrait ? wide : small)
    await reload('bee-in-flight-after-rotation')
    await tap('#dew')
    assert.deepEqual((await state()).forest, forest)
    await advance(12)
    await reload('returned-to-forest')
    await tap('#rank')
    await tap('#sail')
    assert.deepEqual((await state()).lake, midway, 'repeat trip paid twice or changed workshop')
    await page.setViewportSize(portrait ? small : wide)
    await advance(1)
    const saved = await state()
    const file = await backup(page)
    assert.deepEqual(JSON.parse(file.toString()).snapshot, saved)
    await advance(12)
    const later = await state()
    await tap('#wallet')
    await capture('save')
    await advance(60)
    assert.deepEqual(await state(), later)
    await setFile(page, Buffer.from('{"version":1,"snapshot":null}'))
    await page.waitForFunction(() =>
      document.querySelector('#file-result').textContent.includes('повреждена'),
    )
    assert.deepEqual(await state(), later)
    await setFile(page, file)
    await page.locator('#confirm-load').waitFor()
    assert.deepEqual(await state(), later)
    await capture('import')
    await tap('#confirm-load')
    await page.waitForFunction(() => !window.qa.game.paused)
    assert.deepEqual(await state(), saved)
    await reload('imported')
    for (let n = 2; n <= 5; n++) {
      await page.evaluate(playToStar, n)
      await reload('star-' + n)
      log.ranks.push(
        await page.evaluate(() => {
          const g = window.qa.game
          return {
            stars: g.stars,
            coins: g.coins,
            sent: g.sent,
            delivered: g.delivered,
            time: g.time,
            improvements: g.improvements,
          }
        }),
      )
    }
    await advance(4)
    await tap('#rank')
    await capture('routes')
    await tap('#close')
    await page.evaluate(() => {
      const { game: g, advance } = window.qa
      for (let i = 0; i < 1200; i++) {
        if (
          g.bear.phase === 'toCounter' &&
          g.bear.progress > 0.19 &&
          g.bear.progress < 0.68 &&
          (innerHeight > innerWidth ? g.bear.z > 4 : g.bear.z > 2)
        )
          break
        g.tick(0.05)
      }
      advance(0)
    })
    await capture('final')
    await page.evaluate(() => {
      window.qa.game.tick(180)
      window.qa.advance(0)
    })
    await tap('#orders')
    await capture('regatta')
    await tap('#send-14')
    await advance(0.67)
    await capture('parade')
    await reload('last-order')
    if (!portrait) {
      const gameState = await state()
      const copy = await backup(page)
      await portable(copy, gameState)
      await withoutStorage(url, copy, gameState)
      await resilience(context, page, url)
    }
    log.passed = true
    console.log(name, log.restored.length, 'exact reloads', log.ranks.at(-1))
  } finally {
    await context.close()
  }
}

async function portable(buffer, expected) {
  const page = await browser.newPage({ offline: true, viewport: small })
  noteErrors(page)
  try {
    await page.goto(pathToFileURL('dist/Little-Bloom.html').href)
    await page.locator('#wallet').click()
    await setFile(page, buffer)
    await page.locator('#confirm-load').click()
    await page.waitForSelector('main.harbor')
    await page.reload()
    await page.waitForSelector('main.harbor')
    assert.equal(await page.locator('#money').innerText(), String(expected.lake.game.coins))
    await page.locator('#dew').click()
    await page.waitForSelector('main:not(.harbor)')
    assert.equal(await page.locator('#money').innerText(), String(expected.forest.coins))
    assert.equal(await page.evaluate(() => typeof window.qa), 'undefined')
    report.portable = true
  } finally {
    await page.close()
  }
}

async function withoutStorage(url, buffer, expected) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  })
  noteErrors(page)
  try {
    await page.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Denied', 'SecurityError')
        },
      }),
    )
    await page.goto(url)
    await ready(page)
    assert.ok(await page.locator('#vault').isVisible())
    assert.match(await page.locator('#save-status').innerText(), /не смог сохранить/)
    await setFile(page, buffer)
    await page.locator('#confirm-load').tap()
    await page.waitForFunction(() => !window.qa.game.paused)
    assert.deepEqual(await page.evaluate(() => window.qa.profile.snapshot()), expected)
    await page.locator('#orders').tap()
    await page.locator('#panel').waitFor()
    assert.ok(await page.locator('#contents').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await page.locator('#close').tap()
    await page.evaluate(() => window.qa.advance(6))
    const exported = await backup(page)
    assert.ok(JSON.parse(exported.toString()).snapshot.lake.game.steps > expected.lake.game.steps)
    report.manualTransfer = true
  } finally {
    await page.close()
  }
}
async function resilience(context, page, url) {
  // Damage a single record only in this test's disposable browser context.
  const backup = await page.evaluate(() => {
    const keys = ['little-bloom:save:a', 'little-bloom:save:b'].sort(
      (a, b) => JSON.parse(localStorage[b]).revision - JSON.parse(localStorage[a]).revision,
    )
    localStorage[keys[0]] = '{'
    return JSON.parse(localStorage[keys[1]]).snapshot
  })
  await page.reload()
  await ready(page)
  assert.deepEqual(await page.evaluate(() => window.qa.profile.snapshot()), backup)
  assert.match(await page.locator('#save-status').innerText(), /резервная/)
  report.recovered = true
  await page.evaluate(() => window.qa.advance(6))
  const other = await context.newPage()
  noteErrors(other)
  await other.goto(url)
  await ready(other)
  await other.evaluate(() => window.qa.advance(8))
  await page.waitForSelector('#sync')
  const latest = await other.evaluate(() => window.qa.profile.snapshot())
  assert.ok(await page.evaluate(() => window.qa.game.paused))
  await page.reload()
  await ready(page)
  assert.deepEqual(await page.evaluate(() => window.qa.profile.snapshot()), latest)
  report.staleTabProtected = true
}
await mkdir(output, { recursive: true })
try {
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  browser = await chromium.launch({ channel: 'chrome' })
  report.browser = browser.version()
  for (const portrait of [false, true]) await voyage(url, portrait)
  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (e) {
  report.passed = false
  report.failure = e.message.slice(0, 600)
  throw e
} finally {
  await browser?.close()
  await server.close()
  await writeFile(output + '/journey.json', JSON.stringify(report, null, 2) + '\n')
}
