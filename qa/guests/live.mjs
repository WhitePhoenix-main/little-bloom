import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../../BALANCE.json' with { type: 'json' }
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import layout from '../../art/forest-study/customers/turns.json' with { type: 'json' }

const { walkIn, stagger, handoff, walkOut, guests } = balance.counter
const stress = process.argv.includes('--stall')
const portrait = process.argv.includes('--portrait')
const forest = process.argv.includes('--forest')
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: portrait ? { width: 390, height: 844 } : { width: 1280, height: 1066 },
    reducedMotion: 'no-preference',
  })
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const press = async (target) => {
    await page.locator(target).click()
    await step(0)
  }
  const preview = forest ? 'forest' : 'mail'
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=' + preview)
  await page.waitForSelector('#start-shift')
  await page.evaluate(() => document.fonts.ready)
  await step(3.5)

  // Let Chrome drive the actual game clock. With --stall, hold a single
  // frame in the middle of each turn, as on first use of a GPU shader.
  async function capture(leaving) {
    const {
      rows: trace,
      warm,
      delay,
    } = await page.evaluate(
      async ({ leaving, stress, duration, mid }) => {
        const rows = []
        const start = window.qa.game.time
        const begin = performance.now()
        const stalled = new Set()
        const warm = []
        const tickets = document.querySelector('#tickets')
        if (!leaving) document.querySelector('#start-shift').click()
        window.qa.live(true)
        await new Promise((resolve, reject) => {
          function sample(now) {
            const elapsed = window.qa.game.time - start
            const group = Array.from(document.querySelectorAll('.counter-guest')).filter(
              (el) => el.classList.contains('departing') === leaving,
            )
            if (now - begin > 12000) return reject(new Error('Game time stopped'))
            if (document.querySelector('.warming-guests')) {
              if (elapsed !== 0 || !tickets.inert || leaving) return reject(new Error('Invalid warmup'))
              warm.push(group.map((guest) => Number(guest.querySelector('[data-angle]').dataset.angle)))
              return requestAnimationFrame(sample)
            }
            if (tickets.inert) return reject(new Error('Tickets disabled after warmup'))
            for (const guest of group) {
              const angle = Number(guest.querySelector('[data-angle]').dataset.angle)
              const kind = Number(guest.dataset.kind)
              rows.push({ now, elapsed, angle, kind })
              if (stress && !stalled.has(kind) && Math.abs(Math.abs(angle) - mid) < 4) {
                stalled.add(kind)
                const end = performance.now() + 160
                while (performance.now() < end) {
                  /* simulate a blocked render */
                }
              }
            }
            if (elapsed >= duration) resolve()
            else requestAnimationFrame(sample)
          }
          requestAnimationFrame(sample)
        })
        window.qa.live(false)
        return { rows, warm, delay: rows.find((row) => row.elapsed > 0).now - begin }
      },
      {
        leaving,
        stress,
        duration: leaving ? handoff + walkOut : walkIn + (balance.shifts.tickets - 1) * stagger,
        mid: layout.frames / 2,
      },
    )
    if (!leaving) {
      const count = guests.walk.warmupFramesPerPose
      assert.deepEqual(
        warm,
        Array.from({ length: 2 * count }, (_, i) =>
          Array(balance.shifts.tickets).fill(i < count ? 0 : -layout.frames),
        ),
      )
      console.log(preview, portrait ? 'portrait' : 'landscape', 'start to walk', Math.round(delay), 'ms')
    }
    for (const kind of leaving ? [0] : [0, 1, 2, 3]) {
      const group = trace.filter((r) => r.kind === kind)
      assert.equal(group[0].angle, leaving ? 0 : -layout.frames)
      assert.equal(group.at(-1).angle, leaving ? layout.frames : 0)
      let largest = 0,
        gap = 0
      for (let i = 1; i < group.length; i++) {
        const a = group[i - 1],
          b = group[i]
        if (a.angle === b.angle) continue
        assert.ok(b.angle > a.angle)
        largest = Math.max(largest, b.angle - a.angle)
        gap = Math.max(gap, b.now - a.now)
      }
      const [start, end] = leaving ? guests.walk.turn.views : guests.walk.arrival.views
      const span = (end - start) * (leaving ? guests.thanks : 1)
      const maxJump = Math.ceil((layout.frames - 1) / (span * guests.walk.minMotionFps))
      console.log(
        leaving ? 'departure' : 'arrival',
        kind,
        'largest step',
        largest,
        'of',
        layout.frames,
        'longest frame during turn',
        Math.round(gap),
        'ms',
      )
      assert.ok(largest <= maxJump)
    }
  }
  await capture(false)
  if (forest) {
    // Forest starts with empty pots. Arrival and the first order cards
    // are sufficient here. The mail preview also covers a handoff.
    assert.equal(await page.locator('.ticket.approaching').count(), 0)
  } else {
    await arrangeOrder(page, press, 0)
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, 0)
    await step(0.8)
    await press('#ticket-0')
    await capture(true)
  }
} finally {
  await browser?.close()
  await server.close()
}
