import { filmDrags } from './drag-video.mjs'
import balance from '../BALANCE.json' with { type: 'json' }
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { score, combine } from './score.mjs'
import assert from 'node:assert/strict'

// Fixed steps capture the real interface and sound even if video encoding takes longer.
const home = process.argv.includes('--home')
const preparation = home || process.argv.includes('--preparation')
const fps = 24,
  seconds = preparation ? 20 : 17
const output = home ? 'qa/home/shift.mp4' : preparation ? 'qa/preparation/plan.mp4' : 'qa/supply/garden.mp4'
await mkdir(output.slice(0, output.lastIndexOf('/')), { recursive: true })
const server = await createServer({
  plugins: [score],
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
  await page.waitForFunction(() => window.qa?.game)
  if (!preparation) await page.locator('#start-shift').click()
  await page.evaluate(async (s) => {
    await document.fonts.ready
    window.startScore(s)
  }, seconds)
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
      output,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const result = once(encoder, 'exit')
  const inputs = preparation
    ? new Map([
        ...(home
          ? [
              [8, '#plan-goals'],
              [33, '#book-close'],
            ]
          : []),
        [40, '#prepare-garden'],
        [62, '#garden-stock button:first-child'],
        [209, '#camera'],
        [247, '#start-shift'],
      ])
    : new Map([
        [23, '#camera'],
        [48, '#garden-stock button:first-child'],
        [218, '#camera'],
      ])
  const { paper, ribbon } = balance.campaign.forest.levels[0].phases[0].orders[0]
  const drag = filmDrags(page, [
    [237, 257, '#pot-0', '#pad-0'],
    [269, 291, '#rack-' + paper, '#pad-0'],
    [332, 350, '#rack-' + ribbon, '#pad-0'],
    [364, 383, '#pad-0', '#register'],
  ])
  for (let frame = 0; frame < seconds * fps; frame++) {
    await page.evaluate(
      ([i, hz]) => {
        window.stepScore(i / hz)
        window.qa.advance(1 / hz)
      },
      [frame, fps],
    )
    await drag(preparation ? frame - 58 : frame)
    if (frame === 215) {
      assert.equal(await page.evaluate(() => window.qa.game.coins), 0)
      assert.ok(await page.evaluate(() => window.qa.profile.shift.state.stock[0] > 0))
    }
    const target = inputs.get(frame)
    if (target) await page.locator(target).click({ timeout: 3000 })
    const image = await page.screenshot({ type: 'jpeg', quality: 94 })
    if (!encoder.stdin.write(image)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await result)[0], 0)
  await combine(page, output, seconds)
  assert.deepEqual(errors, [])
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 1)
  console.log(output)
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
