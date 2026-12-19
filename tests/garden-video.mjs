import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

const fps = 30,
  output = 'qa/stage5/garden.mp4'
const server = await createServer({
  plugins: [score],
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await mkdir('qa/stage5', { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=garden')
  await page.waitForFunction(() => window.qa?.profile)
  await page.evaluate(() => document.fonts.ready)
  // Reach the first firefly field before the take. During capture, only use normal controls.
  await page.evaluate(() => {
    const t = qa.profile.trail
    for (let i = 0; i < 60; i++) {
      if (!t.select(i)) throw Error('locked')
      while (!t.won) t.move(t.level.solution[t.path.length])
    }
  })
  await page.click('#atlas')
  await page.click('[data-chapter="5"]')
  await page.click('[data-field="60"]')
  await page.waitForFunction(() => !qa.game.paused)
  await page.mouse.move(2, 2)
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
  const frames = [33, 53, 75, 93, 111, 135, 156, 176, 195, 222, 256, 274, 294, 314, 334, 354]
  for (let n = 0; n < fps * 15; n++) {
    await page.evaluate((t) => window.stepScore(t), n / fps)
    if (frames.includes(n)) {
      const key = await page.evaluate(() => {
        const t = qa.profile.trail
        const d = t.level.solution[t.path.length] - t.tile
        return d === 1 ? 'ArrowRight' : d === -1 ? 'ArrowLeft' : d > 0 ? 'ArrowDown' : 'ArrowUp'
      })
      await page.keyboard.press(key)
    }
    await page.evaluate((dt) => qa.advance(dt), 1 / fps)
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await done)[0], 0)
  assert.equal(await page.evaluate(() => qa.profile.trail.stars), 3)
  await combine(page, output)
  assert.deepEqual(errors, [])
  console.log(output, fps + ' fps, 15 seconds')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
