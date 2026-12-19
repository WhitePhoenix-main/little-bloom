import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import jobs from '../src/voyages.json' with { type: 'json' }

const dir = 'qa/stage11/mail'
await mkdir(dir, { recursive: true })
const report = {
  passed: false,
  errors: [],
  warnings: [],
  jobs: [],
  turns: 0,
  cost: 0,
  transfers: 0,
  reloads: 0,
  hitTests: 0,
}
const server = await createServer({
  cacheDir: 'node_modules/.vite-post-qa',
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
    const controls = document.querySelectorAll('#wallet,#settings,#mail button')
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
  await p.locator('#save-file').setInputFiles({ name: 'mail.json', mimeType: 'application/json', buffer })
  await p.click('#confirm-load')
  await p.waitForSelector('main.sailing')
}
async function portable(save) {
  const p = await tab({ offline: true })
  await p.goto(pathToFileURL('dist/Little-Bloom.html').href)
  await p.click('#wallet')
  await upload(p, save)
  await p.reload()
  await p.waitForSelector('main.sailing')
  assert.equal(await p.evaluate(() => typeof window.qa), 'undefined')

  assert.equal(await p.innerText('#money'), '72')
  await p.click('#mail-map')
  assert.match(await p.innerText('#mail-title'), /24\/24/)
  await shot(p, 'offline')
  await p.click('#mail-close')
  await p.click('#mail-back')
  await p.click('#to-mail')
  await p.waitForSelector('main.sailing')
  report.offline = true
  await p.close()
}
async function cross(p, url) {
  await p.goto(url + '&preview=terraces')
  await ready(p)
  await p.click('#stream-map')
  assert.ok(await p.isDisabled('#map-mail'))
  await p.click('#stream-close')
  await p.evaluate(() => {
    const s = qa.profile.stream
    for (let i = 0; i < 5; i++) {
      if (!s.select(i)) throw Error('locked terrace')
      for (const plan of s.level.solution) if (!s.choose(plan) || !s.pour()) throw Error('irrigation failed')
    }
    document.getElementById('stream-map').click()
    document.querySelector('[data-terrace="4"]').click()
  })
  await ready(p)
  const old = await backup(p)
  assert.equal(JSON.parse(old).version, 4)
  await shot(p, 'door')
  await p.tap('#to-mail')
  await ready(p)
  await p.waitForSelector('main.sailing')
  await hit(p)
  await shot(p, 'start')
  await p.tap('#mail-map')
  assert.ok(await p.isDisabled('[data-job="2"]'))
  await p.click('#mail-close')
  await p.tap('#mail-help')
  await shot(p, 'guide')
  await p.click('#mail-close')
}
async function controls(p) {
  const tap = (selector) => p.tap(selector)
  await tap('[data-box="0"]')
  await reload(p)
  await p.keyboard.press('1')
  await tap('[data-box="1"]')
  await tap('[data-port="3"]')
  await tap('[data-path="0"]')
  assert.equal(await p.evaluate(() => qa.profile.mail.forecast.at), 3)
  await tap('#mail-log')
  await shot(p, 'plan')
  await tap('[data-edit="1"]')
  await reload(p)
  assert.deepEqual(await p.evaluate(() => [qa.profile.mail.take, qa.profile.mail.plan.length]), [2, 1])
  await p.keyboard.press('Backspace')
  await tap('#mail-sail')
  await tick(p, 6)
  await shot(p, 'crossing')
  const underway = await snapshot(p)
  await tap('#settings')
  await tick(p, 30)
  await p.click('#prefs-close')
  await ready(p)
  assert.match(await p.innerText('#mail-sail'), /Дальше/)
  await tap('#mail-sail')
  assert.deepEqual(await snapshot(p), underway)
  await reload(p)
  assert.equal(await p.evaluate(() => qa.profile.mail.state.turn), 1)
  await tap('#mail-undo')
  await tap('#mail-wait')
  await tap('#mail-log')
  await tap('#mail-retry')
  await tap('#mail-reset')
  await tap('#mail-log')
  await tap('#mail-tip')
  await tap('[data-path="0"]')
  assert.deepEqual(await p.evaluate(() => qa.profile.mail.plan), jobs[0].solution.slice(0, 1))
  await tap('#mail-log')
  await tap('#mail-clear')
  await tap('#mail-back')
  await tap('#stream-map')
  await tap('#map-mail')
  await ready(p)
  report.controls = true
}
async function planLeg(p, leg) {
  await p.evaluate((l) => {
    const m = qa.profile.mail
    if (m.take) throw Error('Unexpected cargo')
    for (let i = 0; i < m.level.cargo.length; i++)
      if (l.take & (1 << i)) document.querySelector('[data-box="' + i + '"]').click()
    if (m.take !== l.take) throw Error('Loading failed ' + JSON.stringify(l))
    if (l.to === m.forecast.at) document.querySelector('#mail-wait').click()
    else document.querySelector('[data-port="' + l.to + '"]').click()
    if (qa.game.paused || m.plan.at(-1)?.to !== l.to) throw Error('Plan rejected ' + JSON.stringify(l))
  }, leg)
}
async function special(p, i) {
  if (i === 3) {
    await planLeg(p, jobs[i].solution[0])
    await p.tap('[data-box="1"]')
    await p.tap('#mail-tide')
    await shot(p, 'tides-first')
    assert.ok(await p.locator('.tide-grid button:disabled').count())
    await p.click('.tide-grid button[data-path="2"]')
    assert.deepEqual(await p.evaluate(() => qa.profile.mail.plan), jobs[i].solution.slice(0, 3))
    report.timetable = true
    await p.tap('#mail-log')
    await p.tap('#mail-clear')
  }
  if (i === 4) {
    await p.tap('[data-box="0"]')
    await p.tap('#mail-tide')
    await shot(p, 'risk')
    await p.click('#mail-close')
    await p.tap('[data-port="6"]')
    await shot(p, 'waves')
    await p.click('[data-path="0"]')
    assert.ok(await p.evaluate(() => qa.profile.mail.forecast.damage))
    await p.tap('#mail-crew')
    await shot(p, 'compare')
    await p.tap('[data-captain="1"]')
    assert.equal(await p.evaluate(() => qa.profile.mail.forecast.damage), 0)
    await p.tap('#mail-log')
    await p.tap('#mail-clear')
    report.crewComparison = true
  }
  if (i === 5) {
    await planLeg(p, jobs[i].solution[0])
    await p.click('#mail-crew')
    await p.click('[data-captain="1"]')
    await p.click('#mail-cancel')
    assert.equal(await p.evaluate(() => qa.profile.mail.plan.length), 1)
    await p.tap('#mail-log')
    await p.tap('#mail-clear')
  }
  if (i === 23) {
    for (const [name, bounds] of Object.entries({
      mini,
      slim,
      landscape,
      desktop,
      square: { width: 700, height: 640 },
      portrait,
    })) {
      await size(p, bounds)
      await tick(p, 1)
      await hit(p)
      await shot(p, name)
    }
    await p.tap('#mail-tide')
    await shot(p, 'tides')
    await p.click('#mail-close')
    await p.tap('#mail-hold')
    await shot(p, 'manifest')
    await p.click('#mail-close')
    await p.click('#settings')
    await p.click('#en')
    await p.click('#quality-eco')
    await p.click('#prefs-close')
    await ready(p)
    for (const bounds of [mini, slim, landscape, desktop, portrait]) {
      await size(p, bounds)
      await hit(p)
    }
    await shot(p, 'english')
    await p.click('#settings')
    await p.click('#ru')
    await p.click('#quality-auto')
    await p.click('#prefs-close')
    await ready(p)
    await size(p, desktop)
  }
}

try {
  await server.listen()
  const url = server.resolvedUrls.local[0] + '?qa'
  browser = await chromium.launch({ channel: 'chrome' })
  report.chrome = browser.version()
  const p = await tab()
  await cross(p, url)
  const initial = await snapshot(p)
  const sun = await p.evaluate(() => qa.profile.sunshine)
  await controls(p)
  for (const [i, v] of jobs.entries()) {
    if (i % 6 === 0) await size(p, [portrait, mini, landscape, slim][i / 6])
    await hit(p)
    await special(p, i)
    await p.evaluate((crew) => {
      document.querySelector('#mail-crew').click()
      document.querySelector('[data-captain="' + crew + '"]').click()
    }, v.crew)
    for (const [j, l] of v.solution.entries()) {
      await planLeg(p, l)
      if (i === 6 && j === 1) {
        await reload(p)
        await shot(p, 'transfer')
        assert.equal(await p.evaluate(() => qa.profile.mail.forecast.status[1]), 2)
      }
      if (i === 14 && j === 3) await shot(p, 'fjord')
      if (i === 23 && j === 7) {
        await reload(p)
        await p.click('#mail-log')
        await shot(p, 'ledger')
        await p.click('#mail-close')
        await p.click('#mail-cost')
        await shot(p, 'cost')
        await p.click('#mail-close')
      }
      await hit(p)
    }
    const before = await p.evaluate(() => qa.profile.mail.forecast)
    assert.deepEqual(
      before.status,
      v.cargo.map(() => 4),
    )
    if (i === 0) await reload(p)
    await p.evaluate(() => {
      document.querySelector('#mail-log').click()
      document.querySelector('#mail-all').click()
    })
    for (let d = 0; d < v.solution.length; d++) {
      if (i === 1 && d === 1) {
        await reload(p)
        await p.click('#mail-log')
        await p.click('#mail-all')
        d++
      }
      await tick(p, 17)
    }
    await hit(p)
    const result = await p.evaluate(() => {
      const m = qa.profile.mail
      return {
        id: m.index + 1,
        state: m.state,
        stars: m.stars,
        crew: m.crew,
        solved: m.solved,
        chapters: m.completed,
      }
    })
    assert.deepEqual(result.state, before)
    assert.equal(result.stars, 3)
    report.jobs.push(result)
    report.turns += result.state.turn
    report.cost += result.state.cost
    report.transfers += v.cargo.filter((x) => x.via).length
    if (i % 6 === 5) await reload(p)
    if (i < jobs.length - 1) await p.evaluate(() => document.querySelector('#mail-next').click())
  }
  await tick(p)
  await shot(p, 'final')
  const end = await snapshot(p)
  assert.equal(await p.innerText('#money'), '72')
  report.bonus = (await p.evaluate(() => qa.profile.sunshine)) - sun
  assert.deepEqual([report.turns, report.cost, report.transfers, report.bonus], [223, 285, 40, 4])
  for (const key of ['stream', 'trail', 'forest', 'lake', 'nursery', 'sunLeft', 'claimed'])
    assert.deepEqual(end[key], initial[key])
  await p.click('#mail-next')
  assert.match(await p.innerText('#mail-title'), /24\/24/)
  await shot(p, 'map')
  await p.click('#mail-close')
  const save = await backup(p)
  report.saveBytes = save.length
  assert.equal(JSON.parse(save).version, 5)
  assert.deepEqual(JSON.parse(save).snapshot, end)
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('save:')).length), 0)
  await p.close()
  await portable(save)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(
    report.jobs.length,
    'voyages',
    report.turns,
    'turns',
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
