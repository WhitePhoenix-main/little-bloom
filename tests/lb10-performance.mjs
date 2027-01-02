import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { at, find, frame, journal, loaded, portable, press, release, withRelease } from './lb10-offline.mjs'
import saved from './fixtures/lb10/earned-v17.json' with { type: 'json' }

// Run the public build in real time. Each page has an isolated browser
// profile containing the two journal slots from the complete campaign test.
const smoke = process.argv.includes('--smoke')
const control = process.argv.includes('--control')
const after = process.argv.includes('--after')
const briefingMs = 1400
const repetitions = smoke ? 2 : 6
const sizes = [
  [844, 390],
  [1440, 810],
]
const types = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript',
  css: 'text/css',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  woff: 'font/woff',
  woff2: 'font/woff2',
}
const round = (n) => Math.round(n * 10) / 10
function stats(list) {
  assert.ok(list.length)
  const a = [...list].sort((a, b) => a - b)
  return {
    n: a.length,
    min: round(a[0]),
    median: round((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2),
    p95: round(a[Math.ceil(a.length * 0.95) - 1]),
    max: round(a.at(-1)),
  }
}
async function inspect() {
  const files = new Map()
  const inventory = []
  const names = ['index.html', ...(await readdir(release + '/assets')).map((f) => 'assets/' + f)]
  for (const name of names) {
    const type = name.split('.').at(-1)
    assert.ok(types[type], name)
    const raw = await readFile(release + '/' + name)
    const text = ['html', 'js', 'css', 'svg'].includes(type)
    const body = text ? gzipSync(raw) : raw
    files.set('/' + name, {
      body,
      headers: {
        'Content-Type': types[type],
        'Content-Length': body.length,
        ...(text ? { 'Content-Encoding': 'gzip' } : {}),
      },
    })
    inventory.push({ name, bytes: raw.length, encoded: body.length })
  }
  const packages = {}
  for (const file of (await readdir(release)).filter((f) => /\.(zip|html)$/.test(f)))
    packages[file] = (await stat(release + '/' + file)).size
  const executable = inventory.find((item) => /^assets\/index-.*\.js$/.test(item.name))
  assert.ok(executable)
  return {
    files,
    build: {
      packages,
      executable,
      files: inventory.length,
      raw: inventory.reduce((a, f) => a + f.bytes, 0),
      encoded: inventory.reduce((a, f) => a + f.encoded, 0),
      inventory: inventory.sort((a, b) => b.bytes - a.bytes),
    },
  }
}

function instrumentation({ slots, diagnostics }) {
  // The observer starts its clock at a trusted DOM click. Playwright's
  // wait for visibility, hit-testing and selector lookup are outside it.
  const tasks = [],
    longFrames = [],
    changes = []
  const top = () => document.querySelector('#bloom>.screen:last-child')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('visibilitychange', () =>
    changes.push({ at: performance.now(), hidden: document.hidden }),
  )
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) tasks.push({ start: entry.startTime, duration: entry.duration })
    }).observe({ type: 'longtask', buffered: true })
  }
  if (diagnostics && PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
    new PerformanceObserver((list) => {
      for (const frame of list.getEntries())
        longFrames.push({
          start: frame.startTime,
          duration: frame.duration,
          renderStart: frame.renderStart,
          styleAndLayoutStart: frame.styleAndLayoutStart,
          scripts: frame.scripts.map((s) => ({
            ms: s.duration,
            forcedLayout: s.forcedStyleAndLayoutDuration,
          })),
        })
    }).observe({ type: 'long-animation-frame', buffered: true })
  }
  let pending
  function arm(label, to, shop = false) {
    const opening = label === 'startup'
    const result = { label, to, from: top()?.dataset.page || 'document' }
    let resolve
    pending = new Promise((done) => {
      resolve = done
    })
    let observer, timeout
    const disconnect = () => {
      clearTimeout(timeout)
      observer.disconnect()
    }
    function ready() {
      if (top()?.dataset.page !== to || document.querySelector('#bloom')?.inert) return
      if (opening && !document.getElementById('loading')?.hidden) return
      if (shop && (!document.getElementById('opening-shop')?.hidden || top().classList.contains('sb-paused')))
        return
      disconnect()
      result.dom = performance.now()
      const ticks = []
      // Independent event-loop sample. A gap in animation frames alone
      // does not establish that the main thread was busy throughout it.
      const beats = []
      const timer =
        diagnostics && shop ? setInterval(() => beats.push(performance.now() - result.dom), 20) : 0
      function next() {
        const now = performance.now()
        ticks.push(now)
        if (ticks.length < 2 || (shop && now - result.dom < 3600)) return requestAnimationFrame(next)
        result.firstFrame = ticks[0] - result.start
        result.nextFrame = ticks[1] - result.start
        result.domMs = result.dom - result.start
        result.end = now
        if (shop) {
          if (timer) {
            clearInterval(timer)
            result.beats = beats
          }
          result.frames = ticks.map((n) => Math.round((n - result.dom) * 100) / 100)
          result.orders = document.querySelectorAll('.sb-order').length
          result.seats = document.querySelectorAll('.sb-seat').length
        }
        resolve(result)
      }
      requestAnimationFrame(next)
    }
    const start = (event) => {
      result.start = opening ? 0 : performance.now()
      if (event) {
        result.trusted = event.isTrusted
        result.inputDelay = result.start - event.timeStamp
      }
      observer = new MutationObserver(ready)
      observer.observe(opening ? document : document.getElementById('bloom'), {
        childList: true,
        subtree: opening || shop,
        attributes: opening || shop,
        ...(opening || shop ? { attributeFilter: ['inert', 'hidden', 'class'] } : {}),
      })
      timeout = setTimeout(
        () => {
          disconnect()
          resolve({ ...result, error: 'Expected ' + to + ', reached ' + top()?.dataset.page })
        },
        opening ? 35000 : 15000,
      )
    }
    if (opening) start()
    else window.addEventListener('click', start, { capture: true, once: true })
  }
  window.__lbAudit = {
    arm,
    read: () => pending,
    status: () => ({
      changes,
      tasks,
      longFrames,
      reduced,
      hidden: document.hidden,
      touch: navigator.maxTouchPoints,
      dpr: devicePixelRatio,
      width: innerWidth,
      height: innerHeight,
      resources: performance.getEntriesByType('resource').map((e) => ({
        path: e.name.split('/').at(-1).slice(0, 90),
        bytes: e.encodedBodySize,
        end: e.responseEnd,
      })),
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    }),
  }
  arm('startup', 'world')
  const before = performance.now()
  for (const { name, value } of slots) localStorage.setItem(name, value)
  window.__lbAudit.seedMs = performance.now() - before
}
async function globalListeners(session) {
  const group = 'lb10-global-listeners'
  const result = {}
  try {
    for (const expression of ['window', 'document', 'document.querySelector("#bloom")']) {
      const { result: remote } = await session.send('Runtime.evaluate', { expression, objectGroup: group })
      const { listeners } = await session.send('DOMDebugger.getEventListeners', {
        objectId: remote.objectId,
        depth: 0,
      })
      result[expression] = listeners.map((x) => x.type).sort()
    }
  } finally {
    await session.send('Runtime.releaseObjectGroup', { objectGroup: group })
  }
  return result
}
// Control pass only. Aggregate the isolated test tab's snapshot in memory.
// No strings, object contents or raw heap dumps are written.
async function heapBreakdown(session) {
  const chunks = []
  const collect = ({ chunk }) => chunks.push(chunk)
  session.on('HeapProfiler.addHeapSnapshotChunk', collect)
  try {
    await session.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
  } finally {
    session.off('HeapProfiler.addHeapSnapshotChunk', collect)
  }
  const { snapshot, nodes } = JSON.parse(chunks.join(''))
  const { node_fields: fields, node_types: types } = snapshot.meta
  const index = fields.indexOf('type')
  const cost = fields.indexOf('self_size')
  const counts = {}
  for (let i = 0; i < nodes.length; i += fields.length) {
    const key = types[index][nodes[i + index]]
    const row = (counts[key] ??= { count: 0, bytes: 0 })
    row.count++
    row.bytes += nodes[i + cost]
  }
  return counts
}
async function snapshot(page, session, after) {
  // Let any outgoing animation finish and collect detached elements only
  // outside measured input and frame windows. Count live and retained nodes.
  await page.waitForTimeout(360)
  const live = await page.evaluate(() => {
    let nodes = 1
    const it = document.createTreeWalker(document, NodeFilter.SHOW_ALL)
    while (it.nextNode()) nodes++
    const canvases = [...document.querySelectorAll('canvas')]
    return {
      nodes,
      canvases: canvases.length,
      pixels: canvases.reduce((n, c) => n + c.width * c.height, 0),
      animations: document.getAnimations().length,
      views: document.querySelectorAll('#bloom>.screen').length,
    }
  })
  const global = await globalListeners(session)
  const pre = (await session.send('Runtime.getHeapUsage')).usedSize
  await session.send('HeapProfiler.collectGarbage')
  const heap = await session.send('Runtime.getHeapUsage')
  const retained = await session.send('Memory.getDOMCounters')
  const { metrics } = await session.send('Performance.getMetrics')
  const totals = Object.fromEntries(
    metrics
      .filter((m) =>
        [
          'LayoutCount',
          'RecalcStyleCount',
          'LayoutDuration',
          'RecalcStyleDuration',
          'ScriptDuration',
          'TaskDuration',
        ].includes(m.name),
      )
      .map((m) => [m.name, m.value]),
  )
  assert.equal(live.views, 1)
  const breakdown = control && [1, repetitions].includes(after) ? await heapBreakdown(session) : undefined
  return { after, live, global, retained, pre, heap, totals, breakdown }
}
function aggregate(actions) {
  const groups = {}
  for (const label of new Set(actions.map((x) => x.label))) {
    const rows = actions.filter((x) => x.label === label)
    groups[label] = {
      dom: stats(rows.map((x) => x.domMs)),
      next: stats(rows.map((x) => x.nextFrame)),
      first: round(rows[0].nextFrame),
    }
  }
  return groups
}
function frames(row) {
  const deltas = row.frames.slice(1).map((t, i) => t - row.frames[i])
  const describe = (items) => ({
    ...stats(items),
    over34: items.filter((x) => x > 34).length,
    over50: items.filter((x) => x > 50).length,
    fps: round((items.length * 1000) / items.reduce((a, n) => a + n, 0)),
  })
  return {
    entry: describe(deltas.slice(0, 15)),
    steady: describe(deltas.filter((_, i) => row.frames[i] >= 1000)),
    all: describe(deltas),
  }
}
async function scenario(api, entry, mode, size, build) {
  const { create, dir, report } = api
  const [width, height] = size
  const mobile = width <= 900
  const file = mode === 'standalone'
  const tag = mode + '-' + width
  const page = await create({
    viewport: { width, height },
    offline: file,
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'no-preference',
  })
  const samples = { tag, mode, width, height, actions: [], memory: [] }
  report.samples.push(samples)
  page.setDefaultTimeout(15000)
  try {
    await page.route('**/*', (route) => {
      const url = route.request().url()
      if (url === entry || (!file && url.startsWith(entry))) return route.continue()
      report.errors.push('Blocked request ' + url.slice(0, 120))
      return route.abort()
    })
    page.on('response', (response) => {
      if (!response.ok()) report.errors.push(response.status() + ' ' + response.url().slice(0, 120))
    })
    const session = await page.context().newCDPSession(page)
    await session.send('Performance.enable')
    await page.addInitScript(instrumentation, {
      slots: saved.storage.origins[0].localStorage,
      diagnostics: control,
    })
    await page.goto(entry, { waitUntil: 'commit' })
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 35000 })
    await loaded(page)
    await at(page, 'world')
    const result = async () => {
      const row = await page.evaluate(() => window.__lbAudit.read())
      assert.ok(!row.error, row.error)
      return row
    }
    const take = async (label, action, target, id) => {
      await page.evaluate(
        ([label, target]) => window.__lbAudit.arm(label, target, target === 'counter'),
        [label, target],
      )
      await press(page, action, id)
      const row = await result()
      assert.equal(row.trusted, true)
      return row
    }
    samples.startup = await result()
    samples.seedMs = await page.evaluate(() => window.__lbAudit.seedMs)
    const p = (await journal(page)).snapshot
    assert.equal(p.cleared, 75)
    assert.equal(p.garden.known.length, 117)
    assert.equal(p.wins, saved.proof.wins)
    const draft = p.display.entries[0].bouquet.id
    if (control) {
      await press(page, 'settings')
      await press(page, 'music')
      await press(page, 'effects')
      await press(page, 'back')
      const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('little-bloom:settings')))
      assert.equal(prefs.music, false)
      assert.equal(prefs.effects, false)
    }
    samples.memory.push(await snapshot(page, session, 0))
    const path = [
      ['open-settings', 'settings', 'settings'],
      ['close-settings', 'back', 'world'],
      ['open-map', 'map', 'map'],
      ['close-map', 'back', 'world'],
      ['pavilion', 'pavilion', 'pavilion', '75'],
      ['display', 'display', 'display'],
      ['editor', 'edit', 'editor', draft],
      ['palette', 'flowers', 'colors'],
      ['back-editor', 'back', 'editor'],
      ['confirm-close', 'leave-editor', 'leave'],
      ['discard-draft', 'cancel-draft', 'display'],
      ['back-pavilion', 'back', 'pavilion'],
      ['back-world', 'back', 'world'],
    ]
    for (let i = 1; i <= repetitions; i++) {
      for (const row of path) {
        const timing = await take(...row)
        samples.actions.push({ round: i, ...timing })
      }
      if ([1, 3, repetitions].includes(i)) samples.memory.push(await snapshot(page, session, i))
    }
    const state = (await journal(page)).snapshot
    assert.deepEqual(state.display, p.display)
    for (const result of samples.memory.slice(1)) {
      assert.deepEqual(result.global, samples.memory[0].global)
      assert.equal(result.live.nodes, samples.memory[0].live.nodes)
      assert.equal(result.live.canvases, samples.memory[0].live.canvases)
    }
    samples.timings = aggregate(samples.actions)
    samples.map = await take('map-counter', 'map', 'map')
    samples.zone = await take('zone', 'zone', 'world', 2)
    await find(page, 'prepare', 75).waitFor()
    await press(page, 'earlier')
    samples.prepare = await take('prepare', 'prepare', 'prepare', 68)
    if (after) await page.waitForTimeout(briefingMs)
    samples.counter = await take('launch', 'launch', 'counter', '68.0')
    samples.briefingMs = samples.counter.start - samples.prepare.end
    samples.frames = frames(samples.counter)
    assert.equal(samples.counter.orders, 5)
    assert.equal(samples.counter.seats, 3)
    const counter = (await journal(page)).snapshot.run
    assert.equal(counter.plan.id, 'L68-S1')
    if (control) {
      await press(page, 'pause')
      await press(page, 'ask-exit')
      await press(page, 'abandon')
      await at(page, 'world')
      if (!(await find(page, 'prepare', 68).isVisible())) {
        await press(page, 'map')
        await press(page, 'zone', 2)
        await page.locator('.level-rail:not([hidden])').waitFor()
        if (!(await find(page, 'prepare', 68).isVisible())) await press(page, 'earlier')
      }
      await take('prepare-again', 'prepare', 'prepare', 68)
      samples.repeat = await take('launch-again', 'launch', 'counter', '68.0')
      samples.repeatedFrames = frames(samples.repeat)
      assert.equal(samples.repeat.orders, 5)
    }
    samples.status = await page.evaluate(() => window.__lbAudit.status())
    const { hidden, reduced, changes, resources } = samples.status
    assert.equal(hidden, false)
    assert.equal(reduced, false)
    assert.deepEqual(changes, [])
    if (!file) assert.ok(resources.some((f) => build.executable.name.endsWith('/' + f.path)))
    await frame(page, dir, tag + '-counter')
    samples.playMemory = await snapshot(page, session, 'counter')
    console.log(
      tag,
      'click to next frame',
      Object.fromEntries(Object.entries(samples.timings).map(([k, v]) => [k, v.next.median])),
      'shop fps',
      samples.frames.all.fps,
      'nodes/listeners/heap',
      samples.memory.map((x) => [x.retained.nodes, x.retained.jsEventListeners, x.heap.usedSize]),
    )
  } catch (error) {
    samples.latest = await page
      .evaluate(() => document.querySelector('#bloom>.screen:last-child')?.dataset.page)
      .catch(() => null)
    throw error
  } finally {
    await page.close()
  }
}

