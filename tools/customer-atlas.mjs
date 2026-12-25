// Bundle each frame separately. Its original origin and pivot are used by
// the SVG rig, including when a paw travels to the foreground layer.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import atlas from '../art/forest-study/customers/customers.json' with { type: 'json' }

const source = await readFile('art/forest-study/customers/customers.png')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const frames = await page.evaluate(
    async ({ atlas, source }) => {
      const sheet = new Image()
      sheet.src = 'data:image/png;base64,' + source
      await sheet.decode()
      if (sheet.naturalWidth !== atlas.meta.size.w || sheet.naturalHeight !== atlas.meta.size.h)
        throw Error('Atlas dimensions differ from the metadata')
      return Object.entries(atlas.frames).map(
        ([
          name,
          {
            frame: { x, y, w, h },
          },
        ]) => {
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          canvas.getContext('2d').drawImage(sheet, x, y, w, h, 0, 0, w, h)
          return [name, canvas.toDataURL('image/webp', 0.97).split(',')[1]]
        },
      )
    },
    { atlas, source: source.toString('base64') },
  )
  for (const [name, data] of frames) {
    const file = 'src/art/customer-' + name + '.webp'
    await writeFile(file, Buffer.from(data, 'base64'))
    console.log(file)
  }
} finally {
  await browser.close()
}
