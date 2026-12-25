import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { pressHud } from './hud.mjs'
import { createServer } from 'vite'

const output = 'qa/stage11/mobile'
const portrait = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }
const frames = 120
const report = {
  device: 'Настольный Chrome с эмуляцией сенсорного экрана 390×844 и 844×390 CSS-пикселей, DPR 3',
  method:
    'Пять звёзд в обеих лавках, последнее поле сада, финальный заказ оранжереи со всеми украшениями, последняя терраса с пятью кувшинками, последний рейс на Лунных островах, финал ярмарки со всеми шестью мастерскими и последний участок парка. Счётчики включают тени, сцену и постобработку. Время между вызовами requestAnimationFrame в активной вкладке после 6 кадров прогрева с шагом в 1/30 игровой секунды. Для слабой конфигурации включён экономный профиль и четырёхкратное замедление CPU через Chrome DevTools. GPU во всех прогонах настольный. Время на GPU отдельно не измерялось.',
  frames,
  results: [],
  errors: [],
}
const server = await createServer({
  cacheDir: 'node_modules/.vite-mobile',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser

// Keep the game and camera identical across runs, including the animated helpers and ornaments.
async function fixture(location) {
  const { game, advance, profile } = window.qa
  const details = {}
  if (location === 'park') {
    const { plans } = await import('/tests/park-plans.ts')
    const p = profile.park
    for (let i = 0; i < plans.length; i++) {
      if (!p.select(i, 0)) throw Error('Locked park ' + i)
      for (const [j, f] of plans[i][0].entries())
        if (f.kind && !p.edit(j, f.kind, f.turn, f.style)) throw Error('Invalid feature ' + j)
      if (p.score.stars !== 3 || !p.open()) throw Error('Unfinished park ' + i)
    }
    window.qa.parkSync()
    Object.assign(details, { stars: p.score.stars, plots: p.solved, totalStars: p.total })
    advance(0.9)
  } else if (location === 'craft') {
    const { craftRules, orderCount } = await import('/src/craft-rules.ts')
    const c = profile.craft
    if (!c?.active) throw Error('Expected the craft street demo')
    for (let i = c.solved; i < orderCount; i++) {
      if (!c.select(i) || (c.deciding && !c.choose(1))) throw Error('Locked order ' + i)
      for (const id of c.hint()) if (!c.act(id)) throw Error('Invalid production step in order ' + i)
      if (!c.deliver() || !c.won) throw Error('Unfinished order ' + i)
    }
    Object.assign(details, {
      stars: c.stars,
      totalStars: c.total,
      workshops: c.job.unlocked,
      stories: c.completed,
      orders: c.solved,
    })
    // Keep all six branch decorations. Replay the fair finale until the
    // last recipe so the actual press and hand-off can be measured.
    if (!c.restart()) throw Error('Cannot replay the final fair order')
    const plan = c.hint()
    for (const id of plan.slice(0, -1)) if (!c.act(id)) throw Error('Invalid fair replay')
    const last = c.job.list.find((r) => r.id === plan.at(-1))
    if (!last || c.ready) throw Error('Expected the final production step')
    details.recipe = last.id
    details.station = craftRules.goods[last.product]
    details.product = last.product
    document.getElementById('craft-back').click()
    document.getElementById('mail-map').click()
    document.getElementById('mail-craft').click()
    document.querySelector('[data-station="' + details.station + '"]').click()
    if (!c.active || !document.querySelector('[data-make="' + last.id + '"]'))
      throw Error('Missing final recipe')
    advance(0.9)
  } else if (location === 'mail') {
    const { voyages } = await import('/src/mail.ts')
    const m = profile.mail
    if (!m?.active) throw Error('Expected the island post demo')
    for (let i = 0; i < voyages.length; i++) {
      if (!m.select(i) || !m.hire(m.level.crew) || !m.append(m.level.solution))
        throw Error('Invalid route for voyage ' + i)
      while (m.plan.length) if (!m.sail()) throw Error('Invalid crossing in voyage ' + i)
      if (!m.won) throw Error('Unfinished voyage ' + i)
    }
    document.getElementById('mail-map').click()
    document.querySelector('[data-sea="3"]').click()
    document.querySelector('[data-job="23"]').click()
    Object.assign(details, {
      stars: m.stars,
      archipelagos: m.completed,
      voyages: m.solved,
      totalStars: m.total,
    })
  } else if (location === 'terraces') {
    const { fields } = await import('/src/stream.ts')
    const s = profile.stream
    if (!s?.active) throw Error('Expected the terraces demo')
    for (let i = 0; i < fields.length; i++) {
      if (!s.select(i)) throw Error('Locked terrace ' + i)
      for (const plan of s.level.solution)
        if (!s.choose(plan) || !s.pour()) throw Error('Invalid plan on terrace ' + i)
      if (!s.won) throw Error('Unfinished terrace ' + i)
    }
    document.getElementById('stream-map').click()
    document.querySelector('[data-region="5"]').click()
    document.querySelector('[data-terrace="29"]').click()
    Object.assign(details, { stars: s.stars, regions: s.completed, terraces: s.solved, lilies: s.wins(5) })
  } else if (location === 'nursery') {
    const { requests } = await import('/src/nursery.ts')
    const n = profile.nursery
    if (!n?.active) throw Error('Expected the greenhouse demo')
    // Let the game award each decoration. Reopening the last order refreshes
    // both the HTML labels and the three fully grown specimens.
    for (let i = 0; i < requests.length; i++) {
      if (!n.select(i)) throw Error('Locked request ' + i)
      for (const pair of requests[i].solution)
        if (!n.choose(pair) || !n.pollinate()) throw Error('Invalid cross in request ' + i)
      if (!n.won) throw Error('Unfinished request ' + i)
    }
    document.getElementById('commissions').click()
    document.querySelector('[data-contract="' + n.index + '"]').click()
    if (!document.getElementById('lab-next') || n.result < 0) throw Error('Missing final hybrid')
    Object.assign(details, {
      stars: n.stars,
      stories: n.completed,
      requests: n.solved,
      varieties: n.known.length,
    })
  } else if (location === 'garden') {
    const t = window.qa.profile.trail
    for (let i = 0; i < 71; i++) {
      if (!t.select(i)) throw Error('locked field')
      while (!t.won) t.move(t.level.solution[t.path.length])
    }
    document.getElementById('atlas').click()
    document.querySelector('[data-chapter="5"]').click()
    document.querySelector('[data-field="71"]').click()
    for (let i = 0; i < 5; i++) t.move(t.level.solution[t.path.length])
    details.stars = t.points(5)
  } else if (location === 'lake') {
    game.levels = { basket: 4, wrap: 4, retail: 4 }
    game.delivered = 380
  } else {
    Object.assign(game, { sales: 190, coins: 1573, hired: true, auto: true, speed: true, dew: 3 })
    game.ordersDone.push(...Array.from({ length: 15 }, (_, i) => i))
  }
  if (location === 'forest' || location === 'lake')
    for (const bed of game.beds)
      Object.assign(bed, { phase: 'ready', progress: 1, level: location === 'lake' ? 1 : 5 })
  advance(0)
  if (location === 'forest' || location === 'lake')
    details.stars = location === 'lake' ? game.stars : game.rank
  const gl = document.querySelector('canvas').getContext('webgl2')
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    dpr: devicePixelRatio,
    touch: navigator.maxTouchPoints,
    ...details,
  }
}

async function timeFrames(sample) {
  const { advance, graphics, live } = window.qa
  const { count, probe, editing } = typeof sample === 'number' ? { count: sample } : sample
  const park = editing && window.qa.profile.park
  const cells = park && park.frame.cells.flatMap((f, j) => (f.kind ? [j] : []))
  const edit = (i) => {
    const j = cells[Math.floor(i / 4) % cells.length]
    const f = park.frame.cells[j]
    if (i % 4 === 0) return park.edit(j, f.kind, (f.turn + 1) % 4, (f.style + 1) % 3)
    return i % 4 === 2 ? park.redo() : park.undo()
  }
  let atProbe
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve))
  for (let i = 0; i < 6; i++) {
    await next()
    advance(0)
  }
  const elapsed = []
  const draw = graphics.draw
  let draws = 0
  if (editing) live(true)
  try {
    let start = await next()
    // Count complete frames, including a possible second draw triggered by
    // an edit while the normal animation loop is already running.
    if (editing)
      graphics.draw = () => {
        draws++
        draw()
      }
    for (let i = 0; i < count; i++) {
      if (editing) {
        if (!edit(i)) throw Error('Rejected park edit ' + i)
        window.qa.parkSync()
      } else advance(1 / 30)
      const now = await next()
      if (editing && draws !== i + 1) throw Error('Expected one draw per edit: ' + draws + '/' + (i + 1))
      if (i + 1 === probe) atProbe = graphics.stats()
      elapsed.push(now - start)
      start = now
    }
  } finally {
    if (editing) {
      live(false)
      graphics.draw = draw
    }
  }
  const ordered = [...elapsed].sort((a, b) => a - b)
  const ms = (v) => Math.round(v * 10) / 10
  return {
    ...(atProbe && { atProbe }),
    ...(editing && { draws }),
    medianMs: ms((ordered[count / 2 - 1] + ordered[count / 2]) / 2),
    p95Ms: ms(ordered[Math.ceil(count * 0.95) - 1]),
    frameMs: elapsed.map(ms),
  }
}

