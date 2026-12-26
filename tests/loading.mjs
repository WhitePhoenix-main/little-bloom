import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../BALANCE.json' with { type: 'json' }

const steps = balance.loading
// Layer samples and the base of the wrapping in the original illustrations.
const bearPixels = {
  wide: {
    rock: { head: [420, 334], body: [273, 798], apron: [410, 885] },
    bouquet: { paw: [586, 807], farPaw: [893, 809], knot: [732, 744] },
    flower: { daisy: [905, 557] },
    base: [700, 941],
  },
  square: {
    rock: { head: [404, 373], body: [190, 913], apron: [283, 934] },
    bouquet: { paw: [490, 956], farPaw: [806, 957], knot: [630, 911] },
    flower: { daisy: [775, 765] },
    base: [590, 1080],
  },
  tall: {
    rock: { head: [281, 710], body: [91, 1220], apron: [210, 1308] },
    bouquet: { paw: [362, 1260], farPaw: [621, 1288], knot: [486, 1224] },
    flower: { daisy: [617, 1086] },
    base: [405, 1430],
  },
}

// Sample the cycles without waiting for them, preserving the relative timing of the layers.
function sampleSway(scene, { base: [x, y], period, earPeriod }) {
  const img = scene.querySelector('picture img')
  const box = img.getBoundingClientRect()
  const body = scene.querySelector('.loading-rock')
  const bouquet = scene.querySelector('.loading-bouquet')
  const rabbit = scene.querySelector('.loading-rabbit')
  const ears = [...rabbit.querySelectorAll('canvas.loading-ear')]
  const animations = [body, bouquet, rabbit].flatMap((el) => el.getAnimations())
  const start = animations.map((a) => a.currentTime)
  const tilt = (el) => {
    const transform = getComputedStyle(el).transform
    return transform === 'none' ? 0 : new DOMMatrix(transform).b
  }
  // A zero-size marker follows the base of the wrapping through the actual CSS transforms.
  const marker = document.createElement('span')
  marker.style.position = 'absolute'
  marker.style.left = (100 * x) / img.naturalWidth + '%'
  marker.style.top = (100 * y) / img.naturalHeight + '%'
  bouquet.append(marker)
  const frames = []
  const samples = 48
  for (let i = 0; i < samples; i++) {
    animations.forEach((a, j) => (a.currentTime = start[j] + (period * i) / samples))
    const point = marker.getBoundingClientRect()
    frames.push({
      body: tilt(body),
      breath: getComputedStyle(body).translate,
      bouquet: tilt(bouquet),
      x: ((point.x - box.x) * img.naturalWidth) / box.width,
      y: ((point.y - box.y) * img.naturalHeight) / box.height,
    })
  }
  marker.remove()
  animations.forEach((a, j) => (a.currentTime = start[j]))
  // Sample local ear angles every ~50 ms, including the seam between cycles.
  const intervals = Math.ceil(earPeriod / 50)
  const earAngles = ears.map((ear) => {
    const [track] = ear.getAnimations()
    const initial = track.currentTime
    const angles = Array.from({ length: intervals + 1 }, (_, i) => {
      track.currentTime = earPeriod * (1 + i / intervals)
      return (Math.asin(tilt(ear)) * 180) / Math.PI
    })
    track.currentTime = initial
    return angles
  })
  return { sway: frames, earAngles }
}

// Compare the painted silhouettes in canvas coordinates, independent of the bouquet's tilt.
function ribbonMotion(ribbons) {
  const size = 128
  const probe = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })
  probe.globalCompositeOperation = 'copy'
  function silhouette(canvas) {
    probe.drawImage(canvas, 0, 0, size, size)
    return probe.getImageData(0, 0, size, size).data
  }
  return Promise.all(
    ribbons.map(async (canvas) => {
      const before = silhouette(canvas)
      for (let frame = 0; frame < 24; frame++) {
        await new Promise(requestAnimationFrame)
        const after = silhouette(canvas)
        let filled = 0
        let cleared = 0
        for (let i = 3; i < after.length; i += 4) {
          if (before[i] < 128 && after[i] >= 128) filled++
          if (before[i] >= 128 && after[i] < 128) cleared++
        }
        if (filled >= 2 && cleared >= 2) return true
      }
      return false
    }),
  )
}

