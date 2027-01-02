import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import { finishLocation } from './finish-location.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/level/'
await mkdir(dir, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    viewport: { width: 1280, height: 720 },
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  const book = page.locator('#florist-book')
  const sun = book.locator('.level-tool[data-book=sun] b')
  const charges = () => page.evaluate(() => window.qa.profile.sunshine)
  const tap = (selector) => page.locator(selector).tap()
  const action = (name) => book.locator('[data-action="' + name + '"]').tap()
  const tick = (dt = 0) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const open = async (query = '') => {
    await page.goto(url + query)
    await page.waitForSelector('.bloom-step.today')
    await page.evaluate(() => document.fonts.ready)
    await tick()
  }
  const section = async (name) => {
    assert.ok(await book.isVisible(), name)
    assert.equal(await book.getAttribute('data-section'), name)
    assert.equal(await page.evaluate(() => window.qa.game.paused), true)
    assert.ok(await page.isVisible('#book-close'))
  }
  const checkLevel = async (day) => {
    await section('level')
    const { today, goal, bonus, stars, preparing } = await page.evaluate((day) => {
      const { shift, location } = window.qa.profile
      return {
        today: shift.state.day,
        preparing: shift.preparing,
        goal: shift.goalFor(day),
        bonus: shift.bonusFor(day),
        stars: location === 0 && day < shift.state.day ? shift.levelStars(day) : 0,
      }
    }, day)
    assert.ok(preparing)
    assert.ok(await page.isVisible('#book-title'))
    const story =
      (await page.evaluate((day) => window.qa.profile.location === 0, day)) &&
      balance.campaign.forest.levels[day]
    const stats = await book.locator('.level-stat b:visible').allInnerTexts()
    assert.deepEqual(
      stats.map((s) => Number(s.match(/\d+/)?.[0])),
      story
        ? [goal, story.phases[0].tipSec, story.pressure, bonus]
        : [goal, Math.ceil(goal * balance.shifts.starTippedRatio), balance.shifts.starCombo, bonus],
    )
    const current = day === today
    assert.equal(await book.locator('[data-action=play]').isVisible(), current)
    assert.equal(await book.locator('[data-action=shop]').isVisible(), current)
    const replay = !!story && day < today
    assert.equal(await book.locator('[data-action=current]').isVisible(), !current && !replay)
    assert.equal(await book.locator('[data-action=replay]').isVisible(), replay)
    assert.equal(await book.locator('.level-tool:visible').count(), current ? 5 : 0)
    assert.equal(await book.locator('.level-result .earned:visible').count(), stars)
  }
  const checkPause = async () => {
    const clock = () => page.evaluate(() => [window.qa.game.time, window.qa.profile.sunLeft])
    const before = await clock()
    await tick(10)
    assert.deepEqual(await clock(), before)
  }
  const shot = async (name) => {
    await book.evaluate(async (dialog) => {
      await Promise.all(Array.from(dialog.querySelectorAll('img'), (img) => img.decode()))
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    await page.screenshot({
      path: dir + name + '.png',
      animations: 'disabled',
    })
    const issues = await book.evaluate((dialog) => {
      // The rewards list scrolls. Its heading and the two navigation buttons must stay accessible.
      const selectors =
        dialog.dataset.section === 'tasks'
          ? '#book-title, #book-close, #level-back'
          : '#book-title, .level-stat b, #level-tips, button'
      const bad = []
      for (const el of [dialog, ...dialog.querySelectorAll(selectors)]) {
        const r = el.getBoundingClientRect()
        if (!r.width || getComputedStyle(el).visibility === 'hidden') continue
        const id = el.id || el.dataset.action || el.dataset.book || el.textContent
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)
          bad.push('cropped ' + id)
        if (el.matches('#book-title, .level-stat b') && el.scrollWidth > el.clientWidth + 2)
          bad.push('overflow ' + id)
        if (el.matches('.level-tool') && Math.abs(r.width - r.height) > 1) bad.push('shape ' + id)
        if (
          el.matches('button:enabled') &&
          !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        )
          bad.push('blocked ' + id)
      }
      return bad
    })
    assert.deepEqual(issues, [], name)
  }
  const play = async () => {
    await action('play')
    assert.ok(await book.isHidden())
    assert.ok(await page.isVisible('main.counter #shift'))
    assert.equal(await page.evaluate(() => window.qa.game.paused || window.qa.profile.shift.preparing), false)
    assert.ok(await page.evaluate(() => window.qa.profile.shift.state.tickets.length > 0))
  }
  const finish = async (last = false) => {
    await page.evaluate(finishLocation, true)
    await tap(last ? '#free-shift' : '#next-shift')
    await tick()
  }

  await open()
  await tap('.bloom-step.today')
  for (const [name, width, height] of [
    ['reference-size', 1280, 1066],
    ['desktop', 1280, 720],
    ['phone', 844, 390],
    ['tiny', 640, 360],
    ['small', 568, 320],
    ['tablet', 1024, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await tick()
    await checkLevel(0)
    await shot(name)
  }
  await checkPause()
  assert.ok(await sun.isHidden())
  assert.ok(await book.locator('.level-tool[data-book=tasks] b').isHidden())
  const stock = await page.evaluate(() => window.qa.profile.shift.preparation(window.qa.game))
  const have = stock.reduce((total, row) => total + Math.min(row.have, row.need), 0)
  const need = stock.reduce((total, row) => total + row.need, 0)
  assert.equal(await book.locator('.level-tool[data-action=stock] b').innerText(), have + '/' + need)
  await page.setViewportSize({ width: 1280, height: 720 })
  await tap('#level-help')
  assert.ok(await page.isVisible('#level-tips'))
  await shot('help')
  await tap('#level-help')
  assert.ok(await page.isHidden('#level-tips'))
  await tap('#level-help')
  await page.keyboard.press('Escape')
  assert.ok(await page.isHidden('#level-tips'))
  await checkLevel(0)
  await tap('#book-close')

  await tap('.bloom-step.later[data-stage="1"]')
  await checkLevel(1)
  await shot('locked')
  await action('current')
  await checkLevel(0)
  await tap('.level-tool[data-book=album]')
  await section('album')
  await tap('#level-back')
  await checkLevel(0)
  await tap('.level-tool[data-book=sun]')
  await section('sun')
  await tap('#book-close')
  assert.ok(await book.isHidden())
  assert.equal(await charges(), 0)

  await page.focus('.bloom-step.today')
  await page.keyboard.press('Enter')
  await checkLevel(0)
  await page.keyboard.press('Escape')
  assert.ok(await page.isVisible('.bloom-step.today:focus'))
  for (const [command, target, close] of [
    ['stock', '#forest-stock', '#forest-close'],
    ['shop', '#panel[data-page=improve]', '#close'],
    ['garden', '#garden-note', '#garden-note'],
  ]) {
    await tap('.bloom-step.today')
    await action(command)
    assert.ok(await book.isHidden(), command)
    assert.ok(await page.isVisible(target), command)
    assert.equal(await page.evaluate(() => window.qa.game.paused), false)
    await tap(close)
  }

  await tap('.bloom-step.today')
  await play()
  await finish()
  await tap('.bloom-step.won[data-stage="0"]')
  await checkLevel(0)
  await shot('cleared')
  await tap('#book-close')
  await tap('.bloom-step.today')
  await checkLevel(1)
  await shot('available')
  const before = await charges()
  const rewards = book.locator('.level-tool[data-book=tasks] b')
  const ready = await page.evaluate(
    () => window.qa.profile.milestones().filter((a) => a.ready && !a.collected).length,
  )
  assert.equal(await rewards.innerText(), String(ready))
  await tap('.level-tool[data-book=tasks]')
  await section('tasks')
  await shot('rewards')
  await tap('[data-award=bouquets]')
  const earned = before + balance.milestones.bouquets.sun
  assert.equal(await charges(), earned)
  assert.equal(await book.locator('[data-award=bouquets]').count(), 0)
  await tap('#level-back')
  await checkLevel(1)
  if (ready === 1) assert.ok(await rewards.isHidden())
  else assert.equal(await rewards.innerText(), String(ready - 1))
  assert.equal(await sun.innerText(), String(earned))
  await tap('.level-tool[data-book=sun]')
  await section('sun')
  assert.equal(await charges(), earned)
  await action('use')
  await checkLevel(1)
  assert.equal(await charges(), earned - 1)
  assert.equal(await sun.innerText(), balance.sunshine.seconds + 'с')
  await shot('sunshine')
  await checkPause()

  const levels = balance.campaign.forest.levels.length
  for (let day = 1; day < levels; day++) {
    await play()
    await finish(day === levels - 1)
    await tap(day === levels - 1 ? '#plan-goals' : '.bloom-step.today')
    await checkLevel(day + 1)
  }
  assert.match(await page.innerText('#book-title'), /Смена\s*1/i)
  await shot('free')
  await tap('#book-close')
  await tap('#open-map')
  await tap('[data-shop="1"]')
  await tap('.bloom-step.today')
  assert.equal(await page.evaluate(() => window.qa.profile.location), 1)
  await checkLevel(0)
  await shot('pier')
  await action('stock')
  assert.ok(await page.isVisible('.plan-list:focus'))
  await tap('.bloom-step.today')
  await play()
  await finish()
  await tap('.bloom-step.won[data-stage="0"]')
  await checkLevel(0)
  await tap('#book-close')
  await tap('#settings')
  await tap('#en')
  await tap('#resume')
  await page.waitForFunction(() => !window.qa.game.paused)
  await page.setViewportSize({ width: 844, height: 390 })
  await tap('.bloom-step.today')
  await checkLevel(1)
  assert.match(await page.innerText('#book-title'), /Level\s*2/i)
  await shot('english')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 568, height: 320 })
  await open('&preview=festival')
  await tap('.bloom-step.today')
  await checkLevel(0)
  assert.deepEqual(
    await book.evaluate((node) => node.getAnimations({ subtree: true }).map((a) => a.animationName)),
    [],
  )
  await tap('#level-help')
  await shot('festival-help')
  await tap('#book-close')
  await page.setViewportSize({ width: 844, height: 390 })
  const last = page.locator('.bloom-step.later').last()
  await last.tap()
  await checkLevel(Number(await last.getAttribute('data-stage')))
  await shot('festival-last')
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    'Level dialog, six viewports, previews, commands, rewards, boost and RU/EN OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
