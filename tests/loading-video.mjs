import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import ffmpeg from '@ffmpeg-installer/ffmpeg'

const sway = process.argv.includes('--sway')
const directory = 'qa/loading'

// Keep the timestamps of actual browser frames, including pauses during startup.
async function capture(browser, name, width, height, preview) {
  const page = await browser.newPage({
    viewport: { width, height },
    offline: !preview,
    reducedMotion: 'no-preference',
  })
  const cdp = await page.context().newCDPSession(page)
  if (preview) {
    // Include a full set of ear gestures and the bear's return. Only the
    // optional recording holds the game script back.
    const { default: balance } = await import('../BALANCE.json', { with: { type: 'json' } })
    const { bearRockMs, bunnyEarMs } = balance.loading
    await page.route('**/assets/*.js', async (route) => {
      await page.waitForTimeout(Math.max(1.5 * bearRockMs, 1.2 * bunnyEarMs))
      await route.continue()
    })
  }
  const frames = []
  const acknowledgements = []
  function onFrame({ sessionId, data, metadata }) {
    acknowledgements.push(cdp.send('Page.screencastFrameAck', { sessionId }))
    frames.push({ time: metadata.timestamp, image: Buffer.from(data, 'base64') })
  }
  cdp.on('Page.screencastFrame', onFrame)
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94 })
  await page.goto(preview?.resolvedUrls.local[0] ?? pathToFileURL('dist/Little-Bloom.html').href)
  await page.locator('#loading').waitFor({ state: 'hidden' })
  const firstPaint = await page.evaluate(() =>
    (performance.timeOrigin + performance.getEntriesByName('first-contentful-paint')[0].startTime) / 1000,
  )
  await page.locator('main:not([inert])').waitFor()
  await page.waitForTimeout(1400)
  await cdp.send('Page.stopScreencast')
  cdp.off('Page.screencastFrame', onFrame)
  await Promise.all(acknowledgements)
  await page.close()

  const fps = 30
  const file = directory + '/' + name + '.mp4'
  const encoder = spawn(ffmpeg.path, [
    '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg',
    '-i', '-', '-an', '-vcodec', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', file,
  ], { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] })
  const done = once(encoder, 'exit')
  let index = 0
  for (let t = firstPaint; t <= frames.at(-1).time; t += 1 / fps) {
    while (frames[index + 1]?.time <= t) index++
    if (!encoder.stdin.write(frames[index].image)) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  if ((await done)[0] !== 0) throw new Error('Video encoding failed')
  console.log(file, frames.length, 'browser frames')
}

await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
let server
try {
  if (sway) {
    const { preview } = await import('vite')
    server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
    await capture(browser, 'sway', 1440, 810, server)
  } else {
    await capture(browser, 'launch', 1280, 1066)
    await capture(browser, 'launch-portrait', 390, 844)
  }
} finally {
  await browser.close()
  await server?.close()
}
