import { arrangeOrder, tieOrder } from './assemble.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const folder = 'qa/counter/'
await mkdir(folder, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    locale: 'ru-RU',
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.setDefaultTimeout(7500)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
  await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 25000 })
  await page.evaluate(() => document.fonts.ready)
  const { walkIn, stagger } = balance.counter
  const { wrapSeconds } = balance.shifts
  const step = (t) => page.evaluate((t) => window.qa.advance(t), t)
  const show = (name) => page.screenshot({ path: folder + name + '.png', animations: 'disabled' })
  const state = () => page.evaluate(() => window.qa.profile.shift.state)
  const tap = (selector) => page.locator(selector).tap()
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height })
    await step(0)
  }
  const guest = async (lane) => {
    const target = await page.evaluate((lane) => {
      const card = document.querySelector('.ticket[data-lane="' + lane + '"]:not([hidden])')
      const rect = document.querySelector('.counter-guest[data-lane="' + lane + '"]').getBoundingClientRect()
      const x = rect.x + rect.width / 2
      const y = rect.top + rect.height / 2
      return { id: document.elementFromPoint(x, y)?.closest('.ticket')?.id, expected: card.id, x, y }
    }, lane)
    assert.equal(target.id, target.expected, 'tappable guest at ' + JSON.stringify(target))
    await page.touchscreen.tap(target.x, target.y)
  }
  // A v14 first shift is still a four-guest order. Finish it in the current client.
  await page.evaluate(async () => {
    const { LegacyProfile } = await import('/tests/legacy-profile.ts')
    const { arrange } = await import('/src/layout.ts')
    const { slots, encode } = await import('/src/journal.ts')
    const p = new LegacyProfile(arrange(false))
    p.shift.refill(p.game)
    localStorage.setItem(slots[0], encode(p.snapshot(), 1000))
  })
  await page.reload()
  await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
  await step(walkIn * 0.46)
  assert.ok((await page.isHidden('#ticket-0')) && (await page.isVisible('#pad-0')))
  assert.ok(await page.isVisible('#pad-1.locked .tray-lock'))
  await show('arrive')
  await step(walkIn * 0.54 + stagger / 2)
  assert.ok((await page.isVisible('#ticket-0')) && (await page.isHidden('#ticket-1')))
  for (let n = 2; n <= 4; n++) {
    await step(n === 2 ? stagger / 2 + 0.1 : stagger)
    assert.equal(await page.locator('.ticket:visible').count(), n)
  }
  assert.equal(await page.locator('main.counter .counter-guest').count(), 4)
  await page
    .locator('.shop-front img')
    .evaluateAll((images) => Promise.all(images.map((img) => img.decode())))
  for (const [name, w, h] of [
    ['reference-size', 1280, 1066],
    ['wide', 1366, 768],
    ['square', 740, 640],
    ['side-threshold', 880, 800],
    ['top-threshold', 879, 800],
    ['tablet', 1024, 768],
    ['small', 568, 320],
    ['tiny', 640, 360],
    ['phone', 844, 390],
  ]) {
    await resize(w, h)
    await show(name)
    const problems = await page.evaluate(() => {
      const bad = []
      const room = document.querySelector('.customer-room').getBoundingClientRect()
      const ratio = innerWidth / innerHeight
      const side = ratio >= 1.1
      if (!!document.querySelector('main.counter.side-orders') !== side)
        bad.push(['wrong order layout', ratio])
      const edge = side ? 0.424 : ratio < 0.89 ? 0.467 : 0.46
      if (Math.abs(room.bottom / innerHeight - edge) > 0.005) bad.push(['counter edge', room.bottom])
      for (const guest of document.querySelectorAll('.counter-guest')) {
        const i = guest.dataset.lane
        const face = guest.getBoundingClientRect()
        const ticket = document.querySelector('.ticket[data-lane="' + i + '"]')
        const card = ticket.getBoundingClientRect()
        const x = face.left + face.width / 2
        const y = face.top + face.height / 2
        if (Math.abs(face.bottom - room.bottom) > 3 || card.left < 0 || card.right > innerWidth)
          bad.push(['guest alignment', i])
        if (side) {
          if (card.left <= x || card.top >= y || card.bottom <= y)
            bad.push(['order should sit to the right of its guest', i])
          if (innerWidth === 1280 && innerHeight === 1066) {
            const h = card.height / innerHeight
            const w = card.width / innerWidth
            const figure = guest.querySelector('svg').getBoundingClientRect().height / innerHeight
            if (h < 0.3 || h > 0.33 || w < 0.068 || w > 0.085 || figure <= 0.25)
              bad.push(['reference scale', i, { h, w, figure }])
          }
        } else if (
          Math.abs(x - card.left - card.width / 2) > 2 ||
          card.bottom > face.top + 0.18 * face.height
        )
          bad.push(['order should sit above its guest', i])
        if (document.elementFromPoint(x, y)?.closest('.ticket') !== ticket)
          bad.push(['face does not select its own order', i])
        if (
          document
            .elementFromPoint(card.left + card.width / 2, card.top + card.height / 2)
            ?.closest('.ticket') !== ticket
        )
          bad.push(['order does not select its own guest', i])
      }
      for (const b of document.querySelectorAll(
        'header button, #settings, #tickets button, nav button, #worktop button, #camera',
      )) {
        const box = b.getBoundingClientRect()
        if (!box.width || b.disabled) continue
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        if (!b.contains(hit)) bad.push([b.id, hit?.id])
      }
      return bad
    })
    assert.deepEqual(problems, [], name)
    assert.deepEqual(
      await page
        .locator('header button:visible, #settings:visible')
        .evaluateAll((nodes) => nodes.map((n) => n.id)),
      ['shift', 'wallet', 'settings'],
      name,
    )
    assert.equal(await page.locator('#shift :is(.level-badge, .medals, #combo):visible').count(), 0)
    assert.ok(await page.isVisible('#shift .streak-track'))
  }
  const checkCoins = async () => {
    const balance = String(await page.evaluate(() => window.qa.game.coins))
    assert.equal(await page.innerText('#wallet #money'), balance)
    assert.equal(await page.textContent('#panel-cash b'), balance)
  }
  await checkCoins()
  await tap('#wallet')
  await page.waitForSelector('#vault[open]')
  await tap('#dismiss')
  await page.waitForFunction(() => !window.qa.game.paused)
  await tap('#settings')
  await tap('#pause-goals')
  assert.equal(await page.locator('#shift-info .shift-goals > div').count(), 3)
  for (const id of ['level-map', 'shift-rank', 'shift-wallet']) assert.ok(await page.isVisible('#' + id))
  const paused = await state()
  const guestDrawing = () => page.locator('.counter-guests').innerHTML()
  const pausedGuests = await guestDrawing()
  await step(2)
  assert.deepEqual(await state(), paused)
  assert.equal((await guestDrawing()) === pausedGuests, true, 'pause must freeze all guest joints')
  await tap('#resume-shift')
  await page.waitForFunction(() => !window.qa.game.paused)
  // Guests and materials remain interactive without a second row of action buttons.
  assert.ok(await page.isVisible('#register > #improve'))
  assert.ok(await page.isVisible('nav #camera'))
  assert.equal(await page.locator('nav #improve, .pot-label:visible, .serve-action:visible').count(), 0)
  // A single flower needs only one large sample and the vertical tip timer.
  assert.equal(await page.locator('.ticket .sample > .bouquet-art:visible').count(), 4)
  assert.equal(await page.locator('.ticket .tip-track i:visible').count(), 4)
  assert.equal(await page.locator('.ticket .reward, .ticket .customer-name, .tip-track svg').count(), 0)
  assert.equal(await page.locator('.ticket .order-parts:empty').count(), 3)
  assert.equal(await page.textContent('#ticket-3 .ingredients em'), '2')
  await tap('#rack-peach')
  assert.equal(await page.getAttribute('#rack-peach', 'aria-pressed'), 'true')
  await tap('#rack-peach')
  assert.equal(await page.getAttribute('#rack-peach', 'aria-pressed'), 'false')
  assert.ok(await page.isHidden('#panel'))
  await tap('#orders')
  assert.ok(await page.isVisible('#panel'))
  await tap('#close')
  await tap('#register')
  assert.ok(await page.isVisible('#upgrade-1'))
  assert.ok(await page.isVisible('#panel-cash'))
  assert.equal(await page.textContent('#panel-cash b'), await page.textContent('#money'))
  await tap('#close')
  // The garden has already started growing the first crop during the arrivals.
  const growing = await page.evaluate(() => window.qa.game.beds[0].remaining)
  assert.ok(growing > 0)
  await step(growing / 2)
  assert.ok(
    await page.locator('#pot-0').evaluate((el) => {
      const progress = parseFloat(el.style.getPropertyValue('--grow'))
      return (
        progress > 0 && progress < 100 && getComputedStyle(el, '::after').backgroundImage.includes('gradient')
      )
    }),
  )
  await step(growing / 2 + 0.05)
  assert.ok(await page.isVisible('#scissors .tap-guide'))
  await show('growing')
  await tap('#scissors:enabled')
  await step(balance.counter.cutSeconds + 0.05)
  assert.ok(await page.isVisible('#pot-0 .tap-guide'))
  await tap('#pot-0[data-action=select]')
  assert.ok(await page.isVisible('#pad-0 .tap-guide'))
  await tap('#pad-0[data-action=place]')
  assert.ok(await page.isVisible('#ticket-0[data-action=fold] .serve-action[data-supply=peach]'))
  const supplyArt = (selector) =>
    page.locator(selector).evaluate((el) => getComputedStyle(el).getPropertyValue('--item'))
  assert.ok((await supplyArt('#ticket-0 .serve-action')).includes('url('))
  assert.equal(await supplyArt('#ticket-0 .serve-action'), await supplyArt('#rack-peach'))
  assert.ok(await page.isHidden('#ticket-0 .ingredients'))
  assert.ok(await page.isHidden('#pad-0 .tray-label'))
  assert.ok(await page.isVisible('#undo-0'))
  await tap('#undo-0')
  await arrangeOrder(page, tap, 0)
  await step(wrapSeconds * 0.43)
  const during = await state()
  assert.ok(during.trays[0].wrapping > 0)
  await show('wrap')
  await tap('#camera')
  // The tag nearest the bear can be hidden while he walks over the bed.
  assert.ok(await page.isVisible('#plots .tag:visible'))
  assert.ok(await page.isVisible('nav #improve'))
  await show('garden')
  assert.ok(await page.isHidden('#pad-0'))
  assert.deepEqual(await state(), during)
  await tap('#camera')
  assert.ok(await page.isVisible('#pad-0[data-action=wrap]'))
  assert.deepEqual(await state(), during)
  await step(wrapSeconds + 0.1)
  assert.equal(
    await page.getAttribute('#ticket-0 .serve-action', 'data-supply'),
    during.tickets[0].design.ribbon,
  )
  await show('ribbons')
  await tieOrder(page, tap, 0)
  await step(balance.counter.tieSeconds)
  assert.equal(await page.locator('.ticket[data-action=give] .serve-action:visible').count(), 1)
  await resize(1280, 720)
  await show('ready')
  const paidCard = await page.locator('.ticket[data-lane="0"]').boundingBox()
  await guest(0)
  await step(balance.counter.handoff / 2)
  assert.ok(await page.isVisible('.receipt[data-lane="0"] .order-check'))
  const receipt = await page.locator('.receipt[data-lane="0"]').boundingBox()
  assert.ok(Math.abs(receipt.x - paidCard.x) < 1, 'confirmation stays on the paid order')
  assert.equal(await page.locator('.receipt.right-seat:visible').count(), 0)
  assert.equal(
    await page.locator('.receipt:visible').evaluate((el) => getComputedStyle(el).pointerEvents),
    'none',
  )
  await show('check')
  await step(0.53 - balance.counter.handoff / 2)
  assert.equal(await page.locator('.receipt:visible').count(), 0)
  assert.equal(await page.locator('.guest-hold[data-lane="0"] [data-paw]').count(), 2)
  assert.equal(await page.locator('.counter-guest.departing [data-paw]').count(), 0)
  assert.equal(await page.locator('.counter-guest[data-lane="1"] [data-paw]').count(), 2)
  // The receiving paws are now in a different SVG. Their textures
  // must still belong to the departing guest when the next one arrives.
  const owner = await page.locator('.guest-hold[data-lane="0"] [data-paw]').evaluateAll((paws) =>
    paws.map((paw) => {
      const paint = paw.querySelector('rect')?.getAttribute('fill')
      const pattern = document.getElementById(paint?.match(/^url\(#([\w-]+)\)$/)?.[1] ?? '')
      if (!pattern?.matches('pattern')) return null
      const source = pattern.querySelector('use')?.getAttribute('href')
      const sheet = document.getElementById(source?.match(/^#([\w-]+)$/)?.[1] ?? '')
      const href = sheet?.getAttribute('href')
      if (!sheet?.matches('image') || !href || !new URL(href, document.baseURI).pathname.endsWith('.webp'))
        return null
      const guest = sheet.closest('.counter-guest.departing')
      return guest?.contains(pattern) ? guest.getAttribute('data-lane') : null
    }),
  )
  assert.deepEqual(owner, ['0', '0'])
  assert.equal((await state()).served, 1)
  await checkCoins()
  assert.equal(await page.textContent('#shift .day-track b'), '1/4')
  assert.ok(await page.isVisible('#combo'))
  assert.equal(await page.textContent('#combo'), '×1')
  const remaining = () =>
    page.locator('#shift').evaluate((node) => Number(node.style.getPropertyValue('--time')))
  const before = await remaining()
  assert.ok(before > 0 && before < 1)
  assert.equal(await page.locator('.ticket[data-lane="0"]:visible').count(), 0)
  assert.equal(await page.locator('.ticket:visible').count(), 3)
  await show('sale')
  await step(balance.counter.walkOut)
  assert.ok((await remaining()) < before)
  await show('next')
  // Tickets may be reindexed, but the remaining guests must keep their seats.
  // Reuse the same physical tray for each guest, including both outer seats.
  for (const [n, lane] of [2, 1, 3].entries()) {
    const ticket = page.locator('.ticket[data-lane="' + lane + '"]:visible')
    const slot = Number((await ticket.getAttribute('id')).split('-')[1])
    const order = (await state()).tickets[slot]
    if (lane === 3) {
      await resize(844, 390)
      if ((await state()).stock[0] < order.need[0]) await step(12)
      await show('last')
    }
    assert.equal((await state()).trays.length, 1)
    await arrangeOrder(page, tap, slot)
    await step(wrapSeconds + 0.05)
    await tieOrder(page, tap, slot)
    await guest(lane)
    assert.equal((await state()).served, n + 2)
    await step(balance.counter.walkOut + balance.counter.handoff)
  }
  await checkCoins()
  assert.ok(await page.isHidden('#combo'))
  assert.ok(await page.isVisible('#next-shift'))
  await tap('#next-shift')
  await tap('#start-shift')
  assert.ok(await page.isHidden('#ticket-0'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  await step(0.01)
  assert.ok((await page.isVisible('#ticket-0')) && (await page.isVisible('#ticket-1')))
  const still = await guestDrawing()
  await step(1)
  assert.equal((await guestDrawing()) === still, true, 'reduced motion must hold a steady pose')
  // The next preparation migrates to the two-seat second forest level.
  await resize(1280, 1066)
  assert.equal(await page.locator('.ticket:visible').count(), 2)
  assert.equal(await page.evaluate(() => window.qa.profile.cleared(0)), 1)
  for (const lane of ['0', '1']) {
    const guest = page.locator('.counter-guest[data-lane="' + lane + '"]')
    const ticket = page.locator('.ticket[data-lane="' + lane + '"]:visible')
    const face = await guest.boundingBox()
    const card = await ticket.boundingBox()
    const kind = Number(await guest.getAttribute('data-kind'))
    assert.equal(await ticket.getAttribute('data-kind'), String(kind))
    const gap = card.x - face.x - face.width / 2
    assert.ok(Math.abs(gap - [93, 105, 121, 109][kind]) < 1, 'mirrored order position for lane ' + lane)
  }
  await show('next-pairs')
  // Use the isolated forest preview for an unlocked booster and long wallet labels.
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=forest')
  await tap('#plan-goals')
  await tap('#florist-book [data-action=play]')
  await step(walkIn + stagger)
  await page.evaluate(() => document.fonts.ready)
  await tap('#dew')
  assert.equal(await page.getAttribute('#dew', 'aria-pressed'), 'true')
  assert.equal(await page.innerText('#dew span'), String(await page.evaluate(() => window.qa.game.dew)))
  await tap('#dew')
  assert.equal(await page.getAttribute('#dew', 'aria-pressed'), 'false')
  for (const [width, height] of [
    [640, 360],
    [568, 320],
    [1280, 1066],
  ]) {
    await resize(width, height)
    for (const digits of [4, 6, 9]) {
      await page.evaluate(
        (n) => {
          window.qa.game.coins = n
          window.qa.advance(0)
        },
        Number('8'.repeat(digits)),
      )
      await checkCoins()
      assert.ok(
        await page.evaluate(() => {
          const box = (selector) => document.querySelector(selector).getBoundingClientRect()
          const money = document.querySelector('#money')
          return (
            money.scrollWidth <= money.clientWidth &&
            box('#dew span').right <= box('#wallet').left &&
            box('#wallet .coin').right <= box('#money').left + 1 &&
            box('#money').right <= box('#shift').left
          )
        }),
        `wallet with ${digits} digits at ${width}×${height}`,
      )
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'Counter passed in Chrome ' +
      browser.version() +
      ', nine sizes, one free tray, four handoffs, garden and reduced motion.',
  )
} finally {
  await browser?.close()
  await server.close()
}