// A/B probes prime existing artwork in an unattached element. No quality
// changes, game actions or writes to the release. Source modules here
// must share the same Vite module graph as the running entry point.
async function layers(api, variants) {
  const { create, dir, report } = api
  const { createServer } = await import('vite')
  const host = await createServer({
    cacheDir: 'node_modules/.vite-lb10-perf-' + process.pid,
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
    logLevel: 'error',
  })
  await host.listen()
  const root = host.resolvedUrls.local[0]
  report.layers = []
  const baseline = new Map()
  try {
    for (const variant of variants) {
      const own = variant.endsWith('-own')
      const live = variant.startsWith('live')
      const page = await create({
        viewport: { width: 844, height: 390 },
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'no-preference',
        deviceScaleFactor: 1,
      })
      try {
        await page.route('**/*', (route) => {
          if (route.request().url().startsWith(root)) return route.continue()
          report.errors.push('Blocked external request ' + route.request().url().slice(0, 120))
          return route.abort()
        })
        // Disable automatic priming only in this isolated Vite comparison.
        // Keep the normal entry and product code for the 'live' variant.
        if (!live)
          await page.route(/\/src\/lb10\/warmShop\.ts(?:\?t=\d+)?$/, (route) =>
            route.fulfill({
              contentType: 'application/javascript',
              body: 'export function warmShop() {}',
            }),
          )
        await page.addInitScript(instrumentation, {
          slots: saved.storage.origins[0].localStorage,
          diagnostics: true,
        })
        await page.goto(root + 'index.html?qa', { waitUntil: 'commit' })
        await page.waitForFunction(
          () => window.bloom?.top?.page === 'world' && !window.bloom.locked,
          undefined,
          { timeout: 35000 },
        )
        if (own) {
          await press(page, 'pavilion', 75)
          await press(page, 'free', 'own')
          await at(page, 'free')
        } else {
          await press(page, 'map')
          await press(page, 'zone', 2)
          await find(page, 'prepare', 75).waitFor()
          await press(page, 'earlier')
          await press(page, 'prepare', 68)
          await at(page, 'prepare')
        }
        const before = await journal(page)
        const warm = await page.evaluate(
          async ({ variant, briefingMs }) => {
            const p = window.bloom.p
            async function measure(start, work = 0) {
              const frames = []
              await new Promise((resolve) => {
                const next = () => {
                  frames.push(performance.now() - start)
                  if (variant !== 'live-now' && frames.at(-1) < briefingMs) return requestAnimationFrame(next)
                  resolve()
                }
                requestAnimationFrame(next)
              })
              return { work, frames }
            }
            if (variant.startsWith('live') || variant.startsWith('base')) return measure(performance.now())
            const { planFor } = await import('/src/lb10/plan.ts')
            const { createRun } = await import('/src/lb10/counter.ts')
            const { workshop, makeShelves } = await import('/src/lb10/shopView.ts')
            const { scenery } = await import('/src/lb10/shopScenery.ts')
            const { paint } = await import('/src/lb10/art/draw.ts')
            const { sticker, keyFor } = await import('/src/lb10/art/arrangement.ts')
            const { paintGoods } = await import('/src/lb10/shopDecor.ts')
            const { paintFriends } = await import('/src/lb10/shopFriends.ts')
            const { warmShop } = await import('/src/lb10/warmShop.ts?probe')
            const plan = planFor(p, 68, 0)
            const run = createRun(plan, p.attempts + 1)
            const board = document.createElement('section')
            board.innerHTML = workshop(run, makeShelves(run, p))
            const start = performance.now()
            if (variant === 'staged') warmShop(plan, p)
            if (variant === 'scene' || variant === 'all' || variant === 'scene-goods')
              scenery(board, plan.shop, 1)
            if (variant === 'goods' || variant === 'all' || variant === 'scene-goods') paintGoods(board)
            if (variant === 'art' || variant === 'all') paint(board)
            if (variant === 'direct')
              for (const g of run.guests) for (const o of g.orders) sticker(keyFor(o.bouquet))
            if (variant === 'cards') paint(board.querySelector('.sb-seats'))
            if (variant === 'stickers') {
              const cards = document.createElement('div')
              cards.append(...board.querySelectorAll('.sb-order .bouquet'))
              paint(cards)
            }
            if (variant === 'faces' || variant === 'all') paintFriends(board)
            return measure(start, performance.now() - start)
          },
          { variant, briefingMs },
        )
        assert.deepEqual(await journal(page), before)
        await page.evaluate(() => window.__lbAudit.arm('launch', 'counter', true))
        if (own) await press(page, 'launch-free')
        else await press(page, 'launch', '68.0')
        const launch = await page.evaluate(() => window.__lbAudit.read())
        assert.ok(!launch.error, launch.error)
        const stats = frames(launch)
        const delayed = Math.max(...warm.frames.map((x, i) => x - (warm.frames[i - 1] ?? 0)))
        if (own) {
          assert.ok(launch.seats >= 1 && launch.orders >= 1)
          assert.equal((await journal(page)).snapshot.run.plan.shop, 'own')
        } else {
          assert.equal(launch.seats, 3)
          assert.equal(launch.orders, 5)
        }
        const status = await page.evaluate(() => window.__lbAudit.status())
        assert.deepEqual(status.changes, [])
        const layers = await page.evaluate(() =>
          Array.from(document.querySelectorAll('.counter canvas:not(.sb-bundle)'), (c) => ({
            name: c.className,
            art: c.toDataURL(),
          })),
        )
        assert.ok(layers.length > 1)
        const reference = baseline.get(own)
        if (reference) {
          assert.equal(layers.length, reference.length)
          for (const [i, l] of layers.entries())
            assert.ok(
              l.name === reference[i].name && l.art === reference[i].art,
              'Changed canvas ' + i + ' ' + l.name,
            )
        } else baseline.set(own, layers)
        report.layers.push({ variant, warm, delayed, launch, stats, status, verifiedCanvases: layers.length })
        console.log(
          variant,
          'prep work/longest frame',
          round(warm.work),
          round(delayed),
          'counter DOM/longest frame',
          round(launch.domMs),
          stats.all.max,
        )
        await frame(page, dir, variant + '-counter')
      } finally {
        await page.close()
      }
    }
  } finally {
    await host.close()
  }
}
const variants = process.argv
  .find((arg) => arg.startsWith('--layers='))
  ?.slice('--layers='.length)
  .split(',')
