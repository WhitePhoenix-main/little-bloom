// Dev diagnostic only. Same viewport, QA clock, animation preference and Vite
// entry as the writer test. The browser still uses native performance.now/rAF.
// node tests/lb10-map-start.mjs --mode compare --opens 2
// node tests/lb10-map-start.mjs --mode normal --opens 1 --settings --blits --label input
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { inBrowser } from './lb10-browser.mjs'

const { values } = parseArgs({
  options: {
    mode: { type: 'string', default: 'normal' },
    opens: { type: 'string', default: '2' },
    label: { type: 'string' },
    settings: { type: 'boolean', default: false },
    blits: { type: 'boolean', default: false },
  },
})
const modes = values.mode === 'compare' ? ['normal', 'large', 'detached'] : [values.mode]
for (const mode of modes)
  assert.ok(['normal', 'large', 'detached', 'opaque', 'all'].includes(mode), 'Unknown mode ' + mode)
assert.ok(['1', '2'].includes(values.opens), '--opens must be 1 or 2')
const label = values.label ?? values.mode
assert.match(label, /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,40}$/)
const size = [844, 390]
const prefix = 'lb10-map-input:'

function probe({ mode, settings, blits, prefix }) {
  const now = () => Math.round(performance.now() * 10) / 10
  const marks = { init: now() }
  const canvases = [], transfers = [], tasks = [], longFrames = [], frames = [], gaps = [], visibility = []
  const observed = PerformanceObserver.supportedEntryTypes
  if (observed.includes('longtask'))
    new PerformanceObserver((batch) => {
      for (const t of batch.getEntries()) tasks.push({ start: t.startTime, ms: t.duration })
    }).observe({ type: 'longtask', buffered: true })
  if (observed.includes('long-animation-frame'))
    new PerformanceObserver((batch) => {
      for (const f of batch.getEntries()) {
        const scripts = f.scripts.map((s) => ({
          start: s.startTime, ms: s.duration, layoutMs: s.forcedStyleAndLayoutDuration,
          file: s.sourceURL?.split('?')[0].split('/').pop(), name: s.sourceFunctionName,
        }))
        longFrames.push({
          start: f.startTime, ms: f.duration, render: f.renderStart, layout: f.styleAndLayoutStart,
          scripts: scripts.sort((a, b) => b.ms - a.ms).slice(0, 5),
        })
      }
    }).observe({ type: 'long-animation-frame', buffered: true })

  // Record size at first context creation. Some temporary map canvases are
  // subsequently shrunk to 1x1. The WeakMap does not keep those layers alive.
  const seen = new WeakMap()
  const get = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    if (kind !== '2d' || seen.has(this)) return Reflect.apply(get, this, arguments)
    const w = this.width
    const h = this.height
    const detached = !this.isConnected
    const force =
      mode === 'all' ||
      (mode === 'large' && w >= 2000) ||
      (mode === 'opaque' && w >= 2000 && options?.alpha === false) ||
      (mode === 'detached' && detached)
    const start = now()
    const ctx = force
      ? Reflect.apply(get, this, [kind, { ...options, willReadFrequently: true }])
      : Reflect.apply(get, this, arguments)
    if (ctx) {
      const ms = now() - start
      const attrs = ctx.getContextAttributes?.()
      const id = canvases.length + 1
      seen.set(this, id)
      canvases.push({ id, start, ms, w, h, detached, force, alpha: attrs?.alpha, hint: attrs?.willReadFrequently })
    }
    return ctx
  }
  if (blits) {
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (source) {
      if (this.canvas.width < 2000 && !(source instanceof HTMLCanvasElement && source.width >= 2000))
        return Reflect.apply(draw, this, arguments)
      const start = now()
      const result = Reflect.apply(draw, this, arguments)
      transfers.push({ start, ms: now() - start, from: seen.get(source), to: seen.get(this.canvas) })
      return result
    }
  }

  let previous = now()
  const heartbeat = setInterval(() => {
    const at = now()
    if (at - previous > 75) gaps.push({ from: previous, until: at })
    previous = at
  }, 25)
  function state() {
    visibility.push({ at: now(), hidden: document.hidden, focus: document.hasFocus() })
  }
  state()
  document.addEventListener('visibilitychange', state)
  window.addEventListener('blur', state)
  window.addEventListener('focus', state)
  document.addEventListener('DOMContentLoaded', () => (marks.parsed = now()))
  for (const event of ['load', 'pageshow']) window.addEventListener(event, () => (marks[event] = now()))

  const channel = new MessageChannel()
  channel.port1.onmessage = (e) => {
    marks[e.data] = now()
  }
  function tick(stamp) {
    const at = now()
    frames.push({ at, stamp: Math.round(stamp * 10) / 10 })
    if (frames.length <= 2) channel.port2.postMessage('taskAfterFrame' + frames.length)
    if (frames.length < 5 || at < marks.ready + 600 || !marks.taskAfterFrame2) {
      requestAnimationFrame(tick)
      return
    }
    clearInterval(heartbeat)
    channel.port1.close()
    channel.port2.close()
    marks.sampleEnd = now()
  }
  const observer = new MutationObserver(() => {
    const host = document.getElementById('bloom')
    if (!host) return
    if (!document.documentElement.hasAttribute('data-launch-pending')) marks.entry ??= now()
    const top = host.lastElementChild?.dataset.page
    if (!top) return
    marks.firstScreen ??= now()
    if (top === 'settings') {
      marks.settings ??= now()
      observer.disconnect()
      return
    }
    if (top !== 'world') return
    if (!marks.world) {
      marks.world = now()
      channel.port2.postMessage('taskAfterWorld')
      requestAnimationFrame(() => {
        marks.worldFrame1 = now()
        requestAnimationFrame(() => (marks.worldFrame2 = now()))
      })
    }
    if (marks.ready || host.inert || !document.getElementById('loading')?.hidden) return
    marks.ready = now()
    channel.port2.postMessage('taskAfterReady')
    requestAnimationFrame(tick)
    if (settings) {
      const box = host.querySelector('[data-act="settings"]').getBoundingClientRect()
      marks.inputRequested = now()
      console.debug(prefix + JSON.stringify({ x: box.x + box.width / 2, y: box.y + box.height / 2 }))
    } else observer.disconnect()
  })
  observer.observe(document, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['inert', 'hidden', 'data-launch-pending'],
  })
  if (settings) {
    for (const event of ['pointerdown', 'click'])
      window.addEventListener(event, (e) => {
        if (!e.isTrusted || !e.target.closest?.('[data-act="settings"]')) return
        marks[event] = now()
        marks[event + 'Stamp'] = e.timeStamp
      }, true)
  }
  window.mapStart = {
    marks,
    sample() {
      const nav = performance.getEntriesByType('navigation')[0]
      const soil = document.querySelector('.estate-soil')
      return {
        marks, frames, gaps, tasks, longFrames, visibility, canvases, transfers,
        origin: performance.timeOrigin,
        observers: observed.filter((type) => ['longtask', 'long-animation-frame'].includes(type)),
        mapCanvas: seen.get(soil),
        navigation: {
          responseEnd: nav.responseEnd, domInteractive: nav.domInteractive,
          domContentLoaded: nav.domContentLoadedEventEnd, loadEnd: nav.loadEventEnd,
          resources: performance.getEntriesByType('resource').length,
        },
        paint: performance.getEntriesByType('paint').map((p) => [p.name, p.startTime]),
      }
    },
  }
}

