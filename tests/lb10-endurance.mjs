import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { at, journal, loaded, portable, press, screen, withRelease } from './lb10-offline.mjs'

// Run once per release directory, with a different label for each build.
// node tests/lb10-endurance.mjs --label after --series 4
// node tests/lb10-endurance.mjs --imports
const { values } = parseArgs({
  options: {
    label: { type: 'string', default: 'run-' + Date.now() },
    series: { type: 'string', default: '4' },
    quiet: { type: 'boolean' },
    imports: { type: 'boolean' },
  },
})
assert.match(values.label, /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/)
const label = values.imports ? 'imports' : values.label
const series = values.imports ? 3 : Number(values.series)
assert.ok(Number.isInteger(series) && series >= 3 && series <= 30, 'Choose between 3 and 30 series')
const path = 'tests/fixtures/lb10/earned-v17.json'
const earned = JSON.parse(await readFile(path, 'utf8'))
const file = earned.storage.origins[0].localStorage
  .filter(({ name }) => ['little-bloom:17:a', 'little-bloom:17:b'].includes(name))
  .map(({ value }) => ({ value, revision: JSON.parse(value).revision }))
  .sort((a, b) => b.revision - a.revision)[0].value
const profile = async (page) => (await journal(page)).snapshot
async function go(page, action, dest, id) {
  await press(page, action, id)
  await at(page, dest)
}

async function loadFile(page, buffer) {
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), press(page, 'save-import')])
  const field = picker.element()
  try {
    // Keep the same File + input/change path as Playwright's buffer upload.
    // Its setFiles() also creates a second DevTools handle to this input.
    // That would pin the entire retired panel across the heap samples.
    await field.evaluate((input, data) => {
      if (!input.matches('input[type="file"]') || !input.isConnected) throw Error('Missing file picker')
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const files = new DataTransfer()
      files.items.add(new File([bytes], 'session.json', { type: 'application/json' }))
      input.files = files.files
      input.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }, buffer.toString('base64'))
  } finally {
    await field.dispose()
  }
  await go(page, 'save-confirm', 'world')
}

async function restore(page, quiet = values.quiet) {
  await go(page, 'settings', 'settings')
  if (quiet) {
    await press(page, 'music')
    await press(page, 'effects')
  }
  await go(page, 'saves', 'recovery')
  await loadFile(page, Buffer.from(file))
  const state = await profile(page)
  assert.deepEqual([state.cleared, state.wins, state.garden.known.length], [75, 144, 117])
  assert.equal(state.garden.active[0], 'daisy.white')
  return state
}

async function browse(page, initial, round) {
  const others = initial.garden.known.filter((id) => id.startsWith('daisy.') && id !== 'daisy.white')
  const shades = [others[(2 * round) % others.length], others[(2 * round + 1) % others.length], 'daisy.white']
  for (const id of shades) {
    await go(page, 'garden', 'garden')
    if (id === shades[0]) {
      await go(page, 'mail', 'mail')
      await go(page, 'back', 'garden')
    }
    await go(page, 'work-garden', 'workGarden')
    await go(page, 'working', 'working', 0)
    await press(page, 'sow', id)
    for (const dest of ['workGarden', 'garden', 'world']) await go(page, 'back', dest)
    assert.equal((await profile(page)).garden.active[0], id)
    await screen(page)
      .locator('[data-land-art="crop:' + id + '"] > canvas')
      .waitFor({ state: 'attached' })
  }
  await go(page, 'pavilion', 'pavilion', 75)
  await go(page, 'shop-decor', 'shop-decor')
  await go(page, 'show-look', 'show-look')
  await go(page, 'back', 'shop-decor')
  await go(page, 'back', 'pavilion')
  await go(page, 'display', 'display')
  await go(page, 'edit', 'editor', initial.display.entries[0].bouquet.id)
  await go(page, 'flowers', 'colors')
  await press(page, 'species', 0)
  await go(page, 'back', 'editor')
  await press(page, 'shape', 'crown')
  await go(page, 'leave-editor', 'leave')
  await go(page, 'cancel-draft', 'display')
  await go(page, 'back', 'pavilion')
  await go(page, 'back', 'world')
  assert.deepEqual((await profile(page)).display, initial.display)
  return shades
}

