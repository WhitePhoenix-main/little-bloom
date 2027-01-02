// Release only. node tests/lb10-terrain-build.mjs [file web blocked]
import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { at, loaded, portable, press, release, withRelease } from './lb10-offline.mjs'

const modes = ['file', 'web', 'blocked']
const selected = process.argv.length > 2 ? [...new Set(process.argv.slice(2))] : modes
for (const name of selected) assert.ok(modes.includes(name), 'Unknown terrain build case ' + name)
const web = process.env.LB_PAGES || release
const base = 'http://127.0.0.1:13891/little-bloom/'
const local = pathToFileURL(portable).href

// Keep the native Worker, its messages and its scheduling. Listen before the
// game consumes the transferred bitmap, which is closed immediately after use.
function observe(blocked) {
  const log = { schemes: [], denied: 0, workers: 0, messages: [], errors: [] }
  let bitmap, layer
  window.terrainBuildProbe = () => ({
    ...log,
    used: layer === document.querySelector('.estate-soil'),
    closed: bitmap?.width === 0,
  })
  window.Worker = new Proxy(Worker, {
    construct(Target, args) {
      log.schemes.push(new URL(args[0], location.href).protocol)
      if (blocked) {
        log.denied++
        throw new DOMException('Embedded workers denied', 'SecurityError')
      }
      const worker = Reflect.construct(Target, args)
      log.workers++
      worker.addEventListener('error', (event) => log.errors.push(event.message))
      worker.addEventListener('messageerror', () => log.errors.push('messageerror'))
      worker.addEventListener('message', ({ data, isTrusted }) => {
        if (!isTrusted || !(data instanceof ImageBitmap))
          return log.errors.push('Expected native ImageBitmap')
        log.messages.push([data.width, data.height])
        bitmap = data
        const prototype = CanvasRenderingContext2D.prototype
        const draw = prototype.drawImage
        prototype.drawImage = function (source) {
          const result = Reflect.apply(draw, this, arguments)
          if (source === bitmap) {
            layer = this.canvas
            prototype.drawImage = draw
          }
          return result
        }
      })
      return worker
    },
  })
}

async function inspect(canvas) {
  const { width, height } = canvas
  const ctx = canvas.getContext('2d')
  if (!ctx || ctx.isContextLost?.()) throw Error('Terrain canvas unavailable')
  const { data } = ctx.getImageData(0, 0, width, height)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  const colors = new Set()
  for (let y = 7; y < height; y += 16) {
    for (let x = 7; x < width; x += 16) {
      const i = (width * y + x) * 4
      if (data[i + 3] !== 255) throw Error('Unexpected transparent terrain')
      colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
    }
  }
  const sha256 = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
  return { width, height, colors: colors.size, sha256 }
}

await withRelease('terrain-build', async ({ create, report }) => {
  report.web = web
  report.cases = []
  let terrainHash
  for (const mode of selected) {
    const network = mode === 'web'
    const blocked = mode === 'blocked'
    const row = { mode, requests: 0, unexpected: [] }
    report.cases.push(row)
    const page = await create({ offline: true, viewport: { width: 844, height: 390 } })
    const context = page.context()
    try {
      // File mode has no permitted network destinations. Web mode serves only
      // built local files, with no development server and no live connections.
      const files = new Map()
      if (network) {
        files.set(base, web + '/index.html')
        for (const name of await readdir(web + '/assets')) {
          files.set(base + 'assets/' + name, web + '/assets/' + name)
        }
      }
      context.on('request', (request) => {
        const url = request.url()
        if (url === local || /^(blob|data):/.test(url)) return
        row.requests++
        if (!files.has(url)) row.unexpected.push(url.slice(0, 140))
      })
      page.on('websocket', (socket) => row.unexpected.push(socket.url().slice(0, 140)))
      await context.route(/^https?:/, (route) => {
        const path = files.get(route.request().url())
        return path ? route.fulfill({ path }) : route.abort()
      })
      await page.addInitScript(observe, blocked)
      await page.goto(network ? base : local)
      await loaded(page)
      await at(page, 'world')
      const soil = page.locator('#bloom .world canvas.estate-soil')
      await soil.waitFor({ state: 'visible' })
      row.worker = await page.evaluate(() => window.terrainBuildProbe())
      row.image = await soil.evaluate(inspect)
      const { worker, image } = row
      assert.deepEqual(worker.errors, [])
      // Vite can try both blob: and data: when a browser rejects construction.
      assert.ok(worker.schemes.length > 0 && worker.schemes.every((s) => ['blob:', 'data:'].includes(s)))
      assert.equal(worker.denied, blocked ? worker.schemes.length : 0)
      assert.equal(worker.workers, blocked ? 0 : 1)
      assert.deepEqual(worker.messages, blocked ? [] : [[4048, 1550]])
      assert.equal(worker.used, !blocked, mode + ' bitmap did not reach the visible terrain')
      assert.equal(worker.closed, !blocked)
      assert.deepEqual([image.width, image.height], [4048, 1550])
      assert.ok(image.colors > 100, 'The map must be painted')
      // Include synchronous fallback. Check pixels of the painted layer in
      // the same browser, independently of moving objects or screenshot time.
      terrainHash ??= image.sha256
      assert.equal(image.sha256, terrainHash, mode + ' terrain pixels differ')
      await press(page, 'settings')
      await at(page, 'settings')
      row.settings = true
      assert.deepEqual(row.unexpected, [])
      assert.equal(row.requests > 0, network)
      console.log(mode, worker.schemes, worker.messages, image.sha256, 'settings opened')
    } finally {
      await context.close()
    }
  }
})
