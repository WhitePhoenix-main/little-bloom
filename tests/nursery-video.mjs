import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

const fps = 30,
  output = 'qa/stage6/nursery.mp4'
const server = await createServer({
  plugins: [score],
  cacheDir: 'node_modules/.vite-nursery-capture',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await mkdir('qa/stage6', { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=nursery')
  await page.waitForFunction(() => window.qa?.profile)
  await page.evaluate(() => document.fonts.ready)
  // Play all requests up to the last pollination through the live model.
  // The preview has its own browser session, independent of player saves.
  const trait = await page.evaluate(async () => {
    const { requests } = await import('/src/nursery.ts')
    const n = qa.profile.nursery
    for (const [i, task] of requests.entries()) {
      if (!n.select(i)) throw Error('Locked request ' + i)
      for (const [j, pair] of task.solution.entries()) {
        if (!n.choose(pair)) throw Error('Unavailable parents')
        if (i === requests.length - 1 && j === task.solution.length - 1) return pair[2]
        if (!n.pollinate()) throw Error('Invalid cross')
      }
    }
  })
  const click = async (...selectors) => {
    for (const selector of selectors) await page.click(selector)
    await page.mouse.move(2, 2)
  }
  await click('[data-gene="' + trait + '"]')
  assert.equal(await page.evaluate(() => qa.profile.nursery.preview), 3)
  const sequence = new Map([
    [25, ['#pollinate']], // Final delivery and the winged medal
    [120, ['#herbarium']],
    [161, ['[data-specimen="3"]']],
    [
      203,
      [
        '#sheet-book',
        '#free-lab',
        '#base-pot',
        '[data-parent="0"][data-id="12"]',
        '#donor-pot',
        '[data-parent="1"][data-id="17"]',
        '[data-gene="1"]',
      ],
    ],
    [223, ['#pollinate']], // Transfer the golden colour to the blue tulip
    [317, ['[data-gene="0"]']],
    [341, ['#pollinate']], // Same parents, this time inherit the star shape
  ])
  const grown = []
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
    const selectors = sequence.get(n)
    if (selectors) {
      await click(...selectors)
      if (selectors.includes('#pollinate')) {
        grown.push(await page.evaluate(() => qa.profile.nursery.result))
      }
    }
    await page.evaluate((dt) => qa.advance(dt), 1 / fps)
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await done)[0], 0)
  assert.deepEqual(grown, [3, 8, 20])
  assert.ok(
    await page.evaluate(async () => {
      const { requests, stories } = await import('/src/nursery.ts')
      const n = qa.profile.nursery
      return n.free && n.completed === stories && n.solved === requests.length
    }),
  )
  await combine(page, output)
  assert.deepEqual(errors, [])
  console.log(output, fps + ' fps, 15 seconds')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