const round = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null)
function summarize(sample) {
  const { marks: m, canvases, frames, gaps, tasks } = sample
  const bySize = {}
  for (const c of canvases) {
    const key = c.w + 'x' + c.h
    const bucket = (bySize[key] ??= { count: 0, detached: 0, forced: 0, hint: 0 })
    bucket.count++
    if (c.detached) bucket.detached++
    if (c.force) bucket.forced++
    if (c.hint) bucket.hint++
  }
  const large = canvases.filter((c) => c.w >= 2000)
  const frameGaps = frames.map(({ at }, i) => at - (i ? frames[i - 1].at : m.ready))
  const timings = {
    world: m.world,
    ready: m.ready,
    firstLargeToWorld: round(m.world - large[0]?.start),
    pageshowAfterWorld: round(m.pageshow - m.world),
    taskAfterWorld: round(m.taskAfterWorld - m.world),
    worldToFrame1: round(m.worldFrame1 - m.world),
    worldToFrame2: round(m.worldFrame2 - m.world),
    taskAfterReady: round(m.taskAfterReady - m.ready),
    firstFrame: round(frames[0]?.at - m.ready),
    secondFrame: round(frames[1]?.at - m.ready),
    betweenFrames: round(frames[1]?.at - frames[0]?.at),
    afterFrame1: round(m.taskAfterFrame1 - frames[0]?.at),
    maxFrameGap: round(Math.max(...frameGaps)),
    longestTask: round(Math.max(0, ...tasks.map((t) => t.ms))),
    heartbeatGapOver75: round(Math.max(0, ...gaps.map((g) => g.until - g.from))),
    inputFromRequest: round(m.pointerdown - m.inputRequested),
    pointerDispatch: round(m.pointerdown - m.pointerdownStamp),
    settingsFromClick: round(m.settings - m.click),
  }
  return { timings, bySize, large: large.map((c) => c.id) }
}

