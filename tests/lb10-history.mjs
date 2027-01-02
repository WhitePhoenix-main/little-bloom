import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { at, deliver, find, journal, launch, loaded, press, release } from './lb10-offline.mjs'

// Real cross-document history traversals, with the production HTML and assets
// served unchanged. No injected clock, saved profile, lifecycle events or SDK.
const out = 'qa/lb10/history'
const entry = '/index.html'
const walk = '/walk.html'
const control = '/control.html'
const traceKey = 'lb-history-observations'
const slots = ['little-bloom:17:a', 'little-bloom:17:b']
const lockKey = 'little-bloom:17:writer'
const report = {
  build: release,
  passed: false,
  cases: [],
  errors: [],
  blockedByLoopback: 0,
}
const types = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  woff: 'font/woff',
  woff2: 'font/woff2',
}
async function host() {
  const hasPages = (await readdir(release)).includes('pages')
  const dir = hasPages ? join(release, 'pages') : release
  const html = await readFile(join(dir, 'index.html'))
  assert.ok(!html.includes('id="portal-sdk"'), 'Use the web distribution')
  const preamble = '<!doctype html><link rel="icon" href="data:,">'
  const stock = new Map([
    [entry, html],
    [
      walk,
      Buffer.from(preamble + '<title>History</title><button id="back" onclick="history.back()">Back</button>'),
    ],
    [control, Buffer.from(preamble + '<title>Control</title><a id="leave" href="/walk.html">Go</a>')],
  ])
  for (const asset of await readdir(join(dir, 'assets'), { withFileTypes: true })) {
    if (asset.isFile()) stock.set('/assets/' + asset.name, await readFile(join(dir, 'assets', asset.name)))
  }
  // Also serve as a rejecting loopback proxy. Do not enable Playwright
  // request interception, which changes the browser's normal cache behaviour.
  const server = createServer((req, res) => {
    if (!req.url.startsWith('/') || req.headers.host !== '127.0.0.1:' + server.address().port) {
      report.blockedByLoopback++
      return res.writeHead(403).end()
    }
    const path = req.url.split('?', 1)[0]
    if (path === '/favicon.ico') return res.writeHead(204).end()
    const bytes = stock.get(path)
    if (!bytes) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': types[path.split('.').at(-1)] ?? 'application/octet-stream',
      'Content-Length': bytes.length,
      'Cache-Control': path.endsWith('.html') ? 'no-cache' : 'public, max-age=3600',
      'Content-Security-Policy': [
        "default-src 'self' data: blob:",
        "script-src 'self' 'unsafe-inline'",
        // Vite embeds the terrain worker as a blob on this local origin.
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
      ].join('; '),
    }).end(bytes)
  })
  for (const event of ['connect', 'upgrade'])
    server.on(event, (_, socket) => {
      report.blockedByLoopback++
      socket.destroy()
    })
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
  return server
}

// The same tab's sessionStorage survives a reload. The captured document
// number and the JS heap of a cached page only survive actual restoration.
function observe({ path, traceKey, slots, watchWrapping }) {
  if (top !== window || location.pathname !== path || window.historyObserved) return
  window.historyObserved = true
  const generation = 1 + Number(sessionStorage.getItem(traceKey + ':document'))
  sessionStorage.setItem(traceKey + ':document', String(generation))
  function record(event) {
    const trace = JSON.parse(sessionStorage.getItem(traceKey) ?? '[]')
    const latest = slots
      .map((key) => JSON.parse(localStorage.getItem(key)))
      .filter(Boolean)
      .sort((a, b) => b.revision - a.revision)[0]
    const bar = document.querySelector('.sb-workbar')?.style.getPropertyValue('--done')
    trace.push({
      event: event.type,
      persisted: event.persisted,
      trusted: event.isTrusted,
      generation,
      timeOrigin: performance.timeOrigin,
      at: Date.now(),
      scene: document.querySelector('#bloom>.screen:last-child')?.dataset.page,
      revision: latest?.revision,
      progress: bar ? Number(bar) : null,
    })
    sessionStorage.setItem(traceKey, JSON.stringify(trace))
    if (!watchWrapping || event.type !== 'pageshow' || !event.persisted) return
    // At pageshow the resumed document could still be waiting for its lock.
    // The first actual advance must not consume the whole time spent away.
    function firstTick() {
      const live = document.querySelector('#bloom:not([inert])>.counter:not(.sb-paused) .sb-workbar')
      if (live) {
        const progress = live.hidden ? 1 : Number(live.style.getPropertyValue('--done'))
        if (progress > Number(bar)) {
          sessionStorage.setItem(traceKey + ':resumed', String(progress))
          return
        }
      }
      requestAnimationFrame(firstTick)
    }
    requestAnimationFrame(firstTick)
  }
  window.addEventListener('pagehide', record)
  window.addEventListener('pageshow', record)
}

