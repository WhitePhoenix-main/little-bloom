import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const dir = 'qa/stage11/festival'
await mkdir(dir, { recursive: true })
const report = {
  passed: false,
  errors: [],
  warnings: [],
  shows: [],
  placements: 0,
  reloads: 0,
  hitTests: 0,
}
const server = await createServer({
  cacheDir: 'node_modules/.vite-festival-qa',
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
    const controls = document.querySelectorAll('#wallet,#settings,#festival button')
    for (const node of controls) {
      if (node.disabled || node.classList.contains('void') || !node.offsetWidth || node.closest('dialog'))
        continue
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
  await p.locator('#save-file').setInputFiles({ name: 'festival.json', mimeType: 'application/json', buffer })
  await p.click('#confirm-load')
  await p.waitForSelector('main.at-festival')
}
async function portable(save) {
  const p = await tab({ offline: true })
  await p.goto(pathToFileURL('dist/Little-Bloom.html').href)
  await p.click('#wallet')
  await upload(p, save)
  await p.reload()
  await p.waitForSelector('main.at-festival')
  assert.equal(await p.evaluate(() => typeof window.qa), 'undefined')

  assert.equal(await p.innerText('#money'), '9')
  await p.click('#fest-book')
  assert.equal(await p.locator('[data-replay]').count(), 3)
  await p.click('[data-replay="2"]')
  await p.click('#fest-free')
  await p.close()
}
const click = (p, id) => p.tap('#fest-' + id)
const views = [mini, slim, landscape, portrait, { width: 768, height: 1024 }, desktop]
const names = ['parade', 'regatta', 'ball']
async function phone(url, save) {
  const p = await tab({ deviceScaleFactor: 3 })
  const cdp = await p.context().newCDPSession(p)
  await p.goto(url + '?qa&preview=festival')
  await ready(p)
  await p.tap('#wallet')
  await upload(p, save)
  report.mobile = []
  try {
    for (const [k, name] of names.entries()) {
      await click(p, 'book')
      await p.tap('[data-replay="' + k + '"]')
      for (const mode of ['auto', 'eco']) {
        await p.evaluate((m) => qa.graphics.setQuality(m), mode)
        const cpu = mode === 'eco' ? 4 : 1
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
        const stats = await p.evaluate(async () => {
          const next = () => new Promise((r) => requestAnimationFrame(r))
          for (let i = 0; i < 8; i++) {
            await next()
            qa.advance(1 / 30)
          }
          let start = await next(),
            calls = 0,
            triangles = 0
          const samples = []
          for (let j = 0; j < 120; j++) {
            qa.advance(1 / 30)
            const data = qa.graphics.stats()
            calls = Math.max(calls, data.calls)
            triangles = Math.max(triangles, data.triangles)
            const t = await next()
            samples.push(t - start)
            start = t
          }
          samples.sort((a, b) => a - b)
          return {
            dpr: devicePixelRatio,
            ...qa.graphics.stats(),
            calls,
            triangles,
            median: +samples[59].toFixed(1),
            p95: +samples[113].toFixed(1),
          }
        })
        report.mobile.push({ name, cpu, ...stats })
        assert.ok(stats.mobile && stats.pixels < 910000 && stats.calls < 270 && stats.triangles < 640000)
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      }
      await click(p, 'free')
    }
  } finally {
    await cdp.detach()
    await p.close()
  }
}
async function check(p) {
  for (const v of views) {
    await size(p, v)
    await hit(p)
  }
  await size(p, portrait)
}
async function grow(p) {
  await p.evaluate(async () => {
    const { growPlan, pot } = await import('/src/festival-grow-logic.ts')
    const g = qa.profile.festival,
      w = g.work
    const path = growPlan(w.task, w.task.targets[0])
    const tap = (q) => {
      const b = document.querySelector(q)
      if (!b || b.disabled) throw Error('Missing ' + q + ' at ' + w.sow)
      b.click()
    }
    for (const [j, m] of path.entries()) {
      if (j > 0 && pot(m) >= 0) tap('[data-fg-pot="' + pot(m) + '"]')
      tap('[data-fg-do="' + m + '"]')
    }
    if (!g.shipment) throw Error('Incomplete flower')
  })
}
async function ship(p) {
  await p.evaluate(async () => {
    const { voyagePlan } = await import('/src/festival-voyage-rules.ts')
    const g = qa.profile.festival,
      { program: k, round: n } = g.work.task
    const path = voyagePlan(g.shipment, k === 1 ? n % 3 : -1, k === 1 ? n % 2 : -1)
    for (const m of path) {
      const b = document.querySelector('[data-fv-to="' + m + '"]')
      if (!b || b.disabled) throw Error('Invalid delivery ' + m + ' in ' + path)
      b.click()
    }
    if (!g.delivery.done) throw Error('Missing journey')
  })
}
async function props(p, k, n) {
  const key = names[k]
  await click(p, 'go')
  if (n === 2) await shot(p, key + '-sets')
  await p.tap('[data-blueprint="' + ((n + k) % 2) + '"]')
  await click(p, 'tip')
  if (n === 2) await shot(p, key + '-props')
  await p.evaluate(() => {
    const g = qa.profile.festival
    for (const id of g.studio.next()) {
      const b = document.querySelector('[data-make-fest="' + id + '"]')
      if (!b || b.disabled) throw Error('Missing recipe ' + id)
      b.click()
    }
  })
  await click(p, 'build')
  if (n === 2) {
    await check(p)
    await shot(p, key + '-rehearsal')
    await click(p, 'tip')
    await p.tap('.fs-hinted')
    await reload(p)
    await click(p, 'rewind')
  }
  await p.evaluate(() => {
    const g = qa.profile.festival
    while (g.rehearsing) {
      const b = document.querySelector('[data-fest-step="' + g.rehearsal.hint + '"]')
      if (!b || b.disabled) throw Error('Bad clue')
      const a = g.play.acts[g.act].steps.length
      b.click()
      if (g.play.acts[g.act].steps.length === a) throw Error('No step taken')
    }
  })
}
async function arrange(p) {
  return p.evaluate(async () => {
    const g = qa.profile.festival,
      { genes } = await import('/src/nursery.ts')
    if (g.program !== 1) {
      const { cells, order } = g.rating
      const seq = [],
        route = g.program === 0 ? order : [0, 8, 1, 7, 2, 6, 3, 5, 4]
      function seek() {
        const j = seq.length
        if (j === 9) return true
        for (let i = 0; i < 9; i++) {
          if (seq.includes(i)) continue
          if (g.program === 0 ? j : j % 2) {
            const [a, b, c] = genes(cells[seq[j - 1]].flower),
              [x, y, z] = genes(cells[i].flower)
            if (g.program === 0 ? a === x || b === y : b !== y || c === z) continue
          }
          seq.push(i)
          if (seek()) return true
          seq.pop()
        }
        return false
      }
      if (!seek()) throw Error('No matching order')
      for (const [i, s] of route.entries()) {
        const old = g.play.layout.indexOf(seq[i])
        if (old !== s)
          for (const slot of [old, s]) document.querySelector('[data-slot="' + slot + '"]').click()
      }
    }
    const { stars, medals, matches } = g.rating
    return { stars, medals, matches: matches.length, props: g.play.props.map((p) => p.choice) }
  })
}
async function run(p, k) {
  const key = names[k]
  await p.tap('#fest-left [data-program="' + k + '"]')
  await click(p, 'go')
  await p.tap('[data-member="' + (k % 2) + '"]')
  await p.tap('[data-member="' + (2 + Number(k === 2)) + '"]')
  await click(p, 'start')
  for (let n = 0; n < 9; n++) {
    if (n > 0) await click(p, 'go')
    if (n === 0) {
      await p.locator('[data-fg-do]').first().tap()
      await p.tap('[data-fg-hint]')
      await shot(p, key + '-nursery')
      await size(p, slim)
      const covered = await p.evaluate(() =>
        Array.from(document.querySelectorAll('.fg-stage button:enabled'))
          .filter((button) => {
            const r = button.getBoundingClientRect()
            return !button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          })
          .map((button) => button.outerHTML.slice(0, 60)),
      )
      assert.deepEqual(covered, [])
      await shot(p, key + '-compact')
      await size(p, portrait)
      await reload(p)
      await click(p, 'go')
      await click(p, 'reset')
    }
    await grow(p)
    await click(p, 'send')
    if (!n) {
      await shot(p, key + '-route')
      await p.tap('[data-fv-to="11"]')
      await reload(p)
      await click(p, 'go')
      await click(p, 'rewind')
    }
    await ship(p)
    await click(p, 'stage')
    await p.tap('[data-slot="' + n + '"]')
    report.placements++
    if (n % 3 === 2) await props(p, k, n)
  }
  const show = await arrange(p)
  assert.equal(show.stars, 3)
  report.shows.push(show)
  await check(p)
  await click(p, 'report')
  await shot(p, key + '-report')
  await click(p, 'dismiss')
  await click(p, 'collection')
  await shot(p, key + '-collection')
  await click(p, 'dismiss')
  await click(p, 'go')
  await tick(p, 56)
  await shot(p, key + '-mobile')
  await check(p)
  await size(p, desktop)
  await shot(p, key)
  await reload(p)
  await tick(p, 30)
  await click(p, 'credits')
  await check(p)
  await shot(p, key + '-credits')
  await click(p, 'free')
  console.log(key, show)
}
async function reprise(p) {
  await click(p, 'design')
  await p.tap('[data-audience="1"]')
  await p.tap('[data-accent="2"]')
  await click(p, 'close')
  await click(p, 'go')
  await tick(p, 55)
  await shot(p, 'encore')
  await click(p, 'credits')
  await reload(p)
  await click(p, 'free')
  await click(p, 'design')
  await p.tap('[data-revise="1"]')
  await p.tap('[data-blueprint="0"]')
  await p.evaluate(() => {
    const g = qa.profile.festival
    for (const n of g.studio.next()) document.querySelector('[data-make-fest="' + n + '"]').click()
  })
  await click(p, 'build')
  await reload(p)
  await p.evaluate(() => {
    const g = qa.profile.festival
    while (g.rehearsing) document.querySelector('[data-fest-step="' + g.rehearsal.hint + '"]').click()
  })
  assert.equal(await p.evaluate(() => qa.profile.festival.play.props[1].choice), 0)
  await click(p, 'collection')
  await p.tap('[data-exhibit="1"]')
  await p.tap('[data-reroute]')
  await ship(p)
  await click(p, 'stage')
  await click(p, 'go')
  await click(p, 'collection')
  await p.tap('[data-exhibit="0"]')
  await p.tap('[data-replant]')
  await click(p, 'abandon')
  await click(p, 'discard')
  await click(p, 'book')
  await p.tap('[data-replay="2"]')
  await reload(p)
  await click(p, 'free')
  await click(p, 'back')
  await p.tap('#park-book')
  await p.tap('#park-festival')
  assert.equal(await p.innerText('#money'), '9')
}
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const p = await tab()
  const url = server.resolvedUrls.local[0]
  await p.goto(url + '?qa&preview=park')
  await ready(p)
  await p.evaluate(async () => {
    const { plans } = await import('/tests/park-plans.ts')
    const g = qa.profile.park
    for (let i = 0; i < 16; i++) {
      g.select(i, 0)
      plans[i][0].forEach((f, j) => {
        if (f.kind) g.edit(j, f.kind, f.turn, f.style)
      })
      g.open()
    }
    qa.parkSync()
    qa.advance(1)
  })
  await p.tap('#park-book')
  await p.tap('#park-festival')
  await check(p)
  await shot(p, 'entry')
  await click(p, 'book')
  await shot(p, 'programmes')
  await click(p, 'dismiss')
  for (let k = 0; k < 3; k++) await run(p, k)
  await reprise(p)
  const save = await backup(p)
  report.bytes = save.byteLength
  assert.equal(JSON.parse(save).version, 8)
  const en = await tab({ locale: 'en-US', viewport: landscape })
  await en.goto(url + '?qa&preview=festival')
  await ready(en)
  await en.click('#wallet')
  await upload(en, save)
  for (const id of ['settings', 'en', 'resume']) await en.tap('#' + id)
  await check(en)
  await click(en, 'go')
  await tick(en, 55)
  await size(en, landscape)
  await shot(en, 'en')
  assert.ok((await en.innerText('#festival')).includes('Starlight Ball'))
  await en.close()
  await portable(save)
  await phone(url, save)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(report.hitTests, report.reloads, report.bytes)
} finally {
  await writeFile(dir + '/results.json', JSON.stringify(report, null, 2))
  await browser?.close()
  await server.close()
}
