import { chromium } from 'playwright-core'
import { classicDist } from './legacy-server.mjs'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const fps = 24
const output = 'qa/forest/map.mp4'
await mkdir('qa/forest', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: { width: 1280, height: 800 },
    offline: true,
    reducedMotion: 'no-preference',
  })
  await page.goto(pathToFileURL(classicDist + '/Little-Bloom.html').href)
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await page.locator('#welcome[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('main:not([inert])').waitFor()
  await page.waitForSelector('#preparation.forest')
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.forest-picture').evaluate((img) => img.decode())
  const encoder = spawn(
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
      'fast',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      output,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const result = once(encoder, 'exit')
  try {
    for (let i = 0; i < 11 * fps; i++) {
      // Drag the actual map from the centre to both limits and back.
      const t = i / fps
      if (t === 2.5) {
        await page.mouse.move(640, 350)
        await page.mouse.down()
      }
      if (t >= 2.5 && t <= 5.5) await page.mouse.move(640 + 72 * Math.sin(((t - 2.5) * 2 * Math.PI) / 3), 350)
      if (t === 5.5) {
        await page.mouse.up()
        await page.mouse.move(980, 135)
      }
      if (t === 6) await page.locator('#forest-flowers').click()
      if (t === 8.5) await page.locator('#forest-power').click()
      if (t === 8 || t === 10) {
        await page.locator('#book-close').click()
        await page.mouse.move(980, 135)
      }
      // Sample the game's own motion on a regular clock, independent of encoder speed.
      await page.evaluate((ms) => {
        for (const a of document.getAnimations()) {
          if (a.effect.getTiming().iterations !== Infinity) continue
          a.pause()
          a.currentTime = ms
        }
      }, t * 1000)
      const frame = await page.screenshot({ type: 'jpeg', quality: 95 })
      if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
    }
  } finally {
    encoder.stdin.end()
    const [exitCode] = await result
    if (exitCode !== 0) throw new Error('Video encoding failed')
  }
  console.log(output)
} finally {
  await browser.close()
}
