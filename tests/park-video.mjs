import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

const fps = 30,
  output = 'qa/stage10/park.mp4'
const server = await createServer({
  plugins: [score],
  cacheDir: 'node_modules/.vite-park-capture',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser, encoder
try {
  await mkdir('qa/stage10', { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=park')
  await page.waitForFunction(() => window.qa?.profile?.park)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(async () => {
    const { plans } = await import('/tests/park-plans.ts')
    const g = qa.profile.park
    // Finish the first fifteen plots so Next leads to Northern Lights.
    for (let i = 0; i < 15; i++) {
      if (!g.select(i)) throw Error('Locked plot ' + i)
      for (const [j, f] of plans[i][0].entries())
        if (f.kind && !g.edit(j, f.kind, f.turn, f.style)) throw Error('Illegal layout ' + i)
      if (!g.open()) throw Error('Incomplete plot ' + i)
    }
    function lay(indices, kind, turn = 0, style = 0) {
      if (!g.stroke(indices, kind, turn, style)) throw Error('Invalid capture position ' + indices)
    }
    // Stage two unfinished layouts. All edits visible on screen use the UI.
    if (!g.select(15)) throw Error('Winter locked')
    lay([1, 4, 5, 8, 9, 11, 15, 22, 29, 36, 40, 44, 46], 1)
    lay([10], 8, 1, 1)
    lay([2], 6)
    lay([12], 6, 0, 2)
    lay([21], 6, 0, 1)
    lay([13], 4, 2, 2)
    lay([18], 4, 2)
    lay([28], 4, 3)
    lay([23], 7, 1, 1)
    lay([48], 7, 1, 2)
    lay([7], 3, 0, 1)
    lay([33], 3, 0, 2)
    if (!g.select(6, 1)) throw Error('Summer locked')
    lay([8, 13, 14, 15, 19, 21, 25, 26, 27], 1)
    lay([1], 2)
    lay([12], 2, 0, 2)
    lay([22], 3, 0, 1)
    qa.parkSync()
  })
  const tool = (n) => '[data-brush="' + n + '"]'
  const cell = (n) => '[data-cell="' + n + '"]'
  const style = (n) => '[data-style="' + n + '"]'
  const centre = async (selector) => {
    const rect = await page.locator(selector).boundingBox()
    assert.ok(rect, selector)
    return [rect.x + rect.width / 2, rect.y + rect.height / 2]
  }
  await page.click(tool(2))
  await page.click(style(1))
  await page.mouse.move(2, 2)
  const shots = new Map([
    [16, cell(31)],
    [54, tool(9)],
    [72, cell(20)],
    [97, tool(7)],
    [112, style(0)],
    [128, cell(9)],
    [155, '#park-open'],
    [223, '#park-next'],
    [246, cell(45)],
    [266, tool(6)],
    [281, cell(39)],
    [310, '#park-open'],
  ])
  const actions = new Map()
  for (const [frame, selector] of shots) {
    actions.set(frame, async () => {
      await page.mouse.move(...(await centre(selector)))
      await page.mouse.down()
    })
    actions.set(frame + (frame === 16 ? 19 : 4), async () => {
      await page.mouse.up()
      await page.mouse.move(2, 2)
    })
  }
  // Drag over the two southern flower beds in a single stroke.
  actions.set(26, async () => page.mouse.move(...(await centre(cell(32))), { steps: 6 }))
  const check = async (index, stars, solved) => {
    assert.deepEqual(
      await page.evaluate(() => {
        const g = qa.profile.park
        return [g.index, g.score.stars, g.solved, !!document.querySelector('#park-win')]
      }),
      [index, stars, solved, true],
    )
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
    const action = actions.get(n)
    if (action) await action()
    if (n === 200) await check(6, 3, 15)
    await page.evaluate((dt) => qa.advance(dt), 1 / fps)
    const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await done)[0], 0)
  await check(15, 3, 16)
  await combine(page, output)
  assert.deepEqual(errors, [])
  console.log(output, fps + ' fps, 15 seconds')
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
