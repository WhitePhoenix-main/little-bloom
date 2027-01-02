import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import { inspectGrove } from './lb10-map-art.mjs'

const screens = [
  [568, 320],
  [620, 322],
  [667, 375],
  [700, 320],
  [701, 320],
  [720, 320],
  [740, 360],
  [812, 375],
  [844, 390],
  [896, 414],
  [915, 412],
  [960, 440],
  [1024, 480],
  [1024, 520],
  [1280, 540],
  [1280, 560],
  [1024, 768],
  [1440, 810],
  [1920, 1080],
]
const survey = (host) => {
  const bounds = (el) => {
    const r = el.getBoundingClientRect()
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10)
  }
  const id = (el) => (el ? el.dataset.act + '/' + el.dataset.id : null)
  const controls = [
    ...host.querySelectorAll(
      '.travel-link,.play-flag button,.estate-bank,.map-tools button,.estate-top button',
    ),
  ]
  const fields = [...host.querySelectorAll('.estate-canvas button:not(.future)')].map((button) => {
    const [x, y, w, h] = bounds(button)
    const point = (x, y) => document.elementFromPoint(x, y)?.closest('[data-act]')
    const margin = Math.min(
      ...controls.map((el) => {
        const [a, b, c, d] = bounds(el)
        return Math.max(x - a - c, a - x - w, y - b - d, b - y - h)
      }),
    )
    let hits = 0,
      all = 0
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++) {
        all++
        if (point(x + w * (0.5 + 0.13 * dx), y + h * (0.5 + 0.13 * dy)) === button) hits++
      }
    const pad = []
    for (let a = 0; a < 16; a++) {
      const theta = (a * Math.PI) / 8
      const el = point(x + w / 2 + Math.cos(theta) * 14, y + h / 2 + Math.sin(theta) * 14)
      if (el !== button) pad.push([a, id(el)])
    }
    return {
      act: id(button),
      pad,
      rect: [x, y, w, h],
      center: id(point(x + w / 2, y + h / 2)),
      gap: +margin.toFixed(1),
      coverage: hits / all,
    }
  })
  // Decorations never intercept pointer input, but painted foreground flowers
  // used to cover the first or last glyph on a shop sign. Check the lettering
  // independently of the hit test, even when the decorative node is inert.
  const covered = []
  for (const label of host.querySelectorAll('.place-name')) {
    const lot = label.closest('.lot')
    if (!label.offsetWidth || !lot) continue
    const lettering = document.createRange()
    lettering.selectNodeContents(label)
    const ink = lettering.getBoundingClientRect()
    for (const item of host.querySelectorAll('.rose-bush,.pv-land-gift,.post-landmark')) {
      if (Number(item.style.zIndex) < Number(lot.style.zIndex)) continue
      const box = item.getBoundingClientRect()
      const dx = Math.min(ink.right, box.right) - Math.max(ink.left, box.left)
      const dy = Math.min(ink.bottom, box.bottom) - Math.max(ink.top, box.top)
      if (dx > 0 && dy > 0) covered.push([label.textContent, item.className, bounds(item)])
    }
  }
  return { fields, covered, bank: controls.map((el) => [id(el), ...bounds(el)]) }
}
const profile = JSON.parse(await readFile('tests/fixtures/lb10/earned-v17.json', 'utf8'))
const quay = process.argv.includes('--quay')

