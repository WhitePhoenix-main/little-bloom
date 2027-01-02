import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createServer } from 'vite'
import { inBrowser } from './lb10-browser.mjs'
import { journal } from './lb10-offline.mjs'
import { player } from './lb10-play.mjs'

// Optional fields set to undefined do not survive the JSON journal.
const runInMemory = async (tab) => JSON.parse(JSON.stringify((await tab.state()).run))
async function twoWriters({ open, browser }) {
  const context = await browser.newContext({
    viewport: { width: 1024, height: 768 },
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    reducedMotion: 'no-preference',
  })
  const options = { size: [1024, 768], extra: '&clock=manual', context }
  const one = await open(options)
  await one.hit('prepare', '1')
  await one.at('prepare')
  await one.hit('launch', '1.0')
  await one.at('counter')
  const first = player(one)
  await one.page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await one.hit('stem', 'daisy.white')
  await one.hit('paper', 'cream')
  await first.tick(0.35)
  await one.shot('wrapping', 600)
  await one.hit('pause')
  await one.at('pause')
  const current = await journal(one.page)
  const saved = current.snapshot.run
  assert.equal(saved.tray.job, 'paper')
  assert.ok(saved.tray.left > 0 && saved.tray.left < saved.tray.duration)
  assert.deepEqual(saved, await runInMemory(one))
  await one.hit('back')
  await one.at('counter')
  const other = await open(options)
  await other.at('counter')
  assert.deepEqual(await runInMemory(other), saved)
  await other.top.locator('.sb-board.sb-working').waitFor()
  await other.shot('second-tab', 600)
  const second = player(other)
  await second.tick(saved.tray.left)
  await other.hit('ribbon', 'red')
  await one.at('recovery')
  await one.top.locator('[data-save-state="conflict"]').waitFor()
  await one.audit('conflicting counter')
  await one.shot('write-conflict')
  const target = await journal(other.page)
  assert.ok(target.revision > current.revision)
  assert.equal(target.snapshot.run.tray.job, 'ribbon')
  for (const key of ['save-import', 'save-now', 'save-dismiss', 'save-reset'])
    assert.equal(await one.find(key).count(), 0)
  assert.equal(await one.find('save-export').count(), 1)
  await one.page.keyboard.press('Escape')
  await one.at('recovery')
  await first.tick(120)
  assert.deepEqual(await runInMemory(one), saved)
  assert.equal(await one.page.evaluate(() => window.bloom.save()), false)
  assert.deepEqual(await journal(one.page), target)
  await Promise.all([one.page.waitForEvent('load'), one.hit('save-reload')])
  await one.ready()
  await one.at('counter')
  assert.deepEqual(await runInMemory(one), target.snapshot.run)
  await one.shot('resumed-ribbon', 600)
  await first.tick(target.snapshot.run.tray.left)
  await one.hit('order', saved.guests[0].orders[0].id)
  await other.top.locator('[data-save-state="conflict"]').waitFor()
  await other.shot('other-tab-blocked')
  const sale = await journal(one.page)
  assert.equal(sale.snapshot.run.receipts.length, 1)
  assert.equal(sale.snapshot.run.score.served, 1)
  assert.equal(sale.snapshot.run.attempt, saved.attempt)
  await other.page.close()
  assert.deepEqual(await journal(one.page), sale)
  assert.equal(await first.win(), 2)
  const victory = (await journal(one.page)).snapshot
  assert.equal(victory.payout.served, 3)
  assert.equal(victory.coins, 30)
  assert.equal(victory.lastSettlement, 1)
  await one.reload()
  await one.at('result')
  assert.deepEqual((await journal(one.page)).snapshot.payout, victory.payout)
  await one.shot('one-payout', 900)
  await context.close()
  return { conflicts: 2, revisions: [current.revision, target.revision, sale.revision], coins: victory.coins }
}

