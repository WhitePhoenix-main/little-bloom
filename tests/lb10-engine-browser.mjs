import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, firefox, webkit } from 'playwright-core'
import { frame, portable, release } from './lb10-offline.mjs'

const engines = { chrome: chromium, msedge: chromium, firefox, webkit }
const base = '/little-bloom/'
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
const reason = (error) => String(error.stack ?? error).slice(0, 2300)
const save = (path, data) => writeFile(join(path, 'results.json'), JSON.stringify(data, null, 2) + '\n')

// Only the packaged page and its asset inventory are accessible. The same
// loopback listener rejects proxy traffic instead of forwarding it anywhere.
async function listen(report) {
  const files = new Map()
  const server = createServer((req, res) => {
    const host = '127.0.0.1:' + server.address().port
    const local = 'http://' + host
    const url = req.url.startsWith(local + '/') ? req.url.slice(local.length) : req.url
    if (req.headers.host !== host || !url.startsWith('/')) {
      report.proxyRejected++
      return res.writeHead(403).end()
    }
    const path = url.split('?', 1)[0]
    if (path === '/favicon.ico') return res.writeHead(204).end()
    const bytes = files.get(path)
    if (!bytes) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': types[path.split('.').at(-1)] ?? 'application/octet-stream',
      'Content-Length': bytes.length,
      'Cache-Control': 'no-cache',
    })
    res.end(bytes)
  })
  for (const event of ['connect', 'upgrade'])
    server.on(event, (_, socket) => {
      report.proxyRejected++
      socket.destroy()
    })
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
  const origin = 'http://127.0.0.1:' + server.address().port
  return {
    origin,
    async entry(kind, result) {
      if (kind === 'file') {
        const html = await readFile(portable)
        assert.ok(!html.includes('id="portal-sdk"'))
        assert.ok(!/<script\b[^>]*\ssrc="/.test(html.toString('utf8')))
        result.bytes = html.length
        return pathToFileURL(portable).href
      }
      const root = (await readdir(release)).includes('pages') ? join(release, 'pages') : release
      const html = await readFile(join(root, 'index.html'))
      assert.ok(!html.includes('id="portal-sdk"'))
      files.set(base + 'index.html', html)
      for (const asset of await readdir(join(root, 'assets'), { withFileTypes: true }))
        if (asset.isFile())
          files.set(base + 'assets/' + asset.name, await readFile(join(root, 'assets', asset.name)))
      result.bytes = Array.from(files.values()).reduce((sum, bytes) => sum + bytes.length, 0)
      result.directory = root
      return origin + base + 'index.html'
    },
    close() {
      return new Promise((done) => {
        server.close(done)
        server.closeAllConnections()
      })
    },
  }
}

async function start(engine, origin) {
  const options = { headless: true, proxy: { server: origin, bypass: '127.0.0.1,localhost' } }
  if (engines[engine] === chromium) {
    options.channel = engine
    options.args = [
      '--disable-quic',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    ]
  }
  if (engine === 'firefox')
    options.firefoxUserPrefs = {
      'network.dns.disablePrefetch': true,
      'network.prefetch-next': false,
      'network.http.speculative-parallel-limit': 0,
    }
  return engines[engine].launch(options)
}

