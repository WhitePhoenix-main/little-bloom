// Dev only. node tests/lb10-terrain.mjs [normal no-offscreen blocked error]
// Each case starts with a fresh Playwright context and an unmodified new profile.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'

const cases = ['normal', 'no-offscreen', 'blocked', 'error']
const selected = process.argv.length > 2 ? process.argv.slice(2) : cases
// Optional cases exercise a deadline, handover to another tab or a synthetic return.
for (const name of selected)
  assert.ok([...cases, 'timeout', 'slow', 'return'].includes(name), 'Unknown terrain case ' + name)

function observeWorker(mode) {
  const log = { started: 0, posts: 0, terminated: 0, messages: [], errors: [] }
  let received, painted
  // Before the QA object exists, window.bloom may already be <main id="bloom">.
  const stage = () => ({
    api: typeof window.bloom?.act === 'function',
    loading: document.getElementById('loading')?.hidden === false,
    terminated: log.terminated,
  })
  window.terrainProbe = () => ({
    ...log,
    stage: stage(),
    used: painted === document.querySelector('.estate-soil'),
    closed: received?.width === 0,
    offscreen: typeof OffscreenCanvas !== 'undefined',
  })
  if (mode === 'return') {
    log.conflict = false
    window.addEventListener('pageshow', (e) => {
      if (e.isTrusted && !e.persisted) log.initialShow = true
    })
    const selector = '[data-save-state="conflict"]'
    new MutationObserver((batch) => {
      for (const record of batch)
        for (const node of record.addedNodes)
          if (node.matches?.(selector) || node.querySelector?.(selector)) log.conflict = true
    }).observe(document, { childList: true, subtree: true })
  }
  if (mode === 'no-offscreen') delete window.OffscreenCanvas
  const draw = CanvasRenderingContext2D.prototype.drawImage
  CanvasRenderingContext2D.prototype.drawImage = function (source) {
    const result = Reflect.apply(draw, this, arguments)
    if (received && received === source) painted = this.canvas
    return result
  }
  window.Worker = new Proxy(Worker, {
    construct(Target, args) {
      log.started++
      if (mode === 'blocked') {
        log.errors.push('SecurityError')
        throw new DOMException('Terrain worker blocked by test', 'SecurityError')
      }
      if (['error', 'timeout', 'slow', 'return'].includes(mode)) {
        return {
          postMessage() {
            log.posts++
            const fail = () => {
              const event = new ErrorEvent('error', { message: 'Test worker failure', cancelable: true })
              log.errors.push('ErrorEvent')
              this.onerror?.(event)
              log.handled = event.defaultPrevented
            }
            if (mode === 'error') setTimeout(fail, 0)
            if (mode === 'return') window.failTerrain = fail
            if (mode !== 'slow') return
            // The first window must release the journal while still waiting for its terrain.
            const started = performance.now()
            const watcher = new MutationObserver(() => {
              if (!document.querySelector('[data-save-state="conflict"]')) return
              watcher.disconnect()
              log.conflictMs = Math.round(performance.now() - started)
              log.atConflict = stage()
              log.beforeReady = !log.atConflict.api && log.atConflict.loading && !log.atConflict.terminated
              if (!log.terminated) fail()
            })
            watcher.observe(document, { childList: true, subtree: true })
          },
          terminate() {
            log.terminated++
          },
        }
      }
      const worker = Reflect.construct(Target, args)
      worker.addEventListener('error', (e) => log.errors.push(e.message))
      worker.addEventListener('message', ({ data }) => {
        if (data instanceof ImageBitmap) received = data
        log.messages.push(received ? [received.width, received.height] : null)
      })
      const post = worker.postMessage.bind(worker)
      const stop = worker.terminate.bind(worker)
      worker.postMessage = (...args) => {
        log.posts++
        return post(...args)
      }
      worker.terminate = () => {
        log.terminated++
        stop()
      }
      return worker
    },
  })
}

async function inspect(canvas) {
  if (!(canvas instanceof HTMLCanvasElement)) throw Error('Terrain must remain an HTMLCanvasElement')
  const { width, height } = canvas
  const ctx = canvas.getContext('2d')
  if (!ctx || ctx.isContextLost?.()) throw Error('Missing 2D terrain context')
  const { data } = ctx.getImageData(0, 0, width, height)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  const sha256 = Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('')
  // Digest covers every RGBA byte. Keep a sparse grid only to explain any mismatch.
  const grid = []
  const colors = new Set()
  let transparent = 0
  for (let y = 7; y < height; y += 16) {
    for (let x = 7; x < width; x += 16) {
      const i = (width * y + x) * 4
      grid.push(data[i], data[i + 1], data[i + 2])
      colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
      if (data[i + 3] !== 255) transparent++
    }
  }
  let raw = ''
  for (let i = 0; i < grid.length; i += 8192) raw += String.fromCharCode(...grid.slice(i, i + 8192))
  return { width, height, sha256, colors: colors.size, transparent, sample: btoa(raw) }
}

