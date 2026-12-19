import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

const fps = 30,
  output = 'qa/stage9/craft.mp4'
const server = await createServer({
  plugins: [score],
  cacheDir: 'node_modules/.vite-craft-capture',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await mkdir('qa/stage9', { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=craft')
  await page.waitForFunction(() => window.qa?.profile)
  await page.evaluate(() => document.fonts.ready)
  const last = await page.evaluate(() => {
    const g = qa.profile.craft
    for (let i = 0; i < 42; i++) {
      if (!g.select(i)) throw Error('order')
      if (g.deciding) g.choose([0, 1, 1, 0, 1, 1][g.job.hero])
      const steps = g.hint()
      for (const id of i === 41 ? steps.slice(0, -7) : steps) if (!g.act(id)) throw Error('recipe')
      if (i === 41) return steps.slice(-7)
      if (!g.deliver()) throw Error('delivery')
    }
  })
  assert.deepEqual(last, [24, 15, 16, 17, 27, 18, 19])
  const click = async (selector) => {
    await page.click(selector)
    await page.mouse.move(2, 2)
  }
  await click('[data-station="4"]')
  const sequence = new Map([
    [25, '[data-make="24"]'],
    [63, '[data-make="15"]'],
    [100, '[data-station="5"]'],
    [117, '[data-make="16"]'],
    [156, '[data-make="17"]'],
    [195, '#craft-trades'],
    [249, '[data-trade="27"]'],
    [282, '[data-make="18"]'],
    [321, '[data-make="19"]'],
    [373, '#craft-give'],
  ])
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
    if (selector) await click(selector)
    await page.evaluate((dt) => qa.advance(dt), 1 / fps)
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await done)[0], 0)
  assert.deepEqual(
    await page.evaluate(() => {
      const s = qa.profile.craft
      return [s.solved, s.stars, s.won, s.total]
    }),
    [42, 3, true, 126],
  )
  await combine(page, output)
  assert.deepEqual(errors, [])
  console.log(output, fps + ' fps, 15 seconds')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