async function replay(page) {
  const prior = await profile(page)
  await go(page, 'map', 'map')
  await go(page, 'zone', 'world', 0)
  const rail = screen(page).locator('.level-rail:not([hidden])')
  await rail.waitFor()
  const level = rail.locator('[data-act="prepare"][data-id="1"]')
  for (let i = 0; i < 5 && !(await level.count()); i++) await press(page, 'earlier')
  await level.click()
  await at(page, 'prepare')
  await go(page, 'launch', 'counter', '1.0')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  const state = await profile(page)
  assert.equal(state.run.attempt, prior.attempts + 1)
  assert.equal(state.run.plan.level, 1)
  assert.equal(state.wins, prior.wins)
  return state
}

async function serve(page) {
  await page.locator('.sb-well[data-stock]:not([data-stock="0"]) [data-id="daisy.white"]').first().waitFor()
  await press(page, 'stem', 'daisy.white')
  await page.locator('.sb-board.sb-filled').waitFor()
  await press(page, 'paper', 'cream')
  await page.locator('.sb-board.sb-filled:not(.sb-working)').waitFor()
  await press(page, 'ribbon', 'red')
  await page.locator('.sb-order.sb-match').first().click()
}

async function complete(page) {
  const start = await replay(page)
  for (let i = 1; i <= 3; i++) {
    await serve(page)
    if (i < 3) await page.locator('.sb-total:text-is("' + i + '/3")').waitFor()
  }
  await at(page, 'result')
  const end = await profile(page)
  const receipt = end.payout
  assert.deepEqual([receipt.level, receipt.firstShift, receipt.served], [1, false, 3])
  assert.equal(end.run, undefined)
  assert.equal(end.wins, start.wins + 1)
  assert.equal(end.lastSettlement, start.attempts)
  assert.equal(receipt.attempt, end.lastSettlement)
  const post = (receipt.post ?? []).reduce((n, item) => n + (item.kind === 'coins' ? item.amount : 0), 0)
  assert.ok(receipt.coins > 0)
  assert.equal(end.coins, start.coins + receipt.coins + post)
  await go(page, 'end-home', 'world')
  return { attempt: receipt.attempt, coins: receipt.coins, post }
}

async function interrupt(page, measure) {
  const start = await replay(page)
  await go(page, 'pause', 'pause')
  await measure('pause')
  await go(page, 'back', 'counter')
  await serve(page)
  await go(page, 'pause', 'pause')
  const paused = await profile(page)
  assert.equal(paused.run.score.served, 1)
  const held = await page.locator('.sb-flight').count()
  await go(page, 'ask-exit', 'confirmExit')
  await go(page, 'abandon', 'world')
  const end = await profile(page)
  assert.equal(end.run, undefined)
  assert.equal(end.payout, undefined)
  assert.equal(end.attempts, start.attempts)
  assert.equal(end.lastSettlement, start.lastSettlement)
  assert.equal(end.wins, start.wins)
  assert.deepEqual([end.coins, end.sun], [paused.coins, paused.sun])
  return { attempt: end.attempts, held }
}

// Recovery is a full-screen overlay. It may temporarily unmount the paused
// counter before the player decides whether to replace the entire profile.
async function replaceDuringDelivery(page) {
  const expected = await profile(page)
  await go(page, 'settings', 'settings')
  await go(page, 'saves', 'recovery')
  const [backup] = await Promise.all([page.waitForEvent('download'), press(page, 'save-export')])
  const chunks = []
  try {
    for await (const chunk of await backup.createReadStream()) chunks.push(chunk)
  } finally {
    await backup.delete()
  }
  const data = Buffer.concat(chunks)
  assert.deepEqual(JSON.parse(data.toString('utf8')).snapshot, expected)
  await go(page, 'save-dismiss', 'settings')
  await go(page, 'back', 'world')
  await replay(page)
  await serve(page)
  await go(page, 'pause', 'pause')
  const held = await page.locator('.sb-flight').count()
  await go(page, 'settings', 'settings')
  await go(page, 'saves', 'recovery')
  await go(page, 'save-dismiss', 'settings')
  assert.equal(await page.locator('.sb-flight').count(), held, 'The same shift must keep the paused handoff')
  await go(page, 'saves', 'recovery')
  await loadFile(page, data)
  assert.deepEqual(await profile(page), expected)
  return held
}

