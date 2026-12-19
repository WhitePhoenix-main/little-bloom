import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Standalone scene harness. The real WebGL renderer is loaded without the
// game UI. Vary the nine stands, programme, actors and ending independently.
const output = 'qa/stage11/scene'
await mkdir(output, { recursive: true })
const server = await createServer({
  cacheDir: 'node_modules/.vite-fest-scene',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1056, height: 840 },
    deviceScaleFactor: 1,
  })
  const errors = []
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) {
      console.log(m.text().slice(-800))
      if (m.type() === 'error') errors.push(m.text())
    }
  })
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.log(err.message)
  })
  const source =
    '<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas,#fest-field{width:100%;height:100%;position:absolute}#fest-grid{position:absolute;left:50%;translate:-50% -50%;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr}#fest-grid.show b{outline:2px solid #fff9;border-radius:20%}</style><canvas></canvas><div id="fest-field"><div id="fest-grid">' +
    '<b></b>'.repeat(9) +
    '</div></div>'
  await p.route('**/preview.html', (route) => route.fulfill({ body: source, contentType: 'text/html' }))
  await p.goto(server.resolvedUrls.local[0] + 'preview.html')
  await p.evaluate(async () => {
    const { studio } = await import('/src/scene/lighting.ts')
    const { festivalView } = await import('/src/festival-view.ts')
    const stage = studio(document.querySelector('canvas'))
    const view = festivalView(stage)
    Object.assign(window, { stage, view })
    view.resize()
  })
  const show = (
    program = 0,
    n = 9,
    finale = true,
    clock = 7,
    variant = program % 3,
    grid = false,
    flower = -1,
    signature = program % 2,
    props = finale ? [signature, 1 - signature, signature] : undefined,
  ) =>
    p.evaluate(
      ({ program, n, finale, clock, variant, grid, flower, signature, props }) => {
        const cells = Array.from({ length: 9 }, (_, i) =>
          i >= n
            ? null
            : {
                flower: flower < 0 ? [3, 20, 1, 13, 22, 10, 5, 16, 15][i] : flower,
                decor: (i + variant) % 3,
                port: (i + variant) % 2,
                courier: (i >> 1) % 2,
                grower: i % 2,
                gardenGold: i % 3 === 0,
                voyageGold: i % 2 === 1,
              },
        )
        document.getElementById('fest-grid').classList.toggle('show', grid)
        view.hide()
        view.show({
          program,
          cells,
          selected: finale ? -1 : Math.min(8, n),
          grower: variant % 2,
          courier: Math.floor(variant / 2),
          accent: variant,
          signature,
          finale,
          stars: 3,
          order: [4, 0, 1, 2, 5, 8, 7, 6, 3],
          props,
        })
        view.resize()
        view.draw(clock)
        return stage.stats()
      },
      { program, n, finale, clock, variant, grid, flower, signature, props },
    )
  const capture = (name) => p.screenshot({ path: output + '/' + name + '.png' })
  const report = []
  for (const [id, title] of ['parade', 'regatta', 'ball'].entries()) {
    const empty = await show(id, 0, false, 1.77)
    await capture(title + '-start')
    const plan = await show(id, 7, false, 1.2, id, true)
    await capture(title + '-grid')
    const showtime = await show(id, 9, true, 7.23)
    await capture(title)
    report.push({ id, title, empty, plan, showtime })
    console.log(title, empty.triangles, showtime.triangles, showtime.calls)
  }
  await p.setViewportSize({ width: 390, height: 414 })
  await p.evaluate(() => stage.setQuality('eco'))
  for (const [id, title] of ['parade', 'regatta', 'ball'].entries()) {
    await show(id, 9, true, 9.738)
    await capture(title + '-compact')
  }
  const rounds = []
  for (let test = 0; test < 3; test++) {
    for (let id = 0; id < 3; id++) {
      for (const n of [0, 5, 9]) {
        await show(id, n, true, test + 0.915 * id + n * 0.691)
      }
    }
    rounds.push(await p.evaluate(() => stage.resources()))
  }
  assert.deepEqual(rounds[1], rounds[2])
  const stress = await p.evaluate(() => {
    let max = 0,
      draws = 0
    for (let program = 0; program < 3; program++) {
      for (let i = 0; i < 24; i++) {
        const cells = Array(9).fill({
          flower: i,
          decor: i % 3,
          port: i % 2,
          courier: 1,
          grower: 1,
          gardenGold: true,
          voyageGold: true,
        })
        view.show({
          program,
          cells,
          selected: -1,
          grower: 1,
          courier: 1,
          accent: i % 3,
          signature: i % 2,
          finale: true,
          stars: 3,
          order: [8, 7, 6, 5, 4, 3, 2, 1, 0],
          props: [(i >> 2) % 2, (i >> 1) % 2, i % 2],
        })
        view.draw(0.5)
        max = Math.max(max, stage.stats().triangles)
        draws = Math.max(draws, stage.stats().calls)
      }
    }
    return { max, draws }
  })
  console.log(rounds, stress)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const quiet = []
  for (let bits = 0; bits < 8; bits++) {
    const props = Array.from({ length: 3 }, (_, i) => (bits >> i) % 2)
    await show(1, 9, true, 3.8, 1, false, -1, props[2], props)
    const image = await p.screenshot()
    assert.ok(
      quiet.every((previous) => !previous.equals(image)),
      'Duplicate workshop presentation',
    )
    quiet.push(image)
  }
  await p.evaluate(() => view.draw(2.61))
  assert.ok(quiet.at(-1).equals(await p.screenshot()), 'Unrequested motion with reduced animation')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.setViewportSize({ width: 390, height: 844 })
  await p.evaluate(() => {
    stage.setQuality('auto')
    const field = document.querySelector('#fest-field')
    field.style.top = '130px'
    field.style.height = '414px'
  })
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const timings = []
  for (let program = 0; program < 3; program++) {
    await show(program, 9, true, 4.35)
    const duration = await p.evaluate(async () => {
      const samples = []
      let prev = 0
      for (let i = 0; i < 111; i++) {
        const now = await new Promise((r) => requestAnimationFrame(r))
        view.draw(Math.min(0.06, (now - prev) / 1000))
        if (i > 10) samples.push(now - prev)
        prev = now
      }
      samples.sort((a, b) => a - b)
      return { median: +samples[49].toFixed(2), p95: +samples[94].toFixed(2), stats: stage.stats() }
    })
    timings.push({ program, ...duration })
    console.log(program, duration.median, duration.p95)
  }
  assert.deepEqual(errors, [])
  await writeFile(
    output + '/results.json',
    JSON.stringify(
      { report, rounds, stress, quietVariants: quiet.length, cpuThrottle: 4, timings, errors },
      null,
      2,
    ) + '\n',
  )
} finally {
  await browser?.close()
  await server.close()
}
