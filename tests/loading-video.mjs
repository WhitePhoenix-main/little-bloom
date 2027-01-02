import { chromium } from 'playwright-core'
import { classicDist, preview } from './legacy-server.mjs'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import balance from '../BALANCE.json' with { type: 'json' }

const welcome = process.argv.includes('--welcome')
const sway = process.argv.includes('--sway')
const directory = welcome ? 'qa/welcome' : 'qa/loading'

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
  await page.goto(preview?.resolvedUrls.local[0] ?? pathToFileURL(classicDist + '/Little-Bloom.html').href)
  await page.locator('#loading').waitFor({ state: 'hidden' })
  const firstPaint = await page.evaluate(() =>
    (performance.timeOrigin + performance.getEntriesByName('first-contentful-paint')[0].startTime) / 1000,
  )
  await page.locator('#welcome[open]').waitFor()
  let greetingStart, promptStart, greetingEnd
  if (welcome) {
    greetingStart = await page.evaluate(() => (performance.timeOrigin + performance.now()) / 1000)
    await page.locator('#welcome-claim').waitFor()
    promptStart = await page.evaluate(() => (performance.timeOrigin + performance.now()) / 1000)
    // Keep the full set of glances, with time for the fourth guest to look back.
    const { openingMs, toPlayerMs, holdMs, holdScales, toButtonMs, pauseMs } = balance.welcome.friends.glances
    const longest = Math.max(...holdScales)
    const returns = openingMs.at(-1).map((start, i) => start + toPlayerMs[i] + Math.round(holdMs[i] * longest) + toButtonMs[i])
    await page.waitForTimeout(Math.max(...returns) + pauseMs)
    greetingEnd = await page.evaluate(() => (performance.timeOrigin + performance.now()) / 1000)
    await page.locator('#welcome-claim').click()
  } else await page.keyboard.press('Escape')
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
  if (welcome && name === 'launch') {
    // Keep the button in the gaze clip so the viewer can follow each change of focus.
    async function excerpt(name, start, filter) {
      const clip = spawn(ffmpeg.path, [
        '-loglevel', 'error', '-y', '-ss', String(start - firstPaint), '-i', file,
        '-t', String(greetingEnd - start), '-filter_complex', filter,
        '-an', '-vcodec', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        directory + '/' + name + '.mp4',
      ], { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] })
      if ((await once(clip, 'exit'))[0] !== 0) throw new Error('Failed to extract ' + name)
    }
    await excerpt('friends', greetingStart,
      'split[l][r];[l]crop=416:384:0:682,pad=424:384:0:0:color=0x202137[left];[r]crop=416:384:864:682[right];[left][right]hstack')
    await excerpt('gaze', promptStart, 'crop=1280:384:0:682')
  }
}

await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
let server
try {
  if (sway) {
    server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
    await capture(browser, 'sway', 1440, 810, server)
  } else {
    await capture(browser, 'launch', 1280, 1066)
    await capture(browser, 'launch-phone', 844, 390)
  }
} finally {
  await browser.close()
  await server?.close()
}