// Watch removed screens and a few representative canvases with weak handles.
// A canvas may later be attached to a different host. Count the *current*
// disconnected ancestor once, never a document-visible canvas or a bare cache.
function observeRemovals() {
  let refs = []
  let removed = 0
  new MutationObserver((changes) => {
    for (const change of changes)
      for (const node of change.removedNodes) {
        if (!node.matches?.('section.screen')) continue
        removed++
        refs.push(new WeakRef(node))
        for (const item of node.querySelectorAll('.estate-soil,[data-land-art]>canvas,#preview,.sb-bundle'))
          refs.push(new WeakRef(item))
      }
  }).observe(document.querySelector('#bloom'), { childList: true })
  window.readRetired = () => {
    const roots = new Set()
    const retained = new Set()
    for (const ref of refs) {
      const node = ref.deref()
      if (!node || node.isConnected) continue
      const root = node.closest('section.screen')
      if (root) {
        roots.add(root)
        retained.add(node)
      }
    }
    refs = Array.from(retained, (node) => new WeakRef(node))
    const types = {}
    let nodes = 0
    const keys = []
    for (const root of roots) {
      const type = root.dataset.page
      types[type] = (types[type] ?? 0) + 1
      nodes += 1 + root.querySelectorAll('*').length
      for (const canvas of root.querySelectorAll('[data-land-art]>canvas'))
        keys.push(canvas.parentElement.dataset.landArt)
    }
    return { removed, count: roots.size, types, nodes, mapKeys: keys.slice(0, 40) }
  }
}

async function globals(cdp) {
  const group = 'lb-listeners'
  const out = {}
  try {
    for (const expression of ['window', 'document', 'document.querySelector("#bloom")']) {
      const { result } = await cdp.send('Runtime.evaluate', { expression, objectGroup: group })
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', {
        objectId: result.objectId,
        depth: 0,
      })
      out[expression] = listeners.map((row) => row.type + (row.useCapture ? '*' : '')).sort()
    }
    return out
  } finally {
    await cdp.send('Runtime.releaseObjectGroup', { objectGroup: group })
  }
}

// Query native wrappers after the memory reading and release all inspector
// references before resuming the game. Pixel counts are not GPU memory.
async function surfaces(cdp) {
  const objectGroup = 'lb-surfaces'
  try {
    const { result: prototype } = await cdp.send('Runtime.evaluate', {
      expression: 'HTMLCanvasElement.prototype',
      objectGroup,
    })
    const { objects } = await cdp.send('Runtime.queryObjects', {
      prototypeObjectId: prototype.objectId,
      objectGroup,
    })
    function count() {
      const stats = {
        visibleTree: { count: 0, pixels: 0 },
        retiredTree: { count: 0, pixels: 0 },
        other: { count: 0, pixels: 0 },
      }
      for (const canvas of this) {
        const part = canvas.isConnected
          ? stats.visibleTree
          : canvas.closest('.screen')
            ? stats.retiredTree
            : stats.other
        part.count++
        part.pixels += canvas.width * canvas.height
      }
      return stats
    }
    const { result, exceptionDetails } = await cdp.send('Runtime.callFunctionOn', {
      functionDeclaration: count.toString(),
      objectId: objects.objectId,
      objectGroup,
      returnByValue: true,
    })
    assert.ok(!exceptionDetails, exceptionDetails?.text)
    return result.value
  } finally {
    await cdp.send('Runtime.releaseObjectGroup', { objectGroup })
  }
}

async function observeAudio(cdp) {
  const audio = { created: 0, closed: 0, nodes: 0, disposed: 0 }
  cdp.on('WebAudio.contextCreated', () => audio.created++)
  cdp.on('WebAudio.contextWillBeDestroyed', () => audio.closed++)
  cdp.on('WebAudio.audioNodeCreated', () => audio.nodes++)
  cdp.on('WebAudio.audioNodeWillBeDestroyed', () => audio.disposed++)
  try {
    await cdp.send('WebAudio.enable')
  } catch (error) {
    audio.unavailable = error.message
  }
  return audio
}

