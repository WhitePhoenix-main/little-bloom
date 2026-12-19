import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }

const dir = 'qa/stage11/craft'
await mkdir(dir, { recursive: true })
const report = {
  passed: false,
  errors: [],
  warnings: [],
  jobs: [],
  work: 0,
  trades: 0,
  batches: 0,
  reloads: 0,
  hitTests: 0,
}
const server = await createServer({
  cacheDir: 'node_modules/.vite-craft-qa',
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
    const controls = document.querySelectorAll('#wallet,#settings,#craft button')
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
  await p.locator('#save-file').setInputFiles({ name: 'craft.json', mimeType: 'application/json', buffer })
  await p.click('#confirm-load')
  await p.waitForSelector('main.crafting')
}
async function portable(save) {
  const p = await tab({ offline: true })
  await p.goto(pathToFileURL('dist/Little-Bloom.html').href)
  await p.click('#wallet')
  await upload(p, save)
  await p.reload()
  await p.waitForSelector('main.crafting')
  assert.equal(await p.evaluate(() => typeof window.qa), 'undefined')

  assert.equal(await p.innerText('#money'), '126')
  await p.click('#craft-book')
  assert.match(await p.innerText('#craft-title'), /42\/42/)
  await shot(p, 'offline')
  await p.click('#craft-close')
  await p.click('#craft-back')
  await p.click('#mail-map')
  await p.click('#mail-craft')
  await p.waitForSelector('main.crafting')
  report.offline = true
  await p.close()
}
const rules = balance.craft
const branch = [0, 1, 1, 0, 1, 1]
const quick = (p, selector) =>
  p.evaluate((q) => {
    const b = document.querySelector(q)
    if (!b || !b.offsetWidth || b.disabled) throw Error('Missing button ' + q)
    b.click()
  }, selector)
async function enter(p, url) {
  await p.goto(url + '?qa&preview=mail')
  await ready(p)
  await p.tap('#mail-map')
  assert.equal(await p.locator('#mail-craft').count(), 0)
  await p.tap('#mail-close')
  await p.evaluate(() => {
    const m = qa.profile.mail
    for (let i = 0; i < 6; i++) {
      if (!m.select(i) || !m.hire(m.level.crew) || !m.append(m.level.solution)) throw Error('locked')
      while (m.plan.length) if (!m.sail()) throw Error('bad voyage')
    }
    document.getElementById('mail-map').click()
    document.querySelector('[data-job="5"]').click()
  })
  await tick(p)
  await shot(p, 'door')
  const old = JSON.parse((await backup(p)).toString())
  assert.equal(old.version, 5)
  await p.tap('#mail-street')
  await p.waitForSelector('main.crafting')
  await reload(p)
  assert.equal(JSON.parse((await backup(p)).toString()).version, 6)
  await hit(p)
  await shot(p, 'start')
  await p.tap('#craft-help')
  await shot(p, 'guide')
  await p.tap('#craft-close')
  await p.tap('[data-make="2"]')
  await p.tap('#craft-dialog [data-item="0"]')
  await p.tap('[data-focus="0"]')
  await p.tap('[data-make="0"]')
  await p.tap('[data-make="1"]')
  await p.tap('[data-make="2"]')
  await p.tap('#craft-give')
  await p.waitForSelector('#craft-confirm-give')
  await p.tap('#craft-close')
  await p.keyboard.press('Backspace')
  await reload(p)
  await p.tap('#craft-stock')
  await p.tap('#craft-reset')
  await p.tap('#craft-confirm-reset')
  assert.equal(await p.evaluate(() => qa.profile.craft.used), 0)
}
async function choices(p, i) {
  const fork = await p.evaluate(() => qa.profile.craft.deciding)
  if (!fork) return
  await hit(p)
  if (i === 1) {
    await shot(p, 'choice')
    await p.tap('[data-fork="1"]')
    await p.tap('[data-make="0"]')
    await p.tap('#craft-talk')
    await p.tap('#craft-rethink')
    await p.tap('#craft-talk')
    await p.tap('#craft-rethink')
    assert.deepEqual(await p.evaluate(() => qa.profile.craft.log), [0])
    await p.tap('#craft-book')
    await p.tap('[data-order="0"]')
    await p.tap('#craft-next')
    await reload(p)
  }
  await p.tap('[data-fork="' + branch[Math.floor(i / 6)] + '"]')
}
async function frames(p, i) {
  if (i === 12 || i === 41 || i === 27) {
    for (const [name, bounds] of Object.entries({
      desktop,
      portrait,
      landscape,
      mini,
      slim,
      square: { width: 700, height: 640 },
    })) {
      await size(p, bounds)
      await tick(p, 9)
      await hit(p)
      if (i === 41) await shot(p, name)
      if (i === 27 && name === 'landscape') await shot(p, 'dusk')
    }
    await size(p, portrait)
  }
  if (i === 17) {
    await p.tap('#craft-weather')
    await shot(p, 'weather')
    await p.tap('#craft-close')
    await p.tap('#craft-tip')
    await p.tap('[data-lesson="0"]')
    await p.tap('[data-lesson="1"]')
    await shot(p, 'hint')
    await p.tap('#craft-close')
  }
  if (i === 22) {
    await p.tap('#settings')
    await p.click('#en')
    await p.click('#quality-eco')
    await p.click('#prefs-close')
    await ready(p)
    for (const v of [mini, slim, landscape, desktop, portrait]) {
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
  if (i === 31) {
    await p.tap('#craft-trades')
    await shot(p, 'trade')
    await p.tap('#craft-close')
  }
  if (i === 41) {
    await p.tap('[data-item="19"]')
    await shot(p, 'theatre')
    await p.tap('#craft-dialog [data-item="18"]')
    await shot(p, 'chain')
    await p.tap('#craft-close')
  }
}
async function execute(p, i) {
  const actions = await p.evaluate(() => qa.profile.craft.hint())
  let step = 0
  while (step < actions.length) {
    const id = actions[step]
    if (id >= rules.recipes.length) {
      await quick(p, '#craft-trades')
      await quick(p, '[data-trade="' + id + '"]')
      report.trades++
      step++
    } else {
      let n = 1
      if (i >= rules.batchUnlock) while (n < rules.batchLimit && actions[step + n] === id) n++
      const station = rules.goods[rules.recipes[id][0]]
      if (i === 0) await p.tap('[data-make="' + id + '"]')
      else {
        await quick(p, '[data-station="' + station + '"]')
        if (n > 1) {
          await quick(p, '[data-batch="' + n + '"]')
          report.batches++
        }
        await quick(p, '[data-make="' + id + '"]')
      }
      step += n
      if (i === 41 && id === 19) {
        await tick(p, 6)
        await shot(p, 'work')
      }
    }
    const actual = await p.evaluate(() => qa.profile.craft.log)
    assert.deepEqual(actual, actions.slice(0, step))
    if (i === 34 && step === actions.length - 1) await reload(p)
    if (i === 0 || step === actions.length) await hit(p)
  }
  assert.ok(await p.evaluate(() => qa.profile.craft.market))
  if (i === 15) {
    await p.tap('#craft-stock')
    await shot(p, 'basket')
    await p.tap('#craft-close')
    await p.tap('#craft-back')
    await p.tap('#mail-map')
    await p.tap('#mail-craft')
    await reload(p)
  }
  await quick(p, '#craft-give')
  await tick(p, 8)
  await hit(p)
  const result = await p.evaluate(() => {
    const g = qa.profile.craft
    return {
      id: g.index + 1,
      done: g.won,
      stars: g.stars,
      hero: g.job.hero,
      branch: g.choice,
      work: g.used,
      limit: g.limit,
      market: g.market,
    }
  })
  assert.ok(result.stars === 3 && result.done)
  report.jobs.push(result)
  report.work += result.work
  if (i === 41) await shot(p, 'gift')
  if (i % 6 === 5) await reload(p)
  if (i < 41) await quick(p, '#craft-next')
}
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  report.chrome = browser.version()
  const p = await tab()
  await enter(p, server.resolvedUrls.local[0])
  const initial = await snapshot(p)
  const firstSun = await p.evaluate(() => qa.profile.sunshine)
  for (let i = 0; i < 42; i++) {
    await choices(p, i)
    await hit(p)
    await frames(p, i)
    await execute(p, i)
  }
  await size(p, desktop)
  await shot(p, 'final')
  await p.click('#craft-next')
  await shot(p, 'ending')
  await p.click('#craft-close')
  await p.click('#craft-book')
  await shot(p, 'book')
  await p.click('[data-alt="41"]')
  assert.equal(await p.evaluate(() => qa.profile.craft.choice), 0)
  await p.click('#craft-book')
  await p.click('[data-order="41"]')
  await hit(p)
  const end = await snapshot(p)
  for (const key of ['stream', 'trail', 'mail', 'forest', 'lake', 'nursery', 'sunLeft', 'claimed'])
    assert.deepEqual(end[key], initial[key])
  assert.deepEqual(end.craft.choices, branch)
  assert.equal(await p.innerText('#money'), '126')
  report.bonus = (await p.evaluate(() => qa.profile.sunshine)) - firstSun
  assert.equal(report.bonus, 6)
  const save = await backup(p)
  report.saveBytes = save.length
  assert.deepEqual(JSON.parse(save).snapshot, end)
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('save:')).length), 0)
  await p.close()
  await portable(save)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log(
    report.jobs.length,
    report.work,
    report.trades,
    report.reloads,
    report.hitTests,
    report.saveBytes,
  )
} finally {
  await writeFile(dir + '/results.json', JSON.stringify(report, null, 2) + '\n')
  await browser?.close()
  await server.close()
}
