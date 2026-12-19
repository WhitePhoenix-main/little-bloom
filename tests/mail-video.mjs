import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

const fps = 30,
  output = 'qa/stage8/mail.mp4'
const server = await createServer({
  plugins: [score],
  cacheDir: 'node_modules/.vite-mail-capture',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await mkdir('qa/stage8', { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=mail')
  await page.waitForFunction(() => window.qa?.profile)
  await page.evaluate(() => document.fonts.ready)
  // Play the earlier voyages through the model. Stop at the mill with two deliveries left.
  const { index, region, last } = await page.evaluate(async () => {
    const { voyages, archipelagoOf } = await import('/src/mail.ts')
    const m = qa.profile.mail
    const index = voyages.length - 1
    for (const [i, v] of voyages.entries()) {
      if (!m.select(i) || !m.hire(v.crew)) throw Error('Locked voyage or crew ' + i)
      for (const leg of i === index ? v.solution.slice(0, -4) : v.solution) {
        if (!m.append([leg]) || !m.sail()) throw Error('Cannot sail voyage ' + i)
      }
    }
    return { index, region: archipelagoOf(index), last: m.level.solution.slice(-4) }
  })
  const click = async (selector) => {
    await page.click(selector)
    await page.mouse.move(2, 2)
  }
  await click('#mail-map')
  await click('[data-sea="' + region + '"]')
  await click('[data-job="' + index + '"]')
  await page.waitForFunction(() => !qa.game.paused)
  // Transfer the crate at the hub, visit the garden and return for the lighthouse vase.
  const sequence = new Map()
  for (const [j, leg] of last.entries()) {
    const frame = [36, 76, 96, 134][j]
    if (leg.take) sequence.set(frame - 19, '[data-box="' + Math.log2(leg.take) + '"]')
    sequence.set(frame, '[data-port="' + leg.to + '"]')
  }
  sequence.set(154, '#mail-log')
  sequence.set(203, '#mail-all')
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
      '-movflags',
      '+faststart',
      output,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const done = once(encoder, 'exit')
  await page.evaluate(() => window.startScore())
  for (let n = 0; n < fps * 15; n++) {
    await page.evaluate((t) => window.stepScore(t), n / fps)
    const selector = sequence.get(n)
    if (selector === '#mail-all') assert.deepEqual(await page.evaluate(() => qa.profile.mail.plan), last)
    if (selector) await click(selector)
    await page.evaluate((dt) => qa.advance(dt), 1 / fps)
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await done)[0], 0)
  assert.deepEqual(
    await page.evaluate(() => {
      const s = qa.profile.mail
      return [s.solved, s.stars, s.won, s.total]
    }),
    [index + 1, 3, true, (index + 1) * 3],
  )
  await combine(page, output)
  assert.deepEqual(errors, [])
  console.log(output, fps + ' fps, 15 seconds')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