async function instrument(page, item) {
  const cdp = await page.context().newCDPSession(page)
  item.rejections = []
  item.navigations = []
  cdp.on('Page.backForwardCacheNotUsed', ({ notRestoredExplanations, notRestoredExplanationsTree }) => {
    item.rejections.push({ explanations: notRestoredExplanations, tree: notRestoredExplanationsTree })
  })
  cdp.on('Page.frameNavigated', ({ frame, type }) => {
    if (!frame.parentId) item.navigations.push({ url: frame.url, type })
  })
  await cdp.send('Page.enable')
  await page.addInitScript(observe, { path: item.path, traceKey, slots, watchWrapping: item.scenario === 'single' })
}

async function returnThroughHistory(page, origin, item) {
  await page.bringToFront()
  await page.locator('#back').click({ noWaitAfter: true })
  await page.waitForURL(origin + item.path, { waitUntil: 'commit' })
  await page.waitForFunction((key) => {
    const events = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    return events.length >= 3 && events.at(-1).event === 'pageshow'
  }, traceKey)
  const info = await page.evaluate((key) => {
    const nav = performance.getEntriesByType('navigation')[0]
    const tree = (node) => node && ({
      url: node.url,
      reasons: node.reasons?.map((r) => r.reason),
      children: node.children?.map(tree),
    })
    return {
      trace: JSON.parse(sessionStorage.getItem(key)),
      navigationType: nav.type,
      reasonsSupported: 'notRestoredReasons' in nav,
      notRestoredReasons: tree(nav.notRestoredReasons) ?? null,
    }
  }, traceKey)
  Object.assign(item, info)
  assert.deepEqual(item.trace.map((event) => event.event), ['pageshow', 'pagehide', 'pageshow'])
  assert.ok(item.trace.every((e) => e.trusted), 'Lifecycle events must come from the browser')
  const [first, hidden, shown] = item.trace
  assert.equal(first.persisted, false)
  assert.equal(first.generation, hidden.generation)
  item.awayMs = shown.at - hidden.at
  if (shown.persisted) {
    assert.equal(hidden.persisted, true)
    assert.equal(shown.generation, first.generation)
    assert.equal(shown.timeOrigin, first.timeOrigin)
    item.restore = 'bfcache'
  } else {
    assert.notEqual(shown.generation, first.generation, 'Ambiguous document identity')
    assert.equal(item.navigationType, 'back_forward')
    item.restore = 'full-load'
    item.reasonReported = Boolean(item.rejections.length || item.notRestoredReasons?.reasons?.length)
  }
  console.log(item.scenario, item.restore, item.awayMs + ' ms away', item.rejections, item.notRestoredReasons)
  return { hidden, shown }
}

const pair = (page) => page.evaluate((keys) => keys.map((k) => localStorage.getItem(k)), slots)
const active = (page) => page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()

async function writer(page, count) {
  // A parked document must not keep the lock. A stale copy must not
  // reacquire it permanently when the new owner has already closed.
  await page.waitForFunction(
    async ({ key, count }) => {
      const locks = await navigator.locks.query()
      return (
        locks.held.filter((lock) => lock.name === key).length === count &&
        !locks.pending.some((lock) => lock.name === key)
      )
    },
    { key: lockKey, count },
    { timeout: 5000 },
  )
}

