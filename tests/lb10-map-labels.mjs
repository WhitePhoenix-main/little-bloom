import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'

// A camera may legitimately move a building out of view. A half-drawn text
// plate, however, looks like cut-off UI, particularly behind the top buttons.
function inspect(host) {
  const box = host.getBoundingClientRect()
  const overlay = [
    ...host.querySelectorAll(
      '.estate-bank,.map-return button,.estate-top button,.map-tools,.estate-shortcuts,.play-flag button,.seed-shortcut,.level-rail:not([hidden])',
    ),
  ]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width && r.height)
  let visible = 0,
    hidden = 0,
    shops = 0
  const issues = [],
    under = []
  for (const label of host.querySelectorAll('.place-name,.arrival')) {
    const r = label.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const name = label.textContent.trim()
    const margin = Math.min(
      r.left - box.left,
      r.top - box.top,
      box.right - r.right,
      box.bottom - r.bottom,
      ...overlay.map((mask) =>
        Math.max(mask.top - r.bottom, r.top - mask.bottom, mask.left - r.right, r.left - mask.right),
      ),
    )
    const button = label.closest('button')
    if (!button?.getAttribute('aria-label')) issues.push([name, 'missing accessible name'])
    if (getComputedStyle(label).visibility === 'hidden') {
      hidden++
      if (margin > r.height * 0.14 + 1) issues.push([name, 'unexpectedly hidden', margin])
      if (margin < 0 && r.left < box.right && r.top < box.bottom && r.bottom > box.top && r.right > box.left)
        under.push(name)
    } else {
      visible++
      if (label.matches('.destination .place-name')) shops++
      if (margin < -0.25) issues.push([name, 'clipped', margin])
    }
  }
  return { visible, hidden, shops, issues, under }
}
await inBrowser(
  async ({ open, folder }) => {
    const views = [],
      failures = []
    const sizes = [
      [568, 320],
      [844, 390],
      [1024, 768],
      [1440, 810],
      [1920, 1080],
    ]
    for (const lang of ['ru', 'en'])
      for (const level of [5, 75]) {
        const c = await open({ lang, size: [1024, 768], fixture: 'level-' + level, extra: '&clock=manual' })
        const { page, at, top, hit, shot } = c
        await at('world')
        for (const [width, height] of sizes) {
          const tag = lang + '-' + level + '-' + width
          await page.setViewportSize({ width, height })
          const read = async (name) => {
            await page.evaluate(
              () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
            )
            const result = await top.evaluate(inspect)
            views.push({ tag, name, ...result })
            if (result.issues.length) failures.push({ tag, name, issues: result.issues })
            return result
          }
          const initial = await read('start')
          assert.equal(initial.shops, 3, tag + ' · all shop names on the overview')
          await hit('map')
          await hit('zone', -1)
          await at('world')
          const home = await read('manor')
          if (width === 1024 || width === 844) await shot(tag + '-manor')
          assert.ok(home.visible > 0, tag + ' · place names at home')
          if (width === 1024 && level === 5 && lang === 'ru')
            assert.ok(
              home.under.some((n) => n.includes('Восточный')),
              JSON.stringify(home),
            )
          for (const key of [
            'ArrowRight',
            'ArrowRight',
            'ArrowUp',
            'ArrowLeft',
            'ArrowDown',
            'ArrowDown',
            'ArrowLeft',
          ]) {
            await page.keyboard.press(key)
            await read(key)
          }
          await hit('overview')
          await read('return')
          for (const zone of [0, 1, 2]) {
            await hit('map')
            await hit('zone', zone)
            await at('world')
            await read('shop-' + zone)
            await hit('overview')
          }
          const end = await read('finish')
          assert.equal(end.shops, 3)
          assert.equal(end.visible, initial.visible)
        }
        await page.close()
      }
    const clipped = views.filter((v) => v.under.length).length
    await writeFile(folder + '/report.json', JSON.stringify({ views, failures, clipped }, null, 2))
    assert.ok(clipped > 0)
    assert.deepEqual(failures, [])
    console.log(
      views.length,
      'map positions ·',
      clipped,
      'with edge or HUD collisions · RU/EN · overview labels restored',
    )
  },
  { folder: 'map-labels' },
)
