import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { portable } from './lb10-offline.mjs'

// A private Chrome process with a local debugging pipe avoids Playwright's
// automatic focus emulation. No existing browser, debugging port or OS audio
// controls. --mute-audio suppresses this test browser's device output only.
const dir = 'qa/lb10/audio'
const report = {
  source: portable,
  started: new Date().toISOString(),
  passed: false,
  samples: [],
  states: [],
  failures: [],
  errors: [],
}
const executable =
  process.env.CHROME_PATH ??
  (process.platform === 'win32'
    ? join(process.env.ProgramFiles || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
    : process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'google-chrome')

async function chrome(run) {
  const temp = resolve(tmpdir())
  const data = await mkdtemp(join(temp, 'lb10-audio-'))
  const child = spawn(
    executable,
    [
      '--headless=new',
      '--remote-debugging-pipe',
      '--mute-audio',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-extensions',
      '--disable-sync',
      '--disable-quic',
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--no-default-browser-check',
      '--no-first-run',
      '--user-data-dir=' + data,
      'about:blank',
    ],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  )
  const input = child.stdio[3]
  const output = child.stdio[4]
  const closed = Promise.withResolvers()
  const pending = new Map()
  let serial = 0
  let buffer = ''
  let stopped
  function fail(error) {
    stopped ??= error
    for (const task of pending.values()) task.reject(error)
    pending.clear()
  }
  child.once('error', fail)
  child.once('close', (code) => {
    fail(Error('The isolated Chrome exited with ' + code))
    closed.resolve()
  })
  input?.on('error', fail)
  output?.on('error', fail)
  output?.setEncoding('utf8')
  output?.on('data', (text) => {
    const parts = (buffer + text).split('\0')
    buffer = parts.pop()
    for (const part of parts) {
      if (!part) continue
      const { id, error, result, method, params } = JSON.parse(part)
      if (method === 'Runtime.exceptionThrown')
        report.errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
      if (method === 'Network.requestWillBeSent' && /^https?:/.test(params.request.url))
        report.errors.push('Unexpected request ' + params.request.url.slice(0, 120))
      const task = pending.get(id)
      if (!task) continue
      if (error) task.reject(Error(task.method + ' ' + error.message))
      else task.resolve(result)
    }
  })
  async function send(method, params = {}, sessionId) {
    if (stopped) throw stopped
    if (!input || !output) throw Error('Could not open private Chrome pipe for ' + executable)
    const id = ++serial
    const task = Promise.withResolvers()
    pending.set(id, { ...task, method })
    const timer = setTimeout(() => task.reject(Error('Chrome timeout ' + method)), 15000)
    try {
      input.write(JSON.stringify({ id, method, params, sessionId }) + '\0')
      return await task.promise
    } finally {
      clearTimeout(timer)
      pending.delete(id)
    }
  }
  try {
    report.browser = (await send('Browser.getVersion')).product
    await run(send)
  } finally {
    const force = setTimeout(() => child.kill(), 3000)
    await send('Browser.close').catch(() => {})
    await closed.promise
    clearTimeout(force)
    if (dirname(data) === temp && /^lb10-audio-[a-zA-Z0-9]+$/.test(basename(data)))
      await rm(data, { recursive: true, force: true, maxRetries: 6 })
  }
}

// Installed before the packaged script. Pass through each connection and
// attach one unconnected native analyser to each existing output gain. No
// replacement audio sources, timing, focus, state or gain values. Only
// aggregate numbers cross the pipe. The two bus names follow src/audio.ts.
function observe() {
  const buses = []
  const events = []
  let context
  let trusted = 0
  let musicResets = 0
  let timer
  function event(type) {
    events.push({ type, hidden: document.hidden, focus: document.hasFocus(), state: context?.state })
  }
  for (const type of ['blur', 'focus']) window.addEventListener(type, () => event(type))
  document.addEventListener('visibilitychange', () => event('visibility'))
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.isTrusted) trusted++
    },
    true,
  )
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (...args) {
    const result = Reflect.apply(connect, this, args)
    if (this instanceof GainNode && args[0] === this.context.destination) {
      if (!context) {
        context = this.context
        context.addEventListener('statechange', () => event('state'))
      }
      const meter = this.context.createAnalyser()
      meter.fftSize = 2048
      Reflect.apply(connect, this, [meter])
      buses.push({ gain: this.gain, meter, block: new Float32Array(meter.fftSize) })
    }
    return result
  }
  // Count cancellation of the music gain envelope only. Do not retain
  // oscillator parameters, pitch, notes, or samples across scans.
  const cancel = AudioParam.prototype.cancelScheduledValues
  AudioParam.prototype.cancelScheduledValues = function (...args) {
    const result = Reflect.apply(cancel, this, args)
    if (this === buses[0]?.gain) musicResets++
    return result
  }
  const state = () => ({
    origin: performance.timeOrigin,
    lang: document.documentElement.lang,
    view: document.querySelector('#bloom>.screen:last-child')?.dataset.page,
    ready: !!document.querySelector('#loading')?.hidden,
    protected: document.querySelector('[data-save-state]')?.dataset.saveState,
    rotate: !!document.querySelector('#rotate')?.open,
    hidden: document.hidden,
    focus: document.hasFocus(),
    audio: context?.state ?? 'absent',
    time: context?.currentTime ?? 0,
    rate: context?.sampleRate,
    gains: buses.map((bus) => bus.gain.value),
    musicResets,
    trusted,
    prefs: JSON.parse(localStorage.getItem('little-bloom:settings') ?? '{}'),
  })
  function scan() {
    if (context?.state !== 'running') return
    for (const bus of buses) {
      bus.meter.getFloatTimeDomainData(bus.block)
      for (const v of bus.block) {
        bus.peak = Math.max(bus.peak, Math.abs(v))
        bus.square += v * v
      }
      bus.n += bus.block.length
      bus.block.fill(0)
    }
  }
  function begin() {
    clearInterval(timer)
    for (const bus of buses) bus.n = bus.peak = bus.square = 0
    timer = setInterval(scan, 14)
  }
  function finish() {
    clearInterval(timer)
    return buses.map(({ n, peak, square }) => ({
      peak,
      rms: n ? Math.sqrt(square / n) : 0,
      blocks: n / 2048,
    }))
  }
  window.lbMeter = { begin, finish, state, events }
}

