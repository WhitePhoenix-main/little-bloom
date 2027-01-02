import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createServer } from 'vite'
import { inBrowser } from './lb10-browser.mjs'
import { journal } from './lb10-offline.mjs'

// A private Vite origin and fresh browser contexts. Neither production hosts
// nor any existing browser profile are opened by these tests.
const entry = 'index.html'
assert.ok(readFileSync(entry, 'utf8').includes('src/lb10/main.ts'))
const current = ['little-bloom:17:a', 'little-bloom:17:b']
const classic = 'little-bloom:save:a'
const fixture = (id) => readFileSync('tests/fixtures/lb10/legacy-' + id + '.json', 'utf8').trim()
const partial = fixture('forest10-v16')
const pilot = fixture('pilot28')
const future = JSON.stringify({ version: 999 })

const seed = (records) => (page) =>
  page.addInitScript((records) => {
    if (location.protocol !== 'http:' || sessionStorage.getItem('prepared')) return
    for (const [key, value] of Object.entries(records)) localStorage.setItem(key, value)
    sessionStorage.setItem('prepared', 'yes')
  }, records)
const records = (page) => page.evaluate((keys) => keys.map((k) => localStorage.getItem(k)), current)
const status = (page) => page.evaluate(() => window.bloom.journal.status)
const openMenu = async (game) => {
  await game.page.evaluate(() => window.bloom.act('saves'))
  await game.at('recovery')
}
const initial = async (game, expected) => {
  await game.at('recovery')
  assert.equal(await status(game.page), expected)
  assert.equal(await game.top.locator('[data-save-state]').getAttribute('data-save-state'), expected)
}
async function load(game, source, ok = true) {
  const picker = game.page.waitForEvent('filechooser')
  await game.hit('save-import')
  await (
    await picker
  ).setFiles({ name: 'Little-Bloom.json', mimeType: 'application/json', buffer: Buffer.from(source) })
  await (ok ? game.find('save-confirm') : game.top.locator('.save-message')).waitFor()
}
async function backup(game) {
  const started = game.page.waitForEvent('download')
  await game.hit('save-export')
  const download = await started
  assert.match(download.suggestedFilename(), /^Little-Bloom-\d{4}-\d{2}-\d{2}\.json$/)
  const stream = await download.createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8')
  await download.delete()
  assert.equal(JSON.parse(text).version, 17)
  return text
}

