import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir = 'qa/stage11/voyage'
await mkdir(dir, { recursive: true })
const server = await createServer({
  cacheDir: 'node_modules/.vite-festival-voyage',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser
const report = { errors: [], screens: 0, checks: 0, routes: 0, steps: 0, touchRoutes: 0, taps: 0 }
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const p = await browser.newPage({ locale: 'ru-RU', hasTouch: true, viewport: { width: 960, height: 750 } })
  p.on('pageerror', (err) => report.errors.push(err.message))
  await p.route('**/voyage-test', (r) =>
    r.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1.0">
 <link rel="stylesheet" href="/src/style.css">
 <div id="postcard" hidden></div>
 <main class="at-festival"><div id="festival"><div id="fest-left"></div><div id="fest-grid"></div><div id="fest-right"></div>
 <div id="fest-notice"></div><button hidden id="fest-voyage"></button><dialog id="fest-dialog"></dialog></div></main>
 <script type="module">
 import {voyage,voyagePlan} from '/src/festival-voyage.ts'
 import {festivalUI} from '/src/festival-ui.ts'
 import {setLanguage} from '/src/i18n.ts'
 const root=document.querySelector('#fest-dialog')
 let t,moves
 // Supply fixtures at the transport boundary so the real dialog, styles
 // and event handling can be exercised independently of the 3D scene.
 const noop=()=>{}
 const model=()=>({
   work:{task:t,sail:moves}, shipment:t,
   get delivery(){return voyage(t,moves)},
   transport(path){voyage(t,path);moves=path;return true}
 })
 const ui=festivalUI(model,noop,noop,noop,noop,()=>false)
 function change(program,round,lang,flower=8,courier=0,progress=1){
  ui.setup()
  setLanguage(lang)
  t={program,round,flower,courier,gardenGold:false,shops:progress,islands:progress}
  moves=[]
  document.querySelector('#festival').dataset.fair=program
  document.querySelector('#fest-voyage').click()
 }
 function run(){
   const plan=voyagePlan(t,-1,-1)
   for(const to of plan){
     const b=root.querySelector('[data-fv-to="'+to+'"]')
     if(!b||b.disabled)throw Error('Unavailable port '+to)
     b.click()
   }
   const result=voyage(t,moves)
   if(!result.done||!result.gold)throw Error('Missing star')
   return moves.length
 }
 Object.assign(window,{change,run,plan:(d,p)=>voyagePlan(t,d,p),state:()=>voyage(t,moves)})
 </script>`,
    }),
  )
  await p.goto(server.resolvedUrls.local[0] + 'voyage-test')
  await p.waitForFunction(() => window.change, null, { timeout: 4000 })
  await p.evaluate(() => document.fonts.ready)
  const shot = async (name) => {
    await p.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' })
    report.screens++
  }
  const check = async () => {
    const defects = await p.evaluate(() => {
      const errors = []
      const map = document.querySelector('.fv-map')
      const rect = map.getBoundingClientRect()
      for (const button of map.querySelectorAll('button')) {
        const r = button.getBoundingClientRect()
        const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (
          !button.contains(target) ||
          r.left < rect.left ||
          r.right > rect.right ||
          r.top < rect.top ||
          r.bottom > rect.bottom ||
          button.querySelector('.fv-name').offsetWidth > button.clientWidth + 1
        )
          errors.push([button.innerText, r.width, r.height])
      }
      const frame = document.querySelector('#fest-dialog')
      if (frame.scrollWidth > frame.clientWidth) errors.push('overflow')
      return errors
    })
    assert.deepEqual(defects, [], JSON.stringify({ viewport: p.viewportSize(), defects }))
    report.checks++
  }
  const sizes = [
    [390, 844],
    [844, 390],
    [320, 568],
    [568, 320],
    [1366, 768],
  ]
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    for (const lang of ['ru', 'en']) {
      for (let program = 0; program < 3; program++) {
        await p.evaluate(([program, lang]) => window.change(program, 8, lang), [program, lang])
        if (lang === 'ru' && program === width % 3) await shot('size-' + width)
        await check()
      }
    }
  }
  await p.setViewportSize({ width: 390, height: 844 })
  for (let i = 0; i < 3; i++) {
    await p.evaluate((i) => window.change(i, i * 4, 'ru', 8, i % 2), i)
    await shot(['parade', 'regatta', 'ball'][i])
    await p.tap('.fv-hint summary')
    assert.ok(await p.isVisible('.fv-hint>div'))
    await p.tap('.fv-hint summary')
    await p.tap('.fv-open')
    await shot('visit-' + i)
    await p.tap('#fest-rewind')
    assert.equal(await p.evaluate(() => window.state().turn), 0)
    await p.tap('[data-fv-to="11"]')
    assert.equal(await p.evaluate(() => window.state().turn), 1)
    await p.tap('#fest-reset')
    assert.equal(await p.evaluate(() => window.state().turn), 0)
  }
  for (const [width, height, decor, port] of [
    [320, 568, 1, 1],
    [568, 320, 2, 0],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate(() => window.change(2, 8, 'ru'))
    const plan = await p.evaluate(([d, p]) => window.plan(d, p), [decor, port])
    assert.ok(plan.includes(11) && plan.includes(12))
    for (const target of plan) {
      await p.tap('[data-fv-to="' + target + '"]', { timeout: 3000 })
      report.taps++
    }
    const state = await p.evaluate(() => window.state())
    assert.ok(state.done && state.decor === decor && state.port === port)
    report.touchRoutes++
  }
  await p.setViewportSize({ width: 1366, height: 768 })
  for (let i = 0; i < 27; i++) {
    await p.evaluate(
      (i) => window.change(Math.floor(i / 9), i % 9, i % 2 ? 'ru' : 'en', (i * 7) % 24, i % 2, 1 + (i % 4)),
      i,
    )
    await check()
    report.steps += await p.evaluate(() => window.run())
    report.routes++
  }
  await shot('delivered')
  assert.deepEqual(report.errors, [])
  console.log(report)
} finally {
  await writeFile(dir + '/results.json', JSON.stringify(report, null, 2) + '\n')
  await browser?.close()
  await server.close()
}
