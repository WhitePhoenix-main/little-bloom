import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// The garden in an isolated 820 px dialog, without rendering WebGL behind it.
const out = 'qa/stage11/grow'
await mkdir(out, { recursive: true })
const report = { checked: [], walks: [], errors: [], passed: false }
const server = await createServer({
  cacheDir: 'node_modules/.vite-fest-grow',
  appType: 'custom',
  server: { host: '127.0.0.1', port: 0, open: false, watch: null },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const p = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  })
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text())
  })
  const doc = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <link rel="icon" href="data:,">
 <style>body{display:grid;place-items:center;min-height:100dvh;background:#94d492}
 #fest-dialog{width:min(820px,96vw);max-height:96dvh;border-radius:20px;overflow:hidden;background:var(--paper);display:flex;flex-direction:column}
 .fest-content{overflow:auto;touch-action:pan-y;padding:6px 10px 10px}
 .fg-head,.fg-foot{height:54px;flex-shrink:0;display:grid;place-items:center;background:#ffedc8;font-size:17px}
 </style>
 <section id="fest-dialog"><div class="fg-head">Фестиваль · Оранжерея</div><div class="fest-content"></div><div class="fg-foot">✿</div></section>`
  server.middlewares.use('/preview.html', (_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(doc)
  })
  await p.goto(server.resolvedUrls.local[0] + 'preview.html')
  await p.evaluate(async () => {
    await import('/src/style.css')
    await import('/src/festival-grow.css')
    const { grow, growPlan, growMarkup, growAction } = await import('/src/festival-grow.ts')
    const { setLanguage } = await import('/src/i18n.ts')
    const board = document.querySelector('.fest-content')
    let moves = [],
      task
    const render = () => {
      board.innerHTML = growMarkup(task, moves)
      board.scrollTop = 0
    }
    const start = (program, round, grower, language, take = false) => {
      setLanguage(language)
      task = {
        program,
        round,
        grower,
        courier: 0,
        targets: [2, 23, 14, 13],
        known: [2, 14],
        blooms: 1,
        terraces: 1,
        islands: 1,
        shops: 1,
      }
      moves = take ? [23] : []
      render()
    }
    board.onclick = (e) => {
      const b = e.target.closest('button')
      if (b) {
        const path = growAction(task, moves, b)
        if (!path) throw Error('Rejected ' + b.outerHTML)
        moves = path
        render()
      }
    }
    Object.assign(window, {
      start,
      state: () => grow(task, moves),
      route: () => growPlan(task, moves[0]),
      play: () => moves,
    })
    start(0, 0, 0, 'ru')
    await document.fonts.ready
  })
  const shot = (name) => p.screenshot({ path: out + '/' + name + '.png' })
  const inspect = async (tag) => {
    const q = await p.evaluate(() => {
      const body = document.querySelector('.fest-content')
      const issues = []
      for (const b of body.querySelectorAll('button')) {
        if (b.scrollWidth > b.clientWidth + 4 || b.scrollHeight > b.clientHeight + 6)
          issues.push([b.textContent, b.scrollWidth - b.clientWidth, b.scrollHeight - b.clientHeight])
      }
      return {
        horizontal: body.scrollWidth - body.clientWidth,
        vertical: body.scrollHeight - body.clientHeight,
        issues,
      }
    })
    report.checked.push({ tag, ...q })
    if (q.horizontal || q.issues.length) console.log(tag, q)
  }
  const tap = (q) => p.tap(q, { timeout: 4000 })
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [844, 390],
    [700, 640],
    [1366, 768],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    for (const language of ['ru', 'en']) {
      const name = w + '-' + language
      await p.evaluate((lang) => window.start(1, 8, 1, lang), language)
      await inspect(name + '-choose')
      if (language === 'ru') await shot(name + '-choose')
      await tap('[data-fg-do="23"]')
      await tap('[data-fg-hint]')
      await inspect(name + '-grow')
      if (language === 'ru' || w === 844) await shot(name + '-grow')
      await tap('[data-fg-help]')
      await tap('[data-fg-back]')
      for (let i = 0; i < 8; i++) {
        await p.evaluate((i) => document.querySelector('[data-fg-pot="' + i + '"]').click(), i)
        await inspect(name + '-' + i)
      }
    }
  }
  for (let program = 0; program < 3; program++) {
    await p.setViewportSize({ width: program === 1 ? 844 : 390, height: program === 1 ? 390 : 844 })
    for (const grower of [0, 1]) {
      await p.evaluate(([program, grower]) => window.start(program, 8, grower, 'ru', true), [program, grower])
      const path = await p.evaluate(() => window.route())
      for (const cmd of path.slice(1)) {
        if (grower === 0) await tap('[data-fg-hint]')
        else if (cmd < 56) {
          const i = cmd < 32 ? cmd - 24 : Math.floor((cmd - 32) / 3)
          await tap('[data-fg-pot="' + i + '"]')
        }
        if (cmd >= 32 && cmd < 56) await shot('cross-' + program + '-' + grower)
        await tap('[data-fg-do="' + cmd + '"]')
      }
      const s = await p.evaluate(() => window.state())
      assert.ok(s.done && s.gold && s.flower === 23)
      report.walks.push({ program, grower, path, days: s.cost, par: s.par })
      await inspect('win-' + program + '-' + grower)
      if (!grower) await shot('win-' + program)
    }
  }
  assert.deepEqual(report.errors, [])
  assert.ok(report.checked.every((x) => !x.horizontal && !x.issues.length))
  report.passed = true
  console.log(report.checked.length, report.walks.length, report.errors)
} finally {
  await writeFile(out + '/results.json', JSON.stringify(report, null, 2) + '\n')
  await browser?.close()
  await server.close()
}
