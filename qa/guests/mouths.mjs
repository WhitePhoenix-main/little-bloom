import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import balance from '../../BALANCE.json' with { type: 'json' }

const { walkIn, stagger, handoff, guests } = balance.counter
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

  // Sample the rendered paths as well as the opening. A changing number alone
  // cannot detect a frozen outline or a stale clip over the tongue.
  async function track(kinds, phase, seconds) {
    const traces = await page.evaluate(
      ({ kinds, seconds, phase }) => {
        const hosts = kinds.map(() => null)
        const traces = kinds.map(() => [])
        const frames = Math.ceil(seconds * 60)
        for (let frame = 0; frame <= frames; frame++) {
          if (frame) window.qa.advance(seconds / frames)
          kinds.forEach((kind, i) => {
            const host = (hosts[i] ??= document.querySelector('.counter-guest[data-kind="' + kind + '"]'))
            if (!host && phase === 'greeting') return
            // The initially staggered guests may still be turning. Their
            // painted profiles have no animated lip contours to measure.
            if (host.querySelector('[data-angle][display="inline"]') && !traces[i].length) return
            const gap = Number(host.querySelector('[data-smile]').dataset.gap)
            const lip = host.querySelector('[data-lip]').getAttribute('d')
            const fill = host.querySelector('[data-lips]').getAttribute('d')
            if (!host.isConnected || !lip || !fill || /NaN|Infinity/.test(lip + fill))
              throw new Error('Invalid mouth for guest ' + kinds[i] + ' on frame ' + frame)
            traces[i].push({ gap, lip, fill })
          })
        }
        return traces
      },
      { kinds, seconds, phase },
    )
    for (const [i, trace] of traces.entries()) {
      const label = 'Guest ' + kinds[i] + ' ' + phase
      const gaps = trace.map((f) => f.gap)
      assert.ok(
        gaps.every((g) => Number.isFinite(g) && g >= 0),
        label + ' invalid opening',
      )
      assert.ok(Math.max(...gaps) - Math.min(...gaps) > 0.25, label + ' flat opening')
      for (const key of ['gap', 'lip', 'fill']) {
        assert.ok(new Set(trace.map((f) => f[key])).size >= 4, label + ' frozen ' + key)
      }
      for (let j = 1; j < gaps.length; j++) {
        const change = Math.abs(gaps[j] - gaps[j - 1])
        assert.ok(change < 12, label + ' jumped ' + change + ' atlas pixels on frame ' + j)
      }
    }
  }

  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
  await page.waitForSelector('#start-shift')
  await step(3.5)
  await press('#start-shift')
  const patience = await page.evaluate(() => window.qa.profile.shift.patience)
  await step(walkIn - guests.leadIn)
  await track([0, 1, 2, 3], 'greeting', 3 * stagger + guests.greeting * 1.4)
  for (const kind of [0, 1, 2, 3]) {
    const slot = await page.evaluate(
      (id) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === id),
      kind,
    )
    assert.ok(slot >= 0)
    await step(Math.max(guests.waiting.full, patience))
    assert.equal(await page.evaluate((slot) => window.qa.profile.shift.state.tickets[slot].patience, slot), 0)
    await track([kind], 'long wait', 6)

    let first = true
    await arrangeOrder(
      page,
      async (id) => {
        await press(id)
        if (first && id.endsWith('[data-action=place]')) {
          first = false
          await track([kind], 'first flower', guests.expression.reactionDelay[kind] + guests.reaction)
        }
      },
      slot,
    )
    assert.equal(first, false)
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await step(guests.reaction)
    await press('#ticket-' + slot)
    const duration = handoff + guests.thanks
    await track([kind], 'thanks', duration)

    const guest = page.locator('.counter-guest[data-kind="' + kind + '"]')
    const mouth = () =>
      guest
        .locator('[data-smile],[data-lip],[data-lips]')
        .evaluateAll((nodes) => nodes.map((node) => [node.dataset.gap, node.getAttribute('d')]))
    const held = await mouth()
    const { width, height } = page.viewportSize()
    await page.setViewportSize({ width: height, height: width })
    await page.locator('#rotate:modal').waitFor()
    await page.setViewportSize({ width, height })
    await page.locator('#rotate').waitFor({ state: 'hidden' })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(window.qa.advance(0)))),
    )
    assert.deepEqual(await mouth(), held, 'Rotating during thanks changed guest ' + kind)

  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
  assert.deepEqual(errors, [])
  console.log('Chrome', browser.version(), 'four animated mouths across four phases and rotation')
} finally {
  await browser?.close()
  await server.close()
}
