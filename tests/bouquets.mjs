import { touchPointer } from './touch-drag.mjs'
import { arrangeOrder, tieOrder } from './assemble.mjs'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }

const folder = 'qa/bouquets/'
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
  page.setDefaultNavigationTimeout(30000)
  page.on('pageerror', (e) => errors.push(e.message))
  const ready = async () => {
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 25000 })
    await page.evaluate(() => document.fonts.ready)
  }
  const step = (t) => page.evaluate((t) => window.qa.advance(t), t)
  const show = async (name) => {
    await page.mouse.move(1, 1)
    await page.screenshot({ path: folder + name + '.png', animations: 'disabled' })
  }
  const tap = (id) => page.locator('#' + id).tap()
  const drag = (a, b) => page.locator('#' + a).dragTo(page.locator('#' + b))
  const touchDrag = await touchPointer(page)
  async function carry(from, to, shot, part = 0.5) {
    const a = await page.locator('#' + from).boundingBox()
    const b = await page.locator('#' + to).boundingBox()
    const start = [a.x + a.width / 2, a.y + a.height / 2]
    const end = [b.x + b.width / 2, b.y + b.height * part]
    await page.mouse.move(...start)
    await page.mouse.down()
    await page.mouse.move((start[0] + end[0]) / 2, (start[1] + end[1]) / 2 - 20, { steps: 5 })
    await step(0)
    assert.equal(await page.locator('.held-bloom').count(), 1)
    if (from.startsWith('pad-')) {
      assert.equal(await page.locator('.held-bloom > .bouquet-art').count(), 1)
      assert.ok(await bouquet(Number(from.at(-1))).isHidden(), 'drag lifts the bouquet off its tray')
    }
    await page.screenshot({ path: folder + shot + '.png', animations: 'disabled' })
    await page.mouse.move(...end, { steps: 5 })
    assert.ok(await page.locator('#' + to).evaluate((b) => b.classList.contains('drop-hover')))
    await page.mouse.up()
    assert.equal(await page.locator('.held-bloom').count(), 0)
  }
  const state = () => page.evaluate(() => window.qa.profile.shift.state)
  const reload = async () => {
    const before = await state()
    await page.reload()
    await ready()
    assert.deepEqual(await state(), before)
    await step(3.1)
  }
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height })
    // The browser delivers resize on a rendering frame. Drag intentionally
    // cancels on that event, so let it settle before pressing the next item.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    await step(0)
  }
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=garden')
  await ready()
  await page.locator('#start-shift').tap()
  await step(balance.counter.walkIn + 3 * balance.counter.stagger + 0.1)
  const checkChoices = async (phase, width) => {
    const choices = page.locator('#supply .supply-item[data-phase=' + phase + ']:visible')
    assert.equal(await choices.count(), 3)
    for (const button of await choices.all()) {
      const covered = await button.evaluate((b) => {
        const r = b.getBoundingClientRect()
        return [0.25, 0.5, 0.75].some((x) =>
          [0.25, 0.5, 0.75].some(
            (y) => !b.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)),
          ),
        )
      })
      assert.ok(!covered, (await button.getAttribute('id')) + ' at ' + width)
    }
  }
  const sample = async (slot) => page.locator('#ticket-' + slot + ' .sample').innerHTML()
  const bouquet = (lane, leaving = false) =>
    page.locator(
      '.shop-front .tray-bouquet[data-lane="' +
        lane +
        '"]' +
        (leaving ? '.leaving' : ':not(.leaving)') +
        ' > svg.bouquet-art',
    )
  const loose = async (lane, kinds) => {
    // Both test recipes fit in one row. The second is assembled in reverse order.
    const stems = bouquet(lane).locator('svg[data-stem]:visible')
    const shown = await stems.evaluateAll((els) =>
      els
        .sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)
        .map((el) => el.dataset.stem),
    )
    assert.deepEqual(shown, kinds.map(String), 'loose stems on tray ' + lane)
  }
  const transformsFor = (locator) =>
    locator.evaluate((svg) =>
      Array.from(svg.querySelectorAll(':scope > svg'), (stem) => stem.getAttribute('transform')),
    )
  // Compare the artwork inside the SVG, independently of its size or position on the screen.
  const artwork = (locator) =>
    locator.evaluate((svg) => ({
      viewBox: svg.getAttribute('viewBox'),
      images: Array.from(svg.querySelectorAll('image'), (img) => img.getAttribute('href')),
      flowers: Array.from(svg.querySelectorAll(':scope > svg'), (stem) => ({
        kind: stem.getAttribute('data-stem'),
        box: ['x', 'y', 'width', 'height', 'viewBox'].map((key) => stem.getAttribute(key)),
        art: stem.innerHTML,
      })),
    }))
  const preview = await Promise.all([sample(0), sample(1)])
  const designs = await Promise.all(
    [0, 1].map((slot) => artwork(page.locator('#ticket-' + slot + ' .sample > svg.bouquet-art'))),
  )
  const checkArt = async (lane, leaving = false) => {
    const svg = bouquet(lane, leaving)
    assert.ok(await svg.isVisible(), 'bouquet on lane ' + lane)
    const actual = await artwork(svg)
    const expected = designs[lane]
    assert.equal(actual.viewBox, expected.viewBox)
    // Keep the embedded WebP bytes out of failure messages.
    assert.equal(actual.images.length, expected.images.length)
    actual.images.forEach((href, i) => assert.ok(href && href === expected.images[i], 'image ' + i))
    assert.equal(actual.flowers.length, expected.flowers.length)
    for (const [i, stem] of actual.flowers.entries()) {
      assert.equal(stem.kind, expected.flowers[i].kind)
      assert.deepEqual(stem.box, expected.flowers[i].box)
      assert.ok(stem.art === expected.flowers[i].art, 'flower ' + i + ' on lane ' + lane)
    }
    assert.ok(
      (await transformsFor(svg)).every((value) => value === null),
      'flowers settled',
    )
    assert.equal(await svg.locator('svg[data-stem]:visible').count(), expected.flowers.length)
    assert.ok(await svg.locator('.bouquet-bow').isVisible(), 'ribbon visible on lane ' + lane)
    assert.equal(await svg.locator('.bouquet-bow').getAttribute('transform'), null)
  }
  const first = (await state()).tickets
  assert.deepEqual(
    first.slice(0, 2).map((t) => t.design),
    [
      { paper: 'lilac', ribbon: 'gold' },
      { paper: 'peach', ribbon: 'berry' },
    ],
  )
  for (const [i, t] of first.entries()) {
    const ticket = page.locator('#ticket-' + i)
    assert.equal(await ticket.getAttribute('data-paper'), t.design.paper)
    assert.equal(await ticket.getAttribute('data-ribbon'), t.design.ribbon)
    assert.equal(
      await ticket.locator('.sample .bouquet-art > svg').count(),
      t.need.reduce((s, n) => s + n),
    )
  }
  assert.match(await page.getAttribute('#ticket-0', 'aria-label'), /Сиреневая бумага.*Золотой бант/)
  assert.match(await page.getAttribute('#ticket-1', 'aria-label'), /Персиковая бумага.*Ягодный бант/)
  await show('orders')
  const amounts = (slot) => page.locator('#ticket-' + slot + ' .ingredients em').allTextContents()
  assert.deepEqual(await amounts(0), ['2'])
  assert.deepEqual(await amounts(1), ['1', '1'])
  assert.equal(first.length, 4)
  assert.ok(await page.isVisible('#pad-1.locked .tray-lock'))
  await tap('pad-1')
  assert.ok(await page.isDisabled('#upgrade-tray'))
  await tap('close')
  const untilReady = await page.evaluate(() => Math.max(...window.qa.game.beds.map((bed) => bed.remaining)))
  await step(untilReady + 0.1)
  const beforeCut = await state()
  const possible = await page.evaluate(() => {
    const { game, shift } = window.qa.profile
    return game.beds.map((_, i) => i).filter((i) => shift.canCut(game, i))
  })
  assert.ok(possible.length >= 2)
  await drag('scissors', 'pad-0')
  assert.deepEqual(await state(), beforeCut, 'missed scissors must not cut the first available flower')
  const chosen = possible.at(-1)
  await carry('scissors', 'pot-' + chosen, 'cut-drag')
  assert.ok((await state()).cut[chosen])
  assert.equal((await state()).cut[possible[0]], false)
  for (let n = 0; n < 3 && (await page.isEnabled('#scissors')); n++) await tap('scissors')
  await step(0.5)
  const full = await state()
  await drag('rack-lilac', 'pad-0')
  assert.deepEqual(await state(), full, 'premature paper')
  await drag('pot-0', 'pad-1')
  assert.deepEqual(await state(), full, 'locked tray must not take flowers')
  // Serve the two outer guests from the single starting tray. The receipts
  // pay for the second tray, leaving a valid save for the reload checks.
  const press = (selector) => page.locator(selector).tap()
  for (const slot of [3, 2]) {
    await arrangeOrder(page, press, slot)
    await step(balance.shifts.wrapSeconds + 0.05)
    await tieOrder(page, press, slot)
    await tap('ticket-' + slot)
    await step(balance.counter.handoff + balance.counter.walkOut)
  }
  const wallet = () => page.evaluate(() => window.qa.game.coins)
  const earned = await wallet()
  await tap('pad-1')
  await tap('upgrade-tray')
  assert.equal(await wallet(), earned - balance.counter.secondTrayPrice)
  assert.equal((await state()).trays.length, 2)
  assert.ok(await page.isHidden('#pad-1 .tray-lock'))
  await step(12)
  assert.ok((await state()).stock[0] >= 4, 'enough stems for a mistake and a retry')
  // Exercise native touch capture on the newly opened tray. Mistakes now
  // consume the chosen material and can be kept for later or discarded.
  await resize(844, 390)
  const beforeTouch = await state()
  await touchDrag('pot-0', 'pad-1', true)
  assert.deepEqual(await state(), beforeTouch)
  assert.equal(await page.locator('.held-bloom').count(), 0)
  await touchDrag('pot-0', 'pad-1')
  assert.deepEqual((await state()).trays[1].packed, [1, 0, 0])
  assert.deepEqual((await state()).trays[0].packed, [0, 0, 0])
  await touchDrag('pot-0', 'pad-1')
  assert.deepEqual((await state()).trays[1].packed, first[0].need)
  assert.ok(await page.isHidden('#pad-1 .tray-label'))
  await touchDrag('rack-peach', 'pad-1')
  assert.equal((await state()).trays[1].arrangement.paper, 'peach')
  assert.ok(await page.isVisible('#pad-1.unmatched .tray-label'))
  await show('wrong-paper')
  await step(balance.shifts.wrapSeconds + 0.05)
  await touchDrag('rack-mint', 'pad-1')
  assert.equal((await state()).trays[1].arrangement.finish, 'mint')
  await step(balance.counter.tieSeconds + 0.1)
  await show('wrong-bow')
  const unmatched = await state()
  await drag('pad-1', 'ticket-0')
  assert.deepEqual(await state(), unmatched)
  await tap('discard-1')
  assert.deepEqual((await state()).trays[1].packed, [0, 0, 0])
  assert.deepEqual((await state()).stock, unmatched.stock)
  await resize(1280, 720)
  await tap('pot-0')
  await show('selected')
  await tap('pad-0')
  assert.deepEqual((await state()).trays[0].packed, [1, 0, 0])
  assert.deepEqual(await amounts(0), ['2'], 'the sample keeps the full recipe')
  await step(0.5)
  await loose(0, [0])
  await show('first')
  await tap('undo-0')
  assert.deepEqual((await state()).trays[0].packed, [0, 0, 0])
  assert.deepEqual(await amounts(0), ['2'])
  await step(0.5)
  await loose(0, [])
  await tap('pot-0')
  const { holdDelayMs, holdRepeatMs } = balance.counter
  await page.locator('#pad-0').click({ delay: holdDelayMs + holdRepeatMs * 2 })
  assert.equal(await page.getAttribute('#pad-0', 'data-action'), 'fold', 'hold must stop before wrapping')
  assert.deepEqual((await state()).trays[0].packed, [2, 0, 0])
  await drag('pot-2', 'pad-1')
  const tick = page.locator('#ticket-1 .ingredients .order-check')
  assert.equal(await tick.count(), 0)
  assert.deepEqual(await amounts(1), ['1', '1'])
  await step(0.5)
  assert.equal(await tick.count(), 0)
  assert.equal(await page.locator('#ticket-1 .ingredients i').count(), 2)
  assert.deepEqual((await state()).trays[1].packed, [0, 0, 1])
  await loose(0, [0, 0])
  await loose(1, [2])
  await show('loose')
  await reload()
  assert.equal(await tick.count(), 0)
  assert.deepEqual(await amounts(1), ['1', '1'])
  await loose(1, [2])
  await drag('pot-1', 'pad-1')
  await step(0.5)
  assert.deepEqual((await state()).trays[1].arrangement.order, [2, 1])
  await loose(1, [2, 1])
  const sizes = [
    [568, 320],
    [640, 360],
    [740, 640],
    [844, 390],
  ]
  await show('paper')
  for (const [w, h] of sizes) {
    await resize(w, h)
    await show('paper-' + w)
    await checkChoices('fold', w)
  }
  const paper = await state()
  await touchDrag('rack-lilac', 'pad-0', true)
  assert.deepEqual(await state(), paper, 'cancelled paper')
  assert.equal(await page.locator('.held-bloom').count(), 0)
  assert.equal(await page.getAttribute('#rack-lilac', 'aria-pressed'), 'false')
  await drag('rack-lilac', 'scissors')
  assert.deepEqual(await state(), paper, 'missed paper')
  await tap('ticket-0')
  assert.deepEqual(await state(), paper, 'hint must not wrap a bouquet')
  assert.equal(await page.textContent('#toast'), 'Сиреневая бумага')
  assert.ok(await page.isVisible('#rack-lilac.requested'))
  await tap('camera')
  assert.ok(await page.isHidden('#rack-lilac'))
  assert.ok(await page.isHidden('#ticket-0'))
  assert.ok(await bouquet(0).isHidden())
  await tap('camera')
  await tap('ticket-0')
  assert.ok(await page.isVisible('#rack-lilac.requested'))
  assert.deepEqual(await state(), paper, 'tapping the order skipped paper')
  await resize(1280, 720)
  await carry('rack-lilac', 'pad-0', 'paper-drag', -0.23)
  assert.equal(await page.locator('#rack-lilac.requested').count(), 0)
  assert.equal((await state()).trays[0].arrangement.paper, 'lilac')
  assert.deepEqual(await amounts(0), ['2'])
  const early = await state()
  await drag('rack-gold', 'pad-0')
  assert.deepEqual(await state(), early, 'ribbon before folding')
  await step(0.75)
  assert.deepEqual(await amounts(0), ['2'])
  const folding = await transformsFor(bouquet(0))
  assert.ok(folding.some(Boolean), 'flowers still moving while folding')
  const wings = bouquet(0).locator('g[clip-path^="url(#paper-fold-"]')
  assert.equal(await wings.count(), 2)
  const flap = await wings.last().getAttribute('transform')
  await tap('shift')
  await step(1)
  assert.deepEqual(await transformsFor(bouquet(0)), folding, 'pause keeps the fold still')
  assert.equal(await wings.last().getAttribute('transform'), flap)
  await tap('hide-shift')
  await page.waitForFunction(() => !window.qa.game.paused)
  await show('wrapping')
  await step(1)
  assert.equal(await wings.count(), 0)
  await show('mixed')
  await resize(844, 390)
  await show('phone-mixed')
  await touchDrag('rack-peach', 'pad-1')
  assert.equal((await state()).trays[1].arrangement.paper, 'peach')
  await step(1.6)
  await reload()
  await resize(1280, 720)
  await show('ribbon')
  for (const [w, h] of sizes) {
    await resize(w, h)
    await show('ribbon-' + w)
    await checkChoices('tie', w)
  }
  const ribbon = await state()
  await touchDrag('rack-gold', 'pad-0', true)
  await tap('ticket-0')
  assert.equal(await page.textContent('#toast'), 'Золотой бант')
  await tap('ticket-1')
  assert.deepEqual(await state(), ribbon, 'asking for hints must not attach ribbons')
  assert.equal(await page.textContent('#toast'), 'Ягодный бант')
  assert.ok(await page.isVisible('#rack-gold.requested'))
  assert.ok(await page.isVisible('#rack-berry.requested'))
  for (const lane of [0, 1]) assert.ok(await bouquet(lane).locator('.bouquet-bow').isHidden())
  await carry('rack-gold', 'pad-0', 'bow-drag')
  await step(balance.counter.tieSeconds / 2)
  assert.ok(await bouquet(0).locator('.bouquet-bow').getAttribute('transform'))
  await step(balance.counter.tieSeconds / 2 + 0.16)
  await checkArt(0)
  await show('phone')
  await touchDrag('rack-berry', 'pad-1')
  await step(0.52)
  await checkArt(1)
  await reload()
  await step(0.45)
  await checkArt(0)
  await checkArt(1)
  await show('phone-ready')
  await resize(1280, 720)
  await checkArt(0)
  await checkArt(1)
  await show('ready')
  assert.deepEqual([await sample(0), await sample(1)], preview)
  const finished = await state()
  for (const [i, tray] of finished.trays.entries()) {
    assert.equal(tray.arrangement.paper, finished.tickets[i].design.paper)
    assert.equal(tray.arrangement.finish, finished.tickets[i].design.ribbon)
  }
  const before = await state()
  await drag('pad-1', 'ticket-0')
  assert.deepEqual(await state(), before)
  await step(3.1)
  await checkArt(1)
  const onTray = await bouquet(1).boundingBox()
  await drag('pad-1', 'ticket-1')
  await step(0.51)
  assert.equal((await state()).served, 3)
  await checkArt(1, true)
  const lifted = await bouquet(1, true).boundingBox()
  assert.ok(lifted.y + lifted.height / 2 < onTray.y + onTray.height / 2, 'guest lifts the bouquet')
  await checkArt(0)
  await show('sale')
  await carry('pad-0', 'register', 'checkout-drag')
  await step(0.35)
  assert.ok(await page.isHidden('#panel'))
  assert.equal((await state()).served, 4)
  await checkArt(0, true)
  assert.equal(await page.locator('.shop-front .tray-bouquet.leaving').count(), 2)
  assert.equal(await page.locator('.guest-hold [data-paw]').count(), 4)
  await show('handoff')
  // Resizing mid-handoff should keep the bouquet between the paws.
  await resize(844, 390)
  for (const lane of [0, 1]) {
    const hands = page.locator('.guest-hold[data-lane="' + lane + '"] [data-paws]')
    const grip = await hands.boundingBox()
    const flowers = await bouquet(lane, true).boundingBox()
    assert.ok(
      Math.abs(grip.x + grip.width / 2 - (flowers.x + flowers.width / 2)) < flowers.width / 3,
      'bouquet stays between paws after rotation',
    )
  }
  await step(Math.max(1.7, balance.counter.handoff + balance.counter.walkOut))
  assert.equal(await page.locator('.shop-front .tray-bouquet.leaving').count(), 0)
  assert.equal(await page.locator('.guest-hold').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Chrome',
    browser.version(),
    'matching artwork, paused folding, second tray purchase, discard, hints, rack hits, scissors, drag, hold, undo, three reloads and four handoffs passed',
  )
} finally {
  await browser?.close()
  await server.close()
}