const frames = (page) =>
  page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))

async function measure(page, cdp, audio, round, scene) {
  await at(page, scene)
  // Let one-shot sound effects and CSS transitions finish, keeping the
  // ordinary music clock active. Inspect twice across separate JS tasks.
  await page.waitForTimeout(1700)
  await frames(page)
  const before = await cdp.send('Runtime.getHeapUsage')
  await cdp.send('HeapProfiler.collectGarbage')
  await page.evaluate(() => void window.readRetired())
  await frames(page)
  await cdp.send('HeapProfiler.collectGarbage')
  await frames(page)
  const heap = await cdp.send('Runtime.getHeapUsage')
  const dom = await cdp.send('Memory.getDOMCounters')
  const live = await page.evaluate(() => ({
    screens: [...document.querySelectorAll('#bloom>.screen')].map((node) => node.dataset.page),
    elements: document.querySelectorAll('*').length,
    canvases: document.querySelectorAll('canvas').length,
    animations: document.getAnimations().length,
    focused: document.hasFocus(),
    hidden: document.hidden,
    retired: window.readRetired(),
  }))
  assert.ok(live.focused && !live.hidden, 'The browser lost focus during the sample')
  assert.deepEqual(live.screens, scene === 'world' ? ['world'] : ['counter', 'pause'])
  const graph = { ...audio }
  const global = await globals(cdp)
  const canvas = await surfaces(cdp)
  const { snapshot: p, revision } = await journal(page)
  const state = {
    revision,
    bytes: Buffer.byteLength(JSON.stringify(p)),
    attempts: p.attempts,
    wins: p.wins,
    settled: p.lastSettlement,
    coins: p.coins,
    sun: p.sun,
  }
  console.log(
    [round, scene, heap.usedSize, dom.nodes, dom.jsEventListeners, JSON.stringify(live.retired.types)].join(
      ' ',
    ),
  )
  return { round, scene, before, heap, dom, live, graph, global, canvas, state }
}

// Use the same point in the route for both ends of each comparison. The raw
// samples include V8 compilation, sound, inspection and the real release UI.
const MiB = 1024 * 1024
const bounds = {
  nodes: 260,
  jsEventListeners: 20,
  documents: 2,
  visibleCanvases: 12,
  usedSize: 3 * MiB,
  backingStorageSize: 8 * MiB,
  embedderHeapUsedSize: 4 * MiB,
  otherCanvasPixels: 8 * 1024 * 1024,
}
function assess(points, scene) {
  const [warm, ...checks] = points.filter((row) => row.scene === scene)
  const flags = []
  const flag = (reason) => flags.push(scene + ' / ' + reason)
  if (checks.some((row) => JSON.stringify(row.global) !== JSON.stringify(warm.global)))
    flag('Global listeners changed after warm-up')
  if (checks.some((row) => row.graph.created > 1)) flag('More than one audio context')
  const tail = checks.slice(-3)
  for (const type of ['world', 'counter', 'editor', 'shop-decor', 'show-look', 'mail', 'colors'])
    if (tail.every((row) => row.live.retired.types[type] > 0))
      flag('Retired scene remained reachable ' + type)
  if (tail.every((row) => row.live.retired.count > 2)) flag('Several retired hosts survived collection')
  if (tail.every((row) => row.canvas.retiredTree.count > 5)) flag('Retired trees retained multiple canvases')
  if (tail.every((row) => row.graph.nodes - row.graph.disposed > 128))
    flag('Audio graph retained more than 128 nodes')
  const metrics = (row) => ({
    ...row.dom,
    ...row.heap,
    visibleCanvases: row.live.canvases,
    otherCanvasPixels: row.canvas.other.pixels,
  })
  for (const [name, tolerance] of Object.entries(bounds)) {
    const start = metrics(warm)[name]
    if (Number.isFinite(start) && tail.slice(-2).every((point) => metrics(point)[name] > start + tolerance))
      flag(name + ' above the warm reading by more than ' + tolerance + ' in both last samples')
  }
  return flags
}

