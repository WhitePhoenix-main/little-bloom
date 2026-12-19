import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import requests from '../src/crosses.json' with { type: 'json' }
import fields from '../src/terraces.json' with { type: 'json' }

const dir = 'qa/stage11/terraces'
await mkdir(dir, { recursive: true })
const report = {
  passed: false,
  errors: [],
  warnings: [],
  fields: [],
  days: 0,
  drops: 0,
  dew: 0,
  reloads: 0,
  hitTests: 0,
}
const server = await createServer({
  cacheDir: 'node_modules/.vite-stream-qa',
  server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
})
const portrait = { width: 390, height: 844 },
  desktop = { width: 1366, height: 768 },
  landscape = { width: 844, height: 390 }
const mini = { width: 320, height: 568 },
  slim = { width: 568, height: 320 }
let browser
async function tab(options = {}) {
  const p = await browser.newPage({
    locale: 'ru-RU',
    viewport: portrait,
    hasTouch: true,
    isMobile: true,
    ...options,
  })
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text())
    if (m.type() === 'warning') report.warnings.push(m.text().slice(0, 200))
  })
  return p
}
async function ready(p) {
  await p.waitForFunction(() => window.qa?.profile && !qa.game.paused)
  await p.evaluate(() => document.fonts.ready)
}
const snapshot = (p) => p.evaluate(() => qa.profile.snapshot())
const shot = (p, name) => p.screenshot({ path: dir + '/' + name + '.png' })
async function reload(p) {
  const before = await snapshot(p)
  await p.reload()
  await ready(p)
  assert.deepEqual(await snapshot(p), before)
  report.reloads++
}
async function tick(p, count = 25) {
  await p.evaluate((count) => {
    qa.advance(count / 10)
  }, count)
}
async function size(p, viewport) {
  await p.setViewportSize(viewport)
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
}
async function hit(p) {
  const issues = await p.evaluate(() => {
    const errors = []
    const controls = document.querySelectorAll('#wallet,#settings,#terraces button')
    for (const node of controls) {
      if (!node.offsetWidth || node.closest('dialog')) continue
      const { left, right, top, bottom } = node.getBoundingClientRect()
      if (
        left < -1 ||
        right > innerWidth + 1 ||
        top < -1 ||
        bottom > innerHeight + 1 ||
        !node.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
      )
        errors.push([node.id || node.innerText, left, right, top, bottom])
    }
    return errors
  })
  assert.deepEqual(issues, [], JSON.stringify({ size: p.viewportSize(), issues }))
  report.hitTests++
}
async function backup(p) {
  await p.click('#wallet')
  const download = p.waitForEvent('download')
  await p.click('#export')
  const stream = await (await download).createReadStream(),
    parts = []
  for await (const chunk of stream) parts.push(chunk)
  await p.click('#dismiss')
  return Buffer.concat(parts)
}
async function upload(p, buffer) {
  await p.locator('#save-file').setInputFiles({ name: 'stream.json', mimeType: 'application/json', buffer })
  await p.click('#confirm-load')
  await p.waitForSelector('main.irrigating')
}
async function portable(save) {
  const p = await tab({ offline: true })
  await p.goto(pathToFileURL('dist/Little-Bloom.html').href)
  await p.click('#wallet')
  await upload(p, save)
  await p.reload()
  await p.waitForSelector('main.irrigating')
  assert.equal(await p.evaluate(() => typeof window.qa), 'undefined')

  assert.equal(await p.innerText('#money'), '90')
  await p.click('#stream-map')
  assert.match(await p.innerText('#stream-title'), /30\/30/)
  await shot(p, 'offline-map')
  await p.click('#stream-close')
  await p.click('#stream-back')
  await p.click('#to-stream')
  await p.waitForSelector('main.irrigating')
  report.offline = true
  await p.close()
}

async function start(p, url) {
  await p.goto(url + '&preview=nursery')
  await ready(p)
  await p.click('#commissions')
  assert.ok(await p.isDisabled('#map-stream'))
  await p.click('#sheet-close')
  await p.evaluate(
    (paths) => {
      const n = qa.profile.nursery
      for (const [i, path] of paths.entries()) {
        if (!n.select(i)) throw Error('Locked contract ' + i)
        for (const pair of path) if (!n.choose(pair) || !n.pollinate()) throw Error('Invalid cross')
      }
    },
    requests.slice(0, 5).map((t) => t.solution),
  )
  await p.click('#commissions')
  assert.ok(await p.isEnabled('#map-stream'))
  await p.click('[data-contract="4"]')
  await ready(p)
  const before = await backup(p)
  assert.equal(JSON.parse(before).version, 3)
  await p.tap('#to-stream')
  await ready(p)
  await p.waitForSelector('main.irrigating')
  await hit(p)
  await shot(p, 'start')
  await p.tap('#stream-help')
  await shot(p, 'help')
  await p.click('#stream-close')
  await p.tap('#stream-map')
  assert.ok(await p.isDisabled('[data-terrace="2"]'))
  await p.click('#stream-close')
}