await inBrowser(async ({ open, browser, folder, errors }) => {
  const report = { chrome: browser.version(), size, options: values, errors, rows: [] }
  const rows = report.rows
  try {
    for (const mode of modes) {
      const context = await browser.newContext({
        viewport: { width: size[0], height: size[1] },
        locale: 'ru-RU',
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
      })
      let game, page, click
      const before = async (target) => {
        page = target
        await page.addInitScript(probe, { mode, settings: values.settings, blits: values.blits, prefix })
        if (!values.settings) return
        // Ask Playwright for real input at the earliest actionable instant.
        // This variant adds a layout read and includes protocol round-trip latency.
        page.on('console', (m) => {
          if (m.type() !== 'debug' || !m.text().startsWith(prefix)) return
          const { x, y } = JSON.parse(m.text().slice(prefix.length))
          const sent = performance.now()
          click = page.mouse.click(x, y).then(
            () => ({ x, y, driverMs: round(performance.now() - sent) }),
            (e) => ({ error: e.message }),
          )
        })
      }
      for (let pass = 1; pass <= Number(values.opens); pass++) {
        const row = { mode, pass }
        rows.push(row)
        click = undefined
        try {
          if (pass === 1) {
            game = await open({
              context, size, lang: 'ru', touch: false, extra: '&clock=manual&ads=success', before,
            })
          } else await game.reload()
          await page.waitForFunction(() => !!window.mapStart?.marks.sampleEnd, undefined, { timeout: 45000 })
          if (values.settings) {
            row.input = await click
            assert.ok(row.input && !row.input.error, row.input?.error ?? 'Missing settings input request')
            await game.at('settings')
          }
          row.sample = await page.evaluate(() => window.mapStart.sample())
          row.summary = summarize(row.sample)
          if (values.settings) {
            assert.ok(row.sample.marks.click, 'Missing trusted settings click')
            await game.hit('back')
            await page.evaluate(
              () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))),
            )
          }
          await game.at('world')
          row.progress = await page.evaluate(() => {
            const p = window.bloom.p
            return [p.cleared, p.attempts, p.wins]
          })
          assert.deepEqual(row.progress, [0, 0, 0])
          row.image = mode + '-' + pass + '.png'
          const shot = performance.now()
          await page.screenshot({ path: folder + '/' + row.image, timeout: 45000 })
          row.screenshotMs = round(performance.now() - shot)
          console.log(mode, pass, JSON.stringify(row.summary.timings), 'shotMs', row.screenshotMs)
        } catch (e) {
          row.error = e.message
          if (page && !page.isClosed() && !row.sample)
            row.sample = await page.evaluate(() => window.mapStart?.sample()).catch(() => undefined)
          throw e
        } finally {
          await writeFile(folder + '/results.json', JSON.stringify(report, null, 2) + '\n')
        }
      }
      await context.close()
    }
  } finally {
    await writeFile(folder + '/results.json', JSON.stringify(report, null, 2) + '\n')
    console.log(folder + '/results.json')
  }
}, { folder: 'map-start/' + label })
