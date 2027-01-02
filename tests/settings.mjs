import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { pressHud } from './hud.mjs'
import { createServer } from './legacy-server.mjs'

const output = 'qa/settings'
const phone = { width: 844, height: 390 }
const landscape = { width: 568, height: 320 }
const report = {
  device: 'Настольный Chrome с сенсорной эмуляцией и DPR 3',
  checks: [],
  soundStates: [],
  issues: [],
  errors: [],
}
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser, page
const tap = (id) => pressHud(page, '#' + id, 'tap')
const stats = () => page.evaluate(() => window.qa.graphics.stats())
const current = () => page.evaluate(() => ({ time: window.qa.game.time, paused: window.qa.game.paused }))
const resume = () => page.waitForFunction(() => !window.qa.game.paused)
const text = (id) => page.locator('#' + id).innerText()
async function ready() {
  await page.waitForFunction(() => window.qa?.game && document.querySelector('#loading').hidden, null, {
    timeout: 25000,
  })
  await page.evaluate(() => document.fonts.ready)
}
async function rotate(viewport) {
  await page.setViewportSize(viewport)
  await page.waitForFunction(({ width, height }) => {
    const canvas = document.querySelector('main > canvas')
    return (
      innerWidth === width &&
      innerHeight === height &&
      Math.abs(canvas.width / canvas.height - width / height) < 0.02
    )
  }, viewport)
}

// Vertical scrolling is allowed inside short dialogs. Check that controls are
// reachable without horizontal scrolling and that the HUD does not overlap.
function layout(root) {
  const issues = []
  const visible = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'
  const name = (el) => el.id || el.className || el.tagName
  const items =
    root === 'hud'
      ? [
          ...document.querySelectorAll(
            'header button, nav button, #tickets button, #settings, #meter, #plots button, #toast',
          ),
        ].filter(visible)
      : [document.getElementById(root)]
  for (const [i, el] of items.entries()) {
    const r = el.getBoundingClientRect()
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      issues.push('outside: ' + name(el))
    for (const other of items.slice(i + 1)) {
      const b = other.getBoundingClientRect()
      if (
        Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 &&
        Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1
      )
        issues.push('overlap: ' + name(el) + ' / ' + name(other))
    }
    if (root === 'hud') continue
    for (const child of [
      el,
      ...el.querySelectorAll(
        '#contents,#options-body,.choice,.sounds,.performance,.alternatives,.vault-body,button',
      ),
    ]) {
      if (!visible(child)) continue
      if (child.scrollWidth > child.clientWidth + 2)
        issues.push('overflow: ' + name(child) + ' +' + (child.scrollWidth - child.clientWidth))
      if (
        child.scrollHeight > child.clientHeight + 3 &&
        ['hidden', 'clip'].includes(getComputedStyle(child).overflowY)
      )
        issues.push('cut: ' + name(child))
    }
  }
  return { width: innerWidth, height: innerHeight, issues }
}
async function check(name, root = 'hud') {
  if (root === 'panel')
    await page.evaluate(() =>
      Promise.all(
        document
          .querySelector('#panel')
          .getAnimations()
          .map((anim) => anim.finished),
      ),
    )
  const result = await page.evaluate(layout, root)
  report.checks.push({ name, ...result })
  for (const issue of result.issues) report.issues.push(name + ' ' + issue)
  await page.screenshot({ path: output + '/' + name + '.png', scale: 'css' })
}
async function settings() {
  await tap('settings')
  await page.waitForFunction(() => document.querySelector('#options').open && window.qa.game.paused)
}
async function quality(mode) {
  await tap('quality-' + mode)
  const info = await stats()
  assert.equal(info.mode, mode)
  assert.equal(await page.locator('#quality-' + mode).getAttribute('aria-pressed'), 'true')
  return info
}
async function sounds(music, fx) {
  for (const [id, value] of [
    ['music', music],
    ['fx', fx],
  ]) {
    assert.equal(await page.locator('#' + id).getAttribute('aria-checked'), String(value))
  }
}
async function preferences() {
  await check('start-ru')
  await page.locator('#pot-0').tap()
  assert.equal(await page.evaluate(() => window.qa.game.beds[0].phase), 'growing')
  await settings()
  assert.equal(await text('prefs-title'), 'Настройки')
  const start = await current()
  await page.evaluate(() => window.qa.advance(3))
  assert.deepEqual(await current(), start)
  await check('settings-ru', 'options')
  await rotate(landscape)
  await check('settings-ru-small', 'options')
  await rotate(phone)
  await sounds(true, true)
  await tap('music')
  await sounds(false, true)
  await tap('fx')
  await sounds(false, false)
  const auto = await stats()
  const high = await quality('high')
  const eco = await quality('eco')
  assert.ok(high.pixels > auto.pixels && auto.pixels > eco.pixels)
  assert.ok(high.shadowSize > auto.shadowSize && auto.shadowSize > eco.shadowSize)
  report.graphics = { auto, high, eco }
  await tap('en')
  assert.equal(await text('prefs-title'), 'Settings')
  await tap('ru')
  assert.equal(await text('prefs-title'), 'Настройки')
  await tap('en')
  await check('settings-en', 'options')
  await rotate(landscape)
  await check('settings-en-small', 'options')
  const rotated = await stats()
  if (!(await text('reading')).includes(rotated.width + '×' + rotated.height))
    report.issues.push('settings-en-small stale size')
  assert.deepEqual(await current(), start)
  await tap('resume')
  await resume()
  await page.reload()
  await ready()
  assert.equal((await stats()).mode, 'eco')
  assert.equal(await page.locator('#settings').getAttribute('aria-label'), 'Settings')
  await settings()
  assert.equal(await text('prefs-title'), 'Settings')
  await sounds(false, false)
  assert.equal(await page.locator('#quality-eco').getAttribute('aria-pressed'), 'true')
  report.persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('little-bloom:settings')))
  assert.deepEqual(report.persisted, { music: false, effects: false, quality: 'eco', language: 'en' })
  await tap('music')
  await tap('fx')
  await sounds(true, true)
  await quality('auto')
  await rotate({ width: 667, height: 375 })
  await check('settings-en-wide', 'options')
  await tap('prefs-close')
  await resume()
}