// Both tabs can open the same journal without Web Locks. With an active writer
// the previous owner instead becomes read-only at handover, before any write.
async function staleImport(browser, launch, withLocks) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 810 },
    reducedMotion: 'reduce',
  })
  if (!withLocks)
    await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))

  async function conflict(game) {
    await game.top.locator('[data-save-state="conflict"]').waitFor()
    await initial(game, 'conflict')
    assert.ok(await game.page.evaluate(() => window.bloom.protected))
    for (const action of ['save-import', 'save-now', 'save-reset', 'save-confirm'])
      assert.equal(await game.find(action).count(), 0)
  }
  async function owner(game) {
    assert.equal(await status(game.page), 'ok')
    assert.equal(await game.page.evaluate(() => window.bloom.protected), false)
    const counts = await game.page.evaluate(async () => {
      if (!navigator.locks?.request) return null
      const { held, pending } = await navigator.locks.query()
      return [held, pending].map((group) =>
        group.filter((item) => item.name === 'little-bloom:17:writer').length,
      )
    })
    assert.deepEqual(counts, withLocks ? [1, 0] : null)
  }
  async function resume(game) {
    await Promise.all([game.page.waitForEvent('load'), game.hit('save-reload')])
    await game.ready()
    await owner(game)
    assert.equal((await game.state()).cleared, 9)
  }

  const left = await launch({ context })
  await owner(left)
  await left.page.evaluate(() => window.bloom.open('display', '', '', 'root'))
  await left.hit('new-design')
  await left.at('editor')
  await left.top.locator('.name-field input').fill('Лесной букет')
  const right = await launch({ context })
  await owner(right)
  if (withLocks) await conflict(left)
  else await owner(left)
  await openMenu(right)
  await load(right, partial)
  await right.hit('save-confirm')
  await conflict(left)
  await left.audit('two-tab conflict', true)
  await left.shot(withLocks ? 'conflict-ru' : 'conflict-fallback-ru')
  const local = JSON.parse(await backup(left)).snapshot
  assert.equal(local.display.draft.value.name, 'Лесной букет')
  const winner = await records(right.page)
  await left.page.keyboard.press('Escape')
  await left.at('recovery')
  assert.equal(await left.find('save-import').count(), 0)
  assert.deepEqual(await records(left.page), winner)
  await resume(left)
  await openMenu(left)
  await load(left, pilot)
  assert.deepEqual(await records(left.page), winner)

  if (withLocks) {
    await conflict(right)
    await right.page.evaluate(() => window.bloom.act('save-now'))
    assert.deepEqual(await records(right.page), winner)
    await resume(right)
    await conflict(left)
    assert.deepEqual(await records(left.page), winner, 'Handover alone must not rewrite either slot')
  } else {
    await owner(right)
    await initial(left, 'ok')
    await left.find('save-confirm').waitFor()
  }
  await openMenu(right)
  const before = await journal(right.page)
  await right.hit('save-now')
  const after = await journal(right.page)
  assert.equal(after.revision, before.revision + 1)
  assert.equal(after.snapshot.cleared, 9)
  const finalPair = await records(right.page)
  await conflict(left)
  await left.page.evaluate(() => window.bloom.act('save-confirm'))
  assert.equal((await left.state()).cleared, 9)
  assert.deepEqual(await records(left.page), finalPair, 'Stale import replaced the active journal')
  await owner(right)
  await context.close()
  console.log(
    'Chrome · draft export, stale confirmation rejection and safe reload',
    withLocks ? 'with Web Locks' : 'without Web Locks',
  )
}