async function check(browser, host, folder, kind, scenario, touch) {
  await mkdir(folder, { recursive: true })
  const result = {
    kind,
    touch,
    browser: browser.version(),
    build: release,
    started: new Date().toISOString(),
    status: 'failed',
    reloads: 0,
    requests: 0,
    httpRequests: 0,
    cancelled: [],
    blocked: [],
    errors: [],
    screenshots: [],
  }
  let context, page
  const shot = async (label) => {
    await frame(page, folder, label)
    result.screenshots.push(label + '.png')
  }
  try {
    const url = await host.entry(kind, result)
    context = await browser.newContext({
      locale: 'ru-RU',
      hasTouch: touch,
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
      offline: kind === 'file',
    })
    const allowed = (target) =>
      /^(about|data|blob):/.test(target) ||
      (kind === 'file' ? target === url : target.startsWith(host.origin + '/'))
    await context.route('**/*', (route) => {
      const target = route.request().url()
      if (allowed(target)) return route.continue()
      result.blocked.push(target.slice(0, 140))
      return route.abort('blockedbyclient')
    })
    await context.routeWebSocket('**/*', (socket) => {
      result.blocked.push(socket.url().slice(0, 140))
      return socket.close()
    })
    context.on('request', (request) => {
      result.requests++
      if (/^https?:/.test(request.url())) result.httpRequests++
      if (!allowed(request.url())) result.errors.push('Unexpected request ' + request.url().slice(0, 140))
    })
    context.on('requestfailed', (request) => {
      const url = request.url()
      const error = request.failure()?.errorText ?? 'Request failed'
      // Firefox and WebKit can cancel an obsolete decoration as its scene
      // is removed. Keep that event separate from a failed asset response.
      const interrupted =
        request.resourceType() === 'image' && /ERR_ABORTED|NS_BINDING_ABORTED|Load cancelled/.test(error)
      const events = interrupted ? result.cancelled : result.errors
      events.push(error + ' ' + url.slice(0, 140))
    })
    context.on('response', (response) => {
      if (response.status() >= 400) result.errors.push(response.status() + ' ' + response.url().slice(0, 140))
    })
    page = await context.newPage()
    page.setDefaultTimeout(13000)
    page.setDefaultNavigationTimeout(30000)
    page.on('pageerror', (error) => result.errors.push(error.message.slice(0, 360)))
    page.on('console', (m) => {
      if (m.type() === 'error') result.errors.push(m.text().slice(0, 360))
    })
    await page.goto(url)
    assert.equal(page.url(), url)
    result.environment = await page.evaluate(() => ({
      userAgent: navigator.userAgent,
      webLocks: 'locks' in navigator,
      broadcastChannel: typeof BroadcastChannel === 'function',
      secureContext: window.isSecureContext,
    }))
    await scenario(page, result, shot)
    if (kind === 'file') assert.equal(result.httpRequests, 0)
    assert.deepEqual(result.blocked, [])
    assert.deepEqual(result.errors, [])
    result.status = result.storageRestricted ? 'storage-restricted' : 'passed'
  } catch (error) {
    result.failure = reason(error)
    if (page && !page.isClosed()) {
      try {
        await page.screenshot({ path: join(folder, 'failure.png'), timeout: 3500 })
        result.screenshots.push('failure.png')
      } catch {
        // Preserve the original failure if the browser stopped responding.
      }
    }
  } finally {
    try {
      await context?.close()
    } catch (error) {
      result.status = 'failed'
      result.errors.push(reason(error))
    }
    if (result.errors.length || result.blocked.length) result.status = 'failed'
    await save(folder, result)
  }
  return result
}

export async function runEngine(
  { engine = 'chrome', mode, reportGroup = 'engines', touch = false },
  scenario,
) {
  assert.ok(Object.hasOwn(engines, engine), 'Specify --engine chrome, msedge, firefox or webkit')
  mode ??= engines[engine] === chromium ? 'both' : 'web'
  assert.ok(['web', 'file', 'both'].includes(mode), 'Specify --mode web, file or both')
  assert.ok(['engines', 'engines-studio'].includes(reportGroup), 'Unknown engine report group')
  const root = join('qa/lb10', reportGroup + (touch ? '-touch' : ''), engine)
  await mkdir(root, { recursive: true })
  const summary = {
    engine,
    build: release,
    mode,
    started: new Date().toISOString(),
    proxyRejected: 0,
    cases: {},
  }
  let browser, host
  try {
    host = await listen(summary)
    browser = await start(engine, host.origin)
    summary.browser = browser.version()
    for (const kind of mode === 'both' ? ['web', 'file'] : [mode]) {
      const result = await check(browser, host, join(root, kind), kind, scenario, touch)
      summary.cases[kind] = result.status
      console.log(engine, kind, result.status, result.failure ?? result.storageRestricted ?? '')
      if (result.status === 'failed') process.exitCode = 1
      else if (result.status === 'storage-restricted' && !process.exitCode) process.exitCode = 2
    }
  } catch (error) {
    summary.failure = reason(error)
    throw error
  } finally {
    try {
      await browser?.close()
    } finally {
      await host?.close()
      await save(root, summary)
    }
  }
}
