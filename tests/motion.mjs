import { finishLocation } from './finish-location.mjs'
import { pressHud } from './hud.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/campaign/motion'

// Inspect the displayed rigs, including the scale and orientation of the stem.
function stem(owner) {
  const found = []
  window.qa.graphics.scene.traverseVisible((node) => {
    if (node.name !== owner + '-grip') return
    for (const flower of node.children) if (flower.visible) found.push(flower.matrixWorld.elements)
  })
  if (found.length !== 1) throw Error(owner + ': expected one visible flower, got ' + found.length)
  return found[0]
}

function smiling(kind) {
  let eyes = 0
  window.qa.graphics.scene.traverseVisible((node) => {
    if (node.name === kind + '-smile') eyes++
  })
  return eyes === 2
}

function compare(before, after, description) {
  const error = Math.max(...before.map((n, i) => Math.abs(n - after[i])))
  console.log(description, 'max matrix delta', error)
  assert.ok(error < 0.003, 'flower jumped during transfer')
}

async function planter(portrait) {
  const { arrange, bedYaw } = await import('/src/layout.ts')
  const { game } = window.qa
  const worker = game.helper.phase === 'pick' ? game.helper : game.bear
  const { at } = arrange(portrait).beds[worker.target]
  const x = at.x + Math.cos(bedYaw(portrait)) * 0.85
  const z = at.z - Math.sin(bedYaw(portrait)) * 0.85
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0.45, z, 1]
}

function seek({ worker, phase, progress }) {
  const { game, advance } = window.qa
  const actor = game[worker]
  const end = game.time + 45
  while (actor.phase !== phase || actor.progress < progress) {
    game.tick(1 / 120)
    if (game.paused || game.time > end) throw Error(worker + ' did not reach ' + phase)
  }
  advance(0)
  return game.customers[0].kind
}

function unlockLake() {
  const { game, advance } = window.qa
  while (!game.paused && !game.auto && game.time < 1800) {
    for (const key of [1, 'hire', 2, 'auto']) {
      if (game.coins >= game.cost(key)) typeof key === 'number' ? game.upgrade(key) : game.buy(key)
    }
    game.beds.forEach((b, i) => {
      if (b.phase === 'empty' && b.level) game.plant(i)
    })
    game.tick(0.5)
  }
  if (!game.auto) throw Error('Workshop locked')
  advance(0)
}

async function run(browser, url, portrait) {
  const view = portrait ? 'portrait' : 'landscape'
  const page = await browser.newPage({
    viewport: portrait ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    hasTouch: portrait,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = (name) => page.screenshot({ path: dir + '/' + view + '-' + name + '.jpg', quality: 94 })
  const next = (worker, phase, progress = 0) => page.evaluate(seek, { worker, phase, progress })
  const advance = (dt) => page.evaluate((delta) => window.qa.advance(delta), dt)
  await page.goto(url)
  await page.waitForFunction(() => window.qa?.game)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('#start-shift').click()
  await page.locator('#camera').click()
  await page.locator('#plots .tag').first().click()
  await next('bear', 'pick', balance.contact)
  compare(await page.evaluate(planter, portrait), await page.evaluate(stem, 'bear'), view + ' bed to bear')
  await shot('pick')
  await next('bear', 'toCounter', 0.66)
  await shot('carry')
  for (const worker of ['bear', 'bear', 'helper']) {
    if (worker === 'helper') {
      await page.evaluate(() => {
        const { game, advance } = window.qa
        while (!game.paused && game.coins < game.cost(0) && game.time < 180) {
          game.plant(0)
          game.tick(12)
        }
        advance(0)
      })
      await page.locator('#improve').click()
      await page.locator('#upgrade-0').click()
      await advance(0.59)
      assert.ok(await page.evaluate(smiling, 'bear'), 'expected a reaction to the upgrade')
      await shot('celebrate')
      await page.evaluate(unlockLake)
      await page.evaluate(() => {
        const { game, advance } = window.qa
        const end = game.time + 300
        while (
          game.bear.target !== 2 ||
          game.bear.phase !== 'pick' ||
          game.bear.progress < 1 ||
          game.helper.phase !== 'give' ||
          game.helper.progress < 0.5
        ) {
          game.tick(1 / 60)
          if (game.paused || game.time > end) throw Error('No delivery alongside lavender')
        }
        advance(0)
      })
      await shot('forest-team')
      await page.evaluate(finishLocation)
      await pressHud(page, '#rank')
      await page.locator('#sail').click()
      if (await page.isVisible('#start-shift')) await page.locator('#start-shift').click()
      await page.locator('#camera').click()
      await next(worker, 'pick', balance.contact)
      compare(await page.evaluate(planter, portrait), await page.evaluate(stem, worker), view + ' bed to bee')
      await next(worker, 'return', 0.45)
      await shot('flight')
    }
    const buyer = await next(worker, 'give', balance.contact - 1 / (balance.giveSeconds * 120))
    const before = await page.evaluate(stem, worker)
    const transferred = await page.evaluate(() => {
      const { game, advance } = window.qa
      const buyer = game.customers[0]
      const initial = game.sales
      advance(1 / 120)
      return buyer.paidAt === game.time && game.sales === initial + 1
    })
    assert.ok(transferred, 'expected receipt on the next step')
    const after = await page.evaluate(stem, buyer)
    compare(before, after, view + ' ' + worker + ' to ' + buyer)
    await shot(worker + '-' + buyer)
    await advance(0.56)
    assert.equal(await page.evaluate(smiling, buyer), buyer === 'rabbit')
    if (worker === 'bear') await shot(buyer)
    if (worker === 'bear' && buyer === 'rabbit') await page.evaluate(() => window.qa.game.plant(0))
  }
  assert.deepEqual(errors, [])
  await page.close()
}

await mkdir(dir, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const portrait of [false, true])
    await run(browser, 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa', portrait)
} finally {
  await browser?.close()
  await server.close()
}
