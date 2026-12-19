import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

const fps = 30,
  output = 'qa/stage7/terraces.mp4'
const server = await createServer({
  plugins: [score],
  cacheDir: 'node_modules/.vite-terraces-capture',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await mkdir('qa/stage7', { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=terraces')
  await page.waitForFunction(() => window.qa?.profile)
  await page.evaluate(() => document.fonts.ready)
  // Reach the last four mornings on the final terrace. The development
  // preview uses a fresh session and earns every unlock through game actions.
  const moments = [30, 125, 228, 352]
  const { index, region, plans } = await page.evaluate(async (days) => {
    const { fields, regionOf } = await import('/src/stream.ts')
    const s = qa.profile.stream
    const index = fields.length - 1
    const finale = structuredClone(fields[index].solution)
    // Bank a unit on the hot day. The next day, two turns bring that unit
    // from the far right to the bottom left for the same total cost.
    finale[5] = { pour: [1, 0, 1], turns: [0, 0, 0, 0, 0, 0] }
    finale[6] = { pour: [0, 0, 2], turns: [0, 0, -1, 0, -1, 0] }
    for (let i = 0; i <= index; i++) {
      if (!s.select(i)) throw Error('Locked terrace ' + i)
      for (const plan of i === index ? finale.slice(0, -days) : s.level.solution) {
        if (!s.choose(plan) || !s.pour()) throw Error('Invalid irrigation plan')
      }
    }
    const plans = finale.slice(-days)
    if (!s.choose(plans[0])) throw Error('Invalid gate setting')
    return { index, region: regionOf(index), plans }
  }, moments.length)
  const click = async (selector) => {
    await page.click(selector)
    await page.mouse.move(2, 2)
  }
  await click('#stream-map')
  await click('[data-region="' + region + '"]')
  await click('[data-terrace="' + index + '"]')
  await page.waitForFunction(() => !qa.game.paused)
  const sequence = new Map()
  // Keep the actual camera, weather, board controls and water sounds in sync.
  for (const [j, frame] of moments.entries()) {
    const plan = plans[j]
    if (j) {
      const controls = []
      for (const [gate, amount] of plan.pour.entries()) {
        for (let i = 0; i < amount; i++) controls.push(() => click('[data-gate="' + gate + '"]'))
      }
      for (const [cell, direction] of plan.turns.entries()) {
        if (!direction) continue
        controls.push(async () => {
          await click('[data-bed="' + cell + '"]')
          if ((await page.evaluate((i) => qa.profile.stream.plan.turns[i], cell)) !== direction)
            await click('[data-bed="' + cell + '"]')
        })
      }
      const start = moments[j - 1] + 64
      controls.forEach((action, i) =>
        sequence.set(start + Math.floor((i * (frame - start - 10)) / controls.length), action),
      )
    }
    sequence.set(frame, async () => {
      assert.deepEqual(await page.evaluate(() => qa.profile.stream.plan), plan)
      await click('#flow')
    })
  }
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
    await sequence.get(n)?.()
    await page.evaluate((dt) => qa.advance(dt), 1 / fps)
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await done)[0], 0)
  assert.deepEqual(
    await page.evaluate(() => {
      const s = qa.profile.stream
      return [s.solved, s.stars, s.won]
    }),
    [index + 1, 3, true],
  )
  await combine(page, output)
  assert.deepEqual(errors, [])
  console.log(output, fps + ' fps, 15 seconds')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
