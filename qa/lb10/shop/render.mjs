import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { fileURLToPath } from 'node:url'

export const output = fileURLToPath(new URL('.', import.meta.url))
export async function inShop(fn) {
  const server = await createServer({
    cacheDir: 'node_modules/.vite-lb10-shop',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
  })
  await server.listen()
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const errors = []
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 810 },
      locale: 'ru-RU',
      hasTouch: true,
    })
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message, e.stack)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text())
        console.error(m.text().slice(0, 320))
      }
    })
    page.setDefaultTimeout(7500)
    const open = async (query) => {
      await page.goto(server.resolvedUrls.local[0] + 'qa/lb10/shop/index.html?' + query, {
        waitUntil: 'networkidle',
      })
      await page.waitForFunction(() => window.ready)
      await page.evaluate(() => document.fonts.ready)
      // On a slow first decode networkidle can fire before the browser has
      // drawn the first guest. Wait for the actual entrance animation.
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.sb-seat')].every((n) => getComputedStyle(n).visibility === 'visible'),
      )
    }
    const shot = async (name, delay = 35) => {
      if (delay) await page.waitForTimeout(delay)
      await page.screenshot({ path: output + name + '.png', fullPage: true })
    }
    await fn(page, { open, shot })
    if (errors.length) throw Error(errors.join(', '))
  } finally {
    await browser.close()
    await server.close()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await inShop(async (page, { open, shot }) => {
    const [query = 'orders', name = query.split('&')[0], w = 1440, h = 810] = process.argv.slice(2)
    await page.setViewportSize({ width: +w, height: +h })
    await open(query)
    await shot(name)
  })
