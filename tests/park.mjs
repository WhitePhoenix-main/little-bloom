import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/stage11/park'
await mkdir(dir, { recursive: true })
const report = {
  passed: false,
  errors: [],
  warnings: [],
  designs: [],
  placements: 0,
  reloads: 0,
  hitTests: 0,
}
const server = await createServer({
  cacheDir: 'node_modules/.vite-park-qa',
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
    const controls = document.querySelectorAll('#wallet,#settings,#park button')
    for (const node of controls) {
      if (node.classList.contains('void') || !node.offsetWidth || node.closest('dialog')) continue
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
  await p.locator('#save-file').setInputFiles({ name: 'park.json', mimeType: 'application/json', buffer })
  await p.click('#confirm-load')
  await p.waitForSelector('main.at-park')
}
async function portable(save) {
  const p = await tab({ offline: true })
  await p.goto(pathToFileURL('dist/Little-Bloom.html').href)
  await p.click('#wallet')
  await upload(p, save)
  await p.reload()
  await p.waitForSelector('main.at-park')
  assert.equal(await p.evaluate(() => typeof window.qa), 'undefined')

  assert.equal(await p.innerText('#money'), '96')
  await p.click('#park-book')
  assert.match(await p.innerText('#park-dialog'), /32\/32/)
  await shot(p, 'offline')
  await p.click('#park-close')
  await p.click('#park-back')
  await p.click('#craft-book')
  await p.click('#craft-park')
  await p.waitForSelector('main.at-park')
  assert.equal(await p.innerText('#money'), '96')
  report.offline = true
  await p.close()
}
const click = (p, q) =>
  p.evaluate((q) => {
    const b = document.querySelector(q)
    if (!b || !b.offsetWidth || b.disabled) throw Error('Missing button ' + q)
    b.click()
  }, q)
const cell = (n) => '[data-cell="' + n + '"]'
async function enter(p, url) {
  await p.goto(url + '?qa&preview=craft')
  await ready(p)
  await p.tap('#craft-book')
  assert.equal(await p.locator('#craft-park').count(), 0)
  await p.tap('#craft-close')
  await p.evaluate((n) => {
    const g = qa.profile.craft
    for (let i = 0; i < n; i++) {
      if (!g.select(i)) throw Error('Chapter locked')
      if (g.deciding) g.choose(0)
      for (const id of g.hint()) if (!g.act(id)) throw Error('Invalid recipe')
      if (i < n - 1 && !g.deliver()) throw Error('Delivery')
    }
  }, balance.park.requiredStories * balance.craft.storySize)
  // Select the sixth order through the street map to refresh its UI.
  await p.tap('#craft-book')
  await p.tap('[data-order="5"]')
  await p.tap('#craft-give')
  await tick(p, 6)
  await shot(p, 'unlock')
  await p.tap('#craft-garden')
  await p.waitForSelector('main.at-park')
  await ready(p)
  await shot(p, 'start')
  await hit(p)
  await p.tap('#park-book')
  assert.equal(await p.locator('.park-plot button:enabled').count(), 4)
  await p.tap('#park-close')
}
async function practice(p) {
  const tap = (q) => p.tap(q)
  await tap('#park-open')
  assert.equal(await p.locator('#park-grid .missing').count(), 1)
  await tap('#park-inspect')
  const point = async (n) => {
    const { x, y, width, height } = await p.locator(cell(n)).boundingBox()
    return { x: x + width / 2, y: y + height / 2 }
  }
  const cdp = await p.context().newCDPSession(p)
  const finger = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
  await finger('touchStart', await point(22))
  // End each swipe with a short hold so Chrome does not interpret it as a fling.
  for (const n of [17, 12, 7]) {
    await p.waitForTimeout(70)
    await finger('touchMove', await point(n))
  }
  await p.waitForTimeout(180)
  await finger('touchEnd')
  assert.ok(await p.evaluate(() => qa.profile.park.score.routes))
  await tap('#park-undo')
  assert.equal(await p.evaluate(() => qa.profile.park.score.cost), 0)
  await p.keyboard.press('Control+y')
  await tap('[data-goal="beds"]')
  await tap('[data-highlight="beds"]')
  assert.ok((await p.locator('#park-grid .possible').count()) >= 3)
  await shot(p, 'highlight')
  await tap(cell(6))
  await tap('#park-inspect')
  await tap('[data-goal="hues"]')
  await tap('[data-highlight="hues"]')
  assert.equal(await p.locator('#park-grid .possible').count(), 0)
  await tap('[data-style="1"]')
  assert.ok((await p.locator('#park-grid .possible').count()) > 0)
  await tap('#park-inspect')
  await finger('touchStart', await point(6))
  await p.waitForTimeout(120)
  await finger('touchMove', await point(8))
  await p.waitForTimeout(180)
  await finger('touchEnd')
  await cdp.detach()
  assert.equal(await p.evaluate(() => qa.profile.park.cell(8).kind), 2)
  await tap('[data-style="2"]')
  await tap('[data-brush="4"]')
  await tap(cell(13))
  await tap('#park-turn')
  assert.equal(await p.locator('#park-grid .warning').count(), 1)
  await shot(p, 'access')
  await tap('#park-undo')
  await reload(p)
  assert.equal(await p.locator('#park-grid .warning').count(), 0)
  await tap('#park-client')
  await tap('.park-idea[data-brief="1"]')
  await tap('#park-drawings')
  await tap('#park-copy')
  await tap('#park-undo')
  assert.equal(await p.evaluate(() => qa.profile.park.hasWork), false)
  await tap('#park-client')
  await tap('.park-idea[data-brief="0"]')
  await tap('#park-client')
  await tap('#park-clear')
  await tap('#park-reset')
  assert.equal(await p.evaluate(() => qa.profile.park.hasWork), false)
}
async function complete(p, i, b) {
  const stats = await p.evaluate(
    async ([i, b]) => {
      const { plans } = await import('/tests/park-plans.ts')
      const g = qa.profile.park
      if (g.index !== i || g.brief !== b || g.hasWork) throw Error('Wrong plot ' + g.index + ' / ' + g.brief)
      function press(q) {
        const t = document.querySelector(q)
        if (!t || t.disabled) throw Error('Missing ' + q)
        t.click()
      }
      let placed = 0
      for (const [j, { kind, turn, style }] of plans[i][b].entries()) {
        if (!kind) continue
        press('#park-tray [data-brush="' + kind + '"]')
        press('[data-style="' + style + '"]')
        for (let k = 0; k < turn; k++) press('#park-turn')
        press('[data-cell="' + j + '"]')
        for (let k = 0; k < 3 && g.cell(j).turn !== turn; k++) press('#park-turn')
        const actual = g.cell(j)
        if (actual.kind !== kind || actual.turn !== turn || actual.style !== style)
          throw Error('Mismatch at ' + i + ' ' + b + ' ' + j)
        placed++
      }
      qa.advance(0.65)
      return { i, b, placed, stars: g.score.stars, spent: g.score.cost, budget: g.request.budget }
    },
    [i, b],
  )
  assert.equal(stats.stars, 3)
  report.designs.push(stats)
  report.placements += stats.placed
}
const views = { mini, slim, portrait, landscape, tablet: { width: 700, height: 640 }, desktop }
async function coverage(p, i, b) {
  await hit(p)
  if (i === 15 && b === 0) {
    for (const [name, v] of Object.entries(views)) {
      await size(p, v)
      await hit(p)
      await shot(p, name)
    }
    await p.tap('#park-budget')
    await shot(p, 'budget')
    await p.tap('#park-close')
    await p.tap('#settings')
    await p.click('#en')
    await p.click('#quality-eco')
    await p.click('#prefs-close')
    await ready(p)
    for (const v of Object.values(views)) {
      await size(p, v)
      await hit(p)
    }
    await shot(p, 'english')
    await p.tap('#settings')
    await p.click('#ru')
    await p.click('#quality-auto')
    await p.click('#prefs-close')
    await ready(p)
  }
  if (!b && [2, 6, 9, 15].includes(i)) {
    await size(p, desktop)
    await tick(p, 6)
    await shot(p, ['spring', 'summer', 'autumn', 'winter'][Math.floor(i / 4)])
    await p.tap('#park-walk')
    await tick(p, 18)
    await hit(p)
    await shot(p, 'walk-' + i)
    await p.tap('#park-exit-walk')
    await size(p, portrait)
  }
  if (b && i === 15) await size(p, desktop)
}
async function play(p) {
  const start = await snapshot(p)
  const sun = await p.evaluate(() => qa.profile.sunshine)
  await practice(p)
  for (let i = 0; i < 16; i++) {
    for (let b = 0; b < 2; b++) {
      if (i === 7 && !b) {
        const centre = async (n) => {
          const box = await p.locator(cell(n)).boundingBox()
          return [box.x + box.width / 2, box.y + box.height / 2]
        }
        await p.mouse.move(...(await centre(21)))
        await p.mouse.down()
        await p.mouse.move(...(await centre(27)), { steps: 12 })
        await p.mouse.up()
        assert.deepEqual(await p.evaluate(() => qa.profile.park.score.marks.bridges), [23, 26])
        await tick(p, 6)
        await shot(p, 'crossings')
        await p.keyboard.press('Control+z')
        assert.equal(await p.evaluate(() => qa.profile.park.hasWork), false)
      }
      await complete(p, i, b)
      await coverage(p, i, b)
      if (!b && i % 2 === 0) await reload(p)
      await click(p, '#park-open')
      await tick(p, 21)
      await hit(p)
      assert.equal(await p.innerText('#park-win strong'), '★★★')
      if (i === 0 && !b) {
        await shot(p, 'first-win')
        await p.tap('#park-exit-walk')
        await p.tap('[data-brush="0"]')
        const n = await p.evaluate(() => qa.profile.park.frame.cells.findIndex((f) => f.kind === 1))
        await p.tap(cell(n))
        await p.tap('#park-client')
        await p.tap('#park-restore')
        await p.tap('#park-open')
      }
      if (i === 15 && b) {
        await shot(p, 'final')
        for (const v of Object.values(views)) {
          await size(p, v)
          await hit(p)
        }
      }
      await click(p, b ? '#park-next' : '#park-other')
    }
  }
  await shot(p, 'atlas')
  await p.click('#park-close')
  await p.click('#park-exit-walk')
  await reload(p)
  const end = await snapshot(p)
  for (const key of Object.keys(start)) if (key !== 'park') assert.deepEqual(end[key], start[key], key)
  assert.equal(await p.innerText('#money'), '96')
  report.bonus = (await p.evaluate(() => qa.profile.sunshine)) - sun
  assert.equal(report.bonus, 4)
  const save = await backup(p)
  report.saveBytes = save.length
  const record = JSON.parse(save)
  assert.equal(record.version, 7)
  assert.deepEqual(record.snapshot, end)
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('save:')).length), 0)
  await p.close()
  await portable(save)
}
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const p = await tab()
  await enter(p, server.resolvedUrls.local[0])
  await play(p)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(report.designs.length, report.placements, report.reloads, report.hitTests, report.saveBytes)
} finally {
  await writeFile(dir + '/results.json', JSON.stringify(report, null, 2) + '\n')
  await browser?.close()
  await server.close()
}
