import { finishLocation } from './finish-location.mjs'
import { pressHud } from './hud.mjs'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

// Play through the two locations without spending frames on the lead-in.
// The only money comes from deliveries, rewards and the first crossing.
function playForest() {
  const { game, profile, advance } = window.qa
  if (game.time || game.sales || game.coins || game.upgrades || profile.lake)
    throw Error('Expected a new game')
  const items = [...game.beds.keys(), 'speed', 'hire', 'auto']
  while (game.time < 3600 && !game.auto) {
    game.beds.forEach((b, i) => {
      if (b.level && b.phase === 'empty') game.plant(i)
    })
    if (game.order === null && game.availableOrders.length) game.accept(game.availableOrders[0])
    const item = items.reduce((a, b) => (game.cost(a) <= game.cost(b) ? a : b))
    if (game.coins >= game.cost(item)) {
      if (typeof item === 'number') game.upgrade(item)
      else game.buy(item)
    }
    game.tick(0.5)
  }
  if (!game.auto) throw Error('Lake still locked')
  advance(0)
  return { seconds: game.time, sales: game.sales }
}

function playLake(portrait) {
  const { game, profile, advance } = window.qa
  if (profile.active !== 'lake' || game.time || game.sent) throw Error('Expected a first visit')
  const branches = ['wrap', 'basket', 'retail']
  while (game.time < 3600) {
    if (game.finished) {
      const offer = game.offers.sort((a, b) => b.reward - a.reward)[0]
      if (offer.ready) {
        // In the wider layout wait one delivery so the workers flank the bouquet.
        if (!portrait) game.tick(3.6)
        advance(0)
        return {
          seconds: game.time,
          stars: game.stars,
          sent: game.sent,
          sales: game.sales,
          helper: game.helperSales,
          coins: game.coins,
          offer,
        }
      }
    } else {
      const branch = branches.reduce((a, b) => (game.upgradeCost(a) <= game.upgradeCost(b) ? a : b))
      game.improve(branch)
      const order = game.offers.filter((o) => o.ready).sort((a, b) => b.reward - a.reward)[0]
      if (order && !game.finished) game.send(order.id)
    }
    game.tick(1)
  }
  throw Error('Final voyage not reached')
}

const check = process.argv.includes('--check')
const portrait = process.argv.includes('--portrait')
const fps = check ? 5 : 30
const sendAt = Math.round(7.6 * fps)
const output = portrait ? 'qa/stage4/workshop-portrait.mp4' : 'qa/stage4/workshop.mp4'
const server = await createServer({
  plugins: [score],
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: portrait ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    deviceScaleFactor: portrait ? 2 : 1,
    hasTouch: portrait,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const press = (selector) => pressHud(page, selector, portrait ? 'tap' : 'click')
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
  await page.waitForFunction(() => window.qa?.game)
  await page.evaluate(() => document.fonts.ready)
  console.log('Forest', await page.evaluate(playForest))
  await page.evaluate(finishLocation)
  await press('#rank')
  await press('#sail')
  const start = await page.evaluate(playLake, portrait)
  const { offer } = start
  assert.equal(start.stars, 5)
  console.log('Lake', start)
  await page.mouse.move(1, 1)
  if (!check) await mkdir('qa/stage4', { recursive: true })
  encoder = spawn(
    ffmpeg.path,
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-vcodec',
      'mjpeg',
      '-i',
      '-',
      '-an',
      '-vcodec',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      ...(check ? ['-f', 'null', '-'] : ['-movflags', '+faststart', output]),
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const result = once(encoder, 'exit')
  await page.evaluate(() => window.startScore())
  let state = start
  for (let n = 0; n < 15 * fps; n++) {
    await page.evaluate((time) => window.stepScore(time), n / fps)
    const previous = state
    state = await page.evaluate(
      (dt) => {
        const { game, advance } = window.qa
        advance(dt)
        return { sales: game.sales, helper: game.helperSales, coins: game.coins, sent: game.sent }
      },
      n ? 1 / fps : 0,
    )
    if (previous.sales !== state.sales)
      console.log((n / fps).toFixed(3) + 's', state.helper > previous.helper ? 'Busya' : 'Bear')
    if (n === 4 * fps) {
      await press('#orders')
      await page.locator('#send-' + offer.id).scrollIntoViewIfNeeded()
    }
    if (n === sendAt) {
      await press('#send-' + offer.id)
      await page.mouse.move(1, 1)
      assert.equal(Number(await page.locator('#money').textContent()), state.coins + offer.reward)
      assert.ok(await page.locator('#panel').isHidden())
    }
    // At 0.6 s the bouquet is open and the payout is still in view.
    if (n === sendAt + Math.round(0.6 * fps)) {
      assert.equal(state.sent, start.sent + 1)
      assert.equal(await page.locator('#effects .payout').innerText(), '+' + offer.reward)
      assert.ok(await page.locator('#effects .payout').isVisible())
      console.log((n / fps).toFixed(3) + 's', offer.name, '+' + offer.reward)
    }
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await result)[0], 0)
  if (!check) await combine(page, output)
  assert.deepEqual(errors, [])
  assert.equal(state.sent, start.sent + 1)
  assert.ok(state.helper > start.helper, 'No delivery by Busya')
  assert.ok(state.sales - state.helper > start.sales - start.helper, 'No delivery by bear')
  console.log(check ? 'Passed without writing a file' : output, fps + ' fps')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
