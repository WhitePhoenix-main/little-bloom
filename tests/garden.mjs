import { chromium } from 'playwright-core'
import { pressHud } from './hud.mjs'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import levels from '../src/trails.json' with { type: 'json' }
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/stage11/garden'
await mkdir(dir, { recursive: true })
const report = { errors: [], warnings: [], moves: 0, fields: [], reloads: 0, passed: false }
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
const watch = (p) => {
  p.setDefaultTimeout(20000)
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text())
    if (m.type() === 'warning') report.warnings.push(m.text().slice(0, 200))
  })
}
const wait = async (p) => {
  await p.waitForFunction(() => window.qa?.profile && !qa.game.paused)
  await p.evaluate(() => document.fonts.ready)
}
const portrait = { width: 390, height: 844 },
  wide = { width: 1366, height: 768 },
  landscape = { width: 844, height: 390 }
async function size(p, viewport) {
  await p.setViewportSize(viewport)
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
}
const shot = async (p, name) => p.screenshot({ path: dir + '/' + name + '.png' })
const snap = (p) => p.evaluate(() => qa.profile.snapshot())
const tick = (p, s = 0.3) => p.evaluate((dt) => qa.advance(dt), s)
async function reload(p) {
  const before = await snap(p)
  await p.reload()
  await wait(p)
  assert.deepEqual(await snap(p), before)
  report.reloads++
}
async function backup(p) {
  await p.click('#wallet')
  const download = p.waitForEvent('download')
  await p.click('#export')
  const stream = await (await download).createReadStream(),
    parts = []
  for await (const chunk of stream) parts.push(chunk)
  await p.click('#dismiss')
  await wait(p)
  return Buffer.concat(parts)
}
async function checkHitboxes(p) {
  const issues = await p.evaluate(() => {
    const list = []
    const { cells } = qa.profile.trail.level
    for (let i = 0; i < cells.length; i++) {
      const { x, y } = qa.tile(i),
        node = document.elementFromPoint(x, y)
      if (node?.tagName !== 'CANVAS') list.push([i, x, y, node?.id])
    }
    for (const node of document.querySelectorAll('#atlas,#flight button,#settings,#wallet')) {
      if (!node.offsetWidth || node.closest('dialog')) continue
      const { left, right, top, bottom } = node.getBoundingClientRect()
      if (
        left < 0 ||
        right > innerWidth + 1 ||
        top < 0 ||
        bottom > innerHeight + 1 ||
        !node.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
      )
        list.push(node.id)
    }
    return list
  })
  assert.deepEqual(issues, [])
}
async function tap(p, i) {
  const { x, y } = await p.evaluate((i) => qa.tile(i), i)
  await p.touchscreen.tap(x, y)
  await tick(p, 0.42)
}
async function album(p, i) {
  await p.click('#atlas')
  await p.click('[data-chapter="' + Math.floor(i / balance.trails.chapterSize) + '"]')
  await p.click('[data-field="' + i + '"]')
  await wait(p)
  assert.equal(await p.evaluate(() => qa.profile.trail.index), i)
}
async function play(p, i, stop = Infinity) {
  const n = await p.evaluate(
    ({ i, stop }) => {
      const t = qa.profile.trail
      if (t.index !== i) throw Error('wrong board ' + i + ' got ' + t.index)
      let n = 0
      while (!t.won && n < stop) {
        const path = t.level.solution,
          next = path[t.path.length],
          diff = next - t.tile
        const key = diff === 1 ? 'ArrowRight' : diff === -1 ? 'ArrowLeft' : diff > 0 ? 'ArrowDown' : 'ArrowUp'
        window.dispatchEvent(new KeyboardEvent('keydown', { key }))
        if (
          t.path[t.path.indexOf(next)] !== next ||
          t.steps !== t.path.length - 1 - Number(t.path.some((i) => t.level.cells[i] === 'P'))
        )
          throw Error('blocked ' + i + ' to ' + next)
        if (++n > 40) throw Error('loop')
      }
      qa.advance(0.6)
      return n
    },
    { i, stop: Number.isFinite(stop) ? stop : 99 },
  )
  report.moves += n
}
async function portable(save) {
  const p = await browser.newPage({ offline: true, viewport: portrait, locale: 'ru-RU' })
  watch(p)
  try {
    await p.goto(pathToFileURL('dist/Little-Bloom.html').href)
    await p.click('#wallet')
    await p
      .locator('#save-file')
      .setInputFiles({ name: 'garden.json', mimeType: 'application/json', buffer: save })
    await p.click('#confirm-load')
    await p.waitForSelector('main.flying')
    await p.reload()
    await p.waitForSelector('main.flying')
    assert.equal(await p.evaluate(() => typeof window.qa), 'undefined')
    assert.equal(await p.locator('#money').innerText(), '216')
    await p.click('#atlas')
    await shot(p, 'offline-album')
    await p.click('#album-pier')
    await p.waitForSelector('main.harbor')
    await p.click('#garden-link')
    await p.waitForSelector('main.flying')
    report.offline = true
  } finally {
    await p.close()
  }
}
try {
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  browser = await chromium.launch({ channel: 'chrome' })
  report.browser = browser.version()
  const p = await browser.newPage({
    viewport: portrait,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
    locale: 'ru-RU',
  })
  watch(p)
  await p.goto(url + '&preview=lake')
  await wait(p)
  assert.ok(await p.isHidden('#garden-link'))
  await pressHud(p, '#rank')
  assert.ok(await p.isDisabled('#to-garden'))
  await p.click('#close')
  const lakeDemo = await snap(p)
  await p.goto(url + '&preview=garden')
  await wait(p)
  assert.equal(await p.evaluate(() => qa.profile.lake.stars), balance.trails.pierStars)
  const shops = await snap(p)
  assert.ok(shops.trail.active)
  await checkHitboxes(p)
  await p.click('#rules')
  assert.ok(await p.evaluate(() => qa.game.paused))
  await p.keyboard.press('ArrowRight')
  assert.deepEqual(await snap(p), shops)
  await p.click('#album-close')
  await wait(p)
  await p.click('#advice')
  await tick(p)
  await tap(p, 4)
  await reload(p)
  await tap(p, 5)
  assert.equal(await p.evaluate(() => qa.profile.trail.stars), 2)
  await p.click('#replay')
  await tick(p)
  const [a, b] = await p.evaluate(() => [qa.tile(3), qa.tile(5)])
  await p.mouse.move(a.x, a.y)
  await p.mouse.down()
  await p.mouse.move(b.x, b.y, { steps: 2 })
  await p.mouse.up()
  await tick(p, 0.45)
  assert.equal(await p.evaluate(() => qa.profile.trail.best(0)), 3)
  report.moves += 2
  await p.click('#next-flight')
  await tap(p, 1)
  await album(p, 2)
  await p.click('#atlas')
  await shot(p, 'resume')
  await p.click('#resume-field')
  await wait(p)
  assert.deepEqual(await p.evaluate(() => qa.profile.trail.path), [0, 1])
  await p.click('#rewind')
  await tap(p, 3)
  await p.click('#advice')
  assert.match(await p.locator('#flight-tip').innerText(), /Вернитесь/)
  await tap(p, 0)
  await p.click('#retry')
  await p.click('#settings')
  assert.ok(await p.isHidden('#reward'))
  await p.click('#en')
  await p.click('#resume')
  await wait(p)
  assert.match(await p.locator('#atlas').innerText(), /Daisy Meadow/)
  await shot(p, 'english')
  await p.click('#settings')
  await p.click('#ru')
  await p.click('#resume')
  await wait(p)
  await p.click('#to-pier')
  await p.waitForSelector('main.harbor')
  await shot(p, 'pier')
  await pressHud(p, '#rank')
  await p.click('#to-garden')
  await p.waitForSelector('main.flying')
  for (let i = 0; i < levels.length; i++) {
    if (i === 0) await album(p, 0)
    else if (i !== 1) {
      if ((await p.evaluate(() => qa.profile.trail.next())) === i) await p.click('#next-flight')
      else await album(p, i)
    } else await p.click('#next-flight')
    if (i % 12 === 0 || [10, 37, 59, 71].includes(i)) {
      await size(p, i % 24 === 0 ? portrait : landscape)
      await tick(p)
      await checkHitboxes(p)
      await shot(p, 'field-' + (i + 1))
    }
    if (i === 10 || i === 71) {
      await play(p, i, 5)
      await reload(p)
      for (const sizeOfView of [
        wide,
        portrait,
        landscape,
        { width: 320, height: 568 },
        { width: 568, height: 320 },
      ]) {
        await size(p, sizeOfView)
        await tick(p)
        await checkHitboxes(p)
        await shot(p, 'flight-' + (i + 1) + '-' + sizeOfView.width)
      }
    }
    if (i === 36) {
      await tap(p, 1)
      const [from, entry, back] = await p.evaluate(() => [qa.tile(1), qa.tile(2), qa.tile(0)])
      for (const point of [entry, from]) {
        await p.mouse.move(point.x, point.y)
        await p.mouse.down()
        await p.mouse.move(entry.x, entry.y)
        await p.mouse.move(back.x, back.y, { steps: 4 })
        await p.mouse.up()
        assert.deepEqual(await p.evaluate(() => qa.profile.trail.path), [0, 1, 2, 6])
        await p.keyboard.press('Backspace')
      }
      await tap(p, 2)
      assert.deepEqual(await p.evaluate(() => qa.profile.trail.path), [0, 1, 2, 6])
      await reload(p)
      await p.keyboard.press('Backspace')
      assert.deepEqual(await p.evaluate(() => qa.profile.trail.path), [0, 1])
      await p.click('#retry')
    }
    if (i === 48) {
      await p.click('#atlas')
      await p.click('[data-chapter="0"]')
      await p.click('#wear')
      assert.equal(await p.evaluate(() => qa.profile.trail.pin), 0)
      await p.click('#album-close')
      await wait(p)
    }
    if (i > 0) await play(p, i)
    const result = await p.evaluate(() => ({
      field: qa.profile.trail.index + 1,
      stars: qa.profile.trail.stars,
      steps: qa.profile.trail.steps,
      stats: qa.graphics.stats(),
    }))
    report.fields.push(result)
    assert.equal(result.stars, 3)
    if (i % 12 === 8 || i === 71) {
      await checkHitboxes(p)
      await p.waitForTimeout(820)
      await shot(p, 'win-' + (i + 1))
      await reload(p)
      assert.equal(await p.evaluate(() => qa.profile.trail.blooms), Math.floor(i / 12) + 1)
    }
  }
  assert.equal(report.moves, 997)
  assert.equal(await p.evaluate(() => qa.profile.trail.next()), -1)
  assert.equal(await p.locator('#money').innerText(), '216')
  const last = await snap(p)
  assert.deepEqual({ ...last, trail: null }, { ...shops, trail: null })
  const save = await backup(p)
  report.saveBytes = save.length
  await p.click('#atlas')
  await p.click('#album-pier')
  await p.waitForSelector('main.harbor')
  await p.click('#garden-link')
  await p.waitForSelector('main.flying')
  assert.deepEqual(await snap(p), last)
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((s) => s.includes('save:')).length), 0)
  await p.goto(url + '&preview=lake')
  await wait(p)
  assert.deepEqual(await snap(p), lakeDemo)
  await p.close()
  await portable(save)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(
    report.fields.length,
    'fields',
    report.moves,
    'moves',
    report.reloads,
    'reloads',
    report.saveBytes,
    'bytes',
  )
} catch (e) {
  report.failure = e.message.slice(0, 800)
  throw e
} finally {
  await browser?.close()
  await server.close()
  await writeFile(dir + '/results.json', JSON.stringify(report, null, 2) + '\n')
}