if (variants) {
  const allowed = [
    'base',
    'base-own',
    'live',
    'live-now',
    'live-own',
    'staged',
    'scene',
    'goods',
    'scene-goods',
    'faces',
    'cards',
    'art',
    'stickers',
    'direct',
    'all',
  ]
  assert.ok(variants.every((v) => allowed.includes(v)))
  await withRelease('performance/layers-' + variants.join('-'), (api) => layers(api, variants))
} else
  await withRelease(
    control
      ? 'performance/control'
      : smoke
        ? 'performance/smoke'
        : after
          ? 'performance/after'
          : 'performance',
    async (api) => {
      const { report, browser } = api
      report.samples = []
      const { files, build } = await inspect()
      report.artifacts = build
      report.captured = new Date().toISOString()
      const cdp = await browser.newBrowserCDPSession()
      try {
        const { gpu } = await cdp.send('SystemInfo.getInfo')
        report.render = {
          renderer: gpu.auxAttributes?.glRenderer,
          compositing: gpu.featureStatus?.gpu_compositing,
        }
      } finally {
        await cdp.detach()
      }
      const server = createServer((req, res) => {
        const path = new URL(req.url, 'http://127.0.0.1').pathname
        const file = files.get(path === '/' ? '/index.html' : path)
        if (!file) return res.writeHead(404).end()
        res.writeHead(200, file.headers).end(file.body)
      })
      try {
        await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
        const local = 'http://127.0.0.1:' + server.address().port + '/'
        const standalone = pathToFileURL(portable).href
        for (const size of sizes) {
          await scenario(api, local, 'web', size, build)
          if (smoke || control) break
          await scenario(api, standalone, 'standalone', size, build)
        }
        assert.deepEqual((await inspect()).build, build, 'Build changed during measurement')
      } finally {
        server.close()
        server.closeAllConnections()
      }
    },
  )