const browserCases = () =>
  inBrowser(
    async ({ open, browser }) => {
      const launch = (opts) => open({ entry, extra: '&clock=manual', ...opts })
      const normal = await launch({ size: [1440, 810] })
      await openMenu(normal)
      await initial(normal, 'ok')
      await normal.hit('save-now')
      await normal.audit('save menu', true)
      await normal.shot('saves-ru')
      const initialCopy = await backup(normal)
      const before = await normal.state()
      const initialSlots = await records(normal.page)
      await load(normal, '{"broken"', false)
      const notice = normal.top.locator('.save-message')
      assert.match(await notice.innerText(), /повреждён/)
      await load(normal, Buffer.alloc(270000), false)
      assert.match(await notice.innerText(), /256 КиБ/)
      const wide = await normal.page.evaluate(async (text) => {
        const { encode } = await import('/src/journal.ts')
        const { snapshot } = JSON.parse(text)
        return encode({ ...snapshot, extension: 'x'.repeat(193 * 1024) })
      }, partial)
      assert.ok(Buffer.byteLength(wide) < 256 * 1024)
      await load(normal, wide, false)
      assert.match(await notice.innerText(), /192 КиБ/)
      await normal.shot('import-reserve-ru')
      assert.deepEqual(await normal.state(), before)
      assert.deepEqual(await records(normal.page), initialSlots)
      await load(normal, partial)
      await normal.audit('old two-tray preview', true)
      await normal.shot('import-ru')
      await normal.page.keyboard.press('Escape')
      assert.equal(await normal.find('save-confirm').count(), 0)
      assert.deepEqual(await records(normal.page), initialSlots)
      await load(normal, partial)
      await normal.hit('save-confirm')
      const converted = await normal.state()
      assert.equal(converted.cleared, 9)
      assert.equal(converted.coins, 1483)
      assert.deepEqual(
        converted.legacy.original.shifts.forest.trays.map((t) => t.packed),
        [
          [1, 1, 0],
          [1, 0, 0],
        ],
      )
      assert.equal(converted.marks['L10-S1'].paid, 0)
      await normal.reload()
      assert.equal((await normal.state()).cleared, 9)
      await openMenu(normal)
      const exported = await backup(normal)
      await load(normal, pilot)
      await normal.hit('save-confirm')
      assert.equal((await normal.state()).cleared, 28)
      await openMenu(normal)
      await load(normal, exported)
      await normal.hit('save-confirm')
      assert.deepEqual((await normal.state()).legacy, converted.legacy)
      await normal.page.close()
      console.log(
        'Chrome · export, invalid and oversized files, cancelled replacement, two trays, pilot and v17 reload',
      )

      const broken = await launch({
        size: [844, 390],
        before: seed({ [current[0]]: '{', [classic]: partial }),
      })
      await initial(broken, 'corrupt')
      await broken.audit('corrupt touch', true)
      await broken.shot('damaged-touch-ru')
      await broken.page.keyboard.press('Escape')
      await broken.at('recovery')
      await broken.hit('save-reset')
      await broken.hit('save-cancel')
      assert.deepEqual(await records(broken.page), ['{', null])
      await load(broken, pilot)
      await broken.audit('touch import confirmation', true)
      await broken.hit('save-confirm')
      assert.equal((await broken.state()).coins, 9567)
      assert.equal(await broken.page.evaluate((k) => localStorage.getItem(k), classic), partial)
      assert.equal(await broken.page.evaluate(() => window.bloom.protected), false)
      await broken.reload()
      assert.equal((await broken.state()).cleared, 28)
      await broken.page.close()

      const reset = await launch({
        lang: 'en',
        size: [1024, 768],
        before: seed({ [current[0]]: '{', [current[1]]: '[]' }),
      })
      await initial(reset, 'corrupt')
      await reset.hit('save-reset')
      assert.deepEqual(await records(reset.page), ['{', '[]'])
      await reset.audit('explicit reset', true)
      await reset.hit('save-confirm')
      const [clean, untouched] = await records(reset.page)
      assert.equal(JSON.parse(clean).snapshot.cleared, 0)
      assert.equal(untouched, '[]')
      await reset.reload()
      await initial(reset, 'recovered')
      await reset.shot('recovered-en')
      await reset.hit('save-now')
      assert.equal(await status(reset.page), 'ok')
      await reset.reload()
      assert.equal(await status(reset.page), 'ok')
      await reset.page.close()

      const latest = await launch({
        lang: 'en',
        size: [844, 390],
        before: seed({ [current[0]]: future, [current[1]]: initialCopy }),
      })
      await initial(latest, 'newer')
      for (const a of ['save-import', 'save-now', 'save-reset']) assert.equal(await latest.find(a).count(), 0)
      await latest.page.evaluate(() => {
        for (const a of ['save-now', 'save-reset', 'save-confirm']) window.bloom.act(a)
      })
      await latest.audit('future version guard', true)
      await latest.page.keyboard.press('Escape')
      await latest.at('recovery')
      assert.deepEqual(await records(latest.page), [future, initialCopy])
      await latest.page.close()
      console.log(
        'Chrome · protected corrupt records, explicit reset, recovered backup and newer version lock',
      )

      const quota = await launch({
        lang: 'en',
        size: [844, 390],
        before: async (page) => {
          await seed({ [current[0]]: initialCopy })(page)
          await page.addInitScript(() => {
            const write = Storage.prototype.setItem
            Storage.prototype.setItem = function (key, value) {
              if (window.quotaFull && key.startsWith('little-bloom:17:'))
                throw new DOMException('Full', 'QuotaExceededError')
              return write.call(this, key, value)
            }
          })
        },
      })
      await openMenu(quota)
      await quota.page.evaluate(() => (window.quotaFull = true))
      await load(quota, partial)
      await quota.hit('save-confirm')
      await initial(quota, 'unavailable')
      assert.equal((await quota.state()).cleared, 0)
      assert.deepEqual(await records(quota.page), [initialCopy, null])
      await load(quota, partial)
      await quota.audit('temporary import', true)
      await quota.shot('temporary-en')
      await quota.hit('save-confirm')
      assert.equal((await quota.state()).cleared, 9)
      assert.equal(await status(quota.page), 'temporary')
      await quota.page.evaluate(() => (window.quotaFull = false))
      await openMenu(quota)
      assert.equal(await quota.find('save-now').count(), 0)
      assert.equal(JSON.parse(await backup(quota)).snapshot.cleared, 9)
      assert.deepEqual(await records(quota.page), [initialCopy, null])
      await quota.reload()
      assert.equal((await quota.state()).cleared, 0)
      await quota.page.close()

      const denied = await launch({
        size: [1024, 768],
        before: (page) =>
          page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {
              configurable: true,
              get() {
                throw new DOMException('Blocked', 'SecurityError')
              },
            })
          }),
      })
      await initial(denied, 'unavailable')
      await denied.audit('storage blocked', true)
      await load(denied, pilot)
      await denied.hit('save-confirm')
      assert.equal(await status(denied.page), 'temporary')
      assert.equal((await denied.state()).cleared, 28)
      await denied.page.close()
      console.log(
        'Chrome · quota rollback, explicit temporary import, no writes after access returns and unavailable storage',
      )

      await staleImport(browser, launch, true)
      await staleImport(browser, launch, false)

      const game = await launch({ fixture: 'orders', size: [844, 390] })
      await game.at('counter')
      await game.page.evaluate(() => window.stepBloom(1))
      const old = await game.state()
      await openMenu(game)
      await game.page.evaluate(() => window.stepBloom(60))
      assert.equal((await game.state()).run.elapsed, old.run.elapsed)
      const inFlight = await backup(game)
      await game.hit('save-dismiss')
      await game.at('counter')
      await game.page.evaluate(() => window.stepBloom(1))
      assert.equal((await game.state()).run.elapsed, old.run.elapsed + 1)
      await openMenu(game)
      await load(game, inFlight)
      await game.hit('save-confirm')
      await game.at('counter')
      assert.deepEqual((await game.state()).run, old.run)
      await game.page.close()
      console.log('Chrome · in-progress shift pauses during recovery and resumes at the saved instant')

      const portal = await launch({
        lang: 'en',
        size: [844, 390],
        before: async (page) => {
          await page.addInitScript(() => {
            window.YaGames = {
              init: async () => ({
                environment: { i18n: { lang: 'en' } },
                features: { LoadingAPI: { ready() {} } },
                on() {},
              }),
            }
            const mark = () => {
              if (document.documentElement) document.documentElement.dataset.portal = 'yandex'
            }
            if (document.documentElement) mark()
            else {
              const observer = new MutationObserver(() => {
                if (!document.documentElement) return
                observer.disconnect()
                mark()
              })
              observer.observe(document, { childList: true })
            }
          })
        },
      })
      await openMenu(portal)
      assert.equal(await portal.page.evaluate(() => document.documentElement.dataset.portal), 'yandex')
      assert.equal(await portal.find('save-export').count(), 0)
      assert.equal(await portal.find('save-import').count(), 0)
      assert.equal(await portal.top.locator('input[type=file]').count(), 0)
      await portal.hit('save-now')
      assert.equal(await status(portal.page), 'ok')
      await portal.page.close()
      console.log('Chrome · mocked portal has no file actions')
    },
    { folder: 'recovery' },
  )