async function park(page, origin, item) {
  await loaded(page)
  await launch(page)
  await writer(page, 1)
  await press(page, 'stem', 'daisy.white')
  await page.locator('.sb-board.sb-filled').waitFor()
  // Trigger a normal navigation partway through the wrapping animation.
  // Watching the live progress avoids races with a fixed delay on slow PCs.
  await page.evaluate((url) => {
    function watch() {
      const bar = document.querySelector('.sb-workbar:not([hidden])')
      const progress = Number(bar?.style.getPropertyValue('--done'))
      if (progress >= 0.18 && progress < 1) location.assign(url)
      else requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
  }, origin + walk)
  await press(page, 'paper', 'cream')
  await page.waitForURL(origin + walk, { waitUntil: 'domcontentloaded' })
  await page.locator('#back').waitFor()
  const frozen = await journal(page)
  const { tray, score, attempt, receipts } = frozen.snapshot.run
  item.frozen = { revision: frozen.revision, attempt, left: tray.left, duration: tray.duration }
  assert.equal(tray.job, 'paper')
  assert.deepEqual(tray.stems, ['daisy.white'])
  assert.ok(tray.left > 0 && tray.left < tray.duration, 'Partial progress must reach the checkpoint')
  assert.equal(score.served, 0)
  assert.deepEqual(receipts, [])
  await writer(page, 0)
  await page.waitForTimeout(Math.ceil(1000 * tray.duration) + 250)
  assert.deepEqual(await journal(page), frozen, 'No progress while the game is in history')
  return frozen
}

async function sellInOtherTab(page, origin, frozen) {
  const other = await page.context().newPage()
  await other.bringToFront()
  await other.goto(origin + entry)
  await loaded(other)
  await at(other, 'counter')
  await active(other)
  await writer(other, 1)
  await deliver(other, 1)
  await press(other, 'pause')
  await at(other, 'pause')
  const sale = await journal(other)
  assert.ok(sale.revision > frozen.revision)
  assert.equal(sale.snapshot.run.attempt, frozen.snapshot.run.attempt)
  assert.equal(sale.snapshot.run.score.served, 1)
  assert.equal(sale.snapshot.run.receipts.length, 1)
  await other.close()
  await page.bringToFront()
  await writer(page, 0)
  const latest = await journal(page)
  assert.deepEqual(latest.snapshot.run.receipts, sale.snapshot.run.receipts)
  return latest
}

async function recover(page, unchanged) {
  await at(page, 'recovery')
  await page.locator('[data-save-state="conflict"]').waitFor()
  await writer(page, 0)
  for (const action of ['save-import', 'save-confirm', 'save-now', 'save-reset'])
    assert.equal(await find(page, action).count(), 0)
  assert.equal(await find(page, 'save-export').count(), 1)
  await page.keyboard.press('Escape')
  await at(page, 'recovery')
  assert.deepEqual(await pair(page), unchanged, 'Stale document wrote to a journal slot')
  await Promise.all([page.waitForEvent('load'), press(page, 'save-reload')])
  await loaded(page)
}

async function exercise(browser, origin, scenario) {
  const simple = scenario === 'control'
  const competing = scenario === 'other-tab'
  const item = { scenario, path: simple ? control : entry, ok: false }
  if (simple) report.control = item
  else report.cases.push(item)
  const context = await browser.newContext({
    locale: 'ru-RU',
    viewport: { width: 1366, height: 768 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  try {
    context.setDefaultTimeout(15000)
    context.setDefaultNavigationTimeout(30000)
    context.on('request', (req) => {
      const url = new URL(req.url())
      if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin)
        report.errors.push('Unexpected request to ' + url.origin)
    })
    context.on('response', (res) => {
      if (res.status() >= 400) report.errors.push(res.status() + ' ' + res.url().slice(0, 120))
    })
    context.on('page', (page) => {
      page.on('pageerror', (err) => report.errors.push(err.message.slice(0, 320)))
      page.on('console', (msg) => {
        if (msg.type() === 'error') report.errors.push(msg.text().slice(0, 320))
      })
    })
    const page = await context.newPage()
    await instrument(page, item)
    await page.goto(origin + item.path)
    await page.waitForFunction((key) => JSON.parse(sessionStorage.getItem(key) ?? '[]').length === 1, traceKey)
    if (simple) {
      // Distinguish a browser-wide refusal from a game-specific one.
      await page.locator('#leave').click()
      await page.waitForURL(origin + walk)
      await returnThroughHistory(page, origin, item)
      item.ok = true
      return
    }

    const frozen = await park(page, origin, item)
    const latest = competing ? await sellInOtherTab(page, origin, frozen) : frozen
    const unchanged = await pair(page)
    item.latestRevision = latest.revision
    const { hidden, shown } = await returnThroughHistory(page, origin, item)
    assert.ok(item.awayMs > item.frozen.duration * 1000)
    assert.equal(hidden.scene, 'counter')
    assert.ok(hidden.progress > 0 && hidden.progress < 1)
    assert.ok(Math.abs(hidden.progress - (1 - item.frozen.left / item.frozen.duration)) < 0.00001)
    assert.equal(shown.revision, latest.revision)
    await loaded(page)
    if (item.restore === 'bfcache') {
      if (competing) {
        await recover(page, unchanged)
        item.staleBlocked = true
      } else {
        assert.equal(shown.progress, hidden.progress, 'Wrapping advanced in history')
        const key = traceKey + ':resumed'
        await page.waitForFunction((k) => sessionStorage.getItem(k) !== null, key)
        item.firstTick = await page.evaluate((k) => Number(sessionStorage.getItem(k)), key)
        assert.ok(item.firstTick > hidden.progress && item.firstTick < 1, 'Expected a partially wrapped frame')
      }
    }
    // A full reload starts on the latest checkpoint without a stale document.
    await at(page, 'counter')
    await active(page)
    await writer(page, 1)
    if (!competing) await deliver(page, 1)
    await page.locator('.sb-total:text-is("1/3")').waitFor()
    await press(page, 'pause')
    await at(page, 'pause')
    const after = await journal(page)
    const run = after.snapshot.run
    assert.equal(run.attempt, item.frozen.attempt)
    assert.equal(run.score.served, 1)
    assert.equal(run.receipts.length, 1)
    assert.ok(after.revision > frozen.revision)
    if (competing) assert.deepEqual(run.receipts, latest.snapshot.run.receipts)
    item.result = {
      revision: after.revision,
      attempt: run.attempt,
      served: run.score.served,
      receipts: run.receipts,
    }
    item.ok = true
  } finally {
    await context.close()
  }
}

await mkdir(out, { recursive: true })
let server, browser
try {
  server = await host()
  const origin = 'http://127.0.0.1:' + server.address().port
  // launch() owns a fresh temporary profile. Each case gets fresh storage.
  browser = await chromium.launch({
    channel: process.env.LB_BROWSER ?? 'chrome',
    headless: true,
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
    args: [
      // Required by Chrome for CDP Browser.getBrowserCommandLine below.
      '--enable-automation',
      '--disable-quic',
      '--proxy-server=' + origin,
      '--proxy-bypass-list=127.0.0.1;localhost',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    ],
  })
  report.browser = browser.version()
  const session = await browser.newBrowserCDPSession()
  const { arguments: args } = await session.send('Browser.getBrowserCommandLine')
  await session.detach()
  report.bfcacheDisabled = args.some(
    (arg) =>
      arg === '--disable-back-forward-cache' ||
      (arg.startsWith('--disable-features=') && arg.split('=')[1].split(',').includes('BackForwardCache')),
  )
  assert.equal(report.bfcacheDisabled, false)
  for (const scenario of ['single', 'other-tab']) await exercise(browser, origin, scenario)
  report.restored = report.cases.filter((item) => item.restore === 'bfcache').length
  if (report.restored !== 2) await exercise(browser, origin, 'control')
  assert.deepEqual(report.errors, [])
  report.functional = true
  report.passed = report.restored === 2
  if (!report.passed) {
    console.warn('History preserved progress, but only ' + report.restored + '/2 BFCache restores were proven')
    process.exitCode = 2
  }
} catch (error) {
  report.failure = error.stack?.slice(0, 2000)
  throw error
} finally {
  try {
    await browser?.close()
  } finally {
    if (server?.listening) {
      const done = new Promise((ok) => server.close(ok))
      server.closeAllConnections()
      await done
    }
    await writeFile(out + '/results.json', JSON.stringify(report, null, 2) + '\n')
  }
}