async function editAndWalk(page, capture) {
  const layout = () => page.evaluate(() => qa.profile.park.frame.cells)
  const before = await layout()
  await page.tap('#park-walk')
  await page.waitForSelector('#park-exit-walk')
  const { atProbe: walk, ...walkTiming } = await page.evaluate(timeFrames, { count: frames, probe: 60 })
  await capture('walk-' + walk.mode)
  await page.tap('#park-exit-walk')
  await page.waitForSelector('#park-walk')
  // One new edit, undo, redo, undo per four frames of the live game loop.
  const { atProbe: edit, ...editTiming } = await page.evaluate(timeFrames, {
    count: frames,
    probe: 61,
    editing: true,
  })
  assert.deepEqual(await layout(), before)
  for (const s of [walk, edit]) assert.ok(s.calls < 270 && s.triangles < 640000 && s.pixels < 910000)
  return { walk, walkTiming, edit, editTiming }
}

async function measure(location, highReference) {
  const page = await browser.newPage({
    viewport: portrait,
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  })
  page.on('pageerror', (e) => report.errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text())
  })
  const stat = () => page.evaluate(() => window.qa.graphics.stats())
  const capture = (name) =>
    page.screenshot({ path: output + '/after-' + location + '-' + name + '.png', scale: 'css' })
  const url =
    'http://127.0.0.1:' +
    server.httpServer.address().port +
    '/?qa' +
    (location === 'forest' ? '' : '&preview=' + location)
  await page.goto(url)
  await page.waitForFunction(() => window.qa?.game, null, { timeout: 30000 })
  await page.evaluate(() => document.fonts.ready)
  if (!highReference) await page.evaluate(() => window.qa.graphics.setQuality('high'))
  const info = await page.evaluate(fixture, location)
  assert.equal(
    info.stars,
    ['nursery', 'terraces', 'mail', 'craft', 'park'].includes(location) ? 3 : location === 'garden' ? 33 : 5,
  )
  if (location === 'park') {
    assert.equal(info.plots, 16)
    assert.equal(info.totalStars, 48)
  }
  if (location === 'craft') {
    assert.equal(info.workshops, 6)
    assert.equal(info.stories, 6)
    assert.equal(info.orders, 42)
    assert.equal(info.totalStars, 126)
    assert.equal(info.product, 19)
  }
  if (location === 'mail') {
    assert.equal(info.archipelagos, 4)
    assert.equal(info.voyages, 24)
    assert.equal(info.totalStars, 72)
  }
  if (location === 'nursery') assert.equal(info.stories, 12)
  if (location === 'terraces') {
    assert.equal(info.regions, 6)
    assert.equal(info.terraces, 30)
    assert.equal(info.lilies, 5)
  }
  await page.waitForFunction(() => !window.qa.game.paused)
  if (location === 'garden') await page.evaluate(() => window.qa.advance(0.6))
  assert.equal(info.dpr, 3)
  assert.ok(info.touch > 0)
  const row = { location, ...info, portrait: await stat() }
  if (!highReference) {
    assert.equal(row.portrait.mode, 'high')
    row.timing = await page.evaluate(timeFrames, frames)
    await page.close()
    return row
  }
  // Both current quality presets share the same instanced batches.
  assert.equal(row.portrait.calls, highReference.portrait.calls)
  assert.ok(row.portrait.triangles < highReference.portrait.triangles)
  assert.ok(row.portrait.pixels < highReference.portrait.pixels)
  assert.ok(row.portrait.mobile && row.portrait.mode === 'auto')
  assert.ok(row.portrait.pixels < 910000 && row.portrait.calls < 270 && row.portrait.triangles < 640000)
  await capture('portrait')
  row.timing = await page.evaluate(timeFrames, frames)
  row.afterTiming = await stat()
  if (location === 'park') {
    report.park = {
      method:
        'По 120 кадров прогулки и 120 изменений на каждом профиле. Цикл из правки, отмены, повтора и отмены включает пересчёт целей, обновление интерфейса, отрисовку и сохранение. Во время правок используется обычный игровой цикл с реальным временем между кадрами и проверкой одной отрисовки на каждую правку.',
      auto: await editAndWalk(page, capture),
    }
    const cdp = await page.context().newCDPSession(page)
    try {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await page.evaluate(() => qa.graphics.setQuality('eco'))
      report.park.eco4x = await editAndWalk(page, capture)
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      await cdp.detach()
    }
    await page.evaluate(() => {
      qa.graphics.setQuality('auto')
      qa.advance(0)
    })
  }
  if (location === 'craft') {
    // Measure the workbench, tool strokes and the customer receiving
    // the puppet theatre in separate windows, with no synthetic delays.
    await page.tap('[data-make="' + info.recipe + '"]')
    assert.ok(await page.evaluate(() => qa.profile.craft.market))
    const { atProbe: work, ...workTiming } = await page.evaluate(timeFrames, { count: 26, probe: 16 })
    assert.ok(work.calls < 270 && work.triangles < 640000)
    await capture('theatre')
    await page.tap('#craft-give')
    assert.ok(await page.evaluate(() => qa.profile.craft.won))
    const { atProbe: handoff, ...handoffTiming } = await page.evaluate(timeFrames, { count: 46, probe: 29 })
    assert.ok(handoff.calls < 270 && handoff.triangles < 640000)
    assert.equal(await page.evaluate(() => qa.profile.craft.stars), 3)
    report.crafting = { work, workTiming, handoff, handoffTiming }
    await page.evaluate(() => qa.advance(0.4))
    // Screenshots pause Chrome. Replay the same actions for the stills so
    // that neither the taps nor PNG encoding can affect the measurements.
    const snapshot = () => page.evaluate(() => qa.profile.snapshot())
    const before = await snapshot()
    await page.evaluate(fixture, location)
    await page.tap('[data-make="' + info.recipe + '"]')
    await page.evaluate(() => qa.advance(16 / 30))
    await capture('work')
    await page.evaluate(() => qa.advance(10 / 30))
    await page.tap('#craft-give')
    await page.evaluate(() => qa.advance(29 / 30))
    await capture('handoff')
    await page.evaluate(() => qa.advance(1))
    assert.deepEqual(await snapshot(), before)
  }
  if (location === 'mail') {
    // Measure sailing, cargo handovers and changing tide as well as the
    // completed voyage. Use the same three automated legs on each run.
    await page.evaluate(() => {
      const m = qa.profile.mail
      document.getElementById('mail-retry').click()
      if (!m.hire(m.level.crew) || !m.append(m.level.solution)) throw Error('Cannot replay final voyage')
      while (m.plan.length > 3) if (!m.sail()) throw Error('Invalid crossing')
      document.getElementById('mail-map').click()
      document.querySelector('[data-job="23"]').click()
      qa.advance(0.9)
    })
    await page.waitForFunction(() => !window.qa.game.paused)
    await page.click('#mail-log')
    await page.click('#mail-all')
    await page.evaluate(() => qa.advance(0.51))
    const crossing = await stat()
    assert.ok(crossing.calls < 270 && crossing.triangles < 640000)
    await capture('crossing')
    const crossingTiming = await page.evaluate(timeFrames, 144)
    assert.equal(await page.evaluate(() => qa.profile.mail.stars), 3)
    report.sailing = { crossing, crossingTiming }
  }
  if (location === 'terraces') {
    // Measure the animated water, spray and moving gate highlights separately
    // from the idle victory scene, on the same board and device profile.
    await page.evaluate(() => {
      const s = qa.profile.stream
      document.getElementById('flow-retry').click()
      for (const p of s.level.solution.slice(0, -1)) {
        if (!s.choose(p) || !s.pour()) throw Error('Invalid irrigation')
      }
      if (!s.choose(s.level.solution.at(-1))) throw Error('Final day unavailable')
      document.getElementById('stream-map').click()
      document.querySelector('[data-terrace="29"]').click()
      if (s.plan.pour.filter(Boolean).length !== 3) throw Error('Expected three streams')
      qa.advance(0.3)
    })
    await page.waitForFunction(() => !window.qa.game.paused)
    const preview = await stat()
    assert.ok(preview.calls < 270 && preview.triangles < 640000)
    await capture('flow')
    const previewTiming = await page.evaluate(timeFrames, frames)
    await page.click('#flow')
    const cascadeTiming = await page.evaluate(timeFrames, 60)
    await page.evaluate(() => qa.advance(0.5))
    assert.ok(await page.evaluate(() => qa.profile.stream.won))
    report.irrigation = { preview, previewTiming, cascadeTiming }
  }
  await page.setViewportSize(landscape)
  await page.waitForFunction(
    () => document.querySelector('canvas').width > document.querySelector('canvas').height,
  )
  row.landscape = await stat()
  await capture('landscape')
  row.profiles = {}
  for (const mode of ['eco', 'high', 'auto']) {
    const result = await page.evaluate((mode) => {
      const { graphics } = window.qa
      graphics.setQuality(mode)
      graphics.draw()
      return graphics.stats()
    }, mode)
    assert.equal(result.mode, mode)
    row.profiles[mode] = result
    if (mode === 'eco') await capture('eco')
  }
  const { eco, high, auto } = row.profiles
  assert.ok(eco.pixels < auto.pixels && auto.pixels < high.pixels)
  assert.ok(eco.shadowSize < auto.shadowSize && auto.shadowSize < high.shadowSize)
  assert.ok(high.triangles > auto.triangles)
  assert.deepEqual(auto, row.landscape)
  const { frameMs, ...timing } = row.timing
  console.log(JSON.stringify({ ...row, timing }))
  report.results.push({ ...row, highReference })
  await page.close()
}

