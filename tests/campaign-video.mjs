import { filmDrags } from './drag-video.mjs'
import { pressHud } from './hud.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { score, combine } from './score.mjs'
import { finishLocation } from './finish-location.mjs'
import assert from 'node:assert/strict'

const fps = 18
const counter = process.argv.includes('--counter')
const service = process.argv.includes('--service')
const overview = !counter && !service
const seconds = 22
const folder = counter ? 'qa/counter' : service ? 'qa/service' : 'qa/campaign'
const output = folder + '/route.mp4'
await mkdir(folder, { recursive: true })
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
  page.setDefaultTimeout(5000)
  await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 25000 })
  await page.evaluate(() => document.fonts.ready)

  // Play the forest and pier orders first. The clip starts with the newly unlocked garden.
  await page.click('#start-shift')
  await page.evaluate(finishLocation)
  await page.click('#next-shift')
  await page.click('#start-shift')
  await page.evaluate(finishLocation)
  assert.equal(await page.evaluate(() => window.qa.profile.unlocked(2)), true)
  await page.evaluate((s) => window.startScore(s), seconds)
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
  const bed = (i) => (overview ? '#plots button:nth-child(' + i + ')' : '#pot-' + (i - 1))
  const cut = (i) => (counter ? '#scissors:enabled' : bed(i) + (overview ? '.snip' : '[data-action="cut"]'))
  const pick = (i) => '#pot-' + i + '[data-action=select]'
  const place = (i) => '#pad-' + i + '[data-action=place]'
  const inputs = new Map([
    [23, '#open-map'],
    [60, '[data-shop="2"]'],
    [65, '#start-shift'],
    [69, bed(3)],
    [77, bed(2)],
    [85, bed(1)],
    [145, cut(1)],
    [154, cut(2)],
    [165, cut(3)],
    [171, pick(0)],
    [178, place(0)],
    [185, place(0)],
    [199, pick(1)],
    [205, place(1)],
    [211, pick(2)],
    [217, place(1)],
    [246, '#ticket-0[data-action=give]'],
    [277, pick(0)],
    [283, place(0)],
    [288, pick(1)],
    [294, place(0)],
    [306, pick(2)],
    [311, place(1)],
    [316, pick(1)],
    [321, place(1)],
    [347, '#ticket-0[data-action=give]'],
    [373, '#ticket-0[data-action=give]'],
  ])
  if (overview) {
    inputs.set(65, '#camera')
    inputs.set(168, '#camera')
  }
  const drag = filmDrags(page, [
    [186, 194, '#rack-lilac', '#pad-0'],
    [218, 225, '#rack-peach', '#pad-1'],
    [226, 235, '#rack-gold', '#pad-0'],
    [248, 257, '#rack-berry', '#pad-1'],
    [258, 268, '#pad-1', '#register'],
    [295, 301, '#rack-lilac', '#pad-0'],
    [322, 328, '#rack-sky', '#pad-1'],
    [329, 335, '#rack-mint', '#pad-0'],
    [350, 360, '#rack-gold', '#pad-1'],
  ])
  for (let frame = 0; frame < seconds * fps; frame++) {
    await page.evaluate(
      ([i, hz]) => {
        window.stepScore(i / hz)
        window.qa.advance(1 / hz)
      },
      [frame, fps],
    )
    await drag(frame)
    const target = inputs.get(frame)
    if (target) await pressHud(page, target)
    const image = await page.screenshot({ type: 'jpeg', quality: 94 })
    if (!encoder.stdin.write(image)) await once(encoder.stdin, 'drain')
    if (frame % (fps * 4) === 0) console.log('Frame', frame, 'of', seconds * fps)
  }
  encoder.stdin.end()
  assert.equal((await result)[0], 0)
  assert.deepEqual(errors, [])
  assert.equal(await page.evaluate(() => window.qa.profile.location), 2)
  assert.equal(await page.evaluate(() => window.qa.profile.cleared(2)), 1)
  await combine(page, output, seconds)
  console.log(output)
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
