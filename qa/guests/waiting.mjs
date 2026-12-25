import assert from 'node:assert/strict'
import { encode } from './encode.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../../BALANCE.json' with { type: 'json' }
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import { readPose } from './pose.mjs'

const { walkIn, stagger, turnaround, handoff, guests } = balance.counter
const fps = 30
const recording = process.argv.includes('--record')
const clips = [[], [], [], []]
const root = 'qa/guests/'

function check(kind, samples) {
  const lifts = samples.map((p) => guests.paws.restY[kind] - p.paws[0].y)
  const high = Math.max(...lifts)
  assert.ok(samples.every((s) => Math.abs(s.paws[1].y - guests.paws.restY[kind]) < 0.2))
  if (kind === 0) {
    const taps = lifts.filter((lift, i) => lift > 5 && lifts[i - 1] <= 5)
    assert.ok(taps.length >= 6 && high < 12, 'two groups of taps')
  } else if (kind === 1) {
    assert.ok(high < 0.2 && samples.some((p) => p.x > 4 && p.tilt > 5))
    assert.ok(samples.some((p) => p.x < -1 && p.tilt < -4))
  } else if (kind === 2) {
    const y = samples.map((p) => p.y)
    assert.ok(high < 0.2 && Math.max(...y) - Math.min(...y) > 9)
    assert.ok(samples.filter((p) => Math.min(...p.lids) > 0.99).length > fps / 2)
  } else {
    assert.ok(high > 12 && high < 16)
    assert.ok(samples.some((p, i) => p.tilt < -8 && lifts[i] > 12))
  }
}

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const viewport = { width: 1380, height: 1650 }
  const page = await browser.newPage({
    locale: 'ru-RU',
    deviceScaleFactor: 2,
    viewport,
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const clock = () => page.evaluate(() => window.qa.game.time)
  const press = async (target) => {
    await page.locator(target).click()
    await step(0)
  }
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
  await page.waitForSelector('#start-shift')
  await page.evaluate(() => document.fonts.ready)
  await step(3.5)
  await press('#start-shift')
  await page.evaluate(() =>
    Promise.all(Array.from(document.querySelectorAll('.shop-front img'), (i) => i.decode())),
  )
  const first = (await clock()) + walkIn
  const arrivals = [first, first + stagger]
  for (const kind of clips.keys()) {
    const slot = await page.evaluate(
      (id) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === id),
      kind,
    )
    assert.ok(slot >= 0)
    const period = guests.waiting.period[kind]
    const sinceRest = (await clock()) - arrivals[kind] - guests.settle[kind]
    const cycle = Math.ceil(Math.max(15, sinceRest + 1) / period)
    await step(cycle * period - sinceRest - 0.5)
    assert.equal(await page.evaluate((slot) => window.qa.profile.shift.state.tickets[slot].patience, slot), 0)
    const guest = page.locator('.counter-guest[data-kind="' + kind + '"]')
    const box = await guest.boundingBox()
    const desk = await page.locator('.flower-desk').boundingBox()
    const clip = {
      x: Math.round(box.x + box.width / 2) - 144,
      y: Math.round(desk.y) - 318,
      width: 288,
      height: 338,
    }
    const sample = (dt) => guest.evaluate(readPose, { dt, scale: guests.artScale })
    const samples = []
    for (let frame = 0; frame < 8 * fps; frame++) {
      const current = await sample(frame ? 1 / fps : 0)
      const previous = samples.at(-1)
      if (previous) {
        for (const [i, paw] of current.paws.entries()) {
          const last = previous.paws[i]
          assert.equal(paw.cut, last.cut)
          assert.ok(Math.hypot(paw.x - last.x, paw.y - last.y) < 4)
          assert.ok(Math.abs(paw.angle - last.angle) < 4)
        }
      }
      samples.push(current)
      if (recording)
        clips[kind].push(await page.screenshot({ clip, type: 'jpeg', quality: 97, animations: 'disabled' }))
      if (frame === [32, 35, 44, 44][kind]) {
        for (const [view, width, height] of [
          ['phone', 390, 844],
          ['wide', 844, 390],
          ['original', viewport.width, viewport.height],
        ]) {
          await page.setViewportSize({ width, height })
          await page.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(() => resolve(window.qa.advance(0)))),
          )
          const pose = await sample(0)
          assert.ok(Math.abs(pose.tilt - current.tilt) < 0.01)
          pose.paws.forEach((paw, i) => assert.ok(Math.abs(paw.y - current.paws[i].y) < 0.01))
          if (view !== 'original')
            await page.screenshot({
              path: root + 'wait-' + view + '-' + kind + '.png',
              scale: 'css',
              animations: 'disabled',
            })
        }
      }
    }
    check(kind, samples)
    await arrangeOrder(page, press, slot)
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await step(handoff)
    await press('#ticket-' + slot)
    arrivals.push((await clock()) + turnaround + walkIn)
    const held = await sample(handoff)
    const [left, right] = held.paws
    assert.ok(Math.abs((left.x + right.x) / 2 - held.knot.x) < 0.3)
    assert.ok(Math.abs((left.y + right.y) / 2 + 2 - held.knot.y) < 0.3)
    console.log(
      'Chrome',
      browser.version(),
      'guest',
      kind,
      samples.length,
      'waiting frames, late delivery OK',
    )
  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
if (recording) await encode(clips, fps, root + 'waiting.mp4')
