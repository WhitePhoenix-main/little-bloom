// This contact sheet renders the game's canvas sources directly. It is
// deliberately separate from the actual map screenshots in qa:map.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import config from '../BALANCE.json' with { type: 'json' }

export async function inspectGrove(page, folder) {
  const { png, ...stats } = await page.evaluate(async () => {
    const { Brush, canvas } = await import('/src/lb10/art/brush.ts')
    const { growTree } = await import('/src/lb10/art/grove.ts')
    const { restoredShrub } = await import('/src/lb10/art/features.ts')
    const sheet = canvas(1120, 566)
    const panel = sheet.getContext('2d')
    const bg = panel.createLinearGradient(0, 0, 0, 566)
    bg.addColorStop(0, '#a8e7ff')
    bg.addColorStop(0.4, '#e1f3a5')
    bg.addColorStop(1, '#91ba37')
    panel.fillStyle = bg
    panel.fillRect(0, 0, sheet.width, sheet.height)
    let protruding = 0,
      trunk = 0
    for (const [i, index] of [1, 5, 3].entries()) {
      const tree = canvas(360)
      growTree(new Brush(tree.getContext('2d')), 180, 329, 320, index)
      panel.drawImage(tree, i * 368 + 12, 0)
      if (index !== 5) continue
      const pixels = tree.getContext('2d').getImageData(0, 0, 360, 360).data
      for (let y = 0; y < 360; y++)
        for (let x = 0; x < 360; x++) {
          const j = (360 * y + x) * 4
          // Only opaque bark, excluding the brown translucent cast shadow.
          if (pixels[j + 3] < 216 || pixels[j] < 65 || pixels[j] < pixels[j + 1] * 1.3 || pixels[j + 2] > 90)
            continue
          if (y > 268 && Math.abs(180 - x) < 57) trunk++
          if (y > 75 && y < 240 && Math.abs(180 - x) > 54) protruding++
        }
    }
    const nodes = [...document.querySelectorAll('.world .rose-bush canvas')]
    const names = [...new Set(nodes.map((n) => n.dataset.shrub))]
    const flowers = names.map((id, i) => {
      const img = restoredShrub(id)
      const n = img.width,
        d = img.getContext('2d').getImageData(0, 0, n, n).data
      let leaves = 0,
        clipped = 0
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const j = (n * y + x) * 4
          if (d[j + 3] > 192) {
            if (d[j + 1] > d[j] * 1.1 && d[j + 1] > d[j + 2] * 1.2) leaves++
            if (!x || !y || x === n - 1 || y === n - 1) clipped++
          }
        }
      panel.drawImage(img, 224 * i + 18, 354)
      return { id, leaves, clipped }
    })
    return {
      trunk,
      protruding,
      flowers,
      plants: nodes.length,
      png: sheet.toDataURL('image/png').split(',')[1],
    }
  })
  await writeFile(folder + '/grove-sources.png', Buffer.from(png, 'base64'))
  await writeFile(folder + '/grove.json', JSON.stringify(stats, null, 2))
  assert.equal(stats.plants, config.bloom.world.starRestoration.length)
  assert.equal(stats.flowers.length, 5)
  assert.ok(stats.trunk > 150)
  assert.equal(stats.protruding, 0, 'Fir branches outside the crown')
  for (const image of stats.flowers) {
    assert.equal(image.clipped, 0, image.id)
    assert.ok(image.leaves > 200, image.id)
  }
}