// The lower controls are a different size from the estate itself. On several
// narrow phones, a tap on a bed at its projected centre used to open the store.
await inBrowser(
  async (api) => {
    const { open, root, browser, folder } = api
    const measurements = []
    const failures = []
    const shotSizes = [568, 844, 1024, 1440, 1920]
    // Keep an actual opening view in the release alongside the fully restored estate.
    const opening = await open({ lang: 'ru', size: [1440, 810] })
    await opening.at('world')
    const start = await opening.state()
    assert.deepEqual([start.cleared, start.wins, start.attempts, start.marks], [0, 0, 0, {}])
    assert.ok(await opening.find('prepare', 1).isVisible())
    await opening.shot('first-morning', 430)
    await opening.page.close()
    for (const lang of ['ru', 'en']) {
      for (const earned of [false, true]) {
        if (quay && !earned) continue
        const tag = lang + '-' + (earned ? 'earned' : 'later')
        const storageState = structuredClone(profile.storage)
        storageState.origins[0].origin = new URL(root).origin
        const context = await browser.newContext({
          ...(earned ? { storageState } : {}),
          viewport: { width: 568, height: 320 },
          locale: lang === 'ru' ? 'ru-RU' : 'en-US',
          reducedMotion: 'reduce',
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 1,
        })
        const c = await open({
          context,
          size: [568, 320],
          lang,
          fixture: earned ? '' : 'level-75',
          extra: '&clock=manual',
        })
        const { page, top, at, hit, find, shot, state, reload } = c
        page.setDefaultTimeout(16000)
        await at('world')
        assert.equal((await state()).cleared, 75)
        for (const [width, height] of screens) {
          if (quay && (!shotSizes.includes(width) || height === 480 || height === 520)) continue
          await page.setViewportSize({ width, height })
          await page.waitForTimeout(100)
          const result = await top.evaluate(survey)
          const where = tag + '-' + width + 'x' + height
          assert.equal(
            result.fields.filter((f) => !f.act.startsWith('meet/') && f.act !== 'festival/').length,
            29,
            where,
          )
          assert.equal(result.fields.filter((f) => f.act.startsWith('meet/')).length, 3, where)
          assert.equal(result.fields.filter((f) => f.act === 'festival/').length, Number(earned), where)
          const bad = result.fields.filter(
            (x) => x.gap < 0 || x.center !== x.act || x.coverage < 0.8 || x.pad.length,
          )
          if (bad.length) failures.push([where, bad])
          if (result.covered.length) failures.push([where, result.covered])
          measurements.push({ where, ...result })
          if (quay) {
            await shot(where)
            await hit('map')
            await hit('zone', 1)
            await at('world')
            await top.locator('.level-rail:not([hidden])').waitFor()
            const zoomed = await top.evaluate(survey)
            if (zoomed.covered.length) failures.push([where + '-pier', zoomed.covered])
            assert.ok(await find('prepare', 50).isVisible(), where)
            await shot('pier-' + where)
            await hit('overview')
            await page.locator('.world:not(.zoomed)').waitFor()
            continue
          }
          if (shotSizes.includes(width) && height !== 480 && height !== 520) {
            await shot(where)
            if (width === 1440 && lang === 'ru' && earned) await inspectGrove(page, folder)
            await hit('zoom', '+')
            await hit('zoom', '+')
            assert.equal(
              await top.locator('.level-rail').isVisible(),
              false,
              'Zoom centred on the manor should not select a shop',
            )
            await hit('overview')
            if (width <= 1024) {
              for (const [a, id, view] of [
                ['working', 0, 'working'],
                ['working', 1, 'working'],
                ['working', 2, 'working'],
                ['decor', 4, 'decor'],
              ]) {
                const pos = result.fields.find((x) => x.act === a + '/' + id).rect
                await page.touchscreen.tap(pos[0] + pos[2] / 2, pos[1] + pos[3] / 2)
                await at(view)
                await hit('back')
                await at('world')
              }
              await hit('garden')
              await at('garden')
              const cuts = await top
                .locator('.garden-card strong')
                .evaluateAll((nodes) =>
                  nodes
                    .filter((el) => el.getBoundingClientRect().width > el.closest('button').clientWidth)
                    .map((el) => el.innerText),
                )
              if (cuts.length) failures.push([where, cuts])
              await shot('menu-' + where)
              await hit('back')
              await hit('map')
              await at('map')
              await hit('zone', 0)
              await top.locator('.level-rail:not([hidden])').waitFor()
              await find('prepare', 21).waitFor()
              await hit('overview')
            }
          }
        }
        if (quay) {
          await context.close()
          continue
        }
        if (earned && lang === 'ru') {
          // Each day, three of the six friends visit. Earn four more shifts
          // to cover all their positions with the festival photograph present.
          await page.setViewportSize({ width: 568, height: 320 })
          await page.waitForTimeout(100)
          const met = new Set()
          for (let day = 0; day <= 4; day++) {
            if (day) {
              await hit('map')
              await hit('zone', 0)
              await top.locator('.level-rail:not([hidden])').waitFor()
              while (await find('earlier').isEnabled()) await hit('earlier')
              await hit('prepare', 1)
              await hit('launch')
              await player(c).win()
              await hit('end-home')
              await at('world')
              if (await find('overview').isVisible()) await hit('overview')
              await page.locator('.world:not(.zoomed)').waitFor()
            }
            const result = await top.evaluate(survey)
            const where = tag + '-friends-' + day
            const bad = result.fields.filter(
              (x) => x.gap < 0 || x.center !== x.act || x.coverage < 0.8 || x.pad.length,
            )
            if (bad.length) failures.push([where, bad])
            if (result.covered.length) failures.push([where, result.covered])
            measurements.push({ where, ...result })
            await shot(where)
            for (const item of result.fields.filter((e) => e.act.startsWith('meet/'))) {
              const id = item.act.slice(5)
              if (met.has(id)) continue
              await hit('meet', id)
              await at('meet')
              await hit('back')
              await at('world')
              met.add(id)
            }
          }
          assert.equal(met.size, 6)
          await hit('festival')
          await at('festival')
          await hit('back')
          await at('world')
          console.log('Six garden friends and the reunion photo at 568 × 320', [...met])
        }
        if (!earned) {
          await page.setViewportSize({ width: 568, height: 320 })
          await hit('greenhouse')
          await at('greenhouse')
          await hit('gift-seed')
          await hit('plant', 'daisy.yellow')
          await hit('home')
          await hit('map')
          await hit('zone', 0)
          await top.locator('.level-rail:not([hidden])').waitFor()
          while (await find('earlier').isEnabled()) await hit('earlier')
          await hit('prepare', 1)
          await hit('launch')
          await player(c).win()
          await hit('end-home')
          await reload()
          await at('world')
          assert.equal(await find('garden').locator('.alert-dot').isVisible(), true)
          await shot('ripe-' + tag)
          await hit('garden')
          assert.equal(await find('greenhouse').locator('.alert-dot').isVisible(), true)
          await hit('greenhouse')
          const pot = (await state()).garden.pots[0]
          await hit('pot', pot.slot)
          await hit('harvest', pot.serial)
          await hit('back')
          await hit('home')
          await at('world')
          assert.equal(await find('garden').locator('.alert-dot').count(), 0)
        }
        await context.close()
        await writeFile(folder + '/controls.json', JSON.stringify({ failures, measurements }, null, 2))
        console.log(
          tag,
          '·',
          screens.length,
          'screens ×',
          32 + Number(earned),
          'controls · failures',
          failures.length,
        )
      }
    }
    if (quay) {
      assert.equal(measurements.length, shotSizes.length * 2)
      await writeFile(folder + '/pier.json', JSON.stringify({ failures, measurements }, null, 2))
      console.log(measurements.length, 'estate overviews and lake close-ups, two languages')
    }
    assert.deepEqual(failures, [])
  },
  { folder: 'map-positions' },
)