function checkEarMotion(traces, name) {
  // Slide a 400 ms window across the cycle, including gestures that span its boundary.
  const travel = traces.map((angles, ear) => {
    const jumps = angles.slice(1).map((angle, i) => Math.abs(angle - angles[i]))
    assert.ok(Math.max(...jumps) < steps.bunnyEarDeg / 5, name + ' abrupt ear movement ' + ear)
    const cycle = angles.concat(angles.slice(1, 9))
    return angles.map((_, i) => {
      const segment = cycle.slice(i, i + 9)
      return Math.max(...segment) - Math.min(...segment)
    })
  })
  for (const ear of [0, 1]) {
    assert.ok(
      travel[ear].some((arc, i) => arc > 2 && travel[1 - ear][i] < 0.1),
      name + ' missing independent movement of ear ' + ear,
    )
  }
  assert.ok(
    travel[0].some((arc, i) => arc > 1 && travel[1][i] > 1),
    name + ' missing shared ear movement',
  )
}

// Measure each petal in its own coordinates, independent of the growing, swaying stem.
function petalReader(bar) {
  const petals = [...bar.querySelectorAll('.loading-petals use')]
  return () =>
    petals.map((petal) => {
      // The typed value is retained even after reduced motion hides the loading screen.
      const { a, b } = petal.computedStyleMap().get('transform').toMatrix()
      return Math.hypot(a, b)
    })
}