function compare(reference, grid) {
  assert.equal(reference.length, grid.length)
  let changed = 0
  let peak = 0
  let sum = 0
  for (let i = 0; i < reference.length; i++) {
    const delta = Math.abs(grid[i] - reference[i])
    if (delta) changed++
    peak = Math.max(peak, delta)
    sum += delta
  }
  return { channels: grid.length, changed, peak, mean: sum / grid.length }
}

const slots = (page) =>
  page.evaluate(() => ['a', 'b'].map((k) => localStorage.getItem('little-bloom:17:' + k)))
const locks = (page) =>
  page.evaluate(async () => {
    const { held, pending } = await navigator.locks.query()
    return [held, pending].map((list) => list.filter((l) => l.name === 'little-bloom:17:writer').length)
  })

async function duringStartup(browser, open, options) {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 1,
    locale: 'ru-RU',
    reducedMotion: 'reduce',
  })
  const enter = (mode) =>
    open({ ...options, context, before: (page) => page.addInitScript(observeWorker, mode) })
  const pending = context.waitForEvent('page')
  return { enter, pending }
}

async function handover(browser, open, row, options) {
  const { enter, pending } = await duringStartup(browser, open, options)
  const [first, second] = await Promise.all([
    enter('slow'),
    pending.then(async (page) => {
      await page.waitForURL(/\?qa/, { waitUntil: 'commit' })
      await page.waitForFunction(() => window.terrainProbe?.().posts === 1, undefined, { timeout: 20000 })
      return enter('no-offscreen')
    }),
  ])
  row.handover = await first.page.evaluate(() => window.terrainProbe())
  assert.equal(row.handover.beforeReady, true, 'Conflict must precede the end of startup')
  assert.deepEqual(row.handover.errors, ['ErrorEvent'], 'Timed out before handing over the lock')
  assert.equal(row.handover.handled, true)
  assert.equal(row.handover.terminated, 1)
  await first.at('recovery')
  await first.top.locator('[data-save-state="conflict"]').waitFor()
  assert.ok(await first.page.evaluate(() => window.bloom.protected))
  assert.equal(await first.page.locator('.estate-soil').count(), 0)
  await first.shot('first-slow')
  await second.at('world')
  row.handover.locks = await locks(second.page)
  assert.deepEqual(row.handover.locks, [1, 0])
  const before = await slots(second.page)
  assert.ok(before.some(Boolean), 'The second tab should have saved a new profile')
  await Promise.all([first.page.waitForEvent('close'), first.page.close({ runBeforeUnload: true })])
  assert.deepEqual(await slots(second.page), before, 'Closing a superseded page changed the journal')
  return second
}

// Exercise the ordering of callbacks only. Native BFCache is covered separately.
async function returnDuringStartup(browser, open, row, options) {
  const { enter, pending } = await duringStartup(browser, open, options)
  const trace = (row.restore = {})
  const transition = (page, type) =>
    page.evaluate((name) => window.dispatchEvent(new PageTransitionEvent(name, { persisted: true })), type)
  const [game] = await Promise.all([
    enter('return'),
    pending.then(async (page) => {
      await page.waitForURL(/\?qa/, { waitUntil: 'commit' })
      // Wait out the natural first pageshow so it cannot impersonate the synthetic return.
      await page.waitForFunction(
        () => window.terrainProbe?.().initialShow && typeof window.failTerrain === 'function',
        undefined,
        { timeout: 20000 },
      )
      trace.start = await page.evaluate(() => window.terrainProbe().stage)
      assert.deepEqual(trace.start, { api: false, loading: true, terminated: 0 })
      assert.deepEqual(await slots(page), [null, null])
      assert.deepEqual(await locks(page), [1, 0])
      await transition(page, 'pagehide')
      await page.waitForFunction(
        async () => !(await navigator.locks.query()).held.some((l) => l.name === 'little-bloom:17:writer'),
        undefined,
        { timeout: 3000 },
      )
      trace.awayLocks = await locks(page)
      assert.deepEqual(trace.awayLocks, [0, 0], 'pagehide must release the journal during terrain work')
      trace.atError = await page.evaluate(() => {
        const stage = window.terrainProbe().stage
        if (!stage.terminated) window.failTerrain()
        return stage
      })
      assert.deepEqual(trace.atError, trace.start)
      await page.waitForFunction(
        () => typeof window.bloom?.act === 'function' && document.getElementById('loading').hidden,
        undefined,
        { timeout: 30000 },
      )
      trace.away = await page.evaluate(() => ({
        locked: window.bloom.locked,
        status: window.bloom.journal.status,
        terminated: window.terrainProbe().terminated,
      }))
      assert.deepEqual(trace.away, { locked: true, status: 'ok', terminated: 1 })
      assert.deepEqual(await slots(page), [null, null], 'First save attempted before reacquiring the journal')
      await transition(page, 'pageshow')
    }),
  ])
  await game.at('world')
  const { page } = game
  trace.backLocks = await locks(page)
  assert.deepEqual(trace.backLocks, [1, 0])
  const pair = await slots(page)
  const records = pair.filter(Boolean).map((text) => JSON.parse(text))
  trace.revisions = records.map((r) => [r.version, r.revision, r.snapshot.cleared, r.snapshot.attempts])
  assert.deepEqual(trace.revisions, [[17, 1, 0, 0]], 'Expected exactly one initial v17 checkpoint')
  // A second round trip with the same profile should preserve both slots byte for byte.
  await transition(page, 'pagehide')
  await transition(page, 'pageshow')
  await game.ready()
  assert.deepEqual(await locks(page), [1, 0])
  assert.deepEqual(await slots(page), pair, 'An unchanged return duplicated the initial save')
  assert.ok(await page.evaluate(() => !window.bloom.protected && window.bloom.journal.status === 'ok'))
  return game
}