// Run buffer accounting in an untimed tab. Count the bytes requested for vertex,
// index and instance data, excluding textures, framebuffers and driver overhead.
function trackBuffers() {
  const gl = WebGL2RenderingContext.prototype
  const { bufferData, deleteBuffer } = gl
  const sizes = new WeakMap()
  let buffers = 0,
    bytes = 0
  gl.bufferData = function (target, ...args) {
    bufferData.call(this, target, ...args)
    if (target !== this.ARRAY_BUFFER && target !== this.ELEMENT_ARRAY_BUFFER) return
    const id = this.getParameter(
      target === this.ARRAY_BUFFER ? this.ARRAY_BUFFER_BINDING : this.ELEMENT_ARRAY_BUFFER_BINDING,
    )
    const n = this.getBufferParameter(target, this.BUFFER_SIZE)
    if (!sizes.has(id)) buffers++
    bytes += n - (sizes.get(id) ?? 0)
    sizes.set(id, n)
  }
  gl.deleteBuffer = function (id) {
    if (sizes.has(id)) {
      buffers--
      bytes -= sizes.get(id)
      sizes.delete(id)
    }
    deleteBuffer.call(this, id)
  }
  window.buffers = () => ({ buffers, bytes })
}

// Compare the same shadowed frame against a full Three.js matrix pass, with
// unchanged game time, camera and quality. CPU timings exclude both draws.
function compareRoots(benchmark) {
  const { graphics } = window.qa
  const { scene } = graphics
  const gl = document.querySelector('canvas').getContext('webgl2')
  const capture = () => {
    graphics.draw()
    const { width, height } = graphics.stats()
    const pixels = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    if (gl.getError() !== gl.NO_ERROR || !pixels.some((v, i) => v !== pixels[i % 4]))
      throw Error('Cannot read WebGL frame')
    return pixels
  }
  const full = () => scene.updateMatrixWorld()
  const a = capture()
  full()
  const b = capture()
  const { mode, shadowSize, width, height, triangles } = graphics.stats()
  const result = {
    mode,
    shadowSize,
    width,
    height,
    triangles,
    identical: a.length === b.length && a.every((v, i) => v === b[i]),
  }
  if (!benchmark) return result

  let all = 0,
    visible = 0
  for (const root of scene.children)
    root.traverse(() => {
      all++
      if (root.visible) visible++
    })
  const trials = { full: [], visible: [] }
  const runs = 12
  for (let i = 0; i < 15; i++) {
    for (const kind of i % 2 ? ['full', 'visible'] : ['visible', 'full']) {
      const run = kind === 'full' ? full : graphics.updateVisibleRoots
      const start = performance.now()
      for (let j = 0; j < runs; j++) run()
      if (i >= 3) trials[kind].push((performance.now() - start) / runs)
    }
  }
  const median = (v) => {
    v.sort((a, b) => a - b)
    return Math.round((v[5] + v[6]) * 500) / 1000
  }
  return { ...result, all, visible, fullMs: median(trials.full), visibleMs: median(trials.visible) }
}

