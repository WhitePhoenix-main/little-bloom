import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'
import { journal } from './lb10-offline.mjs'

const key = 'little-bloom:17:writer'
const a = 'little-bloom:17:a'
const b = 'little-bloom:17:b'
const backup = await readFile('tests/fixtures/lb10/legacy-forest10-v16.json')
const size = [844, 390]
const options = { size, lang: 'ru', touch: false, extra: '&clock=manual&ads=success' }
const transition = (page, name) =>
  page.evaluate((type) => window.dispatchEvent(new PageTransitionEvent(type, { persisted: true })), name)
const pair = (page) => page.evaluate((keys) => keys.map((k) => localStorage.getItem(k)), [a, b])
const status = (g, state) => g.top.locator('[data-save-state="' + state + '"]').waitFor()
const active = (g) => g.page.locator('#bloom:not([inert])').waitFor()
// An imported level-9 profile can open the delayed first seed on top of the map.
const estate = (g) => g.page.locator('#bloom>[data-page="world"]').waitFor({ state: 'attached' })
const locks = (page) =>
  page.evaluate(async (key) => {
    const { held, pending } = await navigator.locks.query()
    return [held, pending].map((group) => group.filter((entry) => entry.name === key).length)
  }, key)
const choose = async (g) => {
  const wait = g.page.waitForEvent('filechooser')
  await g.hit('save-import')
  await (await wait).setFiles({
    name: 'Little-Bloom-v16.json',
    mimeType: 'application/json',
    buffer: backup,
  })
  await g.find('save-confirm').waitFor()
}
async function counter(g) {
  await g.at('world')
  await g.hit('prepare', 1)
  await g.hit('launch')
  await g.at('counter')
  await active(g)
  await g.hit('stem', 'daisy.white')
  await g.hit('paper', 'cream')
  await g.page.evaluate(() => window.stepBloom(0.35))
}
async function saves(g) {
  await g.hit('pause')
  await g.hit('settings')
  await g.hit('saves')
  await g.at('recovery')
}

async function competing({ enter }) {
  const old = await enter()
  await counter(old)
  const exact = await old.state()
  const [left, right] = await Promise.all([enter(), enter({ lang: 'en' })])
  await status(old, 'conflict')
  const state = (g) => g.page.evaluate(() => ({
    protected: window.bloom.protected,
    view: window.bloom.top.page,
  }))
  const views = await Promise.all([state(left), state(right)])
  assert.equal(views.filter((v) => v.protected && v.view === 'recovery').length, 1)
  assert.equal(views.filter((v) => !v.protected && v.view === 'counter').length, 1)
  assert.deepEqual(await locks(old.page), [1, 0])
  const [winner, loser] = views[0].protected ? [right, left] : [left, right]
  assert.deepEqual(JSON.parse(JSON.stringify((await winner.state()).run)), JSON.parse(JSON.stringify(exact.run)))
  await old.page.close()
  await loser.page.close()
  const entry = await journal(winner.page)
  assert.deepEqual(entry.snapshot.run, JSON.parse(JSON.stringify(exact.run)))
  return entry.revision
}

async function replacement({ enter }) {
  const first = await enter()
  await counter(first)
  await saves(first)
  await choose(first)
  const interrupted = await journal(first.page)
  assert.equal(interrupted.snapshot.run.tray.job, 'paper')
  const second = await enter()
  await second.at('counter')
  await status(first, 'conflict')
  assert.equal(await first.find('save-confirm').count(), 0)
  assert.equal(await first.find('save-export').count(), 1)
  await first.audit('Superseded import', true)
  await first.shot('pending-import')
  assert.deepEqual(await journal(second.page), interrupted, 'Unchanged autosave changed the revision')
  assert.deepEqual(await locks(second.page), [1, 0])
  await saves(second)
  await choose(second)
  await Promise.all([second.hit('save-confirm'), first.page.close({ runBeforeUnload: true })])
  await estate(second)
  const imported = await journal(second.page)
  assert.equal(imported.snapshot.cleared, 9)
  assert.equal(imported.revision, interrupted.revision + 1)
  await second.reload()
  await estate(second)
  assert.equal((await second.state()).cleared, 9)
  const third = await enter({ lang: 'en' })
  await estate(third)
  await status(second, 'conflict')
  assert.equal((await third.state()).cleared, 9)
  await second.page.close()
  assert.deepEqual(await journal(third.page), imported)
  return [interrupted.revision, imported.revision]
}

