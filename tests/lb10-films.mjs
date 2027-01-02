// Real-time excerpts of the standalone game, joined by two hard cuts.
// Sources are v17 checkpoints from qa:summer, imported using the save dialog.
// No game hooks, modified saves, scripted motion, injected UI or added audio.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { at, find, journal, loaded, portable, press, screen } from './lb10-offline.mjs'

const width = 1440,
  height = 810,
  fps = 30
const dir = 'qa/lb10/films/'
const output = dir + 'Little-Bloom.mp4'
const white = 'daisy.white'
const coral = 'daisy.coral'
const title = 'Летнее утро'
const digest = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')
const wait = (page, ms) => page.waitForTimeout(ms)
const profile = async (page) => (await journal(page)).snapshot
const errors = []

async function restored(browser, name, target) {
  const file = 'qa/lb10/summer/scene-' + name + '.json'
  const { snapshot: source } = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(source.cleared, 75)
  const page = await browser.newPage({
    viewport: { width, height },
    locale: 'ru-RU',
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
    offline: true,
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  page.setDefaultTimeout(12000)
  await page.goto(pathToFileURL(portable).href)
  await loaded(page)
  await at(page, 'world')
  await press(page, 'settings')
  await at(page, 'settings')
  await press(page, 'saves')
  await at(page, 'recovery')
  const [dialog] = await Promise.all([page.waitForEvent('filechooser'), press(page, 'save-import')])
  await dialog.setFiles(file)
  await press(page, 'save-confirm')
  await at(page, target)
  const p = await profile(page)
  assert.deepEqual(p.display, source.display)
  assert.deepEqual([p.coins, p.sun, p.wins], [source.coins, source.sun, source.wins])
  assert.equal(await page.locator('html').getAttribute('lang'), 'ru')
  return { page, source, file }
}

async function studio(page, source, go) {
  const draft = source.display.draft.value
  assert.deepEqual([draft.name, draft.shape], [title, 'cloud'])
  for (const shape of ['waterfall', 'crown', 'classic', 'cloud']) {
    await go('shape', shape, 1310)
    assert.equal((await profile(page)).display.draft.value.shape, shape)
  }
  await go('flowers', white, 1800)
  await at(page, 'colors')
  await go('color', coral, 2370)
  await at(page, 'recipe')
  assert.equal(await screen(page).locator('.parent .mark').count(), 2)
  await go('to-house', coral, 1390)
  await at(page, 'greenhouse')
  await go('plant', coral, 1450)
  const planted = await profile(page)
  assert.equal(source.sun - planted.sun, 3)
  assert.equal(planted.garden.pots.find((x) => x.id === coral).left, 5)
}
async function garden(page, source, go) {
  const pot = source.garden.pots.find((x) => x.id === coral)
  assert.equal(pot.left, 0)
  await go('harvest', pot.serial, 1710)
  await at(page, 'crop')
  await go('return-draft', coral, 1980)
  await at(page, 'colors')
  await go('choose', coral, 1450)
  await at(page, 'editor')
  await go('commit', undefined, 1180)
  await at(page, 'display')
  const p = await profile(page)
  const value = p.display.entries.find((e) => e.bouquet.name === title).bouquet
  assert.equal(value.bySlot.filter((id) => id === coral).length, 2)
  assert.equal(p.display.draft, undefined)
}
async function counter(page, source, go) {
  const r = source.run
  const order = r.guests.flatMap((g) => g.orders).find((o) => o.signature === source.display.featured)
  const b = order.bouquet
  assert.equal(b.name, title)
  assert.equal(b.charm, null)
  await go('order', order.id, 2250)
  await at(page, 'ticket')
  assert.equal((await screen(page).locator('.sb-heading b').first().innerText()).trim(), title)
  await go('back', undefined, 280)
  await at(page, 'counter')
  // Alternate kinds so the two starter buckets refill between picks.
  const sorted = [...b.bySlot]
  for (const [i, stay] of [
    [3, 650],
    [1, 650],
    [0, 1200],
    [4, 650],
    [2, 535],
  ]) {
    const id = sorted[i]
    await page
      .locator('.sb-well:not([data-stock="0"]) [data-act="stem"][data-id="' + id + '"]')
      .first()
      .waitFor()
    await go('stem', id, stay)
  }
  const done = () => page.locator('.sb-board.sb-filled:not(.sb-working)').waitFor()
  const pick = async (group, id) => {
    for (let i = 0; i < 5 && !(await find(page, group, id).count()); i++) await go('nextMaterial', group, 325)
    await go(group, id, 120)
    await done()
  }
  assert.equal((await profile(page)).run.tray.stems.length, 5)
  await pick('paper', b.paper)
  await wait(page, 330)
  await pick('ribbon', b.ribbon)
  await find(page, 'order', order.id).and(page.locator('.sb-match')).first().waitFor()
  await wait(page, 850)
  await go('order', order.id, 1570)
  const p = await profile(page)
  assert.equal(p.run.score.served, r.score.served + 1)
  assert.equal(p.run.score.errors, r.score.errors)
  assert.equal(p.run.receipts.at(-1).signature, order.signature)
  assert.equal(p.run.receipts.at(-1).paid, 35)
  assert.equal(p.run.score.revenue, r.score.revenue + 35)
}

const chapters = [
  [
    'studio',
    'world',
    async (page) => {
      await press(page, 'pavilion')
      await press(page, 'display')
      await press(page, 'resume-editor')
      await at(page, 'editor')
    },
    studio,
  ],
  [
    'garden',
    'result',
    async (page) => {
      await press(page, 'ripe')
      await at(page, 'greenhouse')
    },
    garden,
  ],
  [
    'counter',
    'counter',
    async (page) => {
      await page.locator('#notice').waitFor({ state: 'hidden' })
      await page.locator('#opening-shop').waitFor({ state: 'hidden' })
      await page.locator('#bloom:not([inert]) > .counter:not(.sb-paused)').waitFor()
      await page.locator('.sb-board:not(.sb-working)').waitFor()
      await page.locator('.sb-seat').first().waitFor()
    },
    counter,
  ],
]

// Sample by wall time. Hold each painted frame until its successor rather
// than treating every callback as a full video tick on an idle screen.
async function record(browser, [name, target, prepare, action], encoder, offset) {
  const { page, source, file } = await restored(browser, name, target)
  await prepare(page)
  await wait(page, 630)
  const cdp = await page.context().newCDPSession(page)
  const frames = [{ time: 0, image: await page.screenshot({ type: 'jpeg', quality: 96 }) }]
  const steps = []
  const start = performance.now()
  const epoch = Date.now()
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    const arrival = performance.now() - start
    const raw = 1000 * metadata.timestamp - epoch
    const time = Math.max(frames.at(-1).time, Math.abs(raw - arrival) < 400 ? raw : arrival)
    frames.push({ time, image: Buffer.from(data, 'base64') })
  })
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 96,
    maxWidth: width,
    maxHeight: height,
    everyNthFrame: 1,
  })
  const go = async (act, id, stay) => {
    const step = { act, id, ms: Math.round(performance.now() - start) }
    steps.push(step)
    await press(page, act, id)
    // A paused ticket or a static menu might produce no further compositor
    // damage. Read one real frame after the transition, while the page is
    // still visible. The same wall clock drives both capture methods.
    if (name !== 'counter' || (act === 'order' && steps.length === 1)) {
      const before = performance.now()
      await wait(page, act === 'shape' || act === 'choose' ? 510 : 310)
      const scene = await screen(page).getAttribute('data-page')
      if (act === 'order') assert.equal(scene, 'ticket')
      const image = await page.screenshot({ type: 'jpeg', quality: 96 })
      const time = performance.now() - start
      frames.push({ time, image })
      step.still = { scene, ms: Math.round(time), frame: offset + Math.ceil((time * fps) / 1000) }
      await wait(page, Math.max(850, stay - (performance.now() - before)))
    } else await wait(page, stay)
  }
  await wait(page, 930)
  await action(page, source, go)
  const ms = performance.now() - start
  await cdp.send('Page.stopScreencast')
  await cdp.detach()
  await page.context().close()
  assert.deepEqual(errors, [])
  const count = Math.round((ms * fps) / 1000)
  frames.sort((a, b) => a.time - b.time)
  assert.ok(frames.length > steps.length * 3, 'Not enough actual rendered frames for ' + name)
  let current = 0,
    distinct = 0,
    last = -1
  for (let i = 0; i < count; i++) {
    while (current + 1 < frames.length && frames[current + 1].time <= (i * 1000) / fps) current++
    if (current !== last) distinct++
    last = current
    if (!encoder.stdin.write(frames[current].image)) await once(encoder.stdin, 'drain')
  }
  console.log(
    name,
    Math.round(ms) + ' ms',
    frames.length,
    'Chrome frames,',
    distinct,
    'distinct video samples',
  )
  return {
    name,
    file,
    input: await digest(file),
    atFrame: offset,
    count,
    ms: Math.round(ms),
    captured: frames.length,
    distinct,
    steps,
  }
}

await mkdir(dir, { recursive: true })
const game = await digest(portable)
const browser = await chromium.launch({ channel: process.env.LB_BROWSER ?? 'chrome', headless: true })
const summary = { game, browser: browser.version(), width, height, fps, frames: 0, chapters: [] }
const encoder = spawn(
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
    '-threads',
    '3',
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
const exit = once(encoder, 'exit')
try {
  for (const chapter of chapters) {
    const row = await record(browser, chapter, encoder, summary.frames)
    summary.frames += row.count
    summary.chapters.push(row)
  }
} finally {
  encoder.stdin.end()
  await browser.close()
}
assert.equal((await exit)[0], 0)
const check = spawn(ffmpeg.path, ['-v', 'error', '-xerror', '-i', output, '-f', 'null', '-'], {
  windowsHide: true,
  stdio: ['ignore', 'ignore', 'inherit'],
})
assert.equal((await once(check, 'exit'))[0], 0)
summary.bytes = (await stat(output)).size
summary.sha256 = await digest(output)
await writeFile(dir + 'timeline.json', JSON.stringify(summary, null, 2))
console.log(output, summary.bytes, Math.round((summary.frames / summary.fps) * 1000) + ' ms', summary.sha256)
