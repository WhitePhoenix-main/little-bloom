import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { finishLocation } from './finish-location.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const study = process.argv.includes('--header-study')
const dir = study ? 'qa/forest/header/' : 'qa/forest/'
await mkdir(dir, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ locale: 'ru-RU', hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.setDefaultTimeout(12000)
  const tap = (selector) => page.locator(selector).tap()
  const tick = (dt = 0) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const shot = (name) => page.screenshot({ path: dir + name + '.png', animations: 'disabled' })
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height })
    await tick()
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
  }
  await page.goto(
    'http://127.0.0.1:' + server.httpServer.address().port + '/?qa' + (study ? '&header=study' : ''),
  )
  await page.waitForSelector('#preparation.forest')
  await page.evaluate(() => document.fonts.ready)
  const steps = page.locator('.bloom-step')
  assert.equal(await steps.count(), balance.forestMap.pageSize)
  const bearAnimations = () =>
    page.locator('.forest-host').evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((a) => a.animationName)
        .sort(),
    )
  assert.deepEqual(await bearAnimations(), ['fb-blink', 'fb-breathe', 'fb-nod'])
  assert.equal(await page.locator('.fb-body').count(), 1)
  assert.equal(await page.locator('.forest-key').count(), 1)
  assert.equal(await page.locator('#forest-flowers i').count(), 0)

  // Sample the two opposite inclinations and the blink at a fixed camera.
  // The head moves, the paws and the bouquet share a single stable layer.
  await resize(1920, 1080)
  const body = page.locator('.fb-body')
  const pose = await body.boundingBox()
  const host = await page.locator('.forest-host').boundingBox()
  const clip = { x: host.x - 12, y: host.y - 16, width: host.width + 24, height: host.height + 35 }
  for (const ms of [0, 1088, 3420, 4760]) {
    await page.locator('.forest-host').evaluate((el, t) => {
      for (const anim of el.getAnimations({ subtree: true })) {
        anim.pause()
        anim.currentTime = t
      }
    }, ms)
    assert.deepEqual(await body.boundingBox(), pose)
    await page.screenshot({ path: dir + 'bear-' + ms + '.png', clip })
  }
  await page.locator('.forest-host').evaluate((el) => {
    for (const anim of el.getAnimations({ subtree: true })) anim.play()
  })

  for (const [name, w, h] of [
    ['map', 1440, 810],
    ['ref-size', 1280, 1066],
    ['wide', 844, 390],
    ['small', 568, 320],
    ['square', 740, 640],
    ['tablet', 768, 1024],
    ['tiny', 320, 568],
    ['phone', 390, 844],
  ]) {
    await resize(w, h)
    const portraitPainting = await page.locator('.forest-picture').evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth < img.naturalHeight
    })
    assert.equal(portraitPainting, w / h <= 1.5, name)
    await shot(name)
    const issues = await page.evaluate(() => {
      const bad = []
      const box = (selector) => document.querySelector(selector).getBoundingClientRect()
      const background = getComputedStyle(document.querySelector('main header')).backgroundImage
      if (!background.includes('url("data:image/webp') || !background.includes('gradient('))
        bad.push('header texture')

      const wallet = box('#wallet')
      const stars = box('#forest-stars')
      const power = box('#forest-power')
      if (
        stars.right > wallet.left ||
        wallet.right > power.left ||
        Math.abs(stars.top - wallet.top) > 1 ||
        Math.abs(power.top - wallet.top) > 1
      )
        bad.push('header resource positions')

      const left = box('#forest-profile')
      const right = box('#settings')
      let bottom = Math.max(left.bottom, right.bottom, box('main header').bottom)
      for (const [west, east] of [
        ['#forest-orders', '#open-map'],
        ['#forest-goals', '#forest-rewards'],
        ['#forest-flowers', '#forest-workshop'],
      ]) {
        const a = box(west)
        const b = box(east)
        if (
          Math.abs(a.left - left.left) > 1 ||
          Math.abs(b.right - right.right) > 1 ||
          Math.abs(a.top - b.top) > 1 ||
          Math.min(a.top, b.top) < bottom
        )
          bad.push(west + ' / ' + east + ' row')
        bottom = Math.max(a.bottom, b.bottom)
      }
      const coin = box('#wallet .coin').height
      const trophy = box('#forest-goals img').height
      for (const selector of ['#forest-stars', '#forest-power', '#forest-flowers', '#forest-rewards']) {
        const button = document.querySelector(selector)
        if (getComputedStyle(button, '::before').content !== 'none') bad.push(selector + ' backdrop')
        const { width, height } = box(selector + ' img')
        const resource = button.matches('.forest-resource')
        if (
          Math.abs(width - height) > 1 ||
          (resource ? Math.abs(height - coin) > coin * 0.1 : Math.abs(height - trophy) > 1)
        )
          bad.push(selector + ' icon size')
      }
      for (const img of document.querySelectorAll('.forest img, .forest-resource img')) {
        if (!img.complete || !img.naturalWidth) bad.push('missing image in ' + img.parentElement.id)
      }
      for (const button of document.querySelectorAll('.forest-dock button')) {
        const { width, height } = button.getBoundingClientRect()
        if (Math.abs(width - height) > 1 || width < 35) bad.push(button.id + ' shape')
      }
      const path = document.querySelector('.forest-route path')
      for (const button of document.querySelectorAll('.bloom-step')) {
        const rect = button.getBoundingClientRect()
        const pos = new DOMPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        const point = pos.matrixTransform(path.getScreenCTM().inverse())
        if (!path.isPointInStroke(point)) bad.push('off route ' + button.dataset.stage)
      }
      const elements = document.querySelectorAll('#preparation button, main header button, #settings')
      for (const el of elements) {
        const r = el.getBoundingClientRect()
        if (!r.width || el.disabled) continue
        if (
          r.left < -1 ||
          r.right > innerWidth + 1 ||
          r.top < -1 ||
          r.bottom > innerHeight + 1 ||
          !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        )
          bad.push(el.id || el.className)
      }
      const labels = Array.from(
        document.querySelectorAll(
          '.forest-dock button, .forest-sides button, header .forest-resource, #wallet, #open-map, #settings',
        ),
        (el) => el.getBoundingClientRect(),
      )
      for (const [index, a] of labels.entries()) {
        for (const b of labels.slice(index + 1)) {
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            bad.push('overlap')
        }
      }
      return bad
    })
    assert.deepEqual(issues, [], name)
  }

  // All shortcuts are usable on a portrait screen, even before the first sale.
  assert.equal(await page.innerText('#forest-stars b'), '0')
  assert.equal(await page.innerText('#forest-power b'), '0')
  assert.ok(await page.isHidden('#forest-rewards b'))
  await page.focus('#forest-profile')
  await page.keyboard.press('Enter')
  assert.ok(await page.isVisible('#close:focus'))
  await page.keyboard.press('Escape')
  assert.ok(await page.isVisible('#forest-profile:focus'))
  for (const [action, name] of [
    ['profile', 'rank'],
    ['orders', 'orders'],
    ['workshop', 'improve'],
  ]) {
    await tap('#forest-' + action)
    const panel = page.locator('#panel[data-page="' + name + '"]')
    await panel.waitFor()
    await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    const rect = await panel.boundingBox()
    assert.ok(rect.x >= 0 && rect.x + rect.width <= 390 && rect.y >= 0 && rect.y + rect.height <= 844, action)
    if (name !== 'improve') await shot(name)
    await tap('#close')
  }
  for (const [action, section] of [
    ['goals', 'level'],
    ['flowers', 'album'],
    ['rewards', 'tasks'],
    ['power', 'sun'],
  ]) {
    await tap('#forest-' + action)
    assert.ok(await page.isVisible('#florist-book[data-section="' + section + '"]'), action)
    await tap('#book-close')
  }
  await tap('#forest-stars')
  assert.ok(await page.isVisible('#shop-map'))
  await tap('#close-map')
  await tap('#wallet')
  assert.ok(await page.isVisible('#vault'))
  await tap('#dismiss')
  await tap('#forest-stock-open')
  await shot('stock')
  assert.ok(await page.isVisible('#plan-basket'))
  await tick(30)
  assert.equal(await page.locator('.plan-row.stocked').count(), 1)
  await page.keyboard.press('Escape')
  assert.ok(await page.isHidden('#forest-stock'))
  assert.match(await page.innerText('#forest-stock-open'), /✓/)

  // A swipe starting on the building must not accidentally open goals.
  const touch = await page.context().newCDPSession(page)
  const swipe = async (x1, x2) => {
    for (let i = 0; i <= 6; i++) {
      await touch.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: Math.round(x1 + ((x2 - x1) * i) / 6), y: 365 }],
      })
    }
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    assert.equal(await page.locator('dialog[open]').count(), 0)
  }
  const first = () => steps.first().boundingBox()
  const initial = await first()
  const orders = page.locator('#forest-orders')
  const anchored = await orders.boundingBox()
  await swipe(75, 370)
  assert.ok((await first()).x > initial.x + 180)
  assert.deepEqual(await orders.boundingBox(), anchored)
  await shot('river')
  await swipe(330, 26)
  await swipe(330, 26)
  await shot('pier')
  await tap('#forest-pier')
  assert.ok(await page.isDisabled('[data-shop="1"]'))
  await tap('#close-map')
  await resize(1280, 720)
  const checkAlbum = async (count) => {
    assert.equal(await page.locator('#forest-flowers i').count(), 0)
    await tap('#forest-flowers')
    assert.ok(await page.isVisible('#florist-book[data-section="album"]'))
    assert.equal(await page.locator('#florist-book .stamp-title span').first().innerText(), count)
    await tap('#book-close')
  }
  await checkAlbum('1/3')
  await page.mouse.move(620, 305)
  await page.mouse.down()
  await page.mouse.move(800, 305, { steps: 5 })
  await page.mouse.up()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await tap('.bloom-step.later[data-stage="1"]')
  await shot('locked')
  assert.ok(await page.isHidden('#florist-book [data-action=play]'))
  await tap('#book-close')
  await tap('#plan-goals')
  await shot('goals')
  await tap('#book-close')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.deepEqual(await bearAnimations(), [])

  const levels = balance.campaign.forest.levels.length
  for (let i = 0; i < levels; i++) {
    await tap('#start-shift')
    await page.evaluate(finishLocation, true)
    await tap(i === levels - 1 ? '#free-shift' : '#next-shift')
    await tick()
    const earned = await page.evaluate((i) => window.qa.profile.shift.levelStars(i), i)
    assert.equal(await page.locator('.forest-prize').count(), 0, 'reduced motion')
    assert.ok(earned >= 1 && earned <= 3)
    assert.equal(
      await page.innerText('#forest-stars b'),
      String(await page.evaluate(() => window.qa.profile.stars(0))),
    )
    if ((i + 1) % balance.forestMap.pageSize === 0 && i !== levels - 1) await tap('#forest-prev')
    const stop = page.locator('.bloom-node.won').nth(i % balance.forestMap.pageSize)
    assert.equal(await stop.locator('.forest-rating img').count(), earned)
    assert.equal(await stop.locator('.forest-wings').count(), Number(earned === 3))
    if (i === 0) {
      assert.ok(await page.isVisible('#forest-rewards b'))
      await shot('second')
      await resize(1280, 1066)
      await shot('second-match')
      await resize(1280, 720)
      const charges = await page.evaluate(() => window.qa.profile.sunshine)
      await tap('#forest-rewards')
      await tap('[data-award="bouquets"]')
      await tap('#book-close')
      await tick()
      const bonus = charges + balance.milestones.bouquets.sun
      assert.equal(await page.innerText('#forest-power b'), String(bonus))
      await tap('#forest-power')
      await tap('#book-close')
      assert.equal(await page.evaluate(() => window.qa.profile.sunshine), bonus)
      await resize(320, 568)
      await tap('#forest-power')
      await tap('#florist-book [data-action="use"]')
      for (const elapsed of [0, 1]) {
        await tick(elapsed)
        const timer = page.locator('#forest-power b')
        assert.equal(await timer.innerText(), balance.sunshine.seconds - elapsed + 'с')
        assert.ok(await timer.evaluate((el) => el.scrollWidth <= el.clientWidth))
      }
      await shot('sun-tiny')
      await resize(1280, 720)
      await tap('#forest-stock-open')
      assert.ok(await page.isDisabled('#plan-basket'))
      await tap('#forest-close')
    }
    if (i === 3) {
      await tap('#forest-stock-open')
      assert.ok(await page.isEnabled('#plan-basket'))
      await tap('#plan-basket')
      assert.equal(
        await page.evaluate(() => window.qa.game.capacity),
        balance.shifts.basketUpgrades[0].capacity,
      )
      await tap('#forest-close')
    }
  }
  assert.equal(await page.locator('.bloom-step.won').count(), balance.forestMap.pageSize)
  assert.match(await page.textContent('#plan-title'), /Смена 1/)
  await shot('free')
  const stars = await page.locator('.forest-rating img').count()
  await resize(568, 320)
  await shot('free-small')
  await resize(1280, 720)
  await tap('#forest-pier')
  await tap('[data-shop="1"]')
  await page.waitForSelector('#preparation:not(.forest)')
  assert.ok(await page.isHidden('#forest-stars'))
  assert.ok(await orders.isHidden())
  assert.ok(await page.isVisible('#plan-basket'))
  await tap('#open-map')
  await tap('[data-shop="0"]')
  await page.waitForSelector('#preparation.forest')
  await page.reload()
  await page.waitForSelector('#preparation.forest')
  assert.equal(await page.locator('.forest-rating img').count(), stars)
  assert.equal(await page.locator('.bloom-step.won').count(), balance.forestMap.pageSize)
  await resize(390, 844)
  await tap('#settings')
  await tap('#en')
  await tap('#resume')
  await tick()
  await shot('free-en')
  const wings = await page
    .locator('.forest-wings')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))
  for (let i = 1; i < wings.length; i++) assert.ok(wings[i - 1].right < wings[i].left)
  assert.equal(await page.innerText('#prepare-garden'), 'Garden')
  assert.equal(await page.innerText('#forest-stock-open span'), 'Supplies')
  assert.equal(await page.innerText('#forest-flowers span'), 'Album')
  assert.equal(await page.innerText('#forest-workshop span'), 'Upgrades')
  assert.ok(await page.isVisible('.forest-host'))
  await tap('#plan-goals')
  assert.ok(await page.isVisible('#florist-book'))
  await tap('#book-close')
  // The badge belongs to the neighbor orders, independent of shift tickets.
  await tap('#forest-workshop')
  await tap('#upgrade-1')
  await tick()
  await checkAlbum('3/3')
  assert.ok(await page.isVisible('#forest-orders b'))
  await tap('#forest-orders')
  await page.locator('#contents .request').first().tap()
  await tick()
  assert.notEqual(await page.evaluate(() => window.qa.game.order), null)
  assert.ok(await page.isHidden('#forest-orders b'))
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    'forest map, eight viewports, shortcuts, counters, stock, swipes, goals, levels, pier, reload OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