const dir = 'qa/loading/'
await mkdir(dir, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let start = Promise.withResolvers()
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  // Keep the initial HTML on screen even when the game module is cached.
  await page.route('**/src/main.ts*', async (route) => {
    await start.promise
    await route.continue()
  })
  const artReady = Promise.withResolvers()
  await page.route('**/loading-*.webp*', async (route) => {
    await artReady.promise
    await route.continue()
  })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  await page.goto(url, { waitUntil: 'commit' })
  const loading = page.locator('#loading')
  const bar = loading.getByRole('progressbar')
  const plant = loading.locator('.loading-bar > svg.loading-plant')
  const pot = plant.locator('image.loading-pot')
  const rabbit = loading.locator('.loading-scene .loading-rabbit')
  const smile = loading.locator('.loading-rock .loading-bear-smile')
  const faceArt = rabbit.locator('svg.loading-bunny:has(.loading-bunny-blink)')
  const track = bar.locator('.loading-track')
  const status = loading.locator('.loading-status[role=status]')
  const title = status.locator('.loading-title')
  const step = status.locator('.loading-step')
  await bar.waitFor()
  assert.equal(await title.innerText(), 'Загрузка')
  assert.ok(await smile.isHidden(), 'The smile must wait for the bear illustration')
  assert.ok(await faceArt.isHidden(), 'The rabbit face must wait for the illustration')
  artReady.resolve()
  assert.equal(await title.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await loading.locator('.loading-rock canvas').waitFor()
  for (const selector of ['.loading-bear-blink', '.loading-bunny-blink', '.loading-drift']) {
    const looping = await loading.locator(selector).evaluate(async (el) => {
      const loop = el
        .getAnimations({ subtree: true })
        .find((a) => a.effect.getTiming().iterations === Infinity)
      if (!loop) return false
      const before = loop.currentTime
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      return loop.currentTime > before
    })
    assert.ok(looping, selector + ' should animate before the game module loads')
  }
  // Sample the painted curves, including the return stroke. A discrete SVG
  // path change would jump between two positions even with a running animation.
  const blinks = await loading.locator('.loading-lashes').evaluateAll((lashes) =>
    lashes.map((lash) => {
      const animation = lash.getAnimations()[0]
      const { delay, duration } = animation.effect.getTiming()
      const initial = animation.currentTime
      const trace = [0, 0.02, 0.04, 0.07, 0.1, 0.13, 0.16, 0.18].map((t) => {
        animation.currentTime = delay + t * duration
        return lash.getBBox().y
      })
      animation.currentTime = initial
      return trace
    }),
  )
  assert.ok(blinks.length >= 2)
  for (const [a, b, c, shut, d, e, f, open] of blinks) {
    assert.ok(a < b && b < c && c < shut, 'Lids should close gradually')
    assert.ok(shut > d && d > e && e > f && f > open, 'Lids should reopen gradually')
    assert.ok(Math.abs(a - open) < 0.1)
  }
  assert.equal(await plant.locator('.loading-stem').count(), 1)
  assert.equal(await plant.locator('.loading-flower').count(), 1)
  const clockwise = ['north', 'ne', 'east', 'se', 'south', 'sw', 'west', 'nw']
  assert.deepEqual(
    await plant
      .locator('.loading-petals use')
      .evaluateAll((els) => els.map((el) => el.getAttribute('clip-path'))),
    clockwise.map((side) => 'url(#petal-' + side + ')'),
  )
  assert.equal(await plant.locator('.loading-tip .loading-calyx').count(), 1)
  assert.equal(await plant.locator('.loading-tip .loading-centre').count(), 1)
  // The original leaves and soil conceal the root throughout the sway.
  assert.equal(await plant.locator('g:has(.loading-stem) ~ .loading-pot').count(), 1)
  const icon = await pot.getAttribute('href')
  if (icon.startsWith('data:')) {
    const garden = await readFile(new URL('../src/art/garden.webp', import.meta.url), 'base64')
    assert.ok(icon === 'data:image/webp;base64,' + garden, 'Expected the garden button icon')
  } else assert.equal(new URL(icon, url).pathname, '/src/art/garden.webp')
  await pot.evaluate((el) => {
    const image = new Image()
    image.src = el.href.baseVal
    return image.decode()
  })
  assert.notEqual(
    await plant.locator('.loading-sway').evaluate((el) => getComputedStyle(el).animationName),
    'none',
  )
  assert.notEqual(
    await track.locator('.loading-fill').evaluate((el) => getComputedStyle(el, '::after').animationName),
    'none',
  )
  assert.equal(await step.innerText(), 'Запускаем игру')
  assert.equal(await bar.getAttribute('aria-valuenow'), String(steps.start))
  assert.ok(await page.locator('main').evaluate((main) => main.inert))
  await page.keyboard.press('Tab')
  assert.ok(await page.evaluate(() => !document.activeElement.closest('main')))
  const captions = await step.evaluateHandle((el) => {
    const labels = []
    new MutationObserver(() => labels.push(el.textContent)).observe(el, {
      childList: true,
      characterData: true,
      subtree: true,
    })
    return labels
  })

  for (const [name, width, height, art] of [
    ['wide', 1440, 810, 'wide'],
    ['ref-size', 1280, 1066, 'square'],
    ['square', 1000, 1000, 'square'],
    ['tablet', 768, 920, 'tall'],
    ['small-wide', 568, 320, 'wide'],
    ['small-portrait', 320, 568, 'tall'],
    ['portrait', 390, 844, 'tall'],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(
      (file) => document.querySelector('#loading picture img').currentSrc.endsWith(file),
      'loading-' + art + '.webp',
    )
    await loading.locator('picture img').evaluate((img) => img.decode())
    // The three petals and leaf are extracted again when the illustration changes.
    await page.waitForFunction(async () => {
      const loose = [...document.querySelectorAll('#loading .loading-scene .loading-loose')]
      const layers = [
        ...document.querySelectorAll('#loading :is(.loading-rock, .loading-bouquet, .loading-rabbit)'),
      ]
      const ears = [...document.querySelectorAll('#loading .loading-rabbit canvas.loading-ear')]
      const clocks = ears.map((ear) => ear.getAnimations()[0])
      const times = clocks.map((a) => a?.currentTime)
      if (loose.length !== 4 || layers.length !== 3) return false
      const moving = (el) => el.getAnimations().some((a) => a.playState === 'running')
      if (!loose.every(moving)) return false
      // Local rotations exclude the motion of the wrapping and paws.
      const flowers = ['tulip', 'lavender', 'daisy'].map((type) =>
        document.querySelector('#loading .loading-bouquet canvas.loading-flower-head.' + type),
      )
      if (!flowers.every((el) => el?.offsetWidth && el.offsetHeight)) return false
      const angle = (el) => {
        const transform = getComputedStyle(el).transform
        return transform === 'none' ? 0 : new DOMMatrix(transform).b
      }
      const angles = flowers.map(angle)
      const transforms = layers.map((el) => getComputedStyle(el).transform)
      const before = loose.map((el) => el.getBoundingClientRect())
      await new Promise(requestAnimationFrame)
      if (layers.some((el, i) => getComputedStyle(el).transform === transforms[i])) return false
      if (clocks.some((a, i) => !a || a.currentTime <= times[i])) return false
      const turns = flowers.map((el, i) => Math.round((angle(el) - angles[i]) * 1e6))
      if (turns.includes(0) || new Set(turns).size !== 3) return false
      return loose.every((el, i) => {
        const { x, y } = el.getBoundingClientRect()
        return el.isConnected && (x !== before[i].x || y !== before[i].y)
      })
    })
    assert.equal(await loading.locator('.loading-rock .loading-shade').count(), 1, name)
    assert.ok(await smile.isVisible(), name + ' missing bear smile')
    assert.ok(await rabbit.locator('canvas.loading-rabbit-body').isVisible(), name)
    assert.equal(await rabbit.locator('canvas.loading-ear').count(), 2, name)
    // The right ear reaches almost one face width past the nose in all three pictures.
    const face = await rabbit.locator('svg.loading-bunny').boundingBox()
    assert.ok(face.x + 1.4 * face.width <= width, name + ' cropped rabbit ear')
    const ribbons = loading.locator('.loading-bouquet > canvas.loading-ribbon:visible')
    assert.deepEqual(await ribbons.evaluateAll(ribbonMotion), [true, true], name + ' ribbon motion')
    for (const [layer, selector] of [
      ['rock', '.loading-rock > canvas'],
      ['bouquet', '.loading-bouquet > canvas.loading-grip'],
      ['flower', '.loading-bouquet canvas.loading-flower-head.daisy'],
    ]) {
      const missing = await loading.locator(selector).evaluateAll((canvases, pixels) => {
        const img = document.querySelector('#loading picture img')
        // Use layout coordinates so the rocking transform does not affect the sample.
        function opaque(canvas, [x, y]) {
          if (!canvas.clientWidth || !canvas.clientHeight) return false
          const left = (x * img.clientWidth) / img.naturalWidth - canvas.offsetLeft
          const top = (y * img.clientHeight) / img.naturalHeight - canvas.offsetTop
          const u = (left * canvas.width) / canvas.clientWidth
          const v = (top * canvas.height) / canvas.clientHeight
          return canvas.getContext('2d').getImageData(u, v, 1, 1).data[3] === 255
        }
        return Object.keys(pixels).filter((part) => !canvases.some((canvas) => opaque(canvas, pixels[part])))
      }, bearPixels[art][layer])
      assert.deepEqual(missing, [], name + ' missing from ' + layer + ': ' + missing.join(', '))
    }
    const { sway, earAngles } = await loading.locator('.loading-scene').evaluate(sampleSway, {
      base: bearPixels[art].base,
      period: Math.max(steps.bearRockMs, steps.bunnyRockMs),
      earPeriod: steps.bunnyEarMs,
    })
    assert.ok(
      sway.some((p) => p.breath !== sway[0].breath),
      name + ' missing breathing motion',
    )
    // At a turn, one layer should still be moving in the previous direction.
    assert.ok(
      sway.some((p, i) => i && (p.body - sway[i - 1].body) * (p.bouquet - sway[i - 1].bouquet) < 0),
      name + ' body and bouquet turn in sync',
    )
    const drift = Math.max(...sway.flatMap((p) => sway.map((q) => Math.hypot(p.x - q.x, p.y - q.y))))
    assert.ok(drift < 1, name + ' wrapping moved ' + drift + ' source pixels')
    checkEarMotion(earAngles, name)
    assert.equal(await loading.locator('.loading-surprise').count(), 0, name)
    assert.equal(await loading.getByRole('img', { name: 'Little Bloom' }).count(), 0, name)
    assert.equal(await rabbit.locator('.loading-bunny-mouth, #bunny-cheek').count(), 0, name)
    for (const part of [faceArt, status, title, step, bar, plant, pot]) {
      const box = await part.boundingBox()
      assert.ok(box?.width && box.height, name)
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, name)
    }
    for (const part of [status, title, step])
      assert.ok(await part.evaluate((el) => el.scrollWidth <= el.clientWidth), name)
    const box = await track.boundingBox()
    const clay = await pot.boundingBox()
    const right = box.x + box.width
    const center = box.y + box.height / 2
    assert.ok(clay.x < right && clay.x + clay.width >= right, name + ' pot misses track end')
    assert.ok(clay.y < center && clay.y + clay.height > center, name + ' pot misses track center')
    const text = await title.evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().toJSON()
    })
    assert.ok(text.bottom <= box.y && text.right <= (await plant.boundingBox()).x, name + ' crowded title')
    const percent = await track.evaluate((el) => {
      const width = el.clientWidth - parseFloat(getComputedStyle(el).paddingRight)
      return (100 * el.querySelector('.loading-fill').getBoundingClientRect().width) / width
    })
    assert.ok(Math.abs(percent - steps.start) < 0.1, name + ' fill: ' + percent)
    if (name === 'ref-size') {
      // Geometry of the strip in the 1280 × 1066 reference, excluding the end icon.
      for (const [key, expected] of Object.entries({
        x: 245,
        y: 947,
        width: 790,
        height: 38,
      }))
        assert.ok(Math.abs(box[key] - expected) <= 2, key + ' = ' + box[key])
    }
    await page.screenshot({
      path: dir + name + '.png',
      animations: 'disabled',
    })
  }

  // Sample rendered frames, including changes smaller than one percentage point.
  function sampleGrowth(el, readPetals) {
    const screen = el.closest('#loading')
    const stalk = el.querySelector('.loading-stem')
    const tip = el.querySelector('.loading-tip')
    const centre = el.querySelector('.loading-centre')
    const result = { frames: [], readyVisible: false }
    function sample() {
      if (screen.hidden) return
      const style = getComputedStyle(el)
      const loaded = parseFloat(style.getPropertyValue('--loaded'))
      if (result.frames.at(-1)?.loaded !== loaded) {
        const stemEnd = new DOMPoint(0, -65).matrixTransform(stalk.getScreenCTM())
        const budBase = new DOMPoint().matrixTransform(tip.getScreenCTM())
        const disc = centre.getScreenCTM()
        result.frames.push({
          loaded,
          percent: Number(el.ariaValueNow),
          growth: parseFloat(style.getPropertyValue('--growth')),
          bloom: parseFloat(style.getPropertyValue('--bloom')),
          open: parseFloat(style.getPropertyValue('--open')),
          petals: readPetals(),
          gap: Math.hypot(stemEnd.x - budBase.x, stemEnd.y - budBase.y),
          disc: Math.hypot(disc.a, disc.b),
        })
      }
      if (loaded === 100) {
        const track = el.querySelector('.loading-track')
        const fill = track.querySelector('.loading-fill')
        result.readyVisible =
          getComputedStyle(screen).opacity === '1' &&
          Math.abs(
            fill.getBoundingClientRect().width +
              parseFloat(getComputedStyle(track).paddingRight) -
              track.clientWidth,
          ) < 1 &&
          el.querySelector('.loading-flower').getBoundingClientRect().width > 0 &&
          screen.querySelector('.loading-title').innerText === 'Готово!'
      } else requestAnimationFrame(sample)
    }
    sample()
    return result
  }
  const progress = await bar.evaluateHandle(sampleGrowth, await bar.evaluateHandle(petalReader))
  start.resolve()
  await loading.waitFor({ state: 'hidden' })
  assert.equal(await loading.locator('canvas').count(), 0, 'Release the temporary splash layers')
  const labels = await captions.jsonValue()
  assert.ok(labels.includes('Готовим сад'), labels)
  assert.ok(labels.indexOf('Открываем лавку') > labels.indexOf('Готовим сад'), labels)
  assert.equal(await title.textContent(), 'Готово!')
  assert.equal(await step.textContent(), '')
  const { frames, readyVisible } = await progress.jsonValue()
  assert.ok(
    await loading.evaluate(
      (el) =>
        el.querySelector('.loading-texture').href.baseVal === el.querySelector('picture img').currentSrc,
    ),
    'Daisy petals and the bouquet must use the same picture',
  )
  assert.ok(steps.holdMs > 0, 'Missing hold at 100%')
  assert.ok(readyVisible, 'Missing fully visible ready frame')
  assert.equal(frames[0].loaded, steps.start)
  assert.equal(frames.at(-1).loaded, 100)
  const fractions = frames.filter(({ loaded }) => !Number.isInteger(loaded))
  assert.ok(
    fractions.some(({ loaded }) => loaded < steps.frame),
    'Missing fractional progress',
  )
  assert.ok(
    fractions.some(({ loaded }) => loaded > steps.frame),
    'Missing fractional finish',
  )
  for (const [i, frame] of frames.entries()) {
    if (i) assert.ok(frame.loaded > frames[i - 1].loaded)
    assert.equal(frame.percent, Math.floor(frame.loaded))
    if (frame.loaded <= steps.bloomStart) assert.equal(frame.bloom, 0)
    if (frame.loaded <= steps.petalsOpen) assert.equal(frame.open, 0)
    assert.ok(frame.gap < 0.1, 'Bud separated from stem at ' + frame.loaded)
    assert.equal(frame.disc > 0, frame.bloom > 0, 'Centre must emerge before the first petal')
    for (const [j, size] of frame.petals.entries()) {
      const previous = frames[i - 1]?.petals[j] ?? 0
      assert.ok(size >= previous - 1e-5 && size <= 1.00001, clockwise[j] + ' reversed or overshot')
      if (j && size > 0) assert.ok(frame.petals[j - 1] >= 0.99999, 'Petals overlap at ' + frame.loaded)
      if (!frame.open) assert.equal(size, 0)
      if (frame.loaded === 100) assert.ok(size >= 0.99999)
    }
    for (const name of ['growth', 'bloom', 'open']) {
      assert.ok(frame[name] >= (frames[i - 1]?.[name] ?? 0) && frame[name] <= 1, name)
      assert.equal(frame[name] === 1, frame.loaded === 100, name + ' at ' + frame.loaded)
    }
  }
  for (const [j, side] of clockwise.entries()) {
    assert.ok(
      frames.some((f) => f.petals[j] > 0 && f.petals[j] < 1),
      side + ' opened in a single frame',
    )
  }
  for (const name of ['growth', 'bloom', 'open']) {
    assert.equal(frames[0][name], 0)
    assert.ok(
      frames.some((frame) => frame[name] > 0 && frame[name] < 1),
      name + ' missing intermediate stage',
    )
  }
  await page.locator('#welcome[open]').waitFor()
  assert.ok(await page.locator('main').evaluate((main) => main.inert))
  await page.locator('#welcome-claim').tap()
  await page.locator('main:not([inert])').waitFor()
  await page.locator('#forest-goals').tap()
  await page.locator('#florist-book[data-section="level"]').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    'loading labels, plant growth, bear and rabbit motion, seven viewports, forest goals OK',
    frames.length,
    'frames',
  )

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => localStorage.setItem('little-bloom:settings', JSON.stringify({ language: 'en' })))
  start = Promise.withResolvers()
  await page.reload({ waitUntil: 'commit' })
  await bar.waitFor()
  assert.equal(await title.innerText(), 'Loading')
  assert.equal(await step.innerText(), 'Starting the game')
  assert.equal(await loading.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  assert.equal(await loading.locator('.loading-scene canvas:visible').count(), 0)
  await smile.waitFor({ state: 'visible' })
  assert.ok(await loading.locator('.loading-bear-blink').isHidden())
  const reducedPetals = await bar.evaluateHandle(petalReader)
  assert.deepEqual(
    await reducedPetals.evaluate((read) => read()),
    clockwise.map(() => 0),
  )
  // With reduced motion several real milestones can arrive in one JavaScript turn.
  const milestones = await bar.evaluateHandle((el) => {
    const values = []
    new MutationObserver((records) => {
      for (const record of records) values.push(Number(record.oldValue))
    }).observe(el, {
      attributeFilter: ['aria-valuenow'],
      attributeOldValue: true,
    })
    return () => [...values, Number(el.ariaValueNow)]
  })
  start.resolve()
  await loading.waitFor({ state: 'hidden' })
  const stages = [steps.start, steps.module, steps.profile, steps.models, steps.frame, 100]
  assert.deepEqual(await milestones.evaluate((read) => read()), stages)
  assert.deepEqual(
    await reducedPetals.evaluate((read) => read()),
    clockwise.map(() => 1),
  )
  assert.equal(await loading.locator('.loading-bar').getAttribute('aria-label'), 'Loading')
  assert.equal(await title.textContent(), 'Ready!')
  assert.equal(await step.textContent(), '')
  assert.equal(await page.locator('main').evaluate((el) => el.inert), false)
  assert.deepEqual(errors, [])

  // With no WebGL the message must replace the bar and leave gameplay blocked.
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...rest)
    }
  })
  await page.reload()
  assert.match(await loading.getByRole('alert').innerText(), /WebGL 2 is required/)
  assert.equal(await bar.count(), 0)
  assert.equal(await status.count(), 0)
  assert.ok(await page.locator('main').evaluate((main) => main.inert))
  console.log('Reduced motion, restored language and WebGL failure OK', stages.join(' → '))
} finally {
  start.resolve()
  await browser?.close()
  await server.close()
}
