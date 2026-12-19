import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn, spawnSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { score, combine } from './score.mjs'

const fps = 30
const chapter = 14 * fps
const duration = 44
const output = 'qa/stage11/festival.mp4'
const check = process.argv.includes('--check')
const mobile = check && process.argv.find((arg) => /^\d+x\d+$/.test(arg))
const server = await createServer({
  plugins: [score],
  cacheDir: 'node_modules/.vite-festival-video',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})

// Play the three programmes up to one last exchange. No state injection.
// During the capture, use the same controls as the player for the final
// layout, premiere and curtain call.
async function prepare() {
  const { growPlan } = await import('/src/festival-grow-logic.ts')
  const { voyagePlan } = await import('/src/festival-voyage-rules.ts')
  const { nine, festivalRules } = await import('/src/festival-acts.ts')
  const { genes } = await import('/src/nursery.ts')
  const f = qa.profile.festival
  const must = (ok) => {
    if (!ok) throw Error('Illegal recording action in programme ' + f.program + ' at ' + f.count)
  }
  function seat() {
    if (f.program === 1) return
    const { cells, order } = f.rating
    const flowers = cells.map((c) => genes(c.flower))
    const parade = f.program === 0
    const route = parade ? order : [0, 8, 1, 7, 2, 6, 3, 5, 4]
    const path = []
    function extend() {
      const n = path.length
      if (n === 9) return true
      for (const i of nine) {
        if (path.includes(i)) continue
        if (parade ? n > 0 : n % 2) {
          const [a, b, c] = flowers[path[n - 1]]
          const [x, y, z] = flowers[i]
          if (parade ? a === x || b === y : b !== y || c === z) continue
        }
        path.push(i)
        if (extend()) return true
        path.pop()
      }
      return false
    }
    must(extend())
    route.forEach((slot, index) => {
      const old = f.play.layout.indexOf(path[index])
      if (slot !== old) must(f.swap(slot, old))
    })
  }
  function programme(p) {
    must(f.choose(p))
    const decor = [
      [0, 1, 0],
      [1, 0, 1],
      [0, 0, 0],
    ][p]
    for (const i of nine) {
      must(f.crew(i % 2, (i >> 1) % 2))
      must(f.begin())
      must(f.cultivate(growPlan(f.work.task, f.work.task.targets[0])))
      must(f.transport(voyagePlan(f.shipment, i % 3, (i + p) % 2)))
      must(f.install(i))
      if (!f.making) continue
      must(f.blueprint(decor[f.act]))
      for (const step of f.studio.next()) must(f.produce(step))
      must(f.build())
      for (let j = 0; f.rehearsing && j < festivalRules.history; j++) must(f.step(f.rehearsal.hint))
    }
    must(f.crew(p % 2, p >> 1))
    must(f.dress(p, f.play.signature))
    seat()
    must(f.ready && f.rating.stars === 3)
    for (const a of nine)
      for (const b of nine) {
        if (a >= b) continue
        must(f.swap(a, b))
        if (f.rating.stars === 2) return [a, b]
        must(f.undo())
      }
    throw Error('Missing final placement')
  }
  const actions = [0, 1, 2].map(programme)
  must(f.choose(0))
  qa.festivalSync()
  return actions
}

function encode() {
  return spawn(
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
}
function verifyMusic() {
  const decoded = spawnSync(
    ffmpeg.path,
    ['-loglevel', 'error', '-i', output, '-vn', '-ar', '8000', '-ac', '1', '-f', 's16le', '-'],
    { windowsHide: true, maxBuffer: 16000 * (duration + 1) },
  )
  assert.equal(decoded.status, 0, decoded.stderr.toString())
  const pcm = decoded.stdout
  assert.ok(Math.abs(pcm.length / 16000 - duration) < 0.1, 'Soundtrack length')
  for (let i = 0; i < 3; i++) {
    let power = 0
    for (let n = (i * 14 + 4) * 16000; n < (i * 14 + 12) * 16000; n += 2) power += pcm.readInt16LE(n) ** 2
    assert.ok(power > 0, 'Missing music for programme ' + i)
  }
}

let browser, encoder
try {
  await mkdir('qa/stage11/scene', { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const [width, height] = (mobile || '1280x720').split('x').map(Number)
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: !!mobile,
    hasTouch: !!mobile,
    locale: 'ru-RU',
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  await page.goto(server.resolvedUrls.local[0] + '?preview=festival&qa=1')
  await page.waitForFunction(() => window.qa?.profile?.festival?.active)
  await page.evaluate(() => document.fonts.ready)
  const actions = await page.evaluate(prepare)
  const click = async (selector) => {
    if (mobile) return page.locator(selector).tap({ timeout: 3000 })
    await page.locator(selector).click({ timeout: 3000 })
    await page.mouse.move(2, 2)
  }
  const cell = (i) => '#fest-grid [data-slot="' + i + '"]'
  if (!check) encoder = encode()
  const done = encoder && once(encoder, 'exit')
  await page.evaluate((seconds) => window.startScore(seconds), duration)
  for (let i = 0; i < 3; i++) {
    const [a, b] = actions[i]
    const event = new Map([
      [15, cell(a)],
      [39, cell(b)],
      [79, '#fest-go'],
      [393, '#fest-credits'],
    ])
    const stills = new Map([
      [10, 'plan'],
      [27, 'selection'],
      [76, 'arranged'],
      [129, 'pulse'],
      [296, 'show'],
      [411, 'end'],
    ])
    let previous = -1
    for (let n = 0; n < chapter + (i === 2 ? 2 * fps : 0); n++) {
      if (check && n !== 0 && !event.has(n) && !stills.has(n)) continue
      await page.evaluate((t) => window.stepScore(t), (chapter * i + n) / fps)
      if (!n && i) {
        await click('#fest-free')
        await click('.fs-tabs [data-program="' + i + '"]')
      }
      if (event.has(n)) await click(event.get(n))
      await page.evaluate((dt) => qa.advance(dt), (n - previous) / fps)
      previous = n
      if (n === 76 || n === 129 || n === 411) {
        const state = await page.evaluate(() => {
          const f = qa.profile.festival
          return [f.program, f.mode, f.rating.stars]
        })
        assert.deepEqual(state, [i, n === 76 ? 'plan' : n === 129 ? 'show' : 'credits', 3])
        const title = ['Парад лепестков', 'Лунная регата', 'Бал созвездий'][i]
        assert.ok((await page.locator('#fest-left').innerText()).includes(n === 411 ? 'Little Bloom' : title))
      }
      if (check) {
        if (mobile && (n === 129 || n === 27 || n === 411))
          await page.screenshot({
            path: 'qa/stage11/scene/' + mobile + '-' + i + '-' + stills.get(n) + '.jpg',
            quality: 92,
          })
        if (!mobile && stills.has(n))
          await page.screenshot({ path: 'qa/stage11/scene/play-' + i + '-' + stills.get(n) + '.png' })
        continue
      }
      const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
      if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
    }
    console.log('Programme', i + 1, 'complete')
  }
  assert.equal(await page.evaluate(() => qa.profile.festival.total), 9)
  assert.deepEqual(errors, [])
  if (encoder) {
    encoder.stdin.end()
    assert.equal((await done)[0], 0)
    await combine(page, output, duration)
    verifyMusic()
    console.log(output, fps + ' fps, ' + duration + ' seconds')
  }
} finally {
  encoder?.stdin.end()
  await browser?.close()
  await server.close()
}
