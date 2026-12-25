import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { score, combine } from './score.mjs'

// Simulate sales from a fresh game without rendering the first twenty minutes.
// Reserve the last order for the fully decorated shop and film its last two flowers.
function playToFinalOrder() {
  const { game, advance } = window.qa
  if (game.time || game.sales || game.coins || game.upgrades) throw Error('Expected a new game')
  const last = game.remaining.length - 1
  const items = [...game.beds.keys(), 'speed', 'hire', 'auto']
  for (let n = 0; n < 7200; n++) {
    if (game.order === null && (game.ordersDone.length < last || game.complete)) {
      const id = game.availableOrders[0]
      if (id === last) advance(0) // Render the previous order notification before the clip.
      if (id !== undefined) game.accept(id)
    }
    game.beds.forEach((b, i) => {
      if (b.level && b.phase === 'empty') game.plant(i)
    })
    const key = items.reduce((a, b) => (game.cost(a) <= game.cost(b) ? a : b))
    if (game.coins >= game.cost(key)) {
      if (typeof key === 'number') game.upgrade(key)
      else game.buy(key)
    }
    const target = game.remaining[last].indexOf(2)
    if (game.order === last && target >= 0 && game.remaining[last].every((v, i) => i === target || !v)) {
      if (!game.complete || !game.auto || !game.hired || !game.dew) throw Error('Incomplete shop')
      advance(0)
      return { time: game.time, sales: game.sales, helper: game.helperSales, coins: game.coins, target }
    }
    game.tick(0.5)
  }
  throw Error('Final order not reached within one hour')
}

const check = process.argv.includes('--check')
const portrait = process.argv.includes('--portrait')
const fps = check ? 2 : 30
const output = portrait ? 'qa/stage4/sale-portrait.mp4' : 'qa/stage4/sale.mp4'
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
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
  await page.waitForFunction(() => window.qa?.game)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('#camera').click()
  const start = await page.evaluate(playToFinalOrder)
  console.log('Starting shot', start)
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
  let previous = start
  for (let n = 0; n < fps * 15; n++) {
    await page.evaluate((time) => window.stepScore(time), n / fps)
    if (n === fps) await page.locator('#dew').click()
    if (n === 2 * fps) {
      const target = page.locator('#plots .tag').nth(start.target)
      const priceVisible = await target.evaluate((button) => {
        const a = button.getBoundingClientRect()
        const b = document.querySelector('#toast').getBoundingClientRect()
        return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom
      })
      assert.ok(priceVisible, 'Watering hint overlaps the sale price')
      await target.click()
      await page.mouse.move(1, 1)
      assert.ok(await page.evaluate((i) => window.qa.game.beds[i].dew, start.target))
    }
    const state = await page.evaluate((dt) => {
      const { game, advance } = window.qa
      advance(dt)
      return {
        sales: game.sales,
        helper: game.helperSales,
        coins: game.coins,
        done: game.ordersDone.length === game.remaining.length,
      }
    }, 1 / fps)
    if (state.sales !== previous.sales) {
      console.log(
        (n / fps).toFixed(3) + 's',
        state.helper > previous.helper ? 'Busya' : 'Bear',
        '+' + (state.coins - previous.coins),
      )
    }
    previous = state
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await result)[0], 0)
  if (!check) await combine(page, output)
  assert.deepEqual(errors, [])
  assert.ok(previous.done, 'Final order still open')
  assert.ok(previous.helper > start.helper, 'No delivery by Busya')
  assert.ok(previous.sales - previous.helper > start.sales - start.helper, 'No delivery by bear')
  console.log(check ? 'Passed without writing a file' : output, fps + ' fps')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
