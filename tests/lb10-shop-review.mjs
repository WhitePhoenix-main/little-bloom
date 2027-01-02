import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import data from '../BALANCE.json' with { type: 'json' }

const extra = '&clock=manual'
const size = [844, 390]
async function lesson(open, lang) {
  const ctx = await open({ size, lang, extra })
  const { hit, at, top, shot, page } = ctx
  const { read, tick } = player(ctx)
  await at('world')
  await hit('prepare', 1)
  await hit('launch', '1.0')
  await at('counter')
  await ctx.ready()
  const guide = top.locator('.sb-guide')
  const expect = async (action) => {
    assert.equal(await top.locator('.sb-lesson').getAttribute('data-act'), action)
    assert.ok(await guide.isVisible())
  }
  await expect('stem')
  assert.match(await guide.innerText(), lang === 'ru' ? /ромашк/ : /daisy/)
  await shot('review-lesson-' + lang)
  await hit('stem', 'daisy.white')
  await expect('paper')
  await shot('review-paper-' + lang)
  await hit('paper', 'cream')
  await tick((await read()).tray.left + 0.01)
  await expect('ribbon')
  await shot('review-ribbon-' + lang)
  await hit('ribbon', 'red')
  await tick((await read()).tray.left + 0.01)
  await expect('guest')
  await shot('review-give-' + lang)
  await hit('guest', 1)
  assert.equal((await read()).score.served, 1)
  const wait = (await read()).buckets[0].left
  assert.ok(wait > 0)
  assert.equal(await top.locator('.sb-lesson').count(), 0)
  assert.match(await guide.innerText(), lang === 'ru' ? /через/ : /Next daisy/)
  await shot('review-next-' + lang, 450)
  await tick(wait + 0.01)
  await expect('stem')
  await page.close()
}

async function shopLevel(open) {
  const ctx = await open({ size: [1843, 853], fixture: 'level-12', extra })
  const { page, at, hit, shot, top } = ctx
  const { tick, read, assemble } = player(ctx)
  await at('world')
  await hit('prepare', 13)
  await hit('launch', '13.0')
  await at('counter')
  await ctx.ready()
  let r = await read()
  for (let n = 0; n < 2 && r.guests.length < 3; n++) {
    if (!Number.isFinite(r.arrives)) break
    await tick(Math.max(0, r.arrives - r.elapsed) + 0.01)
    r = await read()
  }
  await assemble(r.guests[0].orders[0])
  const layout = await top.evaluate((host) =>
    Object.fromEntries(
      [
        '.sb-room',
        '.sb-ticket',
        '.sb-tray',
        '.sb-bundle',
        '.sb-well',
        '.sb-bell',
        '.sb-ribbon',
        '.sb-paper',
      ].map((name) => {
        const rect = host.querySelector(name).getBoundingClientRect()
        return [name, [rect.x, rect.y, rect.width, rect.height].map((v) => Math.round(v))]
      }),
    ),
  )
  console.log('Level 13 layout in CSS pixels at 1843x853', layout)
  await shot('review-forest')
  await page.close()
}

