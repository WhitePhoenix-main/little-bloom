// Release-only. Route all requests from local files, exercise the normal
// retry button and check that the journal is untouched on every failed load.
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { at, journal, loaded, release } from './lb10-offline.mjs'

const folder = 'qa/lb10/startup/'
const origin = 'http://127.0.0.1:13891'
const base = '/little-bloom/'
const web = process.env.LB_PAGES || release
const fields = ['little-bloom:17:a', 'little-bloom:17:b']
const { storage } = JSON.parse(await readFile('tests/fixtures/lb10/earned-v17.json', 'utf8'))
const slots = fields.map((name) => storage.origins[0].localStorage.find((x) => x.name === name))
const assets = await readdir(web + '/assets')
const one = (pattern) => {
  const match = assets.filter((file) => pattern.test(file))
  assert.equal(match.length, 1, 'Expected one ' + pattern + ' in ' + web)
  return base + 'assets/' + match[0]
}
const main = one(/^index-.*\.js$/)
const css = one(/\.css$/)
const dependency = one(/^archive-.*\.js$/)
const balance = one(/^balance-.*\.js$/)
const files = new Map([
  [base, await readFile(web + '/index.html')],
  ['/Little-Bloom.html', await readFile(release + '/Little-Bloom.html')],
  ['/index.html', Buffer.from(unzipSync(await readFile(release + '/Little-Bloom-yandex.zip'))['index.html'])],
])
for (const name of assets) files.set(base + 'assets/' + name, await readFile(web + '/assets/' + name))
const mime = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  woff: 'font/woff',
  webp: 'image/webp',
  png: 'image/png',
}
const affected = {
  js: main,
  css,
  import: dependency,
  balance,
  'empty-js': main,
  'empty-css': css,
  'early-css': css,
}
const cases = [
  ['hasOwn', 'ru', 844, 390],
  ['structuredClone', 'en', 568, 320],
  ['arrayAt', 'ru', 844, 390],
  ['stringAt', 'en', 844, 390],
  ['abort', 'ru', 844, 390],
  ['resize', 'en', 844, 390],
  ['matchMedia', 'ru', 844, 390],
  ['fonts', 'en', 844, 390],
  ['path', 'en', 568, 320],
  ['roundRect', 'ru', 390, 844],
  ['animate', 'en', 1024, 768],
  ['showModal', 'ru', 1440, 810],
  ['canvas', 'en', 844, 390],
  ['js', 'ru', 568, 320],
  ['css', 'en', 1440, 810],
  ['empty-js', 'en', 844, 390],
  ['empty-css', 'ru', 844, 390],
  ['import', 'ru', 1024, 768],
  ['balance', 'en', 844, 390],
  ['early-css', 'en', 568, 320],
  ['sdk', 'ru', 1024, 768],
]

// Run all cases by default, select cases by name, or skip known failures
// while investigating the remaining scenarios on a particular build.
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { skip: { type: 'string', multiple: true, default: [] } },
})
for (const name of [...positionals, ...values.skip])
  assert.ok(cases.some(([cause]) => cause === name), 'Unknown startup case ' + name)
const selected = cases.filter(([cause]) =>
  (!positionals.length || positionals.includes(cause)) && !values.skip.includes(cause),
)
assert.ok(selected.length, 'At least one startup case must be selected')
const runName = (list) => cases.filter(([cause]) => list.includes(cause)).map(([cause]) => cause).join('-')
const suffix = positionals.length
  ? '-' + runName(selected.map(([cause]) => cause))
  : values.skip.length ? '-skip-' + runName(values.skip) : ''
const resultFile = folder + 'results' + suffix + '.json'