function check({ mode, image, worker, level }) {
  assert.deepEqual([image.width, image.height], [4048, 1550], mode)
  assert.ok(image.colors > 100 && image.transparent === 0, mode + ' should have an opaque, painted layer')
  assert.equal(level, 1)
  const available = mode !== 'no-offscreen' && mode !== 'slow'
  assert.equal(worker.offscreen, available)
  const runs = available && mode !== 'blocked'
  assert.equal(worker.started, Number(available), mode + ' constructor')
  assert.equal(worker.posts, Number(runs), mode + ' requests')
  assert.equal(worker.terminated, Number(runs), mode + ' cleanup')
  assert.deepEqual(worker.messages, mode === 'normal' ? [[4048, 1550]] : [], mode + ' ImageBitmap')
  assert.equal(worker.used, mode === 'normal', mode + ' bitmap copied to the visible layer')
  assert.equal(worker.closed, mode === 'normal', mode + ' bitmap closed')
  const failed = mode === 'error' || mode === 'return'
  const errors = mode === 'blocked' ? ['SecurityError'] : failed ? ['ErrorEvent'] : []
  assert.deepEqual(worker.errors, errors, mode)
  if (failed) assert.equal(worker.handled, true)
  if (mode === 'return') assert.equal(worker.conflict, false)
}

await inBrowser(
  async ({ open, folder, browser }) => {
    const report = { chrome: browser.version(), reference: selected[0], rows: [] }
    let reference
    for (const mode of selected) {
      const row = { mode }
      report.rows.push(row)
      try {
        const options = { size: [844, 390], touch: false, extra: '&clock=manual' }
        let game
        if (mode === 'slow') game = await handover(browser, open, row, options)
        else if (mode === 'return') game = await returnDuringStartup(browser, open, row, options)
        else game = await open({ ...options, before: (page) => page.addInitScript(observeWorker, mode) })
        await game.at('world')
        const soil = game.top.locator('.estate-soil')
        await soil.waitFor({ state: 'visible', timeout: 45000 })
        row.worker = await game.page.evaluate(() => window.terrainProbe())
        const { sample, ...image } = await soil.evaluate(inspect)
        const grid = Buffer.from(sample, 'base64')
        reference ??= grid
        row.image = image
        row.gridDelta = compare(reference, grid)
        await game.shot('map-' + mode)
        await game.hit('settings')
        await game.at('settings')
        await game.hit('back')
        await game.at('world')
        await game.hit('prepare', 1)
        await game.at('prepare')
        await game.hit('launch')
        await game.at('counter')
        await game.ready()
        await game.find('stem', 'daisy.white').first().waitFor()
        row.level = await game.page.evaluate(() => window.bloom.p.run.plan.level)
        if (mode === 'return')
          assert.equal(await game.page.evaluate(() => window.terrainProbe().conflict), false)
        console.log(mode, JSON.stringify(row))
        await game.page.context().close()
      } catch (e) {
        row.error = e.message
        throw e
      } finally {
        await writeFile(folder + '/results.json', JSON.stringify(report, null, 2) + '\n')
      }
    }
    for (const row of report.rows) {
      check(row)
      assert.equal(row.image.sha256, report.rows[0].image.sha256, row.mode + ' terrain pixels differ')
    }
  },
  { folder: 'terrain' },
)