function tourParks() {
  const {
    profile: { park: p },
    parkSync,
    graphics,
  } = window.qa
  const plots = [],
    dense = []
  const render = () => {
    parkSync()
    const { calls, triangles } = graphics.stats()
    return { plot: p.index + 1, calls, triangles }
  }
  for (let i = 0; i < p.solved; i++) {
    if (!p.select(i, 0) || p.score.stars !== 3) throw Error('Locked park ' + i)
    plots.push(render())
  }
  for (const i of [11, 15]) {
    p.select(i, 0)
    const lawn = p.level.terrain.flatMap((t, j) => (t === '.' ? [j] : []))
    for (const kind of [1, 2, 3, 4, 5, 6, 7, 9, 10]) {
      if (!p.stroke(lawn, kind)) throw Error('Rejected dense park ' + i)
      dense.push({ ...render(), kind, count: lawn.length })
    }
    if (!p.recall()) throw Error('Cannot restore park ' + i)
    render()
  }
  return { plots, dense, resources: { ...graphics.resources(), ...window.buffers() } }
}

async function checkParkResources() {
  const page = await browser.newPage({
    viewport: portrait,
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  })
  page.on('pageerror', (e) => report.errors.push(e.message))
  await page.addInitScript(trackBuffers)
  await page.goto(server.resolvedUrls.local[0] + '?qa&preview=park')
  await page.waitForFunction(() => window.qa?.profile.park)
  await page.evaluate(fixture, 'park')

  const checks = {}
  report.rootChecks = checks
  report.rootMethod =
    'Сравнение пикселей одного кадра с тенями при полном обходе сцены и обходе видимых корневых групп. fullMs и visibleMs измеряют только обновление мировых матриц на CPU. Приведены медианы 12 серий по 12 повторов после трёх разминочных серий.'
  const compare = async (name, benchmark = false) => {
    const row = await page.evaluate(compareRoots, benchmark)
    assert.ok(row.identical && row.triangles > 2 && row.shadowSize > 0, name)
    checks[name] = row
  }
  await compare('park')
  await page.setViewportSize(landscape)
  await page.waitForFunction(() => qa.graphics.stats().width > qa.graphics.stats().height)
  for (const mode of ['high', 'eco']) {
    await page.evaluate((mode) => qa.graphics.setQuality(mode), mode)
    await compare('landscape-' + mode)
  }
  await page.setViewportSize(portrait)
  await page.waitForFunction(() => qa.graphics.stats().width < qa.graphics.stats().height)
  const { plots, dense, resources } = await page.evaluate(tourParks)
  assert.equal(plots.length, 16)
  assert.ok(resources.bytes > 0 && resources.buffers > 0)
  for (const r of [...plots, ...dense]) assert.ok(r.calls < 270 && r.triangles < 640000)
  const visits = [resources]
  for (let i = 0; i < 3; i++) {
    const round = await page.evaluate(tourParks)
    visits.push(round.resources)
    assert.deepEqual(round.resources, resources)
  }
  report.tours = {
    method:
      'Четыре прохода по 16 паркам и 18 плотным планировкам. В конце каждого прохода подсчитаны ресурсы Three.js и объём буферов WebGL для вершин, индексов и экземпляров в байтах. Текстуры и буферы кадра в этот объём не входят.',
    plots,
    dense,
    visits,
  }

  const click = async (...selectors) => {
    for (const selector of selectors) await page.click(selector)
  }
  // Exercise all older scenes, including hidden orientation variants. Restore
  // a real park backup while another scene is visible, in this isolated tab.
  const saved = () => page.evaluate(() => qa.profile.park.snapshot())
  const before = await saved()
  await click('#wallet')
  const download = page.waitForEvent('download')
  await click('#export')
  const chunks = []
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk)
  await click(
    '#dismiss',
    '#park-back',
    '#craft-back',
    '#mail-back',
    '#stream-back',
    '#lab-back',
    '#atlas',
    '#album-pier',
  )
  await pressHud(page, '#dew')
  await compare('forest')
  await page.setViewportSize(landscape)
  await pressHud(page, '#rank')
  await click('#sail')
  await compare('lake')
  await page.setViewportSize(portrait)
  await click('#garden-link', '#glasshouse', '#to-stream', '#to-mail', '#mail-map', '#mail-craft')
  await compare('craft', true)
  await click('#craft-book', '#craft-park')
  await compare('return')
  await click('#park-back', '#wallet')
  await page
    .locator('#save-file')
    .setInputFiles({ name: 'park.json', mimeType: 'application/json', buffer: Buffer.concat(chunks) })
  await click('#confirm-load')
  await page.waitForFunction(() => qa.profile.park.active && qa.profile.park.total === 48)
  assert.deepEqual(await saved(), before)
  await compare('import', true)
  assert.ok(checks.import.visible < checks.import.all)
  await page.close()
}

