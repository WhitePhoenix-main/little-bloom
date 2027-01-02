import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'

// Inspect the same scaled and shaded canvases that the editor and counter use.
// A near-transparent drop shadow at the edge is harmless, a solid petal is not.
await inBrowser(
  async ({ open, folder, browser }) => {
    const { page, shot, hit, at } = await open({ size: [1024, 768], fixture: 'studio' })
    await at('editor')
    const result = await page.evaluate(async () => {
      const { base, species } = await import('/src/lb10/catalog.ts')
      const { bouquet, templates } = await import('/src/lb10/bouquet.ts')
      const { stamp } = await import('/src/lb10/art/brush.ts')
      const { paintBouquet } = await import('/src/lb10/art/arrangement.ts')
      const bad = []
      let samples = 0
      const size = 224
      for (let i = 0; i < species.length; i++)
        for (const { shape, n } of templates) {
          const ids = Array(n).fill(base(i))
          const spec = bouquet(ids, { shape })
          for (const phase of ['stems', 'finished']) {
            const image = stamp(size, (b) => paintBouquet(b, spec, phase))
            const px = image.getContext('2d').getImageData(0, 0, size, size).data
            const hits = [0, 0, 0, 0]
            for (let index = 0; index < size; index++) {
              const points = [index * size, (index + 1) * size - 1, index, (size - 1) * size + index]
              for (const [side, point] of points.entries()) if (px[point * 4 + 3] > 192) hits[side]++
            }
            samples++
            if (hits.some((n) => n > 1)) bad.push({ id: base(i), shape, n, phase, hits })
          }
        }
      return { samples, bad }
    })
    await writeFile(
      folder + '/edges.json',
      JSON.stringify({ browser: browser.version(), ...result }, null, 2),
    )
    console.log('Edge hits', result.bad.length, 'of', result.samples)
    await shot('cloud-5')
    await hit('minus', 'daisy.white')
    await shot('cloud-4')
    await hit('minus', 'tulip.red')
    await shot('cloud-3')
    // Worktop supplies an array of live poses. It must paint the same tip as
    // the static version and leave every pose intact for the following frame.
    const strip = await page.evaluate(async () => {
      const { summerMorning, reshape } = await import('/src/lb10/bouquet.ts')
      const { stamp } = await import('/src/lb10/art/brush.ts')
      const { geometry, paintBouquet } = await import('/src/lb10/art/arrangement.ts')
      const request = summerMorning()
      reshape(request, 'waterfall')
      const original = geometry(request).positions
      const before = JSON.stringify(original)
      const frames = [
        ['stems', 1],
        ['paper', 0],
        ['paper', 0.5],
        ['paper', 1],
        ['bow', 0.65],
        ['finished', 1],
      ]
      const tile = 224
      const proof = document.createElement('canvas')
      proof.width = frames.length * tile
      proof.height = tile
      const ctx = proof.getContext('2d')
      ctx.fillStyle = '#ffedcf'
      ctx.fillRect(0, 0, proof.width, proof.height)
      let same = 0
      const different = new Set()
      for (const [i, [phase, progress]] of frames.entries()) {
        const staticArt = stamp(tile, (b) => paintBouquet(b, request, phase, undefined, progress))
        const motion = stamp(tile, (b) => paintBouquet(b, request, phase, original, progress))
        const data = motion.toDataURL()
        if (staticArt.toDataURL() === data) same++
        different.add(data)
        ctx.drawImage(motion, i * tile, 0)
      }
      return {
        shape: request.shape,
        count: different.size,
        same,
        untouched: before === JSON.stringify(original),
        png: proof.toDataURL().split(',')[1],
      }
    })
    const { png, ...proof } = strip
    await writeFile(folder + '/waterfall.png', Buffer.from(png, 'base64'))
    assert.deepEqual(proof, { shape: 'waterfall', count: 6, same: 6, untouched: true })
    console.log('Waterfall · six distinct frames agree with static poses, no drift')
    await page.goto(new URL('/qa/lb10/proofs.html', page.url()).href)
    await page.locator('#shapes canvas').last().waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.locator('#shapes').screenshot({ path: folder + '/shapes.png' })
    assert.equal(result.samples, 252)
    assert.deepEqual(result.bad, [])
  },
  { folder: 'art' },
)
