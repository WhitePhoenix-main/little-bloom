import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename } from 'node:path'
import { gzipSync } from 'node:zlib'
import { resolveConfig } from 'vite'
import {
  at,
  deliver,
  frame,
  journal,
  launch,
  loaded,
  press,
  release,
  releaseQuery,
  withRelease,
  wrap,
} from './lb10-offline.mjs'

const base = '/little-bloom/'
const network = { offline: false, latency: 80, downloadThroughput: 1250000, uploadThroughput: 1250000 }
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'application/javascript',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  woff: 'font/woff',
  woff2: 'font/woff2',
}
async function inspect(dir) {
  const limit = (await resolveConfig({}, 'build')).build.chunkSizeWarningLimit * 1000
  const files = new Map()
  const originals = (await readdir('src', { recursive: true })).filter((name) => name.endsWith('.webp'))
  const sizes = { dir, raw: 0, encoded: 0, images: 0, maxScript: 0, limit }
  for (const name of ['index.html', ...(await readdir(dir + '/assets')).map((file) => 'assets/' + file)]) {
    const type = name.split('.').at(-1)
    assert.ok(types[type], name + ' needs a MIME type')
    const bytes = await readFile(dir + '/' + name)
    if (type === 'js') {
      sizes.maxScript = Math.max(sizes.maxScript, bytes.length)
      assert.ok(bytes.length <= limit, name + ' exceeds the Vite warning limit')
    }
    if (type === 'webp') {
      const source = basename(name).replace(/-[\w-]{8}\.webp$/, '.webp')
      const matches = await Promise.all(
        originals.filter((path) => basename(path) === source).map((path) => readFile('src/' + path)),
      )
      assert.ok(
        matches.some((original) => bytes.equals(original)),
        'Unidentified or modified WebP ' + name,
      )
      sizes.images++
    }
    const compress = ['html', 'css', 'js', 'svg'].includes(type)
    const body = compress ? gzipSync(bytes) : bytes
    sizes.raw += bytes.length
    sizes.encoded += body.length
    files.set(base + name, {
      body,
      headers: {
        'Content-Type': types[type],
        'Content-Length': body.length,
        'Cache-Control': type === 'html' ? 'no-cache' : 'public,max-age=31536000,immutable',
        ...(compress ? { 'Content-Encoding': 'gzip' } : {}),
      },
    })
  }
  assert.ok(sizes.images > 0 && sizes.maxScript > 0)
  return { files, sizes }
}

// Capture time at the game's own ready transition. Font waits, captures,
// assertions and input below do not contribute to the cold-start measurement.
function sampleStartup() {
  new MutationObserver((_, observer) => {
    if (
      !document.querySelector('#loading')?.hidden ||
      !document.querySelector('#bloom:not([inert]) [data-page="world"]')
    )
      return
    const entries = [
      ...performance.getEntriesByType('navigation'),
      ...performance.getEntriesByType('resource'),
    ]
    window.loadSample = {
      worldMs: Math.round(performance.now()),
      bytes: entries.reduce((total, x) => total + x.encodedBodySize, 0),
      resources: entries.length,
      webp: entries.filter((x) => x.name.endsWith('.webp')).length,
      progress: Number(document.querySelector('.loading-bar')?.getAttribute('aria-valuenow')),
    }
    observer.disconnect()
  }).observe(document, {
    subtree: true,
    attributes: true,
    childList: true,
    attributeFilter: ['hidden', 'inert'],
  })
}

// Record the first interactive DOM state before launch() waits for the
// image decoders. Otherwise its extra waits can conceal an early unlock.
function sampleCounter() {
  new MutationObserver((_, observer) => {
    if (!document.querySelector('#bloom:not([inert])>.counter:not(.sb-paused)')) return
    const entries = performance.getEntriesByType('resource')
    const loaded = (id) => entries.some((r) => r.name.includes('/' + id + '-') && r.responseEnd > 0)
    window.counterSample = {
      time: performance.now(),
      room: loaded('oak-room'),
      furnishings: loaded('shop-furnishings'),
      gateClosed: document.getElementById('opening-shop')?.hidden === true,
    }
    observer.disconnect()
  }).observe(document, {
    subtree: true,
    attributes: true,
    childList: true,
    attributeFilter: ['class', 'hidden', 'inert'],
  })
}

await withRelease('web', async ({ create, dir, report }) => {
  const pages = (await readdir(release)).includes('pages')
  const { files, sizes } = await inspect(release + (pages ? '/pages' : ''))
  console.log(sizes)
  Object.assign(report, { network, sizes, samples: [] })
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname
    const file = files.get(path === base ? base + 'index.html' : path)
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, file.headers).end(file.body)
  })
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
    const entry = 'http://127.0.0.1:' + server.address().port + base
    for (let i = 0; i < 3; i++) {
      const page = await create({
        isMobile: true,
        hasTouch: true,
        viewport: { width: 844, height: 390 },
        reducedMotion: 'no-preference',
      })
      await page.route('**/*', (route) => {
        const url = route.request().url()
        if (url.startsWith(entry)) return route.continue()
        report.errors.push('Unexpected request ' + url.slice(0, 120))
        return route.abort()
      })
      page.on('response', (res) => {
        if (!res.ok()) report.errors.push(res.status() + ' ' + res.url().slice(0, 120))
      })
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', network)
      await page.addInitScript(sampleStartup)
      await page.goto(entry + releaseQuery, { waitUntil: 'commit' })
      await loaded(page)
      await at(page, 'world')
      await page.waitForFunction(
        () => window.loadSample && performance.getEntriesByName('first-contentful-paint').length,
      )
      const sample = await page.evaluate(() => ({
        ...window.loadSample,
        fcpMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
      }))
      report.samples.push(sample)
      assert.equal(sample.progress, 100)
      assert.ok(sample.fcpMs > 0 && sample.worldMs >= sample.fcpMs)
      assert.ok(sample.bytes > 0 && sample.webp > 0)
      assert.equal(await page.locator('html').getAttribute('lang'), 'ru')
      assert.equal((await journal(page)).snapshot.cleared, 0)
      if (!i) {
        await frame(page, dir, 'world')
        await page.evaluate(sampleCounter)
        await launch(page)
        await frame(page, dir, 'counter-entry')
        const entry = await page.evaluate(() => window.counterSample)
        assert.ok(entry, 'No interactive counter transition')
        report.counter = entry
        report.decorAtEntry = entry.room && entry.furnishings && entry.gateClosed
        report.decorDelayMs = report.decorAtEntry
          ? 0
          : Math.round((await page.evaluate(() => performance.now())) - entry.time)
        await frame(page, dir, 'counter')
        assert.ok(report.decorAtEntry, 'Shop became playable before the room and furnishings loaded')
        await wrap(page)
        await deliver(page, 1)
        await press(page, 'pause')
        await at(page, 'pause')
        const before = (await journal(page)).snapshot.run
        assert.equal(before.score.served, 1)
        await page.reload()
        await loaded(page)
        await at(page, 'counter')
        await page.locator('.sb-total:text-is("1/3")').waitFor()
        const after = (await journal(page)).snapshot.run
        assert.equal(after.attempt, before.attempt)
        assert.deepEqual(after.receipts, before.receipts)
        assert.equal(after.score.served, 1)
        await frame(page, dir, 'resumed-shift')
      }
      await page.close()
    }
    report.medianMs = report.samples.map((x) => x.worldMs).sort((a, b) => a - b)[1]
    console.table(report.samples)
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