await withRelease('endurance/' + label, async ({ create, report }) => {
  const source = await readFile(portable)
  assert.ok(!source.includes('id="portal-sdk"'))
  assert.ok(!/<script\b[^>]*\ssrc="/.test(source.toString('utf8')))
  const page = await create({
    offline: true,
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'no-preference',
  })
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()))
      report.errors.push('Unexpected request ' + request.url().slice(0, 100))
  })
  Object.assign(report, {
    label,
    bytes: source.length,
    started: new Date().toISOString(),
    series,
    quiet: !!values.quiet,
    bounds,
    phases: [],
    activity: [],
  })
  await page.goto(pathToFileURL(portable).href)
  await loaded(page)
  await at(page, 'world')
  const cdp = await page.context().newCDPSession(page)
  const audio = await observeAudio(cdp)
  if (values.imports) {
    // Observe the very first file picker as well as subsequent replacements.
    // Keep the same document, independent of all shifts and editor actions.
    try {
      await page.evaluate(observeRemovals)
      const base = await measure(page, cdp, audio, 0, 'world')
      report.phases.push(base)
      report.flags = []
      let expected,
        prior = base
      for (let round = 1; round <= series; round++) {
        const state = await restore(page, round === 1 && values.quiet)
        expected ??= state
        assert.deepEqual(state, expected)
        const point = await measure(page, cdp, audio, round, 'world')
        report.phases.push(point)
        assert.equal(point.state.revision, prior.state.revision + 1)
        assert.ok(point.live.retired.removed > prior.live.retired.removed)
        const recovery = point.live.retired.types.recovery ?? 0
        const canvases = point.canvas.retiredTree.count
        report.activity.push({ round, recovery, canvases })
        if (recovery) report.flags.push('Import ' + round + ' retained a recovery screen')
        if (canvases > base.canvas.retiredTree.count)
          report.flags.push('Import ' + round + ' retained additional canvases in removed screens')
        prior = point
      }
      report.finished = new Date().toISOString()
      console.table(report.activity)
      assert.deepEqual(report.flags, [])
      return
    } finally {
      await cdp.detach()
    }
  }
  const initial = await restore(page)
  await page.evaluate(observeRemovals)
  try {
    for (let round = 0; round <= series; round++) {
      const sample = async (scene) => report.phases.push(await measure(page, cdp, audio, round, scene))
      const shades = await browse(page, initial, round)
      const sale = await complete(page)
      const abandoned = await interrupt(page, sample)
      const saved = await profile(page)
      assert.equal(saved.wins, initial.wins + round + 1)
      assert.equal(saved.attempts, initial.attempts + 2 * (round + 1))
      assert.equal(saved.lastSettlement, sale.attempt)
      assert.equal(saved.cleared, 75)
      assert.equal(Object.keys(saved.marks).length, 144)
      assert.deepEqual(saved.garden.active, initial.garden.active)
      assert.deepEqual(saved.display, initial.display)
      report.activity.push({ round, shades, sale, abandoned })
      await sample('world')
    }
    report.flags = [...assess(report.phases, 'pause'), ...assess(report.phases, 'world')]
    if (!report.activity.some((row) => row.abandoned.held > 0))
      report.flags.push('No in-flight bouquet was interrupted')
    if (!values.quiet && !audio.unavailable && !audio.nodes)
      report.flags.push('No active audio graph observed')
    const held = await replaceDuringDelivery(page)
    if (!held) report.flags.push('No paused delivery during file replacement')
    const restored = await measure(page, cdp, audio, series + 1, 'world')
    report.replacement = { held, restored }
    if (restored.live.retired.types.counter) {
      const again = await measure(page, cdp, audio, series + 1, 'world')
      report.replacement.again = again
      if (again.live.retired.types.counter)
        report.flags.push('Old counter survived the confirmed file import')
    }
  } finally {
    await cdp.detach()
  }
  const final = await profile(page)
  await page.reload()
  await loaded(page)
  await at(page, 'world')
  assert.deepEqual(await profile(page), final)
  report.reloaded = true
  report.finished = new Date().toISOString()
  assert.deepEqual(report.flags, [])
})