// Use the native getter for our own comparison. Keep the same observer on
// retry, where it must see the game opening both slots before our journal().
function prepare({ cause, lang, slots }) {
  const first = window.name !== 'retry'
  if (first) {
    window.name = 'retry'
    for (const { name, value } of slots) localStorage.setItem(name, value)
    localStorage.setItem('little-bloom:settings', JSON.stringify({ language: lang }))
  }
  const access = []
  const read = Storage.prototype.getItem
  for (const method of ['getItem', 'setItem', 'removeItem', 'clear']) {
    const original = Storage.prototype[method]
    Storage.prototype[method] = function (...args) {
      if (this === localStorage && args[0] !== 'little-bloom:settings') access.push([method, args[0]])
      return Reflect.apply(original, this, args)
    }
  }
  let domReady = false
  document.addEventListener('DOMContentLoaded', () => {
    domReady = true
  })
  window.startupProbe = () => ({
    access,
    domReady,
    values: slots.map(({ name }) => read.call(localStorage, name)),
  })
  if (!first) return
  if (cause === 'hasOwn') Object.hasOwn = undefined
  if (cause === 'structuredClone') window.structuredClone = undefined
  if (cause === 'arrayAt') Array.prototype.at = undefined
  if (cause === 'stringAt') String.prototype.at = undefined
  if (cause === 'abort') window.AbortController = undefined
  if (cause === 'resize') window.ResizeObserver = undefined
  if (cause === 'matchMedia') window.matchMedia = undefined
  if (cause === 'fonts') Object.defineProperty(document, 'fonts', { value: undefined })
  if (cause === 'path') window.Path2D = undefined
  if (cause === 'roundRect') Path2D.prototype.roundRect = undefined
  if (cause === 'animate') Element.prototype.animate = undefined
  if (cause === 'showModal') HTMLDialogElement.prototype.showModal = undefined
  if (cause === 'canvas') HTMLCanvasElement.prototype.getContext = () => null
}

async function failure(page, row) {
  const { cause, lang, width, height } = row
  const filesIssue = !!affected[cause]
  const message = page.locator('#launch-error')
  const retry = page.locator('#launch-retry')
  await message.waitFor()
  assert.equal(await page.locator('html').getAttribute('data-launch-error'), filesIssue ? 'files' : 'browser')
  assert.equal(await page.locator('#bloom>.screen').count(), 0)
  assert.equal(await page.locator('#rotate').isVisible(), false)
  assert.equal(await page.locator('.loading-meter').isVisible(), false)
  assert.equal(await page.locator('#loading canvas').count(), 0)
  assert.equal(await retry.innerText(), lang === 'ru' ? 'Повторить' : 'Try again')
  assert.match(
    await message.innerText(),
    filesIssue ? (lang === 'ru' ? /загрузить/ : /load/) : lang === 'ru' ? /браузера/ : /browser/,
  )
  const { access, values, domReady } = await page.evaluate(() => window.startupProbe())
  row.guarded = { access, domReady, slots: values.length }
  assert.equal(domReady, cause !== 'early-css')
  assert.deepEqual(access, [])
  assert.deepEqual(
    values,
    slots.map((s) => s.value),
  )
  assert.equal(Boolean(row.blocked.length), filesIssue)
  if (filesIssue) assert.deepEqual([...new Set(row.blocked)], [affected[cause]])
  assert.deepEqual(row.errors, [])
  if (!filesIssue || cause.startsWith('empty-')) assert.deepEqual(row.console, [])
  const box = await retry.boundingBox()
  assert.ok(
    box.width >= 100 &&
      box.height >= 44 &&
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= width &&
      box.y + box.height <= height,
  )
  assert.ok(
    await message.evaluate((el) => el.scrollHeight === el.clientHeight && el.scrollWidth === el.clientWidth),
  )
  if (cause === 'early-css') assert.ok(row.held)
  await page.screenshot({ path: folder + cause + '-' + lang + '.png' })
}

