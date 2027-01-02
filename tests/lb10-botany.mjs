// Sample the UI thumbnails and their underlying code-drawn sprites separately.
// The matrix in proofs.html is a QA contact sheet, not a game screen.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'

await inBrowser(
  async ({ open, folder, browser }) => {
    const c = await open({ size: [1440, 810], fixture: 'studio' })
    const { hit, at, top, page, audit, shot } = c
    const samples = []
    await at('editor')
    await hit('flowers', '')
    await at('colors')
    for (let i = 0; i < 9; i++) {
      await hit('species', i)
      await audit('flower palette ' + i)
      const row = await top.evaluate(async (host, kind) => {
        const { blossom } = await import('/src/lb10/art/petals.ts')
        const { species, shades } = await import('/src/lb10/catalog.ts')
        const measure = (canvas) => {
          const w = canvas.width,
            h = canvas.height
          const data = canvas.getContext('2d').getImageData(0, 0, w, h).data
          let minX = w,
            maxX = 0,
            minY = h,
            maxY = 0,
            n = 0,
            cut = 0
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const a = data[4 * (y * w + x) + 3]
              if (a < 192) continue
              if (!x || !y || x + 1 === w || y + 1 === h) cut++
              n++
              minX = Math.min(minX, x)
              minY = Math.min(minY, y)
              maxX = Math.max(maxX, x)
              maxY = Math.max(maxY, y)
            }
          const round = (ratio) => +ratio.toFixed(3)
          return {
            size: [w, h],
            cut,
            coverage: round(n / (w * h)),
            bounds: [minX, minY, w - maxX - 1, h - maxY - 1],
          }
        }
        const buttons = [...host.querySelectorAll('.color-grid [data-act=color]')]
        const speciesTile = host.querySelectorAll('.species-grid .species')[kind]
        const leaves = speciesTile.querySelector('canvas')
        const plant = leaves.getBoundingClientRect()
        const label = speciesTile.querySelector('span').getBoundingClientRect()
        const specimen = {
          id: leaves.dataset.bloom,
          card: measure(leaves),
          clearance: +(label.top - plant.bottom).toFixed(2),
        }
        const colors = buttons.map((button) => {
          const tile = button.querySelector('canvas')
          const id = tile.dataset.bloom
          const img = blossom(id)
          return {
            id,
            sameCache: img === blossom(id),
            raw: measure(img),
            tile: measure(tile),
            named: !!button.getAttribute('aria-label'),
          }
        })
        // Compare a fixed sample grid in premultiplied RGBA. A different ID or
        // name does not count as a visibly different sprite.
        const grid = (id) => {
          const sprite = blossom(id)
          const n = sprite.width
          const bytes = sprite.getContext('2d').getImageData(0, 0, n, n).data
          const samples = []
          for (let j = 0; j < 20; j++)
            for (let i = 0; i < 20; i++) {
              const p = 4 * (Math.floor(((i + 0.5) * n) / 20) + n * Math.floor(((j + 0.5) * n) / 20))
              const a = bytes[p + 3]
              samples.push(a, (bytes[p] * a) / 255, (bytes[p + 1] * a) / 255, (bytes[p + 2] * a) / 255)
            }
          return samples
        }
        const samples = colors.map((o) => grid(o.id))
        let closest = { delta: Infinity }
        for (let j = 0; j < samples.length; j++)
          for (let i = 0; i < j; i++) {
            const a = samples[i],
              b = samples[j]
            const d = a.reduce((s, n, k) => s + Math.abs(n - b[k]), 0) / a.length
            if (d < closest.delta) closest = { id1: colors[i].id, id2: colors[j].id, delta: +d.toFixed(3) }
          }
        return { specimen, colors, closest, expected: shades.map((c) => species[kind] + '.' + c) }
      }, i)
      samples.push(row)
      await shot('colors-' + row.expected[0].split('.')[0])
    }
    await page.goto(new URL('/qa/lb10/proofs.html', page.url()).href)
    await page.locator('#shapes canvas').last().waitFor()
    await page.evaluate(async () => {
      const { species, shades } = await import('/src/lb10/catalog.ts')
      const { bloomArt, paint } = await import('/src/lb10/art/draw.ts')
      const panel = document.querySelector('#all')
      panel.style.cssText =
        'display:grid;width:1404px;grid-template-columns:repeat(13,1fr);background:#fff0d9;gap:0'
      panel.innerHTML = species.flatMap((s) => shades.map((c) => bloomArt(s + '.' + c, false))).join('')
      paint(panel)
    })
    await page.locator('#all').screenshot({ path: folder + '/contact-sheet.png' })
    const clipped = []
    for (const row of samples) {
      const { specimen, colors } = row
      for (const entry of colors) {
        for (const field of ['raw', 'tile']) {
          const img = entry[field]
          if (img.cut > 2 || img.coverage < 0.2) clipped.push([entry.id, field, img])
        }
      }
      if (specimen.card.cut > 2 || specimen.clearance < -0.5) clipped.push(specimen)
    }
    await writeFile(
      folder + '/report.json',
      JSON.stringify({ browser: browser.version(), samples, clipped }, null, 2),
    )
    for (const row of samples) {
      assert.deepEqual(
        row.colors.map((o) => o.id),
        row.expected,
      )
      assert.ok(row.colors.every((o) => o.sameCache && o.named))
      assert.ok(row.closest.delta > 0, JSON.stringify(row.closest))
    }
    const ids = new Set(samples.flatMap((o) => o.expected))
    assert.equal(ids.size, 117)
    assert.deepEqual(clipped, [])
    console.log(
      '117 sprites and 117 palette thumbnails, 9 species tiles, closest RGBA distance',
      Math.min(...samples.map((o) => o.closest.delta)),
    )
  },
  { folder: 'botany' },
)
