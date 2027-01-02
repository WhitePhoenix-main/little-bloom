import { touchPointer } from './touch-drag.mjs'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }
import { arrangeOrder, tieOrder } from './assemble.mjs'
import { finishLocation } from './finish-location.mjs'

const folder = 'qa/tools/'
// Play out intervening ordinary tickets and fast-forward to the next requested pin.
// Purchases, requests, flower counts and receipts all come from the simulation.
function nextDecoration() {
  const { profile, game, advance } = window.qa
  const { shift } = profile
  for (let i = 0; i < 600; i++) {
    if (shift.done) shift.next(game)
    game.beds.forEach((_, j) => game.plant(j))
    profile.tick(0.5)
    // Selling out of order can reorder slots, so follow the guests in sequence.
    const t = shift.state.tickets.toSorted((a, b) => a.guest - b.guest)[0]
    if (!t) continue
    shift.pack(game, t)
    if (t.design.charm) {
      if (!shift.tie(game, t, t.design.ribbon)) continue
      shift.migrateTrays(game)
      advance(0)
      return { next: t.design.charm, slot: shift.state.tickets.indexOf(t) }
    }
    shift.serve(game, t, profile.tipBoost)
  }
  throw Error('No next decorated ticket at shop ' + profile.location)
}

await mkdir(folder, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview='
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    locale: 'ru-RU',
  })
  const touchDrag = await touchPointer(page)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(9000)
  page.setDefaultNavigationTimeout(30000)
  const step = async (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const state = () => page.evaluate(() => window.qa.profile.shift.state)
  const ready = async () => {
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
    await page.evaluate(() => document.fonts.ready)
    if (await page.isVisible('#start-shift')) await tap('#start-shift')
    await step(balance.counter.walkIn + (balance.shifts.tickets - 1) * balance.counter.stagger + 0.1)
  }
  const tap = (id) => page.locator(id).tap()
  const drag = async (from, to) => page.locator(from).dragTo(page.locator(to))
  const shot = async (n) => page.screenshot({ path: folder + n + '.png', animations: 'disabled' })
  async function size(width, height) {
    await page.setViewportSize({ width, height })
    // Let Chrome send its resize event before inspecting the new projection.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    )
    await step(0)
    const errors = await page.evaluate(() => {
      const bad = []
      for (const badge of document.querySelectorAll('.ticket:not([hidden]) .charm-request')) {
        const bounds = badge.getBoundingClientRect()
        const parent = badge.closest('.slip')
        const slip = parent.getBoundingClientRect()
        const action = parent.querySelector('.serve-action, .ingredients')?.getBoundingClientRect()
        const toast = document.querySelector('#toast').getBoundingClientRect()
        if (bounds.left < slip.left || bounds.right > slip.right || bounds.bottom > slip.bottom)
          bad.push(['cropped decoration', badge.title])
        if (action && bounds.right > action.left + 1 && bounds.top < action.bottom - 1)
          bad.push(['decoration overlaps action', badge.title])
        if (toast.height && toast.top < bounds.bottom && toast.bottom > bounds.top)
          bad.push(['decoration behind hint', badge.title])
      }
      for (const b of document.querySelectorAll(
        '#fittings button, #bench .pot, .supply-item,#register,#scissors, .pad,#orders,#improve',
      )) {
        const box = b.getBoundingClientRect()
        if (!box.width) continue
        if (box.left < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1)
          bad.push([b.id, 'cropped'])
        if (b.disabled) continue
        const points = b.closest('#fittings') ? [0.2, 0.5, 0.8] : [0.5]
        for (const x of points)
          for (const y of points) {
            const at = document.elementFromPoint(box.x + x * box.width, box.y + y * box.height)
            if (!b.contains(at)) bad.push([b.id, at?.id, at?.className])
          }
      }
      return bad
    })
    assert.deepEqual(errors, [], width + 'x' + height + ' ' + JSON.stringify(errors))
  }
  const demos = ['forest', 'lake', 'garden', 'nursery', 'terraces', 'mail', 'craft', 'park', 'festival']
  for (const [index, name] of demos.entries()) {
    await page.goto(url + name)
    await ready()
    assert.equal(await page.evaluate(() => window.qa.profile.location), index)
    const items = page.locator('#fittings button:visible')
    const count = await items.count()
    assert.equal(count, name === 'lake' ? 5 : 6, name)
    await size(...(index % 2 ? [844, 390] : [1280, 720]))
    const actions = await items.evaluateAll((buttons) => buttons.map((b) => b.dataset.tool))
    const tool = (kind) => '#fittings button[data-tool="' + kind + '"]'
    const choices = await page
      .locator('#charms button:visible')
      .evaluateAll((buttons) => buttons.map((b) => b.dataset.tool))
    assert.equal(new Set(choices).size, 3)
    const slot = 0
    const pad = '#pad-' + slot
    const trayPin = (target) =>
      page.locator('.tray-bouquet[data-lane="' + target.at(-1) + '"]:not(.leaving) .bouquet-charm')
    const checkPin = async (target, id = '#ticket-0') => {
      const sample = page.locator(id + ' .sample .bouquet-charm')
      assert.equal(
        await trayPin(target).innerHTML(),
        await sample.innerHTML(),
        'matching decoration in ' + name,
      )
    }
    const tray = async () => (await state()).trays[0]
    const before = await state()
    const tip = before.tickets[slot]
    const charm = tip.design.charm
    assert.deepEqual(choices, balance.counter.charmSets[charm], name)
    assert.equal(before.tickets[1].design.charm, undefined)
    const badge = page.locator('#ticket-0 .charm-request')
    assert.equal(await page.getAttribute('#ticket-0', 'data-charm'), charm)
    assert.equal(await page.locator('#ticket-1 .charm-request').count(), 0)
    const label = await page.textContent(tool(charm) + ' span')
    assert.equal(await badge.getAttribute('title'), label)
    assert.ok((await page.getAttribute('#ticket-0', 'aria-label')).includes(label))
    assert.equal(await badge.locator('svg').count(), 1)
    await drag(tool(charm), pad)
    assert.deepEqual(await state(), before)
    if (name === 'mail') {
      await tap('#improve')
      assert.ok((await page.innerText('#contents')).includes('Перо · Открытка · Марка'))
      await shot('equipment')
      await tap('#close')
      await drag(tool('mix'), '#register')
      assert.deepEqual(await state(), before)
      await step(4)
      await shot('request-phone')
      for (const [w, h] of [
        [640, 360],
        [568, 320],
        [667, 375],
        [740, 640],
        [1024, 768],
        [1000, 900],
        [1024, 768],
        [1366, 768],
      ]) {
        await size(w, h)
        if ([640, 568, 1024].includes(w)) await shot('tools-' + w)
      }
      await size(1280, 720)
      await shot('request')
    }
    if (actions.includes('bloom') && (await page.locator(tool('bloom') + '.usable').count())) {
      await tap(tool('bloom'))
      const target = page.locator('.pad.tool-target').first()
      const lane = await target.getAttribute('id')
      await target.tap()
      const after = await state()
      assert.ok(after.cut.some(Boolean))
      assert.equal(
        after.trays.flatMap((t) => t.packed).reduce((a, b) => a + b),
        1,
      )
      await tap('#undo-' + lane.at(-1))
    }
    const batch = actions.includes('mix') ? 'mix' : 'bunch'
    const first = tool(batch)
    if (actions.includes(batch)) {
      await tap(first)
      assert.equal(await page.getAttribute(first, 'aria-pressed'), 'true')
      assert.equal(await page.locator(pad + '.tool-target').count(), 1)
      await tap(pad)
      assert.ok((await tray()).packed.some(Boolean))
      assert.ok((await state()).tickets.every((t) => !t.packed.some(Boolean)))
      await tap('#undo-' + slot)
      await drag(first, pad)
    }
    for (const [i, n] of tip.need.entries()) {
      for (let j = (await tray()).packed[i]; j < n; j++) await drag('#pot-' + i, pad)
    }
    assert.deepEqual((await tray()).packed, tip.need)
    if (actions.includes('sprigs') && !actions.includes('knot')) {
      await drag(tool('sprigs'), pad)
      assert.ok((await tray()).arrangement.sprigs)
    }
    if (actions.includes('press')) await drag(tool('press'), pad)
    else await drag('#rack-' + tip.design.paper, pad)
    assert.equal((await tray()).arrangement.paper, tip.design.paper)
    if (actions.includes('knot')) {
      assert.ok((await tray()).wrapping > 0)
      await drag(tool('knot'), pad)
    }
    if (name === 'mail') await drag('#rack-' + tip.design.ribbon, pad)
    if (name === 'mail') await step(balance.counter.tieSeconds + 0.1)
    assert.ok(await page.isVisible('#charms.requested'))
    assert.equal(await page.locator('#charms .requested, #charms .usable').count(), 0)
    assert.equal(await trayPin(pad).count(), 0, 'requested decoration has not been attached yet')
    if (actions.includes('knot') || name === 'mail') {
      assert.equal(await page.getAttribute('#ticket-0', 'data-action'), 'charm')
      assert.equal(await page.innerText(pad + ' .tray-label'), label)
      await tap('#ticket-0')
      assert.equal((await state()).served, 0)
      if (name === 'mail') {
        await drag(pad, '#register')
        assert.equal((await state()).served, 0)
        await page.reload()
        await ready()
        await step(3.2)
        assert.equal(await page.getAttribute('#ticket-0', 'data-action'), 'charm')
        await shot('missing')
        await tap('#camera')
        await step(0)
        assert.ok(await page.isHidden('#worktop'))
        await size(1280, 720)
        await shot('garden-1280')
        await size(844, 390)
        await shot('garden-844')
        assert.ok(await page.isHidden('#ticket-0'))
        await tap('#camera')
        await step(0)
        assert.ok(await page.isVisible('#charms.requested'))
        await size(1280, 720)
      }
    }
    if (name === 'mail') {
      const source = await page.locator(tool(charm)).boundingBox()
      const target = await page.locator(pad).boundingBox()
      const x = source.x + source.width / 2,
        y = source.y + source.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + (target.x + target.width / 2 - x) * 0.67, y + (target.y - y) * 0.57, {
        steps: 5,
      })
      await step(0)
      await shot('postcard')
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 4 })
      await page.mouse.up()
    } else {
      await tap(tool(charm))
      await tap(pad)
    }
    assert.equal((await tray()).arrangement.charm, charm, name)
    await checkPin(pad)
    assert.ok(await badge.locator('.order-check').isVisible())
    assert.equal(await page.locator('#charms.requested').count(), 0)
    const decorated = await state()
    await drag(tool(charm), pad)
    assert.deepEqual(await state(), decorated)
    if (!actions.includes('knot') && name !== 'mail') {
      await step(balance.shifts.wrapSeconds)
      await drag('#rack-' + tip.design.ribbon, pad)
    }
    await step(4.5)
    assert.equal(await badge.count(), 0)
    assert.ok(await page.isVisible('#ticket-0 .sample .bouquet-charm'))
    assert.equal(await page.getAttribute('#ticket-0', 'data-action'), 'give')
    assert.equal((await tray()).arrangement.finish, tip.design.ribbon)
    await shot(name)
    if (name === 'mail' || name === 'lake' || name === 'festival') {
      const arranged = (await tray()).arrangement
      await page.reload()
      await ready()
      assert.deepEqual((await tray()).arrangement, arranged)
    }
    if (name === 'mail') {
      await size(844, 390)
      await step(3.2)
      await shot('mail-phone')
    }
    const paid = await page.evaluate(() => window.qa.game.coins)
    await drag(pad, '#register')
    const receipt = await state()
    assert.equal(receipt.served, 1)
    assert.equal(await page.evaluate(() => window.qa.game.coins), paid + receipt.revenue)
    if (name === 'mail') {
      await step(0.48)
      await shot('delivery')
    }
    const seen = new Set([charm])
    for (let i = 1; i < choices.length; i++) {
      const { next, slot } = await page.evaluate(nextDecoration)
      const id = '#ticket-' + slot
      const pin = page.locator(id + ' .charm-request')
      assert.ok(choices.includes(next) && !seen.has(next), name + ' ' + next)
      seen.add(next)
      await step(balance.counter.walkIn + (balance.shifts.tickets - 1) * balance.counter.stagger + 0.1)
      const target = pad
      assert.equal(await page.getAttribute(id, 'data-action'), 'charm')
      assert.equal(await page.getAttribute(id, 'data-charm'), next)
      assert.equal(await pin.getAttribute('title'), await page.textContent(tool(next) + ' span'))
      const beforePin = await state()
      assert.equal(await trayPin(target).count(), 0)
      if (name === 'mail' && i === 1) {
        await touchDrag('charm-' + next, target.slice(1), true)
        assert.deepEqual(await state(), beforePin)
        assert.equal(await page.locator('.held-bloom').count(), 0)
        await touchDrag('charm-' + next, target.slice(1))
      } else await drag(tool(next), target)
      assert.equal((await tray()).arrangement.charm, next)
      await checkPin(target, id)
      assert.ok(await pin.locator('.order-check').isVisible())
      await step(4)
      if (name === 'mail' && i === 2) await size(1280, 720)
      await shot('pin-' + next)
      if (name === 'mail' && i === 1) {
        await page.reload()
        await ready()
        assert.equal((await tray()).arrangement.charm, next)
      }
      const served = (await state()).served
      await tap(id + '[data-action=give]')
      assert.equal((await state()).served, served + 1)
    }
    console.log(name, [...seen].join(' '), 'OK')
  }
  // Buy just the postcard stand while ordinary customers are waiting.
  // The next guest is the first who can ask for a card.
  await page.goto(url.replace('&tools', '') + 'mail')
  await ready()
  await size(844, 390)
  await page.evaluate(finishLocation, true)
  await tap('#next-shift')
  await tap('#start-shift')
  await step(45)
  const pending = (await state()).tickets.map((t) => t.design)
  assert.equal(await page.locator('.charm-request').count(), 0)
  await arrangeOrder(page, tap, 0)
  await tap('#improve')
  assert.ok((await page.innerText('#equip-1')).includes('открывает заказы'))
  await tap('#equip-1')
  assert.deepEqual(
    (await state()).tickets.map((t) => t.design),
    pending,
  )
  assert.equal(await page.locator('#charms button:visible').count(), 3)
  await step(balance.shifts.wrapSeconds)
  await tieOrder(page, tap, 0)
  assert.equal((await state()).trays[0].arrangement.charm, undefined)
  await tap('#ticket-0[data-action=give]')
  await step(balance.counter.turnaround + balance.counter.walkIn + 0.2)
  assert.equal(await page.getAttribute('#ticket-0', 'data-charm'), 'letter')
  assert.equal(await page.getAttribute('#ticket-1', 'data-charm'), null)
  await step(4)
  await shot('after-purchase')
  await tap('#settings')
  await tap('#en')
  await tap('#resume')
  await ready()
  assert.equal(await page.getAttribute('#ticket-0 .charm-request', 'title'), 'Card')
  assert.ok((await page.getAttribute('#ticket-0', 'aria-label')).includes('required'))
  await shot('request-en')
  // Wrong decorations stay on the physical tray. A guest can't take the
  // wrong bouquet and discarding it never changes the customer's recipe.
  await arrangeOrder(page, tap, 0)
  await step(balance.shifts.wrapSeconds + 0.05)
  const ribbon = await page.getAttribute('#ticket-0', 'data-ribbon')
  await drag('#rack-' + ribbon, '#pad-0')
  await drag('#charm-feather', '#pad-0')
  assert.equal((await state()).trays[0].arrangement.charm, 'feather')
  assert.ok(await page.isVisible('#pad-0.unmatched'))
  await drag('#pad-0', '#ticket-0')
  assert.ok((await page.innerText('#toast')).includes('Wrong decoration'))
  assert.equal((await state()).served, 1)
  assert.equal(await page.getAttribute('#ticket-0', 'data-charm'), 'letter')
  await shot('wrong')
  await tap('#discard-0')
  assert.ok(!(await state()).trays[0].packed.some(Boolean))
  assert.equal((await state()).served, 1)
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    '9 shops, 27 required decorations, wrong picks, tool interactions and receipts OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
