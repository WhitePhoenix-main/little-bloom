import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { frontViews } from './customer-fronts.mjs'
import { renderAtlas } from './customer-orbit.mjs'
import { guides, outward } from './customer-guides.mjs'
import layout from '../art/forest-study/customers/turns.json' with { type: 'json' }

// In source pixels: collar centre, bottom of the painted coat, uniform
// pixels-to-scene scale. Registration is done once, away from the render loop.
// The four new views interleave with the previous three quarter and side views.
const poses = {
  bunny: [
    [170, 280, 304, 0.85],
    [467, 278, 304, 0.85],
    [181, 326, 372, 0.75],
    [773, 277, 304, 0.85],
    [511, 326, 372, 0.76],
    [1090, 277, 304, 0.85],
    [855, 326, 372, 0.76],
  ],
  raccoon: [
    [171, 539, 596, 0.805],
    [464, 538, 596, 0.82],
    [179, 656, 723, 0.76],
    [770, 539, 596, 0.84],
    [498, 654, 723, 0.77],
    [1085, 540, 596, 0.835],
    [843, 650, 723, 0.78],
  ],
  bear: [
    [161, 860, 900, 0.84],
    [461, 856, 900, 0.84],
    [188, 1055, 1111, 0.74],
    [768, 853, 900, 0.84],
    [501, 1055, 1111, 0.74],
    [1082, 853, 900, 0.84],
    [847, 1055, 1111, 0.74],
  ],
  leya: [
    [186, 1168, 1223, 0.79],
    [471, 1170, 1223, 0.79],
    [190, 1449, 1504, 0.68],
    [775, 1170, 1223, 0.8],
    [513, 1449, 1504, 0.69],
    [1088, 1170, 1223, 0.8],
    [849, 1449, 1504, 0.69],
  ],
}

// The opposite cheek is visible on the way in. In particular the flower
// on Lea's beret disappears behind the head instead of changing sides.
const arrival = {
  bunny: [
    [158, 224, 249, 1.03],
    [410, 224, 249, 1.03],
    [659, 224, 249, 1.03],
    [904, 224, 249, 1.03],
    [1151, 224, 249, 1.03],
    [1392, 224, 249, 1.03],
  ],
  raccoon: [
    [161, 440, 483, 0.96],
    [414, 440, 483, 0.985],
    [664, 440, 483, 1.01],
    [902, 440, 483, 1.02],
    [1149, 440, 483, 1.02],
    [1394, 440, 483, 1.02],
  ],
  bear: [
    [169, 703, 731, 1.01],
    [421, 703, 731, 1.01],
    [666, 703, 731, 1.01],
    [908, 703, 731, 1.01],
    [1151, 703, 731, 1.01],
    [1394, 703, 731, 1.01],
  ],
  leya: [
    [170, 953, 998, 0.975],
    [422, 953, 998, 0.98],
    [670, 953, 998, 0.99],
    [910, 953, 998, 1],
    [1152, 953, 998, 1],
    [1397, 953, 998, 1],
  ],
}