// Like test:tabs, launch an isolated Chrome without DevTools focus emulation.
// The browser itself hides and restores the first tab when a second tab opens.
async function nativeTabs() {
  const page = `<!doctype html>
    <button id="outside">Outside game</button>
    <iframe src="/${entry}?qa&fixture=orders&clock=manual" width="1024" height="768"></iframe>
    <script>
      const finish=value=>fetch('/recovery-result',{method:'POST',body:JSON.stringify(value)})
      window.onerror=message=>finish({error:message})
      const frame=document.querySelector('iframe')
      frame.onload=()=>{
        const w=frame.contentWindow,d=frame.contentDocument
        w.addEventListener('error',e=>finish({error:e.message}))
        function begin(){
          w.focus()
          if(!w.bloom?.top||w.bloom.locked||!d.hasFocus())return requestAnimationFrame(begin)
          const run=w.bloom.p.run
          w.stepBloom(1)
          const result={start:run.elapsed,states:[]}
          d.addEventListener('visibilitychange',()=>{
            result.states.push(d.visibilityState)
            if(d.hidden) {
              w.stepBloom(90)
              result.hidden=run.elapsed
              return
            }
            // A visible iframe can wait a frame for the native window to
            // receive keyboard focus. The counter deliberately needs both.
            requestAnimationFrame(function resume(){
              w.focus()
              if (!d.hasFocus()) {
                w.stepBloom(10)
                if(run.elapsed!==result.start) return finish({error:'clock advanced before focus',result})
                result.unfocusedFrames=(result.unfocusedFrames||0)+1
                return requestAnimationFrame(resume)
              }
              result.focused=d.hasFocus()
              result.locked=w.bloom.locked
              w.stepBloom(.5)
              result.resumed=run.elapsed
              document.getElementById('outside').focus()
              requestAnimationFrame(()=>{
                result.outside=!d.hasFocus()&&!d.hidden
                w.stepBloom(60)
                result.pausedAgain=run.elapsed
                w.focus()
                requestAnimationFrame(()=>{
                  result.refocused=d.hasFocus()
                  w.stepBloom(.5)
                  result.last=run.elapsed
                  result.status=w.bloom.journal.status
                  finish(result)
                })
              })
            })
          })
          window.open('/recovery-cover','_blank')
        }
        begin()
      }
    </script>`
  const result = Promise.withResolvers()
  const server = await createServer({
    cacheDir: 'node_modules/.vite-lb10-tabs-' + process.pid,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
    plugins: [
      {
        name: 'recovery-tabs',
        configureServer(vite) {
          vite.middlewares.use((req, res, next) => {
            if (req.url === '/recovery-tabs' || req.url === '/recovery-cover') {
              res.setHeader('content-type', 'text/html')
              res.end(
                req.url === '/recovery-tabs'
                  ? page
                  : '<!doctype html><script>setTimeout(()=>window.close(),700)</script>',
              )
            } else if (req.url === '/recovery-result') {
              let body = ''
              req.on('data', (chunk) => (body += chunk))
              req.on('end', () => {
                res.end('ok')
                result.resolve(JSON.parse(body))
              })
            } else next()
          })
        },
      },
    ],
  })
  await server.listen()
  const temp = resolve(tmpdir())
  const profile = await mkdtemp(join(temp, 'bloom-recovery-'))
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
      server.resolvedUrls.local[0] + 'recovery-tabs',
    ],
    { windowsHide: true, stdio: 'ignore' },
  )
  const done = new Promise((resolveExit) =>
    child.once('close', (code) => {
      result.reject(new Error('Native tab test closed: ' + code))
      resolveExit()
    }),
  )
  child.once('error', result.reject)
  const timeout = setTimeout(() => result.reject(new Error('Native tab test timeout')), 60000)
  try {
    const { unfocusedFrames = 0, ...timing } = await result.promise
    console.log('Chrome · visible frames waiting for keyboard focus', unfocusedFrames)
    assert.deepEqual(timing, {
      start: 1,
      states: ['hidden', 'visible'],
      hidden: 1,
      focused: true,
      locked: false,
      resumed: 1.5,
      outside: true,
      pausedAgain: 1.5,
      refocused: true,
      last: 2,
      status: 'ok',
    })
    console.log('Chrome · native hidden tab pauses time and resumes without a jump')
  } finally {
    clearTimeout(timeout)
    child.kill()
    await done
    await server.close()
    if (dirname(resolve(profile)) === temp && /^bloom-recovery-[a-zA-Z0-9]+$/.test(basename(profile)))
      await rm(profile, { recursive: true, force: true, maxRetries: 6 })
  }
}
if (!process.argv.includes('--native-only')) await browserCases()
await nativeTabs()
