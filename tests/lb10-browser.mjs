import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

export const sizes = [
  [844, 390],
  [1024, 768],
  [1440, 810],
  [1920, 1080],
]
export async function inBrowser(callback, options = {}) {
  const service = await createServer({
    cacheDir: 'node_modules/.vite-lb10-' + process.pid,
    // Test runs use an isolated server. Changes to other QA reports and
    // generated files must not invalidate an in-progress browser scenario.
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
    logLevel: 'error',
  })
  await service.listen()
  const browser = await chromium.launch({ channel: process.env.LB_BROWSER ?? 'chrome', headless: true })
  const root = service.resolvedUrls.local[0]
  const errors = []
  const folder = 'qa/lb10/' + (options.folder ?? 'game')
  await mkdir(folder, { recursive: true })
  const pages = []
  const open = async ({
    size = [1440, 810],
    lang = 'ru',
    fixture = '',
    entry = 'index.html',
    touch = size[0] <= 1024,
    base = root,
    extra = '',
    reduced = true,
    before,
    context,
  } = {}) => {
    const [width, height] = size
    const page = context
      ? await context.newPage()
      : await browser.newPage({
          viewport: { width, height },
          locale: lang === 'ru' ? 'ru-RU' : 'en-US',
          hasTouch: touch,
          isMobile: touch,
          deviceScaleFactor: 1,
          reducedMotion: reduced ? 'reduce' : 'no-preference',
        })
    pages.push(page)
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e.message)))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 320))
    })
    page.setDefaultTimeout(7500)
    page.setDefaultNavigationTimeout(45000)
    const top = page.locator('#bloom>.screen:last-child')
    const ready = async () => {
      await page.waitForFunction(
        () => window.bloom?.top && (document.querySelector('#rotate').open || !window.bloom.locked),
        undefined,
        { timeout: 45000 },
      )
      await page.evaluate(() => document.fonts.ready)
    }
    const at = async (name) => {
      await page.locator('#bloom>.screen:last-child[data-page="' + name + '"]').waitFor({ state: 'visible' })
    }
    const state = () => page.evaluate(() => window.bloom.p)
    const find = (action, id) =>
      top.locator('[data-act="' + action + '"]' + (id === undefined ? '' : '[data-id="' + id + '"]'))
    const hit = async (action, id) => {
      const target = find(action, id).first()
      if (touch) await target.tap()
      else await target.click()
    }
    const shot = async (name, settle = 40) => {
      await page.waitForTimeout(settle)
      await page.screenshot({ path: folder + '/' + name + '.png' })
    }
    const reload = async () => {
      await page.reload()
      await ready()
    }
    const audit = async (label, checkAll = false) => {
      const issues = await top.evaluate((host, checkAll) => {
        const bad = []
        const { clientWidth: w, clientHeight: h, scrollWidth, scrollHeight } = document.documentElement
        if (w < scrollWidth || h < scrollHeight) bad.push(['page scroll', w, h, scrollWidth, scrollHeight])
        const inside = (r) => r.left >= -1 && r.top >= -1 && r.right <= w + 1 && r.bottom <= h + 1
        for (const el of host.querySelectorAll('button:enabled,input:not([disabled])')) {
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height) continue
          const crop = el.parentElement.closest('[data-scroll]')
          if (crop && (!checkAll || crop.matches('.swatches'))) {
            const c = crop.getBoundingClientRect()
            if (r.left < c.left - 1 || r.top < c.top - 1 || r.right > c.right + 1 || r.bottom > c.bottom + 1)
              continue
          }
          const id = el.dataset.act + ':' + el.dataset.id
          if (!inside(r)) bad.push([id, 'clipped', r.toJSON()])
          const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          if (!el.contains(over)) bad.push([id, 'covered by', over?.outerHTML.slice(0, 90)])
        }
        for (const el of host.querySelectorAll(
          'button.pill,h1.plaque,.flower-link,.parent b,.species span,.name-field',
        )) {
          const r = el.getBoundingClientRect()
          if (r.width && el.scrollWidth > el.clientWidth + 2 && !el.matches('.plaque'))
            bad.push([el.textContent, 'overflow', el.scrollWidth, el.clientWidth])
        }
        return bad
      }, checkAll)
      assert.deepEqual(
        issues,
        [],
        label + ' @ ' + width + '×' + height + ' ' + lang + ' ' + JSON.stringify(issues),
      )
    }
    if (before) await before(page)
    await page.goto(base + entry + '?qa&lang=' + lang + (fixture ? '&fixture=' + fixture : '') + extra)
    await ready()
    return { page, top, at, ready, find, state, hit, shot, reload, audit }
  }
  try {
    await callback({ open, root, browser, errors, folder })
    assert.deepEqual(errors, [], 'Chrome errors · ' + JSON.stringify(errors))
  } catch (e) {
    for (const [i, p] of pages.entries())
      if (!p.isClosed())
        await p.screenshot({ path: folder + '/failure-' + i + '.png', timeout: 3000 }).catch(() => {})
    if (errors.length) console.error(errors)
    throw e
  } finally {
    await browser.close()
    await service.close()
  }
}