await mkdir(folder, { recursive: true })
const browser = await chromium.launch({ channel: process.env.LB_BROWSER ?? 'chrome', headless: true })
const failures = []
const report = {
  browser: browser.version(),
  build: release,
  web,
  selected: selected.map(([cause]) => cause),
  passed: false,
  checks: [],
}
try {
  for (const [cause, lang, width, height] of selected) {
    const sdk = cause === 'sdk'
    const entry = origin + (sdk ? '/index.html' : affected[cause] ? base : '/Little-Bloom.html')
    const page = await browser.newPage({
      viewport: { width, height },
      // The persisted choice must take precedence, even on the first alert.
      locale: lang === 'ru' ? 'en-US' : 'ru-RU',
      reducedMotion: cause === 'empty-js' ? 'no-preference' : 'reduce',
      offline: true,
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(10000)
    const row = { cause, lang, width, height, blocked: [], console: [], errors: [], stacks: [] }
    report.checks.push(row)
    page.on('pageerror', (e) => {
      row.errors.push(String(e.message))
      row.stacks.push(String(e.stack ?? e.message).slice(0, 1000))
    })
    page.on('console', (m) => {
      if (m.type() === 'error') row.console.push(m.text().slice(0, 200))
    })
    let first = true
    const gate = cause === 'early-css' ? Promise.withResolvers() : null
    await page.route('**/*', async (route) => {
      const request = route.request()
      const { pathname, origin: where } = new URL(request.url())
      // The actual Yandex archive loads /sdk.js. Fail the resource request
      // itself, before there is an SDK object or any init() promise.
      if (sdk && where === origin && pathname === '/sdk.js') {
        row.blocked.push(pathname)
        return route.abort('failed')
      }
      if (where !== origin || !files.has(pathname)) {
        row.errors.push('Unexpected request ' + pathname.slice(0, 200))
        return route.abort()
      }
      const ext = pathname === base ? 'html' : pathname.split('.').at(-1)
      const contentType = mime[ext]
      if (first && pathname === affected[cause]) {
        row.blocked.push(pathname)
        if (cause.startsWith('empty-')) return route.fulfill({ contentType, status: 200, body: '' })
        return route.abort('failed')
      }
      if (gate && first && pathname === main) {
        row.held = true
        await gate.promise
      }
      if (gate && !first && request.isNavigationRequest()) gate.resolve()
      return route.fulfill({ body: files.get(pathname), contentType })
    })
    await page.addInitScript(prepare, { cause, lang, slots })
    try {
      await page.goto(entry, { waitUntil: gate ? 'commit' : 'load' })
      if (!sdk) {
        await failure(page, row)
        first = false
        const logs = row.console.length
        await Promise.all([
          page.waitForEvent('framenavigated', (frame) => frame === page.mainFrame() && frame.url() === entry),
          page.locator('#launch-retry').click(),
        ])
        await loaded(page)
        assert.equal(row.console.length, logs)
      } else {
        await loaded(page)
        assert.deepEqual(row.blocked, ['/sdk.js'])
      }
      if (height > width) await page.setViewportSize({ width: height, height: width })
      await at(page, 'world')
      const access = await page.evaluate(() => window.startupProbe().access)
      for (const key of fields) assert.ok(access.some(([op, k]) => op === 'getItem' && k === key))
      const p = (await journal(page)).snapshot
      assert.deepEqual([p.cleared, p.wins, p.garden.known.length], [75, 144, 117])
      assert.equal(await page.locator('html').getAttribute('lang'), lang)
      assert.equal(await page.locator('html').getAttribute('data-launch-error'), null)
      assert.equal(await page.locator('html').getAttribute('data-launch-pending'), null)
      assert.equal(await page.locator('#launch-error').isVisible(), false)
      assert.deepEqual(row.errors, [])
      assert.ok(row.console.every((x) => /net::ERR_FAILED|Failed to load resource/.test(x)))
      row.recovered = { level: p.cleared, shifts: p.wins, known: p.garden.known.length, access }
      console.log(cause, lang, width, height, sdk ? 'played without SDK' : 'journal opened only after retry')
    } catch (error) {
      row.failure = String(error.stack ?? error).slice(0, 2000)
      failures.push({ cause, error })
      console.error(cause, 'FAILED', String(error.message).slice(0, 360))
      gate?.resolve()
      await page.screenshot({ path: folder + cause + '-failure.png', timeout: 3000 }).catch(() => {})
    } finally {
      gate?.resolve()
      await page.context().close()
    }
  }
  if (failures.length)
    throw new AggregateError(
      failures.map(({ error }) => error),
      failures.length + '/' + selected.length + ' startup failures: ' + failures.map((f) => f.cause).join(', '),
    )
  report.passed = true
} finally {
  await browser.close()
  await writeFile(resultFile, JSON.stringify(report, null, 2))
  console.log(resultFile)
}
