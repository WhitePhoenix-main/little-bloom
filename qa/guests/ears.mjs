import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import balance from '../../BALANCE.json' with { type: 'json' }

const { walkIn, stagger, handoff, walkOut, guests } = balance.counter
const arrival = (kind, start) => [
  [kind, 'walk in', start, start + walkIn - guests.walk.arrival.views[0]],
  [kind, 'greeting', start + walkIn, start + walkIn + guests.greeting],
]

// Sample staggered arrivals on the same game clock.
function sample(windows) {
  // The two visible tips share a single attachment in a side view.
  const traces = windows.map(([, phase]) =>
    phase === 'walk in' || phase === 'walk out' ? [new Set()] : [new Set(), new Set()],
  )
  const duration = Math.max(...windows.map((w) => w[3]))
  const frames = Math.ceil(duration * 30)
  const started = window.qa.game.time
  for (let frame = 1; frame <= frames; frame++) {
    window.qa.advance(duration / frames)
    const time = window.qa.game.time - started
    windows.forEach(([kind, phase, start, end], index) => {
      if (time <= start || time >= end) return
      const label = 'Guest ' + kind + ' ' + phase + ' frame ' + frame
      const guest = document.querySelector('.counter-guest[data-kind="' + kind + '"]')
      const profile = guest.querySelector('[data-angle][display="inline"]')
      if (phase === 'walk in' && !(Number(profile?.dataset.angle) < 0))
        throw new Error(label + ' missing inward profile')
      if (phase === 'walk out' && !(Number(profile?.dataset.angle) > 0))
        throw new Error(label + ' missing outward profile')
      const ears = profile
        ? profile.querySelectorAll('[data-ear-profile]')
        : guest.querySelectorAll('g[data-ear]')
      if (ears.length !== (profile ? 1 : 2)) throw new Error(label + ' missing ear')
      // Measure along the ear rather than across its fixed attachment line.
      ears.forEach((ear, side) => {
        const local = ear.parentElement.getScreenCTM().inverse()
        const m = local.multiply(ear.getScreenCTM())
        const check = (matrix, y) => {
          const { a, b, c, d, e, f } = matrix
          if (![a, b, c, d, e, f].every(Number.isFinite) || Math.abs(Math.hypot(c, d) - 1) > 0.001)
            throw new Error(label + ' distorted ear ' + side)
          for (const x of [-65, 0, 65]) {
            const point = new DOMPoint(x, y)
            const actual = point.matrixTransform(matrix)
            const base = y ? point.matrixTransform(m) : point
            if (Math.hypot(actual.x - base.x, actual.y - base.y) > 0.01)
              throw new Error(label + ' detached ear at ' + [side, x, y])
          }
        }
        check(m, 0)
        if (kind === 0 && !profile) {
          const tip = ear.parentElement.querySelector('[data-tip]')
          const cut = document.getElementById(ear.getAttribute('clip-path').slice(5, -1))
          check(local.multiply(tip.getScreenCTM()), cut.querySelector('rect').y.baseVal.value)
        }
        traces[index][side].add(Math.atan2(-m.c, m.d).toFixed(5))
      })
    })
  }
  return traces.map((pair) => pair.map((angles) => angles.size))
}

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: { width: 844, height: 390 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const press = async (target) => {
    await page.locator(target).click()
    await step(0)
  }
  async function track(...windows) {
    const counts = await page.evaluate(sample, windows)
    for (const [i, [kind, phase]] of windows.entries()) {
      for (const [side, count] of counts[i].entries())
        assert.ok(count > 2, 'Guest ' + kind + ' ' + phase + ' frozen ear ' + side)
    }
  }
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
  await page.waitForSelector('#start-shift')
  await step(3.5)
  await press('#start-shift')
  await track(...[0, 1, 2, 3].flatMap((kind) => arrival(kind, kind * stagger)))

  const patience = await page.evaluate(() => window.qa.profile.shift.patience)
  for (const kind of [0, 1, 2, 3]) {
    const slot = await page.evaluate(
      (id) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === id),
      kind,
    )
    assert.ok(slot >= 0)
    await step(Math.max(guests.waiting.full, patience))
    await track([kind, 'waiting', 0, guests.waiting.period[kind]])
    const pose = () =>
      page
        .locator('.counter-guest[data-kind="' + kind + '"] [data-head] g:is([data-ear],[data-tip])')
        .evaluateAll((ears) => ears.map((ear) => ear.getAttribute('transform')))
    const still = await pose()
    assert.equal(still.length, kind === 0 ? 4 : 2)
    await press('#shift')
    assert.ok(await page.evaluate(() => window.qa.game.paused))
    await step(1)
    assert.deepEqual(await pose(), still, 'Pause changed guest ' + kind)
    await press('#hide-shift')
    await page.waitForFunction(() => !window.qa.game.paused)
    const { width, height } = page.viewportSize()
    await page.setViewportSize({ width: height, height: width })
    await page.locator('#rotate:modal').waitFor()
    await page.setViewportSize({ width, height })
    await page.locator('#rotate').waitFor({ state: 'hidden' })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(window.qa.advance(0)))),
    )
    assert.deepEqual(await pose(), still, 'Rotation changed guest ' + kind)

    let first = true
    await arrangeOrder(
      page,
      async (id) => {
        await press(id)
        if (first && id.endsWith('[data-action=place]')) {
          first = false
          await track([kind, 'first flower', 0, guests.expression.reactionDelay[kind] + guests.reaction])
        }
      },
      slot,
    )
    assert.equal(first, false)
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await step(guests.reaction)
    await press('#ticket-' + slot)
    await track(
      [kind, 'gift', 0, handoff + guests.thanks],
      [kind, 'walk out', handoff + guests.thanks, handoff + walkOut],
    )
  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
  assert.deepEqual(errors, [])
  console.log(
    'Chrome',
    browser.version(),
    'four ear pairs, walks, greetings, waits, flowers, gifts, pause and rotation',
  )
} finally {
  await browser?.close()
  await server.close()
}
