import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

// Record the actual first click with the browser clock, including GPU stalls.
// Never drive the simulation, discard a wait or synthesize missing poses.
const portrait = process.argv.includes('--portrait')
const service = process.argv.includes('--service')
const viewport = portrait
  ? { width: 390, height: 844 }
  : service
    ? { width: 1280, height: 1066 }
    : { width: 1152, height: 824 }
const file =
  'qa/guests/' + (service ? 'counter-scale' : 'four-opening') + (portrait ? '-portrait' : '') + '.mp4'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
const shots = []
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport, locale: 'ru-RU', reducedMotion: 'no-preference' })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?tools&preview=mail')
  await page.waitForSelector('#start-shift')
  await page.evaluate(() => document.fonts.ready)
  const client = await page.context().newCDPSession(page)
  client.on('Page.screencastFrame', ({ sessionId, data, metadata }) => {
    shots.push({ time: metadata.timestamp, data: Buffer.from(data, 'base64') })
    void client.send('Page.screencastFrameAck', { sessionId })
  })
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 })
  await page.waitForTimeout(750)
  await page.locator('#start-shift').click()
  await page.waitForFunction(
    () => document.querySelectorAll('.ticket:not(.approaching):not([hidden])').length === 4,
  )
  await page.waitForTimeout(950)
  if (service) {
    const target = page.locator('#ticket-3')
    for (const i of [0, 1, 2]) {
      await page.locator('#pot-' + i + '[data-action=select]').click()
      await page.locator('#pad-0[data-action=place]').click()
      await page.waitForTimeout(410)
    }
    await page.locator('#rack-' + (await target.getAttribute('data-paper'))).click()
    await page.locator('#pad-0[data-action=fold]').click()
    await page.waitForSelector('#pad-0[data-action=tie]')
    await page.locator('#rack-' + (await target.getAttribute('data-ribbon'))).click()
    await page.locator('#pad-0[data-action=tie]').click()
    await page.waitForTimeout(660)
    assert.equal(await target.getAttribute('data-action'), 'give')
    await target.click()
    await page.waitForSelector('.counter-guest.departing')
    await page.waitForFunction(
      () => document.querySelectorAll('.ticket:not(.approaching):not([hidden])').length === 4,
    )
    await page.waitForTimeout(480)
  }
  await client.send('Page.stopScreencast')
} finally {
  await browser?.close()
  await server.close()
}
assert.ok(shots.length > 20)
const fps = 60,
  images = []
let j = 0
for (let i = 0; i <= Math.ceil((shots.at(-1).time - shots[0].time) * fps); i++) {
  const t = shots[0].time + i / fps
  while (j + 1 < shots.length && shots[j + 1].time <= t) j++
  images.push(shots[j].data)
}
const result = spawnSync(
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
    'pipe:0',
    '-an',
    '-vcodec',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    file,
  ],
  { input: Buffer.concat(images), windowsHide: true },
)
assert.equal(result.status, 0, result.stderr?.toString())
console.log(file, shots.length, 'browser frames over', (images.length / fps).toFixed(2), 'seconds')