async function controls(p) {
  const tap = (selector) => p.tap(selector)
  await tap('#forecast [data-day="1"]')
  for (let i = 0; i < 3; i++) await tap('[data-gate="1"]')
  await reload(p)
  await tap('#ledger')
  assert.equal(await p.locator('.ledger-days button').count(), 3)
  await p.click('#stream-dialog [data-day="0"]')
  for (let i = 0; i < 3; i++) await p.keyboard.press('1')
  assert.deepEqual(await p.evaluate(() => qa.profile.stream.plan.pour), [3, 0, 0])
  await tap('#flow')
  await tick(p, 6)
  await shot(p, 'water')
  const committed = await snapshot(p)
  await tap('#settings')
  assert.ok(await p.evaluate(() => qa.game.paused))
  await tick(p, 40)
  await p.click('#prefs-close')
  await ready(p)
  assert.match(await p.innerText('#flow'), /Дальше/)
  await tap('#flow')
  assert.deepEqual(await snapshot(p), committed)
  assert.match(await p.innerText('#flow'), /Полить/)
  report.pauseAndSkip = true
  await reload(p)
  assert.deepEqual(await p.evaluate(() => qa.profile.stream.plan.pour), [0, 3, 0])
  await tap('[data-gate="0"]')
  assert.ok(await p.isVisible('[data-bed="1"].at-risk'))
  await shot(p, 'at-risk')
  await p.keyboard.press('Backspace')
  assert.equal(await p.evaluate(() => qa.profile.stream.day), 0)
  await tap('#flow-clear')
  await tap('#flow')
  await shot(p, 'warning')
  await p.click('#change-flow')
  assert.equal(await p.evaluate(() => qa.profile.stream.day), 0)
  await tap('#flow')
  await p.click('#force-flow')
  await tick(p)
  await tap('#flow-hint')
  await p.click('#cancel-flow-tip')
  assert.ok(!(await p.evaluate(() => qa.profile.stream.run.helped)))
  await tap('#flow-hint')
  await shot(p, 'rewind')
  await p.click('#accept-flow-tip')
  assert.deepEqual(await p.evaluate(() => [qa.profile.stream.day, qa.profile.stream.run.helped]), [0, true])
  await tap('#stream-help')
  await p.click('#map-retry')
  await ready(p)
  await tap('#stream-back')
  await p.click('#commissions')
  await p.click('#map-stream')
  await ready(p)
  await p.click('#settings')
  await p.click('#en')
  await p.click('#prefs-close')
  await ready(p)
  assert.match(await p.innerText('#stream-map'), /Three streams/)
  await hit(p)
  await shot(p, 'english')
  await p.click('#settings')
  await p.click('#ru')
  await p.click('#prefs-close')
  await ready(p)
  report.controls = true
}

// Invoke the same DOM buttons as the player. A model mutation would bypass the
// preview, gate limits, animations and save checkpoints that the test exercises.
async function setFlow(p, index, day) {
  const expected = fields[index].solution[day]
  const actual = await p.evaluate(
    ({ index, day, expected }) => {
      const s = qa.profile.stream
      if (s.index !== index || s.day !== day || s.offset || s.ended)
        throw Error('Unexpected board ' + s.index + ' day ' + s.day)
      for (const [i, amount] of expected.pour.entries()) {
        const sel = '[data-gate="' + i + '"]'
        for (let j = 0; j < amount; j++) document.querySelector(sel).click()
      }
      for (const [i, dir] of expected.turns.entries()) {
        for (let j = 0; j < 2 && s.plan.turns[i] !== dir; j++)
          document.querySelector('[data-bed="' + i + '"]').click()
      }
      return { plan: s.plan, dew: s.preview.mist, spill: s.preview.lost }
    },
    { index, day, expected },
  )
  assert.deepEqual(actual.plan, expected)
  assert.equal(actual.spill, 0)
  report.drops += actual.plan.pour.reduce((a, b) => a + b, 0)
  report.dew += actual.dew
}

