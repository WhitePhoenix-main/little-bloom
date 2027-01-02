// From the game root: node qa/lb10/shop/bunches.mjs
// The three live scenes go through index.html. The same-hue sheet is a separate
// diagnostic drawn by the production bucket renderer at the phone's CSS size.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from '../../../tests/lb10-browser.mjs'
import data from '../../../BALANCE.json' with { type: 'json' }

const { garden } = data.bloom
const sizes = [
  [1440, 810],
  [844, 390],
]

async function sheet(page, folder) {
  const report = await page.evaluate(async () => {
    const { goods, paintGoods } = await import('/src/lb10/shopDecor.ts')
    const { species, shades, materialIds } = await import('/src/lb10/catalog.ts')
    const { width, height } = document.querySelector('.sb-stem .sb-goods').getBoundingClientRect()
    const wrap = document.createElement('div')
    wrap.style.cssText =
      'position:fixed;inset:0;display:grid;grid-template-columns:repeat(4,1fr);justify-items:center;align-content:space-evenly;background:#183830;z-index:3000'
    document.body.append(wrap)
    const paint = (type, ids) => {
      wrap.innerHTML = ids.map((id) => goods(type, id)).join('')
      for (const canvas of wrap.children) {
        canvas.style.objectFit = 'contain'
        canvas.style.height = height + 'px'
        canvas.style.width = width + 'px'
      }
      paintGoods(wrap)
    }
    const rows = []
    function measure() {
      for (const canvas of wrap.children) {
        const { width: w, height: h } = canvas
        const pixels = canvas.getContext('2d').getImageData(0, 0, w, h).data
        const edges = [0, 0, 0, 0]
        const average = [0, 0, 0]
        let area = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const x = (i / 4) % w
          const y = Math.floor(i / 4 / w)
          // Ignore soft drop shadows. Count opaque paint cut by each edge.
          if (pixels[i + 3] < 188) continue
          if (!x) edges[0]++
          if (!y) edges[1]++
          if (x === w - 1) edges[2]++
          if (y === h - 1) edges[3]++
          // Compare the petals above the common green foreground.
          if (y < h * 0.68) {
            for (let channel = 0; channel < 3; channel++) average[channel] += pixels[i + channel]
            area++
          }
        }
        rows.push({
          id: canvas.dataset.goods,
          width: w,
          height: h,
          edges,
          area,
          rgb: average.map((n) => Math.round(n / area)),
        })
      }
    }
    for (const name of species) {
      paint(
        'flowers',
        shades.map((s) => name + '.' + s),
      )
      measure()
    }
    paint('ribbon', materialIds('ribbon'))
    measure()
    wrap.style.gridTemplateColumns = 'repeat(' + species.length + ',1fr)'
    wrap.style.height = '440px'
    const names = ['white', 'pink', 'red', 'legend'].flatMap((s) => species.map((n) => n + '.' + s))
    paint('flowers', names)
    return rows
  })
  await writeFile(folder + '/bunches-after.json', JSON.stringify(report, null, 2) + '\n')
  await page.setViewportSize({ width: 1674, height: 440 })
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await page.screenshot({ path: folder + '/bunches-after-same-hue.png' })
  const flowers = report.filter((row) => row.id.startsWith('flowers:'))
  const ribbons = report.filter((row) => row.id.startsWith('ribbon:'))
  assert.deepEqual(flowers.map((r) => r.id).sort(), garden.varieties.map((v) => 'flowers:' + v.id).sort())
  assert.equal(ribbons.length, Object.keys(data.bloom.studio.ribbon).length)
  // This catches empty or repeated artwork. Actual legibility is reviewed in
  // the captures, not inferred from a mathematical colour-distance cutoff.
  for (const rows of [flowers, ribbons]) {
    for (const row of rows) {
      assert.ok(row.area > 0, row.id + ' is blank')
      assert.deepEqual(row.edges, [0, 0, 0, 0], row.id + ' reaches the edge')
    }
    assert.equal(new Set(rows.map((r) => r.rgb.join())).size, rows.length)
  }
  console.log('Unclipped and distinct:', flowers.length, 'flowers,', ribbons.length, 'ribbons')
}

await inBrowser(
  async ({ open, folder }) => {
    const active = []
    for (const level of [0, 45, 63]) {
      const { page, at, hit, ready, state, shot } = await open({
        size: sizes[0],
        fixture: level ? 'level-' + (level - 1) : 'orders',
        extra: '&clock=manual',
      })
      if (level) {
        await at('world')
        await hit('prepare', level)
        await at('prepare')
        await hit('launch')
      }
      await at('counter')
      await ready()
      const ids = (await state()).run.buckets.map((b) => b.id)
      active.push(...ids)
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height })
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        )
        const buttons = await page.locator('.sb-stem').evaluateAll((nodes) =>
          nodes.map((el) => ({
            id: el.dataset.id,
            painting: el.querySelector('canvas').dataset.goods,
            title: el.getAttribute('aria-label'),
          })),
        )
        assert.deepEqual(
          buttons.map((b) => b.id),
          ids,
        )
        assert.ok(buttons.every((b) => b.title && b.painting === 'flowers:' + b.id))
        await shot('bunch-' + level + '-' + width + '-after')
      }
      console.log(level || 'Six orders', ids.join(', '))
      if (!level) await sheet(page, folder)
      await page.close()
    }
    assert.deepEqual(
      active,
      garden.species.map((name, i) => name + '.' + garden.base[i]),
    )
  },
  { folder: 'shop' },
)