async function repair({ enter }) {
  const first = await enter({
    before: (page) => page.addInitScript((key) => localStorage.setItem(key, '{'), a),
  })
  await status(first, 'corrupt')
  await transition(first.page, 'pagehide')
  await transition(first.page, 'pageshow')
  await active(first)
  await status(first, 'corrupt')
  assert.deepEqual(await locks(first.page), [1, 0])
  const second = await enter({ lang: 'en' })
  await status(first, 'conflict')
  await status(second, 'corrupt')
  assert.equal(await first.find('save-export').count(), 0)
  assert.equal(await first.top.locator('.save-card').count(), 0)
  await transition(second.page, 'pagehide')
  await transition(second.page, 'pageshow')
  await active(second)
  await choose(second)
  await second.hit('save-confirm')
  await estate(second)
  assert.equal((await journal(second.page)).snapshot.cleared, 9)
  assert.equal(await first.find('save-export').count(), 0)
  return true
}

async function full({ enter }) {
  const first = await enter()
  await counter(first)
  const initial = await journal(first.page)
  const time = await first.page.evaluate(() => {
    const set = Storage.prototype.setItem
    window.denySaves = true
    Storage.prototype.setItem = function (key, value) {
      if (window.denySaves && key.startsWith('little-bloom:17:'))
        throw new DOMException('Full', 'QuotaExceededError')
      return set.call(this, key, value)
    }
    window.stepBloom(0.15)
    return window.bloom.p.run.elapsed
  })
  assert.ok(time > initial.snapshot.run.elapsed)
  const second = await enter({ lang: 'en' })
  await status(first, 'unavailable')
  await status(second, 'conflict')
  await first.shot('keep-local')
  await second.shot('waiting-for-owner')
  assert.equal((await first.state()).run.elapsed, time)
  assert.deepEqual(await journal(second.page), initial)
  assert.equal(await second.find('save-now').count(), 0)
  assert.equal(await first.find('save-export').count(), 1)
  assert.deepEqual(await locks(first.page), [1, 0])
  await first.page.evaluate(() => (window.denySaves = false))
  await first.hit('save-now')
  await status(first, 'ok')
  assert.equal((await journal(first.page)).snapshot.run.elapsed, time)
  await second.reload()
  await second.at('counter')
  await status(first, 'conflict')
  assert.equal((await second.state()).run.elapsed, time)
  return time
}

async function fallback({ enter }) {
  const before = (page) =>
    page.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
  const first = await enter({ before })
  const second = await enter({ before })
  await first.at('world')
  await counter(second)
  await status(first, 'conflict')
  const record = await journal(second.page)
  assert.equal(await first.page.evaluate(() => window.bloom.save()), false)
  assert.deepEqual(await journal(first.page), record)
  return true
}

async function ad(g) {
  await g.page.evaluate(async () => {
    const { through } = await import('/src/lb10/fixtures.ts')
    window.bloom.p = through(9)
    if (!window.bloom.save()) throw Error('Profile not written')
  })
  await g.reload()
  await g.hit('garden')
  await g.hit('fountain')
  await g.at('fountain')
  await g.page.evaluate(() => {
    window.mockBloom.request = (kind, notify) => {
      if (kind !== 'rewarded') throw Error('Unexpected ad type')
      notify('open')
      window.creditReward = () => {
        notify('reward')
        notify('reward')
        notify('closed')
      }
    }
  })
  const before = await g.state()
  await g.hit('ad-fountain')
  await g.page.locator('#ad-break:not([hidden])').waitFor()
  return before
}
async function duringAd({ enter }) {
  const first = await enter()
  const before = await ad(first)
  const next = enter()
  await first.page.waitForFunction(async (key) => {
    const { pending } = await navigator.locks.query()
    return pending.some((entry) => entry.name === key)
  }, key)
  assert.equal(await first.page.evaluate(() => window.bloom.busy), true)
  assert.equal((await first.state()).sun, before.sun)
  await first.page.evaluate(() => window.creditReward())
  const second = await next
  await second.at('world')
  await status(first, 'conflict')
  const after = await second.state()
  assert.equal(after.sun, before.sun + 2)
  assert.equal(after.ads.credited, before.ads.credited + 1)
  await first.page.evaluate(() => window.creditReward())
  assert.equal((await journal(second.page)).snapshot.sun, after.sun)
  return after.sun - before.sun
}

