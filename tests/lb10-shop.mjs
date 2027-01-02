// Real pointer events drive the same UI and shift model as the application.
// Run with node tests/lb10-shop.mjs from the worktree root.
import assert from 'node:assert/strict'
import { inShop } from '../qa/lb10/shop/render.mjs'

await inShop(async (page, { open, shot }) => {
  const button = (act, id) =>
    page.locator(`button[data-act="${act}"]` + (id === undefined ? '' : `[data-id="${id}"]`))
  const click = (act, id) => button(act, id).click()
  const tap = (act, id) => button(act, id).tap()
  const key = (name) => page.keyboard.press(name)
  const viewport = (width, height) => page.setViewportSize({ width, height })
  const tick = (s) => page.evaluate((seconds) => window.tick(seconds), s)
  const state = () =>
    page.evaluate(() => {
      window.check()
      return window.run
    })
  const center = async (locator) => {
    const rect = await locator.boundingBox()
    assert.ok(rect)
    return { x: rect.x + rect.width * 0.5, y: rect.y + rect.height * 0.5 }
  }
  async function drag(from, to) {
    const a = await center(from),
      b = await center(to)
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(b.x, b.y, { steps: 9 })
    await page.mouse.up()
    assert.equal(await page.locator('.sb-finger').count(), 0)
  }
  const cdp = await page.context().newCDPSession(page)
  async function touchDrag(from, to, interrupt = false) {
    const a = await center(from),
      b = await center(to)
    const send = (type, touchPoints = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await send('touchStart', [a])
    for (let i = 1; i <= 5; i++)
      await send('touchMove', [{ x: a.x + ((b.x - a.x) * i) / 5, y: a.y + ((b.y - a.y) * i) / 5 }])
    await send(interrupt ? 'touchCancel' : 'touchEnd')
    assert.equal(await page.locator('.sb-finger').count(), 0)
  }
  async function geometry(label) {
    const faults = await page.evaluate(() => {
      const issues = []
      if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow')
      if (document.querySelector('.counter').scrollLeft) issues.push('counter scrolled')
      for (const node of document.querySelectorAll('#bloom>section:last-child button:enabled')) {
        const { x, y, width: w, height: h } = node.getBoundingClientRect()
        const id = node.dataset.act + '.' + node.dataset.id
        if (!w && !h) continue
        if (x < -0.5 || y < -0.5 || x + w > innerWidth + 0.5 || y + h > innerHeight + 0.5)
          issues.push(['clipped', id, x, y, w, h])
        const hit = document.elementFromPoint(x + w / 2, y + h / 2)
        if (!node.contains(hit)) issues.push(['covered', id, hit?.className])
      }
      for (const node of document.querySelectorAll('.sb-parts b')) {
        const r = node.getBoundingClientRect(),
          t = node.closest('.sb-ticket').getBoundingClientRect()
        if (r.right > t.right + 0.1 || r.bottom > t.bottom + 0.1)
          issues.push(['ingredient overflow', node.textContent])
      }
      for (const heading of document.querySelectorAll('.sb-heading')) {
        const amount = heading.lastElementChild.getBoundingClientRect()
        const close = heading.closest('.sb-detail').querySelector('.sb-close').getBoundingClientRect()
        if (amount.right + 3 > close.left)
          issues.push(['amount touches close button', amount.right, close.left])
      }
      for (const node of document.querySelectorAll('.sb-recipe .sb-stems,.sb-recipe .sb-materials')) {
        if (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)
          issues.push(['recipe overflow', node.textContent])
      }
      return issues
    })
    assert.deepEqual(faults, [], label + ' ' + JSON.stringify(faults))
  }
  async function reveal(type, id) {
    for (let n = 0; n < 5; n++) {
      if (await button(type, id).count()) return
      await click('nextMaterial', type)
    }
    throw Error('Not reachable ' + type + '.' + id)
  }
  async function make(orderId, send = true) {
    const run = await state()
    const { bouquet: b } = run.guests.flatMap((g) => g.orders).find((o) => o.id === orderId)
    for (const id of b.bySlot.toReversed()) {
      const bucket = (await state()).buckets.find((item) => item.id === id)
      if (!bucket.stock) await tick(bucket.left + 0.01)
      await click('stem', id)
    }
    for (const group of ['paper', 'ribbon', 'charm']) {
      if (!b[group]) continue
      await reveal(group, b[group])
      await click(group, b[group])
      await tick(0.41)
    }
    assert.equal(await button('order', orderId).evaluate((el) => el.classList.contains('sb-match')), true)
    if (send) await click('order', orderId)
  }

  await open('orders')
  assert.deepEqual(
    (await state()).guests.map((g) => g.orders.length),
    [2, 1, 3],
  )
  assert.equal(await button('order').count(), 6)
  await geometry('six')
  await shot('six-orders')
  await click('order', 7)
  assert.equal(await page.locator('.sb-detail').count(), 1)
  await geometry('details')
  await shot('details')
  await click('browse', 8)
  await key('Escape')
  await button('stem', 'daisy.white').focus()
  await key('Enter')
  assert.deepEqual((await state()).tray.stems, ['daisy.white'])
  await click('undo')
  assert.equal((await state()).buckets[0].stock, 6)
  await drag(button('stem', 'tulip.red'), button('tray'))
  await tap('stem', 'tulip.red')
  await click('stem', 'tulip.red')
  assert.deepEqual((await state()).tray.stems, Array(3).fill('tulip.red'))
  await drag(button('paper', 'sky'), button('tray'))
  await tick(0.18)
  const wrapping = await state()
  assert.equal(wrapping.tray.job, 'paper')
  await key('Escape')
  await tick(100)
  assert.deepEqual(await state(), wrapping)
  await key('Escape')
  await tick(0.24)
  await click('ribbon', 'gold')
  await tick(0.4)
  const before = await state()
  await click('guest', 3)
  const wrong = await state()
  assert.deepEqual(wrong.tray, before.tray)
  assert.equal(wrong.score.errors, 1)
  assert.equal(wrong.score.revenue, 0)
  await drag(button('tray'), button('guest', 2))
  assert.equal(await page.evaluate(() => window.shop.delivering()), true)
  await shot('transfer', 406)
  assert.equal((await state()).receipts.length, 1)
  await geometry('after drag')
  await make(1, false)
  await shot('orders', 350)
  await button('guest', 1).dblclick({ delay: 24 })
  assert.equal(await page.evaluate(() => window.ui.top.page), 'counter')
  assert.equal((await state()).receipts.length, 2)
  await make(7)
  assert.equal(await button('paper', 'lilac').count(), 1)
  await make(2)
  await make(8)
  await make(9)
  const done = await state()
  assert.equal(done.status, 'won')
  assert.equal(done.score.revenue, 84)
  assert.equal(done.score.guests, 3)
  assert.deepEqual(
    done.receipts.map((x) => x.order),
    [4, 1, 7, 2, 8, 9],
  )
  assert.equal(await page.evaluate(() => window.check()), 6)
  await page.waitForFunction(() => !window.shop.delivering())
  console.log('Six cards, free order, wrong recipient, mouse drag, keyboard, pause and single payment OK')

  await open('orders&seventh')
  assert.equal((await state()).next, 3)
  assert.equal(await button('order', 10).count(), 0)
  await make(4)
  assert.equal(await button('order', 10).count(), 1)
  assert.equal(await button('order').count(), 6)
  await click('stem', 'daisy.white')
  assert.deepEqual((await state()).tray.stems, ['daisy.white'])
  await drag(button('tray'), button('discard'))
  assert.deepEqual((await state()).tray.stems, [])
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await click('stem', 'daisy.white')
  assert.deepEqual((await state()).tray.stems, [])
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await click('stem', 'daisy.white')
  assert.deepEqual((await state()).tray.stems, ['daisy.white'])
  console.log('Seventh order waits, next tray available during handoff, compost and focus loss OK')

  await viewport(844, 390)
  await open('first')
  await geometry('first touch')
  await shot('first')
  await touchDrag(button('stem'), button('tray'), true)
  assert.deepEqual((await state()).tray.stems, [])
  await touchDrag(button('stem'), button('tray'))
  assert.deepEqual((await state()).tray.stems, ['daisy.white'])
  await tap('stem')
  await tap('stem')
  await touchDrag(button('paper'), button('tray'))
  await tick(0.4)
  await tap('ribbon')
  await tick(0.4)
  await touchDrag(button('tray'), button('guest'))
  assert.equal((await state()).status, 'won')
  assert.equal(await page.evaluate(() => window.check()), 1)
  console.log('Touch drag, cancellation and tutorial OK')

  await open('special')
  await tap('guest', 0)
  await geometry('special guest reward')
  await shot('resident')
  await viewport(1440, 810)
  await geometry('special guest desktop reward')
  await shot('resident-desktop')
  await viewport(844, 390)
  await tap('reserve')
  const visit = await state()
  assert.equal(visit.tray.special, true)
  await tick(12)
  assert.equal((await state()).elapsed, visit.elapsed)
  assert.deepEqual((await state()).buckets, visit.buckets)
  await tap('paper', 'cream')
  await tick(0.5)
  await tap('ribbon', 'red')
  await tick(0.5)
  await tap('guest', 0)
  assert.equal((await state()).special, 'served')
  assert.equal((await state()).score.served, 0)
  await open('unavailable')
  await tap('guest', 0)
  await tap('remember')
  assert.equal(await page.evaluate(() => window.remembered), 'daisy.yellow')
  await tap('guest', 0)
  await tap('decline')
  assert.equal((await state()).special, 'declined')
  console.log('Garden reserve, optional visitor, remember and decline OK')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open('ambiguous')
  const assemble = async (ids) => {
    for (const id of ids) await tap('stem', id)
    await tap('paper', 'cream')
    await tick(0.45)
  }
  const matched = () =>
    page.locator('.sb-order.sb-match').evaluateAll((buttons) => buttons.map((b) => Number(b.dataset.id)))
  const previewShape = () =>
    page.evaluate(async () => (await import('/src/lb10/counter.ts')).preview(window.run)?.shape)
  const variety = (await state()).buckets.map(({ id }) => id)
  await assemble(variety.toReversed())
  await tap('boost')
  assert.equal((await state()).activeUsed, true)
  assert.equal((await state()).tray.ribbon, null)
  assert.equal(await previewShape(), 'classic')
  assert.deepEqual(await matched(), [])
  await shot('ambiguous-paper')
  await tap('ribbon', 'gold')
  await tick(0.45)
  assert.equal(await previewShape(), 'cloud')
  assert.deepEqual(await matched(), [1])
  await tap('order', 1)
  await assemble(variety)
  const automatic = await state()
  assert.equal(automatic.tray.ribbon, 'red')
  assert.equal(automatic.tray.charm, 'heart')
  assert.equal(await previewShape(), 'crown')
  assert.equal(automatic.score.served, 1)
  assert.deepEqual(await matched(), [2, 4, 7])
  const same = await page
    .locator('.sb-order.sb-match .bouquet')
    .evaluateAll((buttons) => buttons.map((node) => node.dataset.bouquet))
  assert.equal(new Set(same).size, 1)
  await shot('ambiguous-automatic')
  for (const id of [7, 2, 4]) {
    if (id !== 7) await assemble(variety.toReversed())
    await tap('order', id)
  }
  const resolved = await state()
  assert.equal(resolved.status, 'won')
  assert.deepEqual(
    resolved.receipts.map((s) => s.order),
    [1, 7, 2, 4],
  )
  assert.equal(resolved.score.served, 4)
  assert.equal(resolved.score.charm, 3)
  assert.equal(resolved.score.shape, 4)
  assert.ok(
    resolved.receipts
      .slice(1)
      .every((s) => s.signature === 'signature-1' && s.paid === resolved.receipts[1].paid),
  )
  assert.equal(await page.evaluate(() => window.check()), 4)
  console.log(
    'Ribbon resolves equal stems, magic finishes only matching signatures and manual handoff pays once',
  )

  await open('full&east&lang=en')
  await shot('phone')
  await tap('order', 1)
  await shot('details-phone')
  await key('Escape')
  await click('prevMaterial', 'paper')
  assert.equal(await button('paper', 'signature').count(), 1)
  await click('nextMaterial', 'paper')
  assert.equal(await button('paper', 'cream').count(), 1)
  await make(1, false)
  assert.equal((await state()).tray.charm, 'emblem')
  await geometry('five stems')
  await shot('signature')
  await tap('order', 1)
  assert.equal((await state()).score.charm, 1)
  assert.equal(await button('paper', 'signature').count(), 1)
  await tap('boost')
  assert.equal((await state()).activeUsed, true)
  const current = await state()
  await viewport(390, 844)
  await page.locator('#rotate[open]').waitFor()
  await tick(120)
  assert.deepEqual(await state(), current)
  await viewport(844, 390)
  await page.locator('#rotate[open]').waitFor({ state: 'hidden' })
  await tap('stem', 'peony.pink')
  assert.deepEqual((await state()).tray.stems, ['peony.pink'])
  console.log('Pages 4/3/2, booster, portrait pause and reduced motion OK')

  await open('full&lake')
  for (const [w, h] of [
    [1440, 810],
    [1024, 768],
    [844, 390],
    [740, 360],
    [667, 375],
    [640, 360],
    [568, 320],
  ]) {
    await viewport(w, h)
    await page.waitForTimeout(100)
    await geometry(w + ' ' + h)
    if (w === 1024) await shot('tablet')
    await click('order', 1)
    await geometry(w + ' details')
    await key('Escape')
  }
  console.log('Visible, reachable controls, six tickets and detail text at seven landscape sizes OK')
})