async function tickets(open, lang) {
  const ctx = await open({ size, lang, extra, fixture: 'orders', reduced: false })
  const { page, top, at, hit, shot, state } = ctx
  const { read, tick, sell, assemble } = player(ctx)
  await at('counter')
  // Loading, layout and guest entrances can finish on separate frames.
  // Measure the actual shelf once the last guest reaches the counter.
  await page.waitForFunction(() => {
    const seats = document.querySelectorAll('#bloom:not([inert])>.counter:not(.sb-paused) .sb-seat')
    return (
      seats.length === 3 &&
      [...seats].every(
        (n) =>
          getComputedStyle(n).visibility === 'visible' &&
          !n.getAnimations().some((a) => a.playState === 'running'),
      )
    )
  })
  const start = await read()
  assert.deepEqual(
    start.guests.map((g) => g.orders.length),
    [2, 1, 3],
  )
  const sequence = start.guests.flatMap((g) => g.orders)
  const [a, b, c, d, e, f] = sequence
  const check = async (width) => {
    const result = await top.evaluate((host) => {
      const orders = [...host.querySelectorAll('.sb-order')]
      const counter = host.querySelector('.sb-tray').getBoundingClientRect()
      const bad = []
      const sizes = orders.map((node) => {
        const r = node.getBoundingClientRect()
        for (const x of [r.left + 2, r.x + r.width / 2, r.right - 2]) {
          const over = document.elementFromPoint(x, r.y + r.height / 2)
          if (!node.contains(over) || r.bottom > counter.y)
            bad.push([node.getAttribute('aria-label'), x, over?.className])
        }
        for (const count of node.querySelectorAll('.sb-parts b')) {
          const n = count.getBoundingClientRect()
          const text = parseFloat(getComputedStyle(count).fontSize)
          if (n.right > r.right + 1 || n.bottom > r.bottom + 1 || text < 10)
            bad.push([node.dataset.id, text, n.toJSON()])
        }
        return [r.width, r.height].map(Math.round)
      })
      return { bad, sizes }
    })
    assert.equal(result.sizes.length, 6)
    assert.deepEqual(result.bad, [])
    console.log(lang, width, 'ticket tap sizes', result.sizes)
    await shot('review-' + lang + '-' + width)
  }
  await check(844)
  for (const [width, height] of [
    [1024, 768],
    [1440, 810],
    [1843, 853],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(225)
    await check(width)
  }
  await page.setViewportSize({ width: 844, height: 390 })
  await hit('order', f.id)
  await at('ticket')
  await tick(8)
  assert.equal((await read()).elapsed, start.elapsed)
  assert.equal(await top.locator('.sb-stems>span').count(), 3)
  assert.equal(await top.locator('.sb-materials>span').count(), 3)
  await shot('review-ticket-' + lang)
  await hit('back')
  await assemble(d)
  const ready = await read()
  assert.equal(await top.locator('.sb-order.sb-match').count(), 1)
  assert.equal(await top.locator('.sb-order.sb-match').getAttribute('data-id'), String(d.id))
  // This row only needs a single stem. Its "1" can be implicit on a narrow
  // ticket, so check the flower itself and repeat with a visible number.
  for (const [width, height] of [
    [1440, 810],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const cues = await top.locator('.sb-order.sb-match').evaluate((node) => {
      const rect = (el) => el.getBoundingClientRect()
      const flags = [rect(node.querySelector('.mark')), rect(node.querySelector('.sb-deliver'))]
      const numbers = [...node.querySelectorAll('.sb-parts b')].map(rect)
      const flowers = [...node.querySelectorAll('.sb-parts canvas')].map(rect)
      const visible = (r) => r.width > 0 && r.height > 0
      return {
        flags: flags.filter(visible).length,
        flowers: flowers.filter(visible).length,
        numbers: numbers.filter(visible).length,
        covered: flags.some((flag) =>
          [...numbers, ...flowers].some(
            (r) => !(r.left >= flag.right || r.right <= flag.left || r.top >= flag.bottom || r.bottom <= flag.top),
          ),
        ),
      }
    })
    assert.equal(cues.flags, 2)
    assert.equal(cues.flowers, d.bouquet.stems.length)
    if (width === 1440) assert.equal(cues.numbers, d.bouquet.stems.length)
    assert.equal(cues.covered, false, lang + ' ' + width + ' · the check and arrow must leave the recipe clear')
  }
  await shot('review-ready-' + lang, 400)
  await hit('guest', 2)
  const wrong = await read()
  assert.equal(wrong.score.errors, 1)
  assert.equal(wrong.score.revenue, 0)
  assert.deepEqual(wrong.tray, ready.tray)
  assert.equal(await top.locator('[data-seat="2"].sb-doubt').count(), 1)
  await shot('review-wrong-' + lang, 130)
  await hit('guest', 3)
  await top.locator('.sb-flight').waitFor()
  const motion = await top.locator('.sb-flight').evaluate((el) => {
    const animation = el.getAnimations()[0]
    const positions = animation.effect.getKeyframes().map((k) => {
      const m = new DOMMatrix(k.transform)
      return [k.offset, Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)]
    })
    return { positions, duration: animation.effect.getTiming().duration }
  })
  const { flyMs, holdMs, exitMs } = data.bloom.shopView
  assert.equal(motion.duration, flyMs + holdMs + exitMs)
  assert.equal(motion.positions.length, 5)
  assert.ok(motion.positions.every(([, x, y]) => Math.abs(x - y) < 0.0001))
  assert.ok(
    motion.positions[2][1] < motion.positions[1][1] && motion.positions[1][1] < motion.positions[0][1],
  )
  assert.equal(motion.positions[2][1], motion.positions[3][1])
  assert.ok(Math.abs((motion.positions[3][0] - motion.positions[2][0]) * motion.duration - holdMs) < 0.01)
  await shot('review-hold-' + lang, flyMs + 60)
  await top.locator('.sb-flight').waitFor({ state: 'detached' })
  assert.equal((await read()).score.served, 1)
  console.log(lang, 'handoff timing & scales', motion)
  for (const order of [c, f, b, e, a]) {
    const n = (await read()).score.served
    await sell(order)
    if (order.id !== a.id) assert.equal((await read()).score.served, n + 1)
  }
  await at('result')
  assert.equal((await state()).payout.served, 6)
  await shot('review-summary-' + lang)
  await page.close()
}

await inBrowser(
  async ({ open }) => {
    for (const lang of ['ru', 'en']) {
      await lesson(open, lang)
      await tickets(open, lang)
    }
    await shopLevel(open)
    console.log(
      'Main app review: tutorial, real level 13, 2+1+3, details, recovery from wrong delivery, six payments, animation and recap OK',
    )
  },
  { folder: 'shop' },
)
