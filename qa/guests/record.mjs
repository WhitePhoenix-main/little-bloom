import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('qa/guests', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
await server.listen()
const file = 'qa/guests/customers.mp4'
const b = await chromium.launch({ channel: 'chrome' })
const fps = 30
const ff = spawn(
  ffmpeg.path,
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    String(fps),
    '-vcodec',
    'mjpeg',
    '-i',
    '-',
    '-an',
    '-vcodec',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    file,
  ],
  { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
)
const result = once(ff, 'exit')
try {
  const p = await b.newPage({ locale: 'ru-RU', viewport: { width: 1280, height: 1066 }, hasTouch: true })
  p.setDefaultTimeout(18000)
  p.on('pageerror', (m) => console.log(m.message.slice(0, 200)))
  await p.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
  await p.waitForSelector('#start-shift')
  await p.evaluate(() => document.fonts.ready)
  // Let the temporary demo notice clear while the preparation screen is open.
  await p.evaluate(() => window.qa.advance(3.5))
  await p.locator('#start-shift').tap()
  await p.evaluate(() => window.qa.advance(0))
  await p.evaluate(() =>
    Promise.all(Array.from(document.querySelectorAll('.shop-front img'), (img) => img.decode())),
  )
  // Choose supplies by their real recipe. The rest of the interaction runs through the controls.
  const tickets = await p.evaluate(() => window.qa.profile.shift.state.tickets)
  const actions = new Map()
  function place(t, selector) {
    actions.set(Math.round(t * fps), selector)
  }
  const pad = (i) => '#pad-' + i
  for (const [i, t] of tickets.entries()) {
    let at = i ? 4.1 : 2.45
    for (const [flower, n] of t.need.entries())
      if (n) {
        place(at, '#pot-' + flower)
        for (let j = 0; j < n; j++) place(at + 0.32 + j * 0.38, pad(i))
        at += 0.85
      }
    place(6.7 + i * 0.8, '#rack-' + t.design.paper)
    place(7 + i * 0.8, pad(i))
    place(8.9 + i * 1.35, '#rack-' + t.design.ribbon)
    place(9.25 + i * 1.35, pad(i))
  }
  place(9.6, '#charm-' + tickets[0].design.charm)
  place(9.92, pad(0))
  place(11.25, '#ticket-0')
  place(12.95, '#ticket-1')
  for (let i = 0; i < fps * 17; i++) {
    const t = i / fps
    const action = actions.get(i)
    const result = await p.evaluate(
      ({ t, action, dt }) => {
        if (!window.seen) window.seen = new WeakMap()
        let s
        if (action) {
          let button = document.querySelector(action)
          s = [action, button?.dataset.action, button?.disabled]
          if (!button || (button.disabled && action !== '#scissors')) throw new Error(JSON.stringify(s))
          button.click()
        }
        window.qa.advance(dt)
        for (const a of document.getAnimations()) {
          if (a.effect.getTiming().iterations === Infinity) {
            a.pause()
            a.currentTime = t * 1000
          } else if (a.transitionProperty || (a.animationName && !a.animationName.startsWith('level-'))) {
            if (!window.seen.has(a)) {
              window.seen.set(a, t)
              a.pause()
            }
            const elapsed = (t - window.seen.get(a)) * 1000
            if (a.playState === 'finished') continue
            if (elapsed >= a.effect.getComputedTiming().endTime) a.finish()
            else a.currentTime = elapsed
          }
        }
        return s
      },
      { t, action, dt: 1 / fps },
    )
    if (action) console.log(t, result)
    if (t === 1)
      await p.evaluate(() =>
        Promise.all(Array.from(document.querySelectorAll('.shop-front img'), (img) => img.decode())),
      )
    if (
      [0.65, 1.52, 2.3, 4.7, 7.3, 10.96, 11.46, 11.78, 12.25, 13.18, 13.48, 14.22, 14.85, 15.92].some(
        (s) => Math.round(fps * s) === i,
      )
    )
      await p.screenshot({ path: 'qa/guests/v' + i + '.png' })
    const frame = await p.screenshot({ type: 'jpeg', quality: 94 })
    if (!ff.stdin.write(frame)) await once(ff.stdin, 'drain')
  }
  assert.equal(await p.evaluate(() => window.qa.profile.shift.state.served), 2)
} finally {
  ff.stdin.end()
  const [code] = await result
  await b.close()
  await server.close()
  assert.equal(code, 0, 'video encoder')
}