// Explicit PageTransitionEvents exercise the race deterministically. This is
// independent of whether the test browser chooses to cache a particular page.
async function resumeAd({ enter, control }, conflict) {
  const g = await enter({ lang: 'en' })
  const before = await ad(g)
  const reserved = await pair(g.page)
  const other = await control()
  await transition(g.page, 'pagehide')
  await other.evaluate((key) => new Promise((resolve) => {
    void navigator.locks.request(key, () => new Promise((release) => {
      window.releaseWriter = release
      resolve()
    }))
  }), key)
  await transition(g.page, 'pageshow')
  await g.page.waitForFunction(async (key) =>
    (await navigator.locks.query()).pending.some((entry) => entry.name === key), key)
  await g.page.evaluate(() => window.creditReward())
  assert.equal(await g.page.evaluate(() => window.bloom.busy), true)
  assert.equal((await g.state()).sun, before.sun)
  assert.deepEqual(await pair(g.page), reserved)
  if (conflict) {
    const older = JSON.parse(reserved[0]).revision < JSON.parse(reserved[1]).revision ? a : b
    await other.evaluate((key) => localStorage.removeItem(key), older)
    await g.page.waitForFunction(() => window.bloom.protected)
  }
  const checkpoint = await pair(g.page)
  await other.evaluate(() => window.releaseWriter())
  await g.page.waitForFunction(() => !window.bloom.busy && !window.bloom.locked)
  const after = await g.state()
  if (conflict) {
    await status(g, 'conflict')
    assert.deepEqual(await pair(g.page), checkpoint)
    assert.equal(after.ads.credited, before.ads.credited)
    assert.equal(after.sun, before.sun)
  } else {
    await g.at('fountain')
    assert.equal(after.ads.credited, before.ads.credited + 1)
    assert.equal(after.sun, before.sun + 2)
    assert.equal((await journal(g.page)).snapshot.sun, after.sun)
    await g.reload()
    assert.equal((await g.state()).sun, after.sun)
  }
  return after.sun - before.sun
}

// A separate receiving channel can observe broadcasts from this page and
// its peers. It never sends a message or wraps a production method. Each
// trace row names the receiver, not the sender. The probe joins replies.
function listen({ key, prefix }) {
  if (window !== window.top || location.protocol !== 'http:') return
  const now = () => performance.timeOrigin + performance.now()
  function record(event, extra) {
    console.debug(prefix + JSON.stringify({
      at: now(), event, hidden: document.hidden, focus: document.hasFocus(), ...extra,
    }))
  }
  record('document', { path: location.pathname })
  const channel = new BroadcastChannel(key)
  channel.onmessage = ({ data }) => {
    if (data === 'request') record('request')
    else if (data?.probe) record('probe', { tag: data.probe })
    else if (data?.reply) record('reply', { tag: data.reply, leftMs: Math.round(data.deadline - now()) })
  }
  document.addEventListener('visibilitychange', () => record('visibilitychange'))
  for (const event of ['pagehide', 'pageshow'])
    window.addEventListener(event, (e) => {
      record(event, { persisted: e.persisted, native: e.isTrusted })
      if (event === 'pagehide' && e.isTrusted && !e.persisted) channel.close()
    })
  document.addEventListener('DOMContentLoaded', () => {
    record('parsed')
    const root = document.getElementById('bloom')
    if (!root) return
    let previous
    function scene() {
      const top = root.lastElementChild?.dataset.page
      if (!top) return
      const world = !!root.querySelector('[data-page="world"]')
      const status = root.querySelector('[data-save-state]')?.dataset.saveState
      const next = [top, status, world].join('/')
      if (next === previous) return
      previous = next
      record('screen', { top, world, status })
    }
    new MutationObserver(scene).observe(root, { childList: true })
    scene()
  })
}

