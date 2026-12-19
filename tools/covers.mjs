import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const output = 'qa/stage4/catalog'
const formats = [
  ['yandex-icon', 512, 512],
  ['yandex-cover', 800, 470],
  ['square', 800, 800],
  ['portrait', 800, 1200],
  ['landscape', 1920, 1080],
]

await mkdir(output, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await page.route('**/cover-studio', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
    }),
  )
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/cover-studio')
  await page.evaluate(async () => {
    const { covers } = await import('/tools/cover-scene.ts')
    window.draw = covers(document.querySelector('canvas'))
  })
  for (const [name, width, height] of formats) {
    await page.setViewportSize({ width, height })
    await page.evaluate((format) => window.draw(format), name)
    const png = await page.screenshot({ path: output + '/' + name + '.png' })
    if (png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height || png[25] !== 2)
      throw new Error('Expected an opaque RGB canvas at the target size for ' + name)
    console.log(name, width + '×' + height, png.length, 'bytes')
  }
} finally {
  await browser?.close()
  await server.close()
}