async function open(send, newWindow = false) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const { windowId } = await send('Browser.getWindowForTarget', { targetId })
  const post = (name, args) => send(name, args, sessionId)
  const activate = () => send('Target.activateTarget', { targetId })
  await activate()
  await post('Page.enable')
  await post('Runtime.enable')
  await post('Network.enable')
  await post('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] })
  await post('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observe.toString() + ')()' })
  const portrait = (on) =>
    post('Emulation.setDeviceMetricsOverride', {
      width: on ? 390 : 1120,
      height: on ? 844 : 630,
      deviceScaleFactor: 1,
      mobile: false,
    })
  await portrait(false)
  // The meter is injected before the HTML parser creates the root element.
  const read = async (expression = 'document.documentElement ? window.lbMeter?.state() : undefined') => {
    const { result, exceptionDetails } = await post('Runtime.evaluate', {
      expression,
      returnByValue: true,
      userGesture: false,
    })
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  async function until(label, match, timeout = 12000) {
    const end = Date.now() + timeout
    let state
    do {
      state = undefined
      try {
        state = await read()
      } catch (error) {
        if (!/context.*destroyed|Cannot find context|navigation/i.test(error.message)) throw error
      }
      if (state && match(state)) {
        report.states.push({ label, ...state })
        return state
      }
      await delay(65)
    } while (Date.now() < end)
    throw Error('Timed out waiting for ' + label + ' ' + JSON.stringify(state))
  }
  function locate(action, id) {
    const selector = '[data-act="' + action + '"]' + (id ? '[data-id="' + id + '"]' : '')
    const target = document.querySelector('#bloom>.screen:last-child ' + selector)
    if (!target || target.disabled || target.closest('[inert]')) return
    const box = target.getBoundingClientRect()
    const pos = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    return target.contains(document.elementFromPoint(pos.x, pos.y)) ? pos : undefined
  }
  async function click(action, id) {
    const locateButton = '(' + locate.toString() + ')(...' + JSON.stringify([action, id]) + ')'
    let pos
    for (let i = 0; i < 80; i++) {
      await delay(55)
      const next = await read(locateButton)
      if (pos && next && Math.hypot(pos.x - next.x, pos.y - next.y) < 0.5) break
      pos = next
    }
    assert.ok(pos, 'Unavailable action ' + action)
    const button = { ...pos, button: 'left', clickCount: 1 }
    await post('Input.dispatchMouseEvent', { type: 'mouseMoved', ...pos })
    await post('Input.dispatchMouseEvent', { type: 'mousePressed', ...button, buttons: 1 })
    await post('Input.dispatchMouseEvent', { type: 'mouseReleased', ...button, buttons: 0 })
  }
  const navigate = async () => {
    const origin = (await read())?.origin
    if (origin === undefined) await post('Page.navigate', { url: pathToFileURL(portable).href })
    else await post('Page.reload')
    return until('New foreground document', (s) => s.origin !== origin && s.ready && s.view && s.focus, 30000)
  }
  async function selectProfile(file) {
    await post('Page.setInterceptFileChooserDialog', { enabled: true })
    try {
      await click('save-import')
      const { root } = await post('DOM.getDocument', { depth: 0 })
      const { nodeId } = await post('DOM.querySelector', {
        nodeId: root.nodeId,
        selector: '#bloom>.screen:last-child input[type=file]',
      })
      assert.ok(nodeId, 'The release must expose its normal save file picker')
      await post('DOM.setFileInputFiles', { nodeId, files: [resolve(file)] })
    } finally {
      await post('Page.setInterceptFileChooserDialog', { enabled: false })
      await post('DOM.disable')
    }
  }
  return { targetId, windowId, activate, navigate, click, read, until, portrait, selectProfile }
}

async function silence(tab, label) {
  const muted = await tab.until(label, (s) => ['absent', 'suspended'].includes(s.audio))
  await delay(290)
  const later = await tab.read()
  assert.equal(later.audio, muted.audio)
  assert.ok(Math.abs(muted.time - later.time) < 0.01, 'Audio clock continued during ' + label)
}

async function levels(tab, label, music, effects, action = 'language') {
  // Avoid counting the tail of the preceding action. An analyser on a
  // suspended graph can return stale data, so scan only running contexts.
  await delay(300)
  await tab.read('window.lbMeter.begin()')
  if (action) await tab.click(action)
  await delay(840)
  const buses = await tab.read('window.lbMeter.finish()')
  assert.equal(buses.length, 2, 'Expected exactly two gain nodes connected to the destination')
  const state = await tab.read()
  report.samples.push({ label, expected: { music, effects }, music: buses[0], effects: buses[1], state })
  for (const [i, expected] of [music, effects].entries()) {
    const { blocks, peak, rms } = buses[i]
    const key = label + ' / ' + (i ? 'effects' : 'music')
    if (blocks < 5) report.failures.push(key + ' insufficient running samples')
    else if (expected && !(peak >= 0.0001 && rms >= 0.00001)) report.failures.push(key + ' no signal')
    else if (!expected && peak > 0.00001) report.failures.push(key + ' unexpected signal')
  }
}

async function lake(tab) {
  // The first shop has already warmed the graphics, so opening the second
  // location should not need a global loading mute. Observe the transition
  // only via the existing music gain and the shop recorded in the journal.
  await tab.click('settings')
  await tab.click('saves')
  await tab.selectProfile('tests/fixtures/lb10/early/v8-active.json')
  await tab.click('save-confirm')
  await tab.click('gift-later')
  await tab.click('prepare', '26')
  const briefing = await tab.until('Lake briefing', (s) => s.view === 'prepare' && s.audio === 'running')
  await tab.click('launch', '26.0')
  const live = await tab.until('Lake shop', (s) => s.view === 'counter' && s.audio === 'running')
  const shop = await tab.read(`['little-bloom:17:a', 'little-bloom:17:b']
    .map((key) => JSON.parse(localStorage.getItem(key))).filter(Boolean)
    .sort((a, b) => b.revision - a.revision)[0]?.snapshot.run?.plan.shop`)
  assert.equal(shop, 'lake')
  await levels(tab, 'Lake shop music', true, false, null)
  await tab.click('pause')
  const pause = await tab.until('Lake pause', (s) => s.view === 'pause')
  await tab.click('ask-exit')
  await tab.click('abandon')
  const done = await tab.until('Back from lake', (s) => s.view === 'world' && s.audio === 'running')
  report.lake = { shop, resets: [briefing, live, pause, done].map((s) => s.musicResets) }
  if (live.musicResets !== briefing.musicResets + 1 || done.musicResets !== pause.musicResets + 1)
    report.failures.push('Expected one music bus reset on entering and one on leaving the lake shop')
  if (live.musicResets !== pause.musicResets) report.failures.push('Unexpected music reset in lake pause')
}

async function checkConflict(tab, label, music) {
  await tab.activate()
  const protectedWindow = await tab.until(label, (s) => s.focus && !s.hidden && s.protected === 'conflict')
  assert.deepEqual([protectedWindow.prefs.music, protectedWindow.prefs.effects], [music, false])
  if (protectedWindow.lang !== protectedWindow.prefs.language)
    report.failures.push(label + ' did not refresh the active language from the shared settings')
  await delay(450)
  if ((await tab.read()).audio === 'running') {
    await levels(tab, label + ' unexpected audio', false, false, null)
    report.failures.push(label + ' restarted the audio graph in a protected window')
  } else await silence(tab, label + ' audio suspended')
}

async function exercise(send) {
  const first = await open(send)
  const fresh = await first.navigate()
  assert.equal(fresh.view, 'world')
  assert.equal(fresh.audio, 'absent')
  assert.equal(fresh.trusted, 0)
  await first.click('settings')
  await first.until('First interaction', (s) => s.audio === 'running' && s.trusted > 0)
  await levels(first, 'Both enabled', true, true)
  await first.click('music')
  await levels(first, 'Only effects', false, true)
  await first.click('effects')
  await silence(first, 'Both disabled')
  const disabled = await first.navigate()
  assert.deepEqual([disabled.prefs.music, disabled.prefs.effects], [false, false])
  await first.click('settings')
  await silence(first, 'Disabled after reload and pointer input')
  await first.click('music')
  await first.until('Only music enabled', (s) => s.audio === 'running')
  await levels(first, 'Only music', true, false)
  await first.click('back')
  await first.click('prepare', '1')
  await first.click('launch', '1.0')
  await first.until('First customer', (s) => s.view === 'counter' && s.audio === 'running')
  await levels(first, 'Effects off while picking a stem', true, false, 'stem')
  assert.ok(await first.read('!!document.querySelector(".sb-board.sb-filled")'))
  await first.click('pause')
  await first.until('Manual pause screen', (s) => s.view === 'pause')
  await first.click('ask-exit')
  await first.click('abandon')
  await first.until('Back at estate', (s) => s.view === 'world' && s.audio === 'running')
  await lake(first)
  await first.click('settings')
  await first.portrait(true)
  await first.until('Rotate overlay', (s) => s.rotate)
  await silence(first, 'Portrait')
  await first.portrait(false)
  await first.until('Landscape again', (s) => !s.rotate && s.audio === 'running')
  await levels(first, 'After rotation', true, false)

  // A native blank tab first tests visibility alone, without changing any
  // game state or transferring the writer lock.
  const blank = await send('Target.createTarget', { url: 'about:blank' })
  await send('Target.activateTarget', { targetId: blank.targetId })
  await first.until('Covered by blank tab', (s) => s.hidden && !s.focus)
  await silence(first, 'Background tab')
  await first.activate()
  await first.until('Original tab visible', (s) => s.focus && !s.hidden && s.audio === 'running')
  await levels(first, 'After returning to the tab', true, false, null)
  const events = await first.read('window.lbMeter.events')
  const changes = events.filter((e) => e.type === 'visibility').map((e) => e.hidden)
  assert.deepEqual(changes.slice(-2), [true, false])

  // In another real window use the same release and settings origin. The
  // earlier document has already played music and can resume an old graph.
  const second = await open(send, true)
  report.distinctWindows = first.windowId !== second.windowId
  assert.ok(report.distinctWindows, 'Chrome did not create an independent window')
  const shared = await second.navigate()
  assert.equal(shared.view, 'world')
  assert.deepEqual([shared.prefs.music, shared.prefs.effects], [true, false])
  // Headless Chrome can report a focused, visible document in each window.
  // Check that the conflict alone cuts audio, then force a real tab switch
  // in the first window. Never set document visibility or emulate focus.
  const blocked = await first.until('Writer transferred', (s) => s.protected === 'conflict')
  report.bothReportedFocus = blocked.focus && shared.focus
  await silence(first, 'Conflict before switching tabs')
  await send('Target.activateTarget', { targetId: blank.targetId })
  await first.until('First window lost focus', (s) => s.hidden && !s.focus)
  await silence(first, 'First window inactive')
  await second.activate()
  await second.until('Second window active', (s) => s.focus && !s.hidden)
  await second.click('settings')
  await second.until('Second window playing', (s) => s.audio === 'running' && s.trusted > 0)
  await levels(second, 'Second window inherited preferences', true, false)
  await second.click('saves')
  await second.click('save-now')
  await checkConflict(first, 'Protected window with music enabled', true)
  await send('Target.closeTarget', { targetId: blank.targetId })
  await second.activate()
  await second.until('Writable window reactivated', (s) => s.focus && !s.hidden && s.audio === 'running')
  await second.click('save-dismiss')
  await second.click('music')
  await silence(second, 'Music disabled in second window')
  await checkConflict(first, 'Protected window after global mute', false)
  await second.activate()
  await second.until('Second window visible again', (s) => s.focus && !s.hidden)
  await silence(second, 'User mute survives focus changes')
  report.events = {
    first: await first.read('window.lbMeter.events'),
    second: await second.read('window.lbMeter.events'),
  }
}

await mkdir(dir, { recursive: true })
try {
  const html = await readFile(portable, 'utf8')
  assert.ok(!html.includes('id="portal-sdk"') && !/<script\b[^>]*\ssrc="/.test(html))
  report.bytes = Buffer.byteLength(html)
  await chrome(exercise)
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.failures, [])
  report.passed = true
  console.log('Audio buses, mute, reload, orientation, visibility and separate windows passed')
} catch (error) {
  report.failure = error.stack?.slice(0, 1800)
  throw error
} finally {
  await writeFile(join(dir, 'results.json'), JSON.stringify(report, null, 2) + '\n')
}
