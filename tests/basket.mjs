import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import { arrangeOrder, tieOrder } from './assemble.mjs'
import { finishLocation } from './finish-location.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/basket/'
await mkdir(dir, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ locale: 'ru-RU', hasTouch: true })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const tap = (selector) => page.locator(selector).tap()
  const step = (t) => page.evaluate((t) => window.qa.advance(t), t)
  const ready = async () => {
    await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused)
    await page.evaluate(() => document.fonts.ready)
    await step(0)
  }
  const open = async (preview = '') => {
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa' + preview)
    await ready()
  }
  const stock = () =>
    page.evaluate(() => {
      const { game, profile } = window.qa
      return {
        coins: game.coins,
        capacity: game.capacity,
        served: profile.shift.state.served,
        have: game.beds.map((_, i) => profile.shift.available(game, i)),
        ready: profile.shift.preparation(game).every((row) => row.need <= row.have),
      }
    })
  const buy = async (limit, id = '#plan-basket') => {
    const { coins, have } = await stock()
    const cost = Number(await page.getAttribute(id, 'data-price'))
    assert.ok(await page.isEnabled(id))
    await tap(id)
    const after = await stock()
    assert.equal(after.capacity, limit)
    assert.equal(after.coins, coins - cost)
    assert.deepEqual(after.have, have)
  }
  const shot = async (name, width = 1280, height = 720) => {
    await page.setViewportSize({ width, height })
    await step(0)
    await page.screenshot({ path: dir + name + '.png', animations: 'disabled' })
    const bad = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '#preparation button, .plan-board, .plan-awning, #plan-basket span, #plan-basket b, #upgrade-basket, #garden-note, #garden-stock button, #garden-note div, #garden-note small',
        ),
      ]
        .filter((el) => {
          const b = el.getBoundingClientRect()
          return (
            b.width &&
            (b.left < -1 ||
              b.right > innerWidth + 1 ||
              b.top < -1 ||
              b.bottom > innerHeight + 1 ||
              (!el.matches('.plan-board') && el.scrollWidth > el.clientWidth + 2) ||
              (el.matches('button:enabled') &&
                !document.querySelector('#panel:not([hidden])') &&
                !el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))))
          )
        })
        .map((el) => el.id || el.className || el.textContent),
    )
    if (bad.length) errors.push({ name, bad })
    if ((await page.isVisible('#garden-note.for-shift')) && (await page.isVisible('#sun-time'))) {
      const note = await page.locator('#garden-note').boundingBox()
      const sun = await page.locator('#sun-time').boundingBox()
      assert.ok(note.y >= sun.y + sun.height || note.x + note.width <= sun.x, 'sun covers ' + name)
    }
  }
  const finish = async () => {
    await tap('#start-shift')
    await page.evaluate(finishLocation, true)
    await tap('#next-shift')
  }

  await open()
  assert.ok(await page.isDisabled('#plan-basket'))
  // Level seven is the first plan that exceeds the starter capacity.
  for (let level = 1; level < 7; level++) await finish()
  await step(60)
  assert.ok(!(await stock()).ready)
  await shot('forest-full')
  await tap('#prepare-garden')
  assert.ok(!(await page.textContent('#garden-note')).includes('Запас готов'))
  await tap('#improve')
  await shot('forest-shop', 844, 390)
  await buy(balance.shifts.basketUpgrades[0].capacity, '#upgrade-basket')
  await tap('#close')
  await step(60)
  assert.ok((await stock()).ready)
  await tap('#garden-note')
  await shot('forest-ready')
  const before = await stock()
  await page.reload()
  await ready()
  assert.deepEqual(await stock(), before)
  console.log('Forest paid purchase and reload OK')

  const festival = balance.campaign.shops.at(-1)
  await open('&preview=festival')
  await step(120)
  await shot('festival-limited', 844, 390)
  assert.equal(await page.locator('.plan-row.stocked').count(), 2)
  await buy(festival.basketUpgrades[0].capacity)
  assert.ok(await page.isDisabled('#plan-basket'))
  await tap('#prepare-garden')
  await step(120)
  assert.ok((await stock()).ready)
  await shot('festival-garden', 844, 390)
  await tap('#garden-note')
  await shot('festival-ready', 844, 390)
  await tap('#start-shift')
  const arrival = balance.counter.walkIn + balance.counter.turnaround + 0.1
  await step(balance.counter.walkIn + (balance.shifts.tickets - 1) * balance.counter.stagger + 0.1)
  await shot('festival-counter')
  for (let guest = 0; guest < festival.levels[0].orders.length; guest++) {
    assert.ok(await page.isVisible('#ticket-0'), 'guest ' + guest)
    await arrangeOrder(page, tap, 0)
    await step(balance.shifts.wrapSeconds + 0.1)
    await tieOrder(page, tap, 0)
    await tap('#ticket-0')
    await step(arrival)
    assert.equal((await stock()).served, guest + 1)
  }
  await shot('festival-served')
  await tap('#next-shift')
  await shot('festival-paid', 844, 390)
  await buy(festival.basketUpgrades[1].capacity)
  await finish()
  await finish()
  await tap('#prepare-garden')
  await tap('#improve')
  await shot('festival-shop', 640, 360)
  await buy(festival.basketUpgrades[2].capacity, '#upgrade-basket')
  await tap('#close')
  await step(240)
  assert.ok((await stock()).ready)
  await shot('garden-small', 640, 360)
  await shot('garden-wide', 568, 320)
  await tap('#garden-note')
  assert.ok(await page.isDisabled('#plan-basket.done'))
  await shot('max-small', 640, 360)
  await shot('max-wide', 568, 320)
  await shot('max-plan')
  await tap('#settings')
  await tap('#en')
  await tap('#resume')
  await ready()
  await shot('max-en', 844, 390)
  console.log('Festival full shift by touch, free and paid purchases, maximum OK')

  await open('&preview=lake')
  await buy(balance.lake.capacity[1])
  await step(80)
  assert.ok((await stock()).ready)
  await shot('pier', 568, 320)
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    'basket purchases, ledger, limits, reload, counter, RU/EN and four viewports OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