// Run inside a fresh Chrome, outside DevTools focus emulation. The second
// tab really covers the first for longer than a complete handoff.
async function exercise() {
  const frame = document.querySelector('iframe')
  const w = frame.contentWindow,
    d = frame.contentDocument
  const send = (result) => fetch('/tab-result', { method: 'POST', body: JSON.stringify(result) })
  w.addEventListener('error', (e) => send({ error: e.message }))
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve))
  const wait = async (ready) => {
    while (!ready()) await next()
  }
  const hit = (act, id) =>
    d.querySelector('#bloom>.screen:last-child [data-act="' + act + '"][data-id="' + id + '"]').click()
  try {
    w.focus()
    await wait(() => w.bloom?.top?.page === 'world' && !w.bloom.locked && d.hasFocus())
    hit('prepare', '1')
    hit('launch', '1.0')
    await wait(() => !w.bloom.locked && d.hasFocus() && d.querySelector('.counter:not(.sb-paused)'))
    hit('stem', 'daisy.white')
    const r = w.bloom.p.run
    hit('paper', 'cream')
    w.stepBloom(0.35)
    // Let the stem's short real-time entrance settle. The paper clock
    // remains at 0.35 s until the next deliberate simulation step.
    await new Promise((resolve) => setTimeout(resolve, 600))
    await next()
    w.stepBloom(0)
    const sample = () => {
      let pixels = 0
      const canvas = d.querySelector('.sb-bundle')
      for (const byte of canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data)
        pixels = (Math.imul(pixels, 31) + byte) >>> 0
      return {
        elapsed: r.elapsed,
        job: r.tray.job,
        remaining: r.tray.left,
        stockIn: r.buckets[0].left,
        patience: r.guests[0].left,
        pixels,
        bar: Number(d.querySelector('.sb-workbar').style.getPropertyValue('--done')),
      }
    }
    function cover(measure) {
      return new Promise((resolve, reject) => {
        const stats = { states: [] }
        const changed = () => {
          try {
            stats.states.push(d.visibilityState)
            if (d.hidden) {
              stats.locked = w.bloom.locked
              w.stepBloom(90)
              stats.hidden = measure()
              stats.start = performance.now()
            } else {
              stats.hiddenMs = Math.round(performance.now() - stats.start)
              delete stats.start
              d.removeEventListener('visibilitychange', changed)
              stats.restored = measure()
              resolve(stats)
            }
          } catch (error) {
            reject(error)
          }
        }
        d.addEventListener('visibilitychange', changed)
        if (!window.open('/tab-cover', '_blank')) reject(Error('Chrome blocked the temporary cover tab'))
      })
    }
    // A Chrome canvas can switch from GPU to software rasterization on
    // repeated getImageData. Establish a stable baseline before switching.
    const reads = [sample().pixels, sample().pixels, sample().pixels]
    const before = sample()
    const wrapping = await cover(sample)
    await next()
    w.focus()
    await wait(
      () => !w.bloom.locked && d.hasFocus() && !d.querySelector('.counter').classList.contains('sb-paused'),
    )
    w.stepBloom(0.25)
    const resumed = sample()
    const records = ['little-bloom:17:a', 'little-bloom:17:b'].map((k) => JSON.parse(localStorage.getItem(k)))
    const saved = records.filter(Boolean).sort((a, b) => b.revision - a.revision)[0].snapshot.run
    w.stepBloom(r.tray.left)
    hit('ribbon', 'red')
    w.stepBloom(r.tray.left)
    hit('order', r.guests[0].orders[0].id)
    const flight = d.querySelector('.sb-flight')?.getAnimations()[0]
    if (!flight)
      return send({
        error: 'No handoff after final ribbon',
        reads,
        before,
        wrapping,
        resumed,
        tray: r.tray,
        score: r.score,
      })
    await flight.ready
    await next()
    const measure = () => ({
      time: flight.currentTime,
      state: flight.playState,
      served: r.score.served,
      elapsed: r.elapsed,
    })
    const handoff = await cover(measure)
    const restoredAt = performance.now()
    w.focus()
    await wait(() => !w.bloom.locked && d.hasFocus())
    await flight.finished
    handoff.remainingMs = performance.now() - restoredAt
    await next()
    await send({
      reads,
      before,
      wrapping,
      saved: saved.tray.left,
      resumed,
      handoff,
      duration: flight.effect.getTiming().duration,
      finished: measure(),
      status: w.bloom.journal.status,
      flights: d.querySelectorAll('.sb-flight').length,
      receipts: r.receipts.length,
    })
  } catch (error) {
    await send({ error: String(error), trace: error.stack })
  }
}