async function checkScenes(p, index, day) {
  if (index === 4 && day === 1) {
    await p.tap('#forecast [data-day="2"]')
    await p.tap('[data-gate="0"]')
    await p.tap('[data-gate="0"]')
    await reload(p)
    await shot(p, 'future')
    const future = await snapshot(p)
    await size(p, landscape)
    await hit(p)
    await size(p, portrait)
    assert.deepEqual(await snapshot(p), future)
    await p.tap('#flow-clear')
    await p.tap('#flow')
    assert.equal(await p.evaluate(() => qa.profile.stream.day), day)
  }
  if (index === 10 && day === 0) await shot(p, 'springs')
  if (index === 15 && day === 1) await shot(p, 'fog')
  if (index === 20 && day === 3) await shot(p, 'rain')
  if (index === 29 && day === 2) {
    await reload(p)
    for (const [name, bounds] of Object.entries({ mini, slim, landscape, desktop, portrait })) {
      await size(p, bounds)
      await tick(p, 1)
      await hit(p)
      await shot(p, name)
    }
    await p.tap('#ledger')
    await shot(p, 'ledger')
    await p.click('#stream-close')
    const plan = await snapshot(p)
    await p.click('#settings')
    await p.click('#en')
    await p.click('#quality-eco')
    await p.click('#prefs-close')
    await ready(p)
    for (const bounds of [mini, slim, landscape, desktop, portrait]) {
      await size(p, bounds)
      await tick(p, 1)
      await hit(p)
    }
    await shot(p, 'english-eco')
    await p.click('#settings')
    await p.click('#ru')
    await p.click('#quality-auto')
    await p.click('#prefs-close')
    await ready(p)
    assert.deepEqual(await snapshot(p), plan)
    report.futureRotationAndEco = true
    await size(p, desktop)
  }
}

try {
  await server.listen()
  const url = server.resolvedUrls.local[0] + '?qa'
  browser = await chromium.launch({ channel: 'chrome' })
  report.chrome = browser.version()
  const p = await tab()
  await start(p, url)
  const initial = await snapshot(p)
  const sun = await p.evaluate(() => qa.profile.sunshine)
  await controls(p)
  for (const [index, t] of fields.entries()) {
    if (index % 5 === 0) await size(p, [portrait, mini, landscape, desktop, slim, portrait][index / 5])
    await hit(p)
    for (const day of t.solution.keys()) {
      await setFlow(p, index, day)
      await checkScenes(p, index, day)
      await hit(p)
      const ok = await p.evaluate((d) => {
        document.querySelector('#flow').click()
        qa.advance(2.2)
        return qa.profile.stream.day === d + 1 && !qa.game.paused
      }, day)
      assert.ok(ok, 'unexpected warning on field ' + (index + 1) + ' day ' + (day + 1))
      report.days++
    }
    await hit(p)
    const result = await p.evaluate(() => {
      const s = qa.profile.stream
      return {
        id: s.index + 1,
        won: s.won,
        stars: s.stars,
        water: s.state.spent,
        days: s.day,
        regionWins: s.completed,
      }
    })
    assert.ok(result.won && result.stars === 3, JSON.stringify(result))
    report.fields.push(result)
    if ((index + 1) % 5 === 0) await reload(p)
    if (index + 1 < fields.length) await p.evaluate(() => document.querySelector('#flow-next').click())
  }
  await tick(p)
  await shot(p, 'final')
  const end = await snapshot(p)
  assert.equal(await p.innerText('#money'), '90')
  report.bonus = (await p.evaluate(() => qa.profile.sunshine)) - sun
  assert.deepEqual([report.days, report.drops, report.dew, report.bonus], [197, 386, 39, 6])
  for (const key of ['trail', 'forest', 'lake', 'nursery', 'sunLeft', 'claimed'])
    assert.deepEqual(end[key], initial[key])
  await p.click('#flow-next')
  assert.match(await p.innerText('#stream-title'), /30\/30/)
  await shot(p, 'map')
  await p.click('#stream-close')
  const save = await backup(p)
  report.saveBytes = save.length
  assert.equal(JSON.parse(save).version, 4)
  assert.deepEqual(JSON.parse(save).snapshot, end)
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('save:')).length), 0)
  await p.close()
  await portable(save)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(
    report.fields.length,
    'terraces',
    report.days,
    'days',
    report.hitTests,
    'layout checks',
    report.saveBytes,
    'save bytes',
  )
} finally {
  await writeFile(dir + '/results.json', JSON.stringify(report, null, 2) + '\n')
  await browser?.close()
  await server.close()
}