// Exercise the controller separately from timing measurements. Only this test
// injects synthetic frame intervals, without advancing the simulation.
function syntheticFrames() {
  const { graphics } = window.qa
  let time = performance.now() + 1000
  const run = (frames, ms) => {
    for (let i = 0; i < frames; i++) {
      time += ms
      graphics.draw()
    }
    return graphics.stats().adaptiveScale
  }
  try {
    performance.now = () => time
    return [run(1, 1000), run(36, 52), run(1, 1000), run(144, 16)]
  } finally {
    delete performance.now
  }
}

async function checkRecovery() {
  // Use real game progress here rather than the synthetic five-star fixtures.
  const page = await browser.newPage({
    viewport: portrait,
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  })
  page.on('pageerror', (e) => report.errors.push(e.message))
  const ready = () => page.waitForFunction(() => window.qa?.graphics)
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&preview=lake')
  await ready()
  await page.evaluate(() => window.qa.advance(7.5))
  const snapshot = () => page.evaluate(() => window.qa.profile.snapshot())
  const before = await snapshot()
  assert.equal(before.active, 'lake')
  report.syntheticScales = await page.evaluate(syntheticFrames)
  assert.deepEqual(report.syntheticScales, [1, 0.9, 0.9, 1])
  await page.evaluate(() => {
    for (const mode of ['high', 'eco', 'auto']) {
      window.qa.graphics.setQuality(mode)
      window.qa.graphics.draw()
    }
  })
  assert.deepEqual(await snapshot(), before)
  await page.reload()
  await ready()
  assert.deepEqual(await snapshot(), before)
  report.restored = true
  await page.close()
}

async function checkDesktop() {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa')
  await page.waitForFunction(() => window.qa?.graphics)
  const { auto, high } = await page.evaluate(() => {
    const { graphics } = window.qa
    const auto = graphics.stats()
    graphics.setQuality('high')
    graphics.draw()
    return { auto, high: graphics.stats() }
  })
  assert.equal(auto.mobile, false)
  assert.equal(auto.mode, 'auto')
  assert.equal(auto.shadowSize, 2048)
  assert.equal(auto.aoPairs, 16)
  assert.deepEqual({ ...auto, mode: 'high' }, high)
  report.desktop = auto
  await page.close()
}

try {
  await mkdir(output, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  report.chrome = browser.version()
  for (const location of ['forest', 'lake', 'garden', 'nursery', 'terraces', 'mail', 'craft', 'park']) {
    // Measure both modes back-to-back from identical states, including when
    // Chrome changes the display refresh rate between test runs.
    const high = await measure(location)
    await measure(location, high)
  }
  await checkParkResources()
  await checkRecovery()
  await checkDesktop()
  assert.deepEqual(report.errors, [])
  await writeFile(output + '/after.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await browser?.close()
  await server.close()
}
