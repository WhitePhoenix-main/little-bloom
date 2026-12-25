import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import balance from '../../BALANCE.json' with { type: 'json' }
import { encode } from './encode.mjs'

// Keep the game clock at 30 Hz within each excerpt. Skip the wait for tips
// to expire and the paper folding between shots. Never drive the pose directly.
const fps = 30
const ears = process.argv.includes('--ears')
const clips = [[], [], [], []]
const { walkIn, stagger, turnaround, guests } = balance.counter
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    deviceScaleFactor: 2,
    viewport: { width: 1380, height: 1650 },
    reducedMotion: 'no-preference',
  })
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
  const arrivals = [(await clock()) + walkIn, (await clock()) + walkIn + stagger]
  const desk = await page.locator('.flower-desk').boundingBox()
  const crops = []
  async function shoot(kinds, frames, follow = false) {
    for (let frame = 0; frame < frames; frame++) {
      for (const kind of kinds) {
        if (follow) {
          const box = await page.locator('.counter-guest[data-kind="' + kind + '"]').boundingBox()
          crops[kind] = {
            x: Math.max(
              0,
              Math.min(page.viewportSize().width - 288, Math.round(box.x + box.width / 2) - 144),
            ),
            y: Math.round(desk.y) - 318,
            width: 288,
            height: 338,
          }
        }
        clips[kind].push(
          await page.screenshot({ clip: crops[kind], type: 'jpeg', quality: 97, animations: 'disabled' }),
        )
      }
      await step(1 / fps)
    }
  }
  async function greet(kinds) {
    // Keep both stops in frame. The first pair enters a few steps apart.
    const lead = ears ? 9 : 0
    const offset = ears && kinds.length === 2 ? Math.round(stagger * fps) : 0
    await step(arrivals[kinds.at(-1)] - (lead + offset) / fps - (await clock()))
    if (offset) await shoot([kinds[0]], offset, true)
    await shoot(kinds, lead + 1, true)
    await shoot(kinds, 44 - offset)
    if (offset) await shoot([kinds[1]], offset)
  }
  await greet([0, 1])
  for (const kind of clips.keys()) {
    const slot = await page.evaluate(
      (id) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === id),
      kind,
    )
    const age = (await clock()) - arrivals[kind] - guests.settle[kind]
    const period = guests.waiting.period[kind]
    const cycle = Math.ceil(Math.max(15, age + 1) / period)
    await step(cycle * period - age - 0.25)
    await shoot([kind], 87)
    let first = true
    await arrangeOrder(
      page,
      async (id) => {
        await press(id)
        if (first && id.endsWith('[data-action=place]')) {
          first = false
          await shoot([kind], 30)
        }
      },
      slot,
    )
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await shoot([kind], 15)
    await press('#ticket-' + slot)
    arrivals.push((await clock()) + turnaround + walkIn)
    await shoot([kind], ears ? 27 : 24, ears)
    if (kind < 2) await greet([kind + 2])
    console.log('Guest', kind, clips[kind].length, 'frames')
  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
} finally {
  await browser?.close()
  await server.close()
}
const name = ears ? 'ears' : process.argv.includes('--eyes') ? 'eyes' : 'mouths'
await encode(clips, fps, 'qa/guests/' + name + '.mp4')
