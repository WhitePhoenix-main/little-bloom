import { filmDrags } from './drag-video.mjs'
import { finishLocation } from './finish-location.mjs'
import balance from '../BALANCE.json' with { type: 'json' }
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { score, combine } from './score.mjs'
import assert from 'node:assert/strict'

// Fixed steps capture the real interface and sound even if video encoding takes longer.
const tools = process.argv.includes('--tools')
const basket = process.argv.includes('--basket')
const home = process.argv.includes('--home')
const preparation = home || basket || process.argv.includes('--preparation')
const supply = preparation || process.argv.includes('--supply')
const fps = 24,
  seconds = tools ? 22 : preparation ? 20 : 17
const output = home
  ? 'qa/home/shift.mp4'
  : basket
    ? 'qa/basket/shift.mp4'
    : preparation
      ? 'qa/preparation/plan.mp4'
      : supply
        ? 'qa/supply/garden.mp4'
        : tools
          ? 'qa/tools/mail.mp4'
          : 'qa/shifts/first-shift.mp4'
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
  await page.goto(
    'http://127.0.0.1:' + server.httpServer.address().port + '/?qa' + (tools ? '&preview=mail&tools' : ''),
  )
  await page.waitForFunction(() => window.qa?.game)
  if (basket) {
    // Earn the coins and visit the third forest plan with a full beginner basket.
    for (let day = 0; day < 2; day++) {
      await page.locator('#start-shift').click()
      await page.evaluate(finishLocation, true)
      await page.locator('#next-shift').click()
    }
    await page.evaluate(() => window.qa.advance(60))
    assert.ok(await page.isEnabled('#plan-basket'))
  }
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
  const inputs = basket
    ? new Map([
        [5, '#forest-stock-open'],
        [32, '#plan-basket'],
        [52, '#forest-close'],
        [58, '#prepare-garden'],
        [209, '#camera'],
        [215, '#forest-stock-open'],
        [246, '#forest-close'],
        [247, '#start-shift'],
      ])
    : preparation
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
      : supply
        ? new Map([
            [23, '#camera'],
            [48, '#garden-stock button:first-child'],
            [218, '#camera'],
          ])
        : tools
          ? new Map([
              [367, '#ticket-0[data-action=give]'],
              [507, '#ticket-1[data-action=give]'],
            ])
          : new Map([
              [12, '#pot-0'],
              [108, '#pot-0[data-action=select]'],
              [121, '#pad-0[data-action=place]'],
              [144, '#pot-0[data-action=select]'],
              [155, '#pad-1[data-action=place]'],
              [227, '#ticket-1[data-action=give]'],
              [235, '#pot-0[data-action=select]'],
              [244, '#pad-0[data-action=place]'],
              [312, '#ticket-0[data-action=give]'],
              [345, '#new-bed'],
              [369, '#upgrade-1'],
              [390, '#next-shift'],
            ])
  const [paper, ribbon] = balance.counter.packaging[basket ? 2 * balance.shifts.tickets : 0]
  const drag = filmDrags(
    page,
    supply
      ? [
          [237, 257, '#pot-0', '#pad-0'],
          [269, 291, '#rack-' + paper, '#pad-0'],
          [332, 350, '#rack-' + ribbon, '#pad-0'],
          [364, 383, '#pad-0', '#register'],
        ]
      : tools
        ? [
            [35, 54, '#fitting-2', '#pad-1'],
            [66, 88, '#fitting-0', '#pad-1'],
            [100, 120, '#charm-feather', '#pad-1'],
            [133, 151, '#rack-berry', '#pad-1'],
            [164, 181, '#pad-1', '#register'],
            [188, 204, '#pot-2', '#pad-0'],
            [212, 226, '#pot-2', '#pad-0'],
            [232, 250, '#fitting-3', '#pad-0'],
            [261, 277, '#rack-sky', '#pad-0'],
            [287, 302, '#rack-gold', '#pad-0'],
            [307, 324, '#charm-postage', '#pad-0'],
            [337, 355, '#charm-letter', '#pad-0'],
            [375, 393, '#fitting-2', '#pad-1'],
            [398, 415, '#fitting-2', '#pad-1'],
            [420, 438, '#fitting-0', '#pad-1'],
            [445, 466, '#charm-postage', '#pad-1'],
            [475, 494, '#rack-mint', '#pad-1'],
          ]
        : [
            [86, 96, '#scissors:enabled', '#pot-0'],
            [122, 134, '#rack-peach', '#pad-0'],
            [156, 165, '#rack-sky', '#pad-1'],
            [167, 180, '#rack-mint', '#pad-0'],
            [183, 197, '#pad-0', '#register'],
            [201, 212, '#rack-berry', '#pad-1'],
            [245, 254, '#rack-lilac', '#pad-0'],
            [284, 298, '#rack-gold', '#pad-0'],
          ],
  )
  for (let frame = 0; frame < seconds * fps; frame++) {
    await page.evaluate(
      ([i, hz]) => {
        window.stepScore(i / hz)
        window.qa.advance(1 / hz)
      },
      [frame, fps],
    )
    await drag(preparation ? frame - 58 : frame)
    if (basket && frame === 245) {
      assert.ok(await page.isVisible('#plan-basket.stocked'))
    } else if (supply && !basket && frame === 215) {
      assert.equal(await page.evaluate(() => window.qa.game.coins), 0)
      assert.ok(await page.evaluate(() => window.qa.profile.shift.state.stock[0] > 0))
    }
    if (tools && frame === 303) {
      assert.equal(await page.getAttribute('#ticket-0', 'data-charm'), 'letter')
      assert.equal(await page.getAttribute('#ticket-1', 'data-charm'), 'postage')
      await page.screenshot({ path: 'qa/tools/two-orders.png' })
    }
    if (tools && frame === 330) assert.equal(await page.getAttribute('#ticket-0', 'data-action'), 'charm')
    const target = inputs.get(frame)
    if (target) await page.locator(target).click({ timeout: 3000 })
    const image = await page.screenshot({ type: 'jpeg', quality: 94 })
    if (!encoder.stdin.write(image)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await result)[0], 0)
  await combine(page, output, seconds)
  assert.deepEqual(errors, [])
  if (supply) assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 1)
  else if (tools) assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 3)
  else assert.equal(await page.evaluate(() => window.qa.profile.shift.state.day), 1)
  console.log(output)
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
