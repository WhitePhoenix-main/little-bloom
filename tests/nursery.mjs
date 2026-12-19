import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import requests from '../src/crosses.json' with { type: 'json' }
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/stage11/nursery'
await mkdir(dir, { recursive: true })
const report = { passed: false, errors: [], warnings: [], orders: [], moves: 0, reloads: 0, hitTests: 0 }
const server = await createServer({
  cacheDir: 'node_modules/.vite-nursery',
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
    for (let i = 0; i < count; i++) qa.advance(0.1)
  }, count)
}
async function size(p, viewport) {
  await p.setViewportSize(viewport)
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
}
async function hit(p) {
  const issues = await p.evaluate(() => {
    const errors = []
    const controls = document.querySelectorAll('#wallet,#settings,#nursery button,#glasshouse')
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
    const tools = document.querySelector('#nursery-tools').getBoundingClientRect()
    for (const node of document.querySelectorAll('.pot-tag')) {
      const { left, top, right, bottom } = node.getBoundingClientRect()
      if (left < tools.right && right > tools.left && bottom > tools.top && top < tools.bottom)
        errors.push(['label overlaps tools', node.innerText, bottom - tools.top])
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
  await p.locator('#save-file').setInputFiles({ name: 'nursery.json', mimeType: 'application/json', buffer })
  await p.click('#confirm-load')
  await p.waitForSelector('main.breeding')
}
async function portable(save) {
  const p = await tab({ offline: true })
  await p.goto(pathToFileURL('dist/Little-Bloom.html').href)
  await p.click('#wallet')
  await upload(p, save)
  await p.reload()
  await p.waitForSelector('main.breeding')
  assert.equal(await p.evaluate(() => typeof window.qa), 'undefined')
  assert.equal(await p.innerText('#money'), '24/24')
  await p.click('#commissions')
  assert.ok((await p.innerText('#sheet-title')).includes('60/60'))
  await p.click('#sheet-close')
  await p.click('#herbarium')
  assert.equal(await p.locator('.mastered').count(), 24)
  await shot(p, 'offline-book')
  await p.click('#sheet-close')
  await p.click('#lab-back')
  await p.click('#atlas')
  await p.click('#album-pier')
  await p.waitForSelector('main.harbor')
  await p.click('#garden-link')
  await p.click('#glasshouse')
  await p.waitForSelector('main.breeding')
  report.offline = true
  await p.close()
}
async function temporary(url, save) {
  const p = await tab()
  await p.goto(url)
  await ready(p)
  await p.click('#wallet')
  await p.click('#save-now')
  const records = () =>
    p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.includes(':save:'))))
  const prior = await records()
  assert.ok(Object.keys(prior).length)
  await p.evaluate(() => {
    window.restoreWrites = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (k.includes(':save:')) throw new DOMException('Full', 'QuotaExceededError')
      return restoreWrites.call(this, k, v)
    }
  })
  await p.click('#save-now')
  await upload(p, save)
  await ready(p)
  await p.evaluate(() => {
    Storage.prototype.setItem = restoreWrites
  })
  await p.click('#lab-back')
  await p.click('#glasshouse')
  await p.click('#wallet')
  assert.ok(await p.isHidden('#save-now'))
  await p.click('#dismiss')
  assert.deepEqual(await records(), prior)
  await p.reload()
  await ready(p)
  assert.equal((await snapshot(p)).nursery, null)
  report.temporaryIsolated = true
  await p.close()
}
// Every actual campaign step below goes through the on-screen controls. The
// solver supplies the intended moves only. We also tap real screen positions
// before and after the long run, including both small landscape orientations.
async function play(p, index, from = 0, to = requests[index].solution.length) {
  const state = await p.evaluate(
    ({ index, path }) => {
      const n = qa.profile.nursery
      if (n.index !== index || n.free) throw Error('wrong order ' + n.index)
      const click = (selector) => {
        const node = document.querySelector(selector)
        if (!node || node.disabled || !node.offsetWidth)
          throw Error('unavailable ' + selector + ' for order ' + index + ' / ' + n.run.moves.length)
        node.click()
      }
      for (const [a, b, k] of path) {
        for (const [side, id] of [a, b].entries())
          if (n.pair[side] !== id) {
            click(side ? '#donor-pot' : '#base-pot')
            click('[data-parent="' + side + '"][data-id="' + id + '"]')
          }
        click('[data-gene="' + k + '"]')
        if (n.pair.join() !== [a, b, k].join() || n.issue) throw Error('pair mismatch ' + index)
        click('#pollinate')
      }
      return {
        id: index + 1,
        won: n.won,
        stars: n.stars,
        moves: n.run.moves.length,
        known: n.known.length,
        mastered: n.mastered,
        stories: n.completed,
      }
    },
    { index, path: requests[index].solution.slice(from, to) },
  )
  if (to === requests[index].solution.length) {
    assert.ok(state.won && state.stars === 3 && state.moves === to, JSON.stringify(state))
    report.orders.push(state)
    report.moves += state.moves
  }
  return state
}
try {
  await server.listen()
  const url = server.resolvedUrls.local[0] + '?qa'
  browser = await chromium.launch({ channel: 'chrome' })
  report.chrome = browser.version()
  const p = await tab()
  await p.goto(url + '&preview=garden')
  await ready(p)
  assert.ok(await p.isHidden('#glasshouse'))
  await p.click('#atlas')
  assert.ok(await p.isDisabled('#album-lab'))
  await p.click('#album-close')
  // A v2 profile earns its first garden flower by finishing nine fields.
  await p.evaluate((count) => {
    const t = qa.profile.trail
    for (let i = 0; i < count; i++) {
      t.select(i)
      for (const to of t.level.solution.slice(1)) t.move(to)
    }
  }, balance.trails.toBloom)
  await p.click('#atlas')
  await p.click('[data-field="0"]')
  await ready(p)
  assert.ok(await p.isVisible('#glasshouse'))
  const old = await backup(p)
  assert.equal(JSON.parse(old).version, 2)
  await p.tap('#glasshouse')
  await ready(p)
  const initial = await snapshot(p)
  assert.equal(initial.nursery.index, 0)
  const sun = await p.evaluate(() => qa.profile.sunshine)
  await hit(p)
  await shot(p, 'start')
  await p.tap('#donor-pot')
  await shot(p, 'samples')
  await p.tap('[data-parent="1"][data-id="13"]')
  await p.tap('[data-gene="1"]')
  await reload(p)
  await p.tap('#pollinate')
  await tick(p, 6)
  await shot(p, 'pollen')
  await tick(p, 18)
  await reload(p)
  await p.tap('#lab-undo')
  assert.equal(await p.innerText('#money'), '5/24')
  await p.tap('#lab-hint')
  await p.tap('#cancel-tip')
  assert.ok(!(await snapshot(p)).nursery.contracts[0].run.helped)
  await p.tap('#lab-hint')
  await p.tap('#accept-tip')
  await p.tap('#pollinate')
  await tick(p)
  assert.equal(await p.evaluate(() => qa.profile.nursery.stars), 2)
  await p.tap('#lab-reset')
  await p.tap('#pollinate')
  await tick(p)
  await shot(p, 'first-cross')
  await p.tap('#recent-flower')
  assert.equal(await p.innerText('#sheet-title'), 'Мак')
  await p.click('#sheet-close')
  await play(p, 0, 1)
  await p.tap('#herbarium')
  await shot(p, 'journal')
  await p.click('[data-specimen="2"]')
  await p.click('[data-formula="0"]')
  await p.click('#pollinate')
  assert.equal(await p.evaluate(() => qa.profile.nursery.recipes(2).length), 1)
  await p.click('#herbarium')
  await p.click('[data-specimen="15"]')
  await p.click('#track')
  for (let i = 0; i < 5; i++) {
    if (await p.evaluate(() => qa.profile.nursery.recipes(15).length === 2)) break
    await p.click('#lab-hint')
    await p.click('#pollinate')
  }
  assert.equal(await p.evaluate(() => qa.profile.nursery.recipes(15).length), 2)
  await tick(p)
  await reload(p)
  await p.tap('#herbarium')
  await p.click('[data-specimen="15"]')
  await shot(p, 'two-recipes')
  await p.click('#see-flower')
  await shot(p, 'specimen')
  await p.click('#close-specimen')
  await p.click('#commissions')
  await p.click('#resume-work')
  await p.tap('#lab-next')
  await size(p, mini)
  await p.click('#settings')
  await p.click('#en')
  await p.click('#prefs-close')
  await ready(p)
  assert.equal(await p.innerText('#pollinate'), 'Cross')
  await hit(p)
  await shot(p, 'english')
  await p.click('#settings')
  await p.click('#ru')
  await p.click('#prefs-close')
  await ready(p)
  for (let i = 1; i < requests.length; i++) {
    if (i === 3) {
      await play(p, i, 0, 1)
      await reload(p)
      await p.tap('#use-hybrid')
      await p.tap('#lab-undo')
    }
    if (i === 5 || i === 33) await reload(p)
    if (i === 21) await size(p, slim)
    if (i === 41) {
      await size(p, portrait)
      await p.tap('#base-pot')
      await p.click('[data-id="20"]')
      await p.tap('#donor-pot')
      await p.click('[data-id="23"]')
      await p.tap('[data-gene="1"]')
      assert.match(await p.innerText('#lab-status'), /не останется/)
      await shot(p, 'warning')
      await p.tap('#pollinate')
      assert.match(await p.innerText('#lab-status'), /Отмените/)
      await p.tap('#lab-hint')
      await p.click('#accept-tip')
      assert.equal((await snapshot(p)).nursery.contracts[i].run.moves.length, 0)
      await p.tap('#lab-help')
      await p.click('#sheet-reset')
      await ready(p)
      report.rescued = true
    }
    if (i === 42) await size(p, portrait)
    if (i === 59) {
      for (const [name, bounds] of Object.entries({ mini, slim, landscape, desktop, portrait })) {
        await size(p, bounds)
        await hit(p)
        await shot(p, name)
      }
      await p.tap('#wish-list')
      await shot(p, 'rules')
      await p.click('#sheet-close')
      await size(p, desktop)
    }
    await hit(p)
    await play(p, i)
    await hit(p)
    if (i + 1 < requests.length) await p.evaluate(() => document.querySelector('#lab-next').click())
  }
  await tick(p)
  await shot(p, 'final')
  await reload(p)
  await p.click('#commissions')
  await shot(p, 'orders')
  await p.click('#sheet-close')
  const end = await snapshot(p)
  for (const key of ['trail', 'forest', 'lake', 'sunLeft', 'claimed'])
    assert.deepEqual(end[key], initial[key])
  assert.equal(end.nursery.formulas.length, 48)
  report.bonus = (await p.evaluate(() => qa.profile.sunshine)) - sun
  assert.equal(report.bonus, 6)
  const save = await backup(p)
  report.saveBytes = save.length
  assert.equal(JSON.parse(save).version, 3)
  assert.deepEqual(JSON.parse(save).snapshot, end)
  await p.click('#lab-back')
  await p.click('#atlas')
  await p.click('#album-lab')
  await ready(p)
  assert.deepEqual(await snapshot(p), end)
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('save:')).length), 0)
  await p.close()
  await portable(save)
  await temporary(url, save)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(
    report.orders.length,
    'orders',
    report.moves,
    'crosses',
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
