import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Use the same economy, workers and controls as the normal game. Skip waiting
// between shots without granting any currency or altering the camera or HUD.
function growShop(portrait) {
  const { game: g, advance } = window.qa
  const items = [...g.beds.keys(), 'speed', 'hire', 'auto']
  while (g.time < 3600 && !g.complete) {
    g.beds.forEach((_, i) => g.plant(i))
    if (g.order === null && g.availableOrders.length) g.accept(g.availableOrders[0])
    const item = items.reduce((a, b) => (g.cost(a) <= g.cost(b) ? a : b))
    if (g.coins >= g.cost(item)) typeof item === 'number' ? g.upgrade(item) : g.buy(item)
    g.tick(0.5)
  }
  if (!g.complete) throw Error('Shop did not open')
  while (g.time < 3600 && g.ordersDone.length < g.remaining.length) {
    if (g.order === null) g.accept(g.availableOrders[0])
    g.tick(1)
  }
  advance(0)
  g.tick(5)
  for (let n = 0; n < 7200; n++) {
    if (
      portrait &&
      g.bear.phase === 'toBed' &&
      g.bear.progress > 0.55 &&
      g.bear.target !== 2 &&
      g.helper.flower !== null &&
      g.helper.phase === 'deliver'
    )
      break
    if (
      !portrait &&
      g.bear.phase === 'toCounter' &&
      g.bear.progress > 0.54 &&
      g.bear.progress < 0.72 &&
      g.bear.flower !== 0 &&
      ['pick', 'fly', 'deliver'].includes(g.helper.phase)
    )
      break
    g.tick(1 / 60)
  }
  advance(0)
}
function regatta(portrait) {
  const { game: g, advance } = window.qa
  const items = ['basket', 'retail', 'wrap']
  while (g.time < 3600) {
    if (g.finished && g.offers.at(-1).ready) {
      if (!portrait) g.tick(3.6)
      advance(0)
      return g.offers.at(-1).id
    }
    if (!g.finished) {
      const key = items.reduce((a, b) => (g.upgradeCost(a) <= g.upgradeCost(b) ? a : b))
      g.improve(key)
      const best = g.offers.filter((o) => o.ready).sort((a, b) => b.reward - a.reward)[0]
      if (best) g.send(best.id)
    }
    g.tick(1)
  }
  throw Error('Regatta unreachable')
}
const out = 'qa/stage4/catalog/screens'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await mkdir(out, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const errors = []
  for (const lang of ['ru', 'en'])
    for (const portrait of [false, true]) {
      const context = await browser.newContext({
        hasTouch: portrait,
        isMobile: portrait,
        deviceScaleFactor: portrait ? 2 : 1,
        viewport: portrait ? { width: 405, height: 720 } : { width: 1600, height: 900 },
      })
      const p = await context.newPage()
      p.on('pageerror', (e) => errors.push(e.message))
      await p.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
      await p.waitForFunction(() => window.qa?.game)
      await p.evaluate(() => document.fonts.ready)
      const tap = (id) => p.locator(id).click()
      const capture = async (name) => {
        const path = out + '/' + lang + '-' + (portrait ? 'mobile-' : 'desktop-') + name + '.jpg'
        const bytes = await p.screenshot({ path, type: 'jpeg', quality: 97 })
        console.log(path, bytes.length)
      }
      if (lang === 'en') {
        await tap('#settings')
        await tap('#en')
        await tap('#resume')
        await p.waitForFunction(() => !window.qa.game.paused)
      }
      await tap('#plots .tag:first-child')
      await p.evaluate((portrait) => {
        const { game: g, advance } = window.qa
        while (
          g.time < 16 &&
          (g.bear.phase !== (portrait ? 'pick' : 'toCounter') || g.bear.progress < (portrait ? 0.83 : 0.66))
        )
          g.tick(1 / 120)
        advance(0)
      }, portrait)
      await capture('bear')
      await p.evaluate(growShop, portrait)
      await capture('team')
      await tap('#rank')
      await tap('#sail')
      const recipe = await p.evaluate(regatta, portrait)
      await tap('#orders')
      await tap('#send-' + recipe)
      await p.evaluate(() => window.qa.advance(0.6))
      await capture('bouquet')
      await context.close()
    }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