const sources = await Promise.all(
  ['turns', 'inbetweens', 'arrival'].map((name) =>
    readFile('art/forest-study/customers/' + name + '.png', 'base64'),
  ),
)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const rows = await page.evaluate(
    async ({ sources, poses, arrival, layout }) => {
      const sheets = await Promise.all(
        sources.map(async (source, index) => {
          const image = new Image()
          image.src = 'data:image/png;base64,' + source
          await image.decode()
          const canvas = document.createElement('canvas')
          const [w, h] = [
            [1024, 1536],
            [1254, 1254],
            [1536, 1024],
          ][index]
          if (image.naturalWidth !== w || image.naturalHeight !== h)
            throw Error('Check the turn atlas pivots before repacking')
          canvas.width = w
          canvas.height = h
          const ctx = canvas.getContext('2d')
          ctx.drawImage(image, 0, 0)
          // The sources have different residual background coverage.
          const pixels = ctx.getImageData(0, 0, w, h)
          const floor = index ? 12 : 90
          for (let j = 3; j < pixels.data.length; j += 4)
            pixels.data[j] = ((pixels.data[j] - floor) * 255) / (231 - floor)
          ctx.putImageData(pixels, 0, 0)
          return canvas
        }),
      )
      const { w, h, x, y, unit } = layout
      return Object.entries(poses).map(([name, exits], row) => {
        const frames = [...exits, ...arrival[name]]
        const canvas = document.createElement('canvas')
        canvas.width = w * frames.length
        canvas.height = h
        const ctx = canvas.getContext('2d')
        frames.forEach(([cx, cy, hem, scale], i) => {
          const col = i - exits.length
          const index = col >= 0 ? 2 : i > 0 && i % 2 === 0 ? 0 : 1
          const src = sheets[index]
          const top = [
            [0, 400, 760, 1150],
            [0, 321, 612, 920],
            [0, 260, 499, 750],
          ][index][row]
          const ratio = scale / unit
          const left = cx - x / ratio
          const width = w / ratio
          const start = y + (top - cy) * ratio
          const end = y + (hem - cy) * ratio
          ctx.save()
          ctx.beginPath()
          ctx.rect(w * i, 0, w, h)
          ctx.clip()
          if (col >= 0) {
            // The six new busts have less horizontal padding. Cut in
            // source coordinates to keep a neighbour's ears out of frame.
            const edges = [0, 286, 536, 782, 1026, 1274, 1536]
            ctx.beginPath()
            ctx.rect(w * i + (edges[col] - left) * ratio, 0, (edges[col + 1] - edges[col]) * ratio, h)
            ctx.clip()
            if (name === 'raccoon' && col < 3) {
              // The loose ends trail behind the shoulder on the walk.
              // Let them tuck behind the neck and reappear beside the
              // knot of the front portrait as the chest comes round.
              const origin = i * w + x
              ctx.translate(origin, y)
              ctx.scale(ratio, ratio)
              if (col < 2) {
                const tip = col ? 76 : 98
                ctx.save()
                ctx.translate(tip, -3)
                ctx.scale(-1, 1)
                ctx.drawImage(src, 64, 422, 51, 49, 0, -18, 51, 49)
                ctx.restore()
              }
              const neck = [-56, -57, -84][col]
              ctx.beginPath()
              ctx.moveTo(-150, -200)
              ctx.lineTo(-150, -22)
              ctx.lineTo(neck - 21, -22)
              ctx.bezierCurveTo(neck - 6, -15, neck + 5, -17, neck, -3)
              ctx.bezierCurveTo(neck - 3, 6, neck - 20, 25, -84, 49)
              ctx.lineTo(-150, 90)
              ctx.lineTo(150, 90)
              ctx.lineTo(150, -200)
              ctx.closePath()
              ctx.clip()
              ctx.setTransform(1, 0, 0, 1, 0, 0)
            }
          }
          // Round the sleeve ends into the folded paws. Only the middle of
          // the coat should reach below the worktop, even on a deep step.
          const centre = i * w + x
          const cuff = name === 'bear' ? y + 22 : y + 32
          ctx.beginPath()
          ctx.moveTo(centre - x, 0)
          ctx.lineTo(centre + x, 0)
          ctx.lineTo(centre + x, cuff)
          ctx.lineTo(centre + 105, cuff)
          if (col >= 0) {
            // Inside shoulder visible behind the rising wrist. Continue
            // the vest into the waist, without a notch above the fingers.
            ctx.bezierCurveTo(centre + 77, cuff + 3, centre + 60, cuff + 32, centre + 60, h)
          } else {
            ctx.bezierCurveTo(centre + 102, cuff + 23, centre + 76, cuff + 24, centre + 60, cuff + 24)
          }
          ctx.lineTo(centre + 60, h)
          ctx.lineTo(centre - 54, h)
          ctx.lineTo(centre - 54, cuff + 24)
          ctx.bezierCurveTo(centre - 74, cuff + 24, centre - 89, cuff + 19, centre - 98, cuff)
          ctx.lineTo(centre - x, cuff)
          ctx.closePath()
          ctx.clip()
          // Only the fabric below the sleeves extends behind the counter.
          ctx.drawImage(src, left, hem - 2, width, 5, w * i, end - 2, w, h - end + 2)
          ctx.drawImage(src, left, top, width, hem - top, w * i, start, w, end - start)
          ctx.restore()
        })
        return [name, canvas.toDataURL()]
      })
    },
    { sources, poses, arrival, layout },
  )
  const fronts = await frontViews(page, layout)
  const sheets = await page.evaluate(renderAtlas, { rows, fronts, layout, guides, outward })
  for (const [name, data] of sheets) {
    const path = 'src/art/customer-turn-' + name + '.webp'
    await writeFile(path, Buffer.from(data, 'base64'))
    console.log(path)
  }
} finally {
  await browser.close()
}
