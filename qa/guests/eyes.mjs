import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import balance from '../../BALANCE.json' with { type: 'json' }

const { walkIn, turnaround, handoff, guests } = balance.counter

// Measure in socket coordinates, so a moving head cannot pass for a moving iris.
function sample(head, { seconds, label }) {
  const sockets = [...head.querySelectorAll('[data-socket]')]
  const brows = [...head.querySelectorAll('[data-brow]')]
  if (sockets.length !== 2 || brows.length !== 2) throw new Error(label + ' incomplete pair')
  const eyes = sockets.map((socket) => ({
    socket,
    pupil: socket.querySelector('[data-pupil]'),
    opening: socket.querySelector('[data-opening]'),
    aperture: socket.querySelector('[data-cover]'),
    local: Array.from(socket.querySelector('[data-cover]').transform.baseVal)
      .reduce((m, t) => m.multiply(t.matrix), new DOMMatrix())
      .inverse(),
    lid: socket.querySelector('[data-lid]'),
    trace: [],
  }))
  const frames = Math.ceil(seconds * 30)
  for (let frame = 0; frame <= frames; frame++) {
    if (frame) window.qa.advance(seconds / frames)
    for (const [i, { socket, pupil, opening, aperture, local, lid, trace }] of eyes.entries()) {
      const centre = new DOMPoint()
        .matrixTransform(pupil.getScreenCTM())
        .matrixTransform(socket.getScreenCTM().inverse())
      const shut = Number(lid.dataset.shut)
      const brow = brows[i].getAttribute('transform')
      if (!brow || /NaN|Infinity/.test(brow) || !(shut >= 0 && shut <= 1))
        throw new Error(label + ' invalid brow or lid ' + i + ' frame ' + frame)
      if (shut < 0.99 && !opening.isPointInFill(centre))
        throw new Error(label + ' pupil outside socket ' + i + ' frame ' + frame)
      if (shut < 0.1) {
        const point = centre.matrixTransform(local)
        if (!aperture.isPointInFill(point))
          throw new Error(label + ' pupil behind open lid ' + i + ' frame ' + frame)
      }
      trace.push({ x: centre.x, y: centre.y, brow, contour: aperture.getAttribute('d') })
    }
  }
  return eyes.map((eye) => eye.trace)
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
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
  await page.waitForSelector('#start-shift')
  await step(3.5)
  await press('#start-shift')
  const patience = await page.evaluate(() => window.qa.profile.shift.patience)
  for (const kind of [0, 1, 2, 3]) {
    const slot = await page.evaluate(
      (id) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === id),
      kind,
    )
    assert.ok(slot >= 0)
    const head = page.locator('.counter-guest[data-kind="' + kind + '"] [data-head]')
    async function track(phase, seconds) {
      const label = 'Guest ' + kind + ' ' + phase
      const traces = await head.evaluate(sample, { seconds, label })
      for (const [i, trace] of traces.entries()) {
        const range = (key) => {
          const values = trace.map((f) => f[key])
          return Math.max(...values) - Math.min(...values)
        }
        assert.ok(Math.max(range('x'), range('y')) > 0.5, label + ' frozen pupil ' + i)
        assert.ok(new Set(trace.map((f) => f.brow)).size > 2, label + ' frozen brow ' + i)
        assert.ok(new Set(trace.map((f) => f.contour)).size > 2, label + ' frozen lid ' + i)
      }
    }

    await step(walkIn + turnaround + Math.max(guests.waiting.full, patience))
    await track('waiting', 6)
    const pose = () =>
      head
        .locator('[data-pupil],[data-brow],[data-brow] path,[data-cover],[data-lid]')
        .evaluateAll((parts) =>
          parts.map((p) => [p.getAttribute('transform'), p.getAttribute('d'), p.dataset.shut]),
        )
    const still = await pose()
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
          await track('first flower', guests.expression.reactionDelay[kind] + guests.reaction)
        }
      },
      slot,
    )
    assert.equal(first, false)
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await step(guests.reaction)
    await press('#ticket-' + slot)
    await track('thanks', handoff + guests.thanks)
  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
  assert.deepEqual(errors, [])
  console.log('Chrome', browser.version(), 'four guests, moving eyes and brows, pause and rotation')
} finally {
  await browser?.close()
  await server.close()
}