async function observe(context, name) {
  const prefix = 'lb10-writer-event:'
  const origin = Date.now()
  const trace = { name, started: new Date(origin).toISOString(), events: [] }
  const ids = new Map()
  const mark = (event, page, details = {}) => {
    const { at = Date.now(), ...extra } = details
    trace.events.push({ ms: Math.round(at - origin), tab: ids.get(page), event, ...extra })
  }
  context.on('page', (page) => {
    ids.set(page, ids.size + 1)
    mark('created', page)
    page.on('close', () => mark('closed', page))
    page.on('console', (m) => {
      if (m.type() !== 'debug' || !m.text().startsWith(prefix)) return
      const { event, ...details } = JSON.parse(m.text().slice(prefix.length))
      mark(event, page, details)
    })
  })
  await context.addInitScript(listen, { key, prefix })
  async function failure(error) {
    trace.failure = error.message.split('\n')[0]
    mark('failure')
    trace.remaining = await Promise.all(context.pages().map(async (page) => {
      const tab = ids.get(page)
      try {
        const info = await page.evaluate(async (key) => {
          const locks = await navigator.locks?.query()
          const clients = (entries) => entries?.filter((x) => x.name === key).map((x) => x.clientId)
          return {
            top: window.bloom?.top?.page,
            status: window.bloom?.journal?.status,
            busy: window.bloom?.busy,
            protected: window.bloom?.protected,
            hidden: document.hidden,
            held: clients(locks?.held),
            pending: clients(locks?.pending),
          }
        }, key)
        return { tab, ...info }
      } catch (e) {
        return { tab, error: e.message.split('\n')[0] }
      }
    }))
  }
  return { trace, mark, failure }
}

const scenarios = {
  competing,
  replacement,
  repair,
  full,
  fallback,
  duringAd,
  resumeAd: (api) => resumeAd(api, false),
  changed: (api) => resumeAd(api, true),
}
// node tests/lb10-writer.mjs replacement repair
const selected = [...new Set(process.argv.slice(2))]
for (const name of selected) assert.ok(Object.hasOwn(scenarios, name), 'Unknown writer scenario ' + name)
const output = selected.length ? 'writer/' + selected.join('-') : 'writer'
await inBrowser(async ({ open, browser, root, folder }) => {
  const report = {}
  for (const name of selected.length ? selected : Object.keys(scenarios)) {
    const context = await browser.newContext({
      viewport: { width: size[0], height: size[1] },
      reducedMotion: 'reduce',
      locale: 'ru-RU',
    })
    const { trace, mark, failure } = await observe(context, name)
    const enter = async (opts = {}) => {
      mark('enter', null, { lang: opts.lang ?? options.lang })
      const g = await open({ context, ...options, ...opts })
      mark('ready', g.page)
      return g
    }
    const control = async () => {
      const page = await context.newPage()
      await page.goto(new URL('/BALANCE.json', root).href)
      mark('control', page)
      return page
    }
    try {
      report[name] = await scenarios[name]({ enter, control })
      console.log('Profile writer ·', name, report[name])
      await context.close()
      await writeFile(folder + '/results.json', JSON.stringify(report, null, 2))
    } catch (error) {
      // Leave tabs open for inBrowser's normal failure screenshots.
      await failure(error)
      throw error
    } finally {
      await writeFile(folder + '/trace-' + name + '.json', JSON.stringify(trace, null, 2))
    }
  }
}, { folder: output })
