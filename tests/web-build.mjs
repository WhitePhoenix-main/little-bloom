import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { resolveConfig } from 'vite'
import { classicDist } from './legacy-server.mjs'

const output = 'qa/web-build/'
const dir = classicDist + '/pages/'
const base = '/little-bloom/'
const limit = (await resolveConfig({}, 'build')).build.chunkSizeWarningLimit * 1000
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'application/javascript',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff: 'font/woff',
  woff2: 'font/woff2',
}
const files = new Map()
let raw = 0,
  zipped = 0,
  images = 0
for (const name of ['index.html', ...readdirSync(dir + 'assets').map((file) => 'assets/' + file)]) {
  const type = name.split('.').at(-1)
  const bytes = readFileSync(dir + name)
  if (type === 'js') assert.ok(bytes.length <= limit, name + ' exceeds the Vite warning limit')
  if (type === 'webp') {
    const original = name.replace(/^assets\//, '').replace(/-[\w-]{8}\.webp$/, '.webp')
    assert.ok(bytes.equals(readFileSync('src/art/' + original)), 'Artwork changed: ' + original)
    images++
  }
  const compress = ['html', 'css', 'js', 'svg'].includes(type)
  const body = compress ? gzipSync(bytes) : bytes
  files.set(base + name, {
    body,
    headers: {
      'Content-Type': types[type],
      'Content-Length': body.length,
      'Cache-Control': type === 'html' ? 'no-cache' : 'public,max-age=31536000,immutable',
      ...(compress ? { 'Content-Encoding': 'gzip' } : {}),
    },
  })
  raw += bytes.length
  zipped += body.length
}
console.log({ raw, zipped, images })

// Serve only this build, with the same repository subpath and a fixed compression policy.
const server = createServer((req, res) => {
  const file = files.get(req.url === base ? base + 'index.html' : req.url)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, file.headers).end(file.body)
})
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port + base
  const samples = []
  for (let run = 0; run < 3; run++) {
    const page = await browser.newPage({
      locale: 'ru-RU',
      isMobile: true,
      hasTouch: true,
      viewport: { width: 844, height: 390 },
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (res) => {
      if (!res.ok()) errors.push(res.url())
    })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 80,
      downloadThroughput: 1250000,
      uploadThroughput: 1250000,
    })
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        if (!document.querySelector('#welcome[open]') || !document.querySelector('#loading')?.hidden) return
        const resources = performance.getEntriesByType('resource')
        window.result = {
          welcome: Math.round(performance.now()),
          fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
          bytes: [...performance.getEntriesByType('navigation'), ...resources].reduce(
            (n, r) => n + r.encodedBodySize,
            0,
          ),
          portraits: resources.filter((r) => /\/customer-(bear|bunny|leya|raccoon)-/.test(r.name)).length,
          turns: resources.filter((r) => r.name.includes('/customer-turn-')).length,
        }
        observer.disconnect()
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] })
    })
    await page.goto(url, { waitUntil: 'commit' })
    const sample = await (await page.waitForFunction(() => window.result)).jsonValue()
    samples.push(sample)
    assert.equal(sample.portraits, 4)
    assert.equal(sample.turns, 0)
    if (run === 0) {
      const shot = (name) => page.screenshot({ path: output + name + '.png' })
      await page.locator('#welcome-claim').evaluate((button) =>
        Promise.all(
          button
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations !== Infinity)
            .map((a) => a.finished),
        ),
      )
      await shot('welcome')
      await page.keyboard.press('Escape')
      await page.locator('main:not([inert])').waitFor()
      await shot('map')
      await page.locator('#start-shift').tap()
      await page.locator('.ticket:not(.approaching):not([hidden])').first().waitFor()
      const sheets = await page.locator('.counter-guest image').evaluateAll(async (nodes) => {
        const urls = nodes
          .map((node) => node.getAttribute('href'))
          .filter((url) => url.includes('/customer-'))
        await Promise.all(
          urls.map((url) => {
            const image = new Image()
            image.src = url
            return image.decode()
          }),
        )
        return urls
      })
      assert.ok(sheets.some((url) => url.includes('customer-turn-bunny-')))
      await shot('counter')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.table(samples)
} finally {
  await browser.close()
  server.close()
}
