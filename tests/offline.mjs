import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, offline: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('requestfailed', (r) => errors.push(r.url()))
  await page.goto(pathToFileURL('dist/Little-Bloom.html').href)
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 8000 })
  assert.equal(await page.evaluate(() => typeof window.qa), 'undefined')
  await page.locator('.tag').first().click()
  await page.waitForSelector('.timer')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('#money').textContent === '5', null, {
    timeout: 24000,
  })
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.waitForTimeout(1400)
  assert.equal(await page.locator('#money').textContent(), '5')
  await page.reload()
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 8000 })
  assert.equal(await page.locator('#money').textContent(), '5')
  await page.locator('#wallet').click()
  assert.ok(
    await page
      .locator('#save-status')
      .innerText()
      .then((s) => s.includes('Сохранено')),
  )
  assert.deepEqual(errors, [])
  console.log('Offline HTML kept 5 coins after a live sale, two orientation changes and a reload.')
} finally {
  await browser.close()
}
