import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
await server.listen()
const file = 'qa/cards/counter.mp4'
const b = await chromium.launch({ channel: 'chrome' })
const fps = 24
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
  await p.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=forest')
  await p.waitForSelector('#preparation.forest')
  await p.evaluate(() => document.fonts.ready)
  await p.locator('.bloom-step.today').tap()
  await p.waitForSelector('#florist-book [data-action=play]')
  await p.evaluate(() =>
    Promise.all(Array.from(document.querySelectorAll('#florist-book img'), (img) => img.decode())),
  )
  await p.locator('#florist-book [data-action=play]').tap()
  await p.evaluate(() => window.qa.advance(0.1))
  await p.evaluate(() =>
    Promise.all(Array.from(document.querySelectorAll('.shop-front img'), (img) => img.decode())),
  )
  // Lay the mixed order down in reverse, wrap both, attach the pin, then serve.
  const actions = new Map([
    [0.5, '#pot-2'],
    [1, '#pad-0'],
    [1.75, '#pot-1'],
    [2.125, '#pad-1'],
    [2.75, '#pot-0'],
    [3.125, '#pad-1'],
    [4, '#rack-peach'],
    [4.5, '#pad-0'],
    [5, '#rack-sky'],
    [5.375, '#pad-1'],
    [6.25, '#rack-mint'],
    [6.625, '#pad-0'],
    [7.25, '#charm-leaf'],
    [7.625, '#pad-0'],
    [8.125, '#rack-berry'],
    [8.5, '#pad-1'],
    [10.875, '#ticket-0'],
    [12.25, '#ticket-1'],
  ])
  for (let i = -36; i < fps * 14; i++) {
    const t = i / fps
    const action = actions.get(t)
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
            a.currentTime = (t + 1.5) * 1000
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
    if ([0.25, 2.25, 2.625, 3.875, 4.625, 5.875, 6.875, 7.75, 10.5, 11, 11.25, 12.375, 12.625].includes(t))
      await p.screenshot({ path: 'qa/cards/t' + i + '.png' })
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
