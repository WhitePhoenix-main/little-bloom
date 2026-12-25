import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import balance from '../../BALANCE.json' with { type: 'json' }

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
const { walkIn, stagger, handoff, turnaround, secondTrayPrice } = balance.counter
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  for (const [width, height, name] of [
    [1280, 820, 'wide'],
    [1280, 1066, 'reference-size'],
    [390, 844, 'phone'],
    [844, 390, 'landscape'],
    [768, 1024, 'tablet'],
  ]) {
    const page = await browser.newPage({
      locale: 'ru-RU',
      viewport: { width, height },
      reducedMotion: 'no-preference',
      hasTouch: width < 1000,
    })
    page.setDefaultTimeout(4500)
    const errors = []
    page.on('pageerror', (err) => {
      errors.push(err.message)
      console.error(err.message)
    })
    const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
    const press = async (id) => {
      const button = page.locator(id)
      if (width < 1000) await button.tap()
      else await button.click()
    }
    const state = () =>
      page.evaluate(() => ({ ...window.qa.profile.shift.state, coins: window.qa.game.coins }))
    const visible = () => page.locator('.ticket:not(.approaching):not([hidden])').count()
    const snap = (label) =>
      page.screenshot({ path: 'qa/guests/four-' + label + '.png', animations: 'disabled' })
    const stem = async (index, pad) => {
      const pot = '#pot-' + index
      if ((await page.getAttribute(pot, 'aria-pressed')) !== 'true') await press(pot + '[data-action=select]')
      await press('#pad-' + pad + '[data-action=place]')
    }
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
    await page.waitForSelector('#start-shift')
    await page.evaluate(() => document.fonts.ready)
    await step(3.5)
    await press('#start-shift')
    await step(0)
    for (let i = 0; i < 4; i++) {
      await step(i ? stagger : walkIn - 0.09)
      assert.equal(await visible(), i)
      assert.equal(await page.locator('.counter-guest.arriving').count(), 1)
    }
    await step(0.35)
    assert.equal(await visible(), 4)
    assert.equal(await page.locator('.counter-guest').count(), 4)
    assert.equal(await page.locator('#pad-1.locked .tray-lock').isVisible(), true)
    assert.equal((await state()).trays.length, 1)
    await snap(name)
    const hit = await page.evaluate(() => {
      const at = (x, y) => document.elementFromPoint(x, y)?.closest('.ticket')?.dataset.lane
      return Array.from(document.querySelectorAll('.ticket'))
        .map((el) => {
          const lane = el.dataset.lane
          const card = el.getBoundingClientRect()
          const guest = document.querySelector('.counter-guest[data-lane="' + lane + '"]')
          const face = guest.getBoundingClientRect()
          const x = face.left + face.width / 2
          const y = face.top + face.height / 2
          return {
            lane,
            kind: guest.dataset.kind,
            cardKind: el.dataset.kind,
            x,
            y,
            faceHit: at(x, y),
            cardHit: at(card.left + card.width / 2, card.top + card.height / 2),
            left: card.left,
            right: card.right,
            height: card.height,
            guestHeight: face.height,
          }
        })
        .sort((a, b) => a.x - b.x)
    })
    const side = width / height >= 1.1
    assert.equal(await page.locator('main.counter.side-orders').count(), Number(side))
    const edge = await page
      .locator('.customer-room')
      .evaluate((room) => room.getBoundingClientRect().bottom / innerHeight)
    assert.ok(Math.abs(edge - (side ? 0.424 : width / height < 0.89 ? 0.436 : 0.46)) < 0.005)
    for (const [i, seat] of hit.entries()) {
      const { lane, x, faceHit, cardHit, left, right } = seat
      const bunny = seat.kind === '0'
      assert.equal(seat.cardKind, seat.kind)
      assert.equal(faceHit, lane, name + ' face ' + lane)
      assert.equal(cardHit, lane, name + ' card ' + lane)
      assert.ok(left >= 0 && right <= width && (i === 0 || left > hit[i - 1].right))
      if (side) {
        const own = left - x
        const next = hit[i + 1]
        assert.ok(own >= seat.guestHeight * (bunny ? 0.3 : 0.32), name + ' room for cheek ' + lane)
        if (next) assert.ok(next.x - right >= seat.guestHeight * 0.35, name + ' pair ' + lane)
      } else assert.ok(Math.abs(x - (left + right) / 2) < 2)
      if (name === 'reference-size') {
        assert.ok(seat.height / height >= 0.3 && seat.height / height <= 0.33)
        const kind = Number(seat.kind)
        assert.ok(Math.abs(right - left - [107, 92, 95, 96][kind]) < 1)
        assert.ok(Math.abs(seat.guestHeight - 296) < 1, 'preserve reference guest scale')
        assert.ok(Math.abs(left - x - [90, 109, 96, 99][kind]) < 1, 'own order ' + lane)
        if (i) assert.ok(x - hit[i - 1].right >= (hit[i - 1].kind === '0' ? 116 : 110), 'gap before ' + lane)
      }
    }
    if (name === 'tablet' || name === 'landscape' || name === 'reference-size') {
      assert.deepEqual(errors, [])
      await page.close()
      continue
    }
    const before = await state()
    await press('#pad-1')
    assert.ok(await page.locator('#upgrade-tray').isDisabled())
    await press('#close')
    await stem(0, 0)
    await stem(0, 0)
    await press('#undo-0')
    assert.equal((await state()).stock[0], before.stock[0] - 1)
    await press('#rack-sky')
    await press('#pad-0')
    await step(1.6)
    await press('#rack-gold')
    await press('#pad-0')
    await step(0.45)
    assert.equal(await page.locator('#pad-0.unmatched').count(), 1)
    const wrong = await state()
    await press('#ticket-3')
    assert.deepEqual(await state(), wrong)
    await snap('wrong-' + name)
    await press('#discard-0')
    assert.equal((await state()).stock[0], wrong.stock[0])
    assert.equal((await state()).trays[0].arrangement, undefined)

    // Complete the order at the opposite edge and earn the upgrade in normal play.
    await arrangeOrder(page, press, 3)
    await step(1.6)
    await tieOrder(page, press, 3)
    await step(0.35)
    await press('#ticket-2')
    assert.equal((await state()).served, 0)
    await press('#ticket-3')
    const sold = await state()
    assert.equal(sold.served, 1)
    assert.ok(sold.coins >= secondTrayPrice)
    assert.equal(await page.locator('.tray-bouquet.leaving[data-lane="3"]').count(), 1)
    await step(handoff)
    await snap('received-' + name)
    await press('#pad-1')
    await press('#upgrade-tray')
    if (await page.isVisible('#close')) await press('#close')
    const paid = await state()
    assert.equal(paid.coins, sold.coins - secondTrayPrice)
    assert.equal(paid.trays.length, 2)
    assert.equal(await visible(), 3)
    // Set aside an arrangement for the next order while that seat is empty.
    const future = paid.tickets.find((t) => t.guest === 4)
    for (const [i, n] of future.need.entries()) for (let j = 0; j < n; j++) await stem(i, 0)
    await press('#rack-' + future.design.paper)
    await press('#pad-0')
    await step(0.88)
    await press('#rack-' + future.design.ribbon)
    await press('#pad-0')
    if (future.design.charm) {
      await press('#fittings button[data-tool="' + future.design.charm + '"]')
      await press('#pad-0')
    }
    assert.equal(await visible(), 3)
    assert.equal(await page.locator('#pad-0.unmatched').count(), 1)
    const kept = (await state()).trays[0]
    await stem(0, 1)
    await step(turnaround + walkIn)
    assert.equal(await visible(), 4)
    assert.deepEqual((await state()).trays[0], kept)
    await arrangeOrder(page, press, 2, undefined, 1)
    await step(1.6)
    await tieOrder(page, press, 2, 1)
    await step(0.45)
    await snap('both-' + name)
    assert.equal(await page.locator('.tray-bouquet:not(.leaving)').count(), 2)
    assert.equal(await page.locator('.ticket[data-action="give"]').count(), 2)
    // Both handoffs use the centre of the visitor, independent of the order's position.
    const tapGuest = async (lane) => {
      const { x, y } = hit.find((seat) => Number(seat.lane) === lane)
      if (width < 1000) await page.touchscreen.tap(x, y)
      else await page.mouse.click(x, y)
    }
    await tapGuest(2)
    assert.equal((await state()).served, 2)
    assert.deepEqual((await state()).trays[0], kept)
    await step(handoff + balance.counter.walkOut + 0.1)
    await tapGuest(3)
    assert.equal((await state()).served, 3)
    assert.ok((await state()).trays.every((t) => !t.arrangement))
    assert.deepEqual(errors, [])
    console.log(
      name,
      'four separate arrivals, 4 distinct tap targets, discard, second tray, held bouquet, face handoffs OK',
    )
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