async function nativeTabs() {
  const result = Promise.withResolvers()
  const server = await createServer({
    cacheDir: 'node_modules/.vite-lb10-native-' + process.pid,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
    plugins: [
      {
        name: 'native-tabs',
        configureServer(vite) {
          vite.middlewares.use((req, res, next) => {
            if (req.url === '/tab-cover' || req.url === '/tab-test') {
              res.setHeader('content-type', 'text/html; charset=utf-8')
              res.end(
                req.url === '/tab-cover'
                  ? '<script>setTimeout(()=>window.close(),1550)</script>'
                  : '<iframe src="/index.html?qa&clock=manual" width="1024" height="768"></iframe><script>window.onload=' +
                      exercise.toString() +
                      '</script>',
              )
            } else if (req.url === '/tab-result' && req.method === 'POST') {
              let body = ''
              req.on('data', (chunk) => {
                body += chunk
              })
              req.on('end', () => {
                res.end('ok')
                try {
                  result.resolve(JSON.parse(body))
                } catch (error) {
                  result.reject(error)
                }
              })
            } else next()
          })
        },
      },
    ],
  })
  await server.listen()
  const temp = resolve(tmpdir())
  const profile = await mkdtemp(join(temp, 'bloom-lb10-tabs-'))
  const chrome =
    process.env.CHROME_PATH ??
    (process.platform === 'win32'
      ? join(process.env.ProgramFiles || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
      : process.platform === 'darwin'
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : 'google-chrome')
  const child = spawn(
    chrome,
    [
      '--headless',
      '--disable-popup-blocking',
      '--disable-extensions',
      '--no-default-browser-check',
      '--no-first-run',
      '--user-data-dir=' + profile,
      server.resolvedUrls.local[0] + 'tab-test',
    ],
    { windowsHide: true, stdio: 'ignore' },
  )
  const done = new Promise((resolveExit) =>
    child.once('close', (code) => {
      result.reject(Error('Native tab test closed with ' + code))
      resolveExit()
    }),
  )
  child.once('error', result.reject)
  const timeout = setTimeout(() => result.reject(Error('Native tab test timeout')), 35000)
  try {
    return await result.promise
  } finally {
    clearTimeout(timeout)
    child.kill()
    await done
    await server.close()
    if (dirname(resolve(profile)) === temp && /^bloom-lb10-tabs-[a-zA-Z0-9]+$/.test(basename(profile)))
      await rm(profile, { recursive: true, force: true, maxRetries: 6 })
  }
}

function verify({
  error,
  before,
  wrapping,
  saved,
  resumed,
  handoff,
  duration,
  finished,
  status,
  flights,
  receipts,
}) {
  assert.ifError(error)
  assert.equal(status, 'ok')
  assert.equal(before.job, 'paper')
  assert.ok(before.pixels && before.bar > 0 && before.bar < 1)
  for (const cycle of [wrapping, handoff]) {
    assert.deepEqual(cycle.states, ['hidden', 'visible'])
    assert.equal(cycle.locked, true)
    assert.ok(cycle.hiddenMs > duration)
  }
  assert.deepEqual(wrapping.hidden, before)
  assert.deepEqual(wrapping.restored, before)
  assert.equal(saved, before.remaining)
  assert.equal(resumed.job, 'paper')
  assert.equal(resumed.elapsed, before.elapsed + 0.25)
  assert.equal(resumed.remaining, before.remaining - 0.25)
  assert.ok(resumed.bar > before.bar && resumed.pixels !== before.pixels)
  assert.equal(handoff.hidden.state, 'paused')
  assert.equal(handoff.hidden.elapsed, handoff.restored.elapsed)
  assert.equal(handoff.hidden.time, handoff.restored.time)
  assert.equal(handoff.hidden.served, 1)
  assert.ok(handoff.restored.time < duration)
  // A paused WAAPI animation can still jump on the first frame if it was
  // played before the document timeline advanced. Check the visible time.
  assert.ok(
    handoff.remainingMs + handoff.restored.time >= duration - 100,
    'The delivery skipped its visible tail',
  )
  assert.equal(finished.state, 'finished')
  assert.equal(finished.served, 1)
  assert.equal(flights, 0)
  assert.equal(receipts, 1)
}

const output = 'qa/lb10/tabs/results.json'
const report = { passed: false }
try {
  await inBrowser(
    async (tools) => {
      report.writers = await twoWriters(tools)
    },
    { folder: 'tabs' },
  )
  console.log('Two tabs · interrupted wrapping, two conflicts, guarded reload, one payout', report.writers)
  report.native = await nativeTabs()
  verify(report.native)
  console.log('Native Chrome · wrapping and handoff frozen on visibilitychange', report.native)
  report.passed = true
} finally {
  await writeFile(output, JSON.stringify(report, null, 2) + '\n')
}