async function menus(location) {
  const titles =
    location === 'forest'
      ? ['Upgrades', 'Neighbors’ Orders', 'Forest Shop']
      : ['Workshop', 'Send Bouquets', 'Lakeside Pier']
  for (const [orientation, viewport] of [
    ['phone', phone],
    ['landscape', landscape],
  ]) {
    await rotate(viewport)
    const prefix = location + '-' + orientation
    await check(prefix)
    for (const [i, id] of ['improve', 'orders', 'rank'].entries()) {
      await tap(id)
      assert.equal(await page.locator('#panel h2').innerText(), titles[i])
      assert.doesNotMatch(await text('panel'), /[а-яё]/i)
      await check(prefix + '-' + id, 'panel')
      await tap('close')
    }
    await tap('wallet')
    await page.locator('#vault').waitFor({ state: 'visible' })
    assert.doesNotMatch(await text('vault'), /[а-яё]/i)
    await check(prefix + '-save', 'vault')
    await tap('dismiss')
    await resume()
  }
}

async function measurement() {
  await rotate(phone)
  await settings()
  await page.evaluate(() => window.qa.live(true))
  await tap('measure')
  await resume()
  await page.waitForFunction(() => document.querySelector('#meter').textContent.includes('FPS'))
  const start = await current()
  const began = Date.now()
  await page.waitForFunction((time) => window.qa.game.time > 1.3 + time, start.time)
  await check('meter-live')
  assert.equal(report.soundStates.at(-1), 'running')
  await page.setViewportSize({ width: phone.height, height: phone.width })
  await page.locator('#rotate:modal').waitFor()
  const blocked = await current()
  assert.ok(blocked.paused)
  await page.waitForTimeout(500)
  assert.deepEqual(await current(), blocked)
  assert.equal(report.soundStates.at(-1), 'suspended')
  await rotate(phone)
  await resume()
  await page.waitForFunction((time) => window.qa.game.time > time + 0.3, blocked.time)
  assert.equal(report.soundStates.at(-1), 'running')
  await settings()
  const paused = await current()
  const frozen = await text('meter')
  await rotate(landscape)
  // Hold a real pause in the middle of the live FPS sample.
  await page.waitForTimeout(1100)
  assert.deepEqual(await current(), paused)
  assert.equal(await text('meter'), frozen)
  await tap('resume')
  await resume()
  await page.waitForFunction(() => document.querySelector('#meter').textContent.includes('✓'), null, {
    timeout: 25000,
  })
  await page.evaluate(() => window.qa.live(false))
  const end = await current()
  const seconds = (Date.now() - began) / 1000
  await check('meter-finished')
  await settings()
  const result = await text('reading')
  const graphics = await stats()
  // Keep the two clocks even if a slow browser fails the timing assertion.
  report.measurement = {
    result,
    wallSeconds: seconds,
    simulationSeconds: end.time - start.time,
    graphics,
    pausedReading: frozen,
  }
  assert.match(result, /\d+\.\d FPS · P95 \d+\.\d ms/)
  assert.ok(result.includes(graphics.width + '×' + graphics.height + ' · auto'))
  assert.ok(seconds >= 15.8 && end.time - start.time >= 14, 'FPS measurement ended too early')
  await check('measurement-landscape', 'options')
  await rotate(phone)
  await check('measurement-phone', 'options')
  assert.equal(await text('reading'), result)
  await tap('resume')
  await resume()
}

try {
  await mkdir(output, { recursive: true })
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  report.chrome = browser.version()
  const context = await browser.newContext({
    viewport: phone,
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
    locale: 'ru-RU',
  })
  page = await context.newPage()
  page.setDefaultTimeout(7500)
  page.on('pageerror', (e) => report.errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text())
  })
  const audio = await context.newCDPSession(page)
  for (const event of ['WebAudio.contextCreated', 'WebAudio.contextChanged'])
    audio.on(event, ({ context }) => report.soundStates.push(context.contextState))
  await audio.send('WebAudio.enable')
  await page.goto(url, { timeout: 30000 })
  await ready()
  await tap('start-shift')
  await preferences()
  await menus('forest')
  // Built-in, isolated demo reaches the pier using the normal game simulation.
  await page.goto(url + '&preview=lake', { timeout: 30000 })
  await ready()
  await tap('start-shift')
  assert.equal(await page.evaluate(() => window.qa.profile.active), 'lake')
  await menus('lake')
  await measurement()
  await tap('dew')
  assert.equal(await page.evaluate(() => window.qa.profile.active), 'forest')
  await tap('orders')
  assert.doesNotMatch(await text('panel'), /[а-яё]/i)
  await check('forest-orders-unlocked', 'panel')
  assert.ok(report.soundStates.includes('running') && report.soundStates.includes('suspended'))
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.issues, [])
  report.passed = true
  console.log(report.measurement, report.soundStates)
} catch (error) {
  report.passed = false
  report.failure = error.message
  if (report.measurement) console.log(report.measurement, report.soundStates)
  throw error
} finally {
  if (page && !page.isClosed()) await page.evaluate(() => window.qa?.live(false)).catch(() => {})
  await browser?.close()
  await server.close()
  await writeFile(output + '/results.json', JSON.stringify(report, null, 2) + '\n')
}
