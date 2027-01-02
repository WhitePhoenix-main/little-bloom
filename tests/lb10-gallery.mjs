// Verify the owner-facing photo album from the unpacked local delivery.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { galleryList } from '../tools/lb10-gallery.mjs'
import { sections } from '../tools/lb10-gallery-data.mjs'
import { dir as root } from '../tools/lb10-release.mjs'
import { at, frame, loaded, launch, wrap, deliver, journal, withRelease } from './lb10-offline.mjs'

const list = galleryList()
const source = pathToFileURL(root + 'gallery.html').href
const viewports = [
  [1920, 1080],
  [1440, 810],
  [1024, 768],
  [844, 390],
  [390, 844],
  [568, 320],
  [320, 568],
]
async function photo(page, expected) {
  const values = await page.locator('#photo').evaluate(async (img) => {
    await img.decode()
    return { width: img.naturalWidth, height: img.naturalHeight, alt: img.alt, file: img.getAttribute('src') }
  })
  assert.equal(values.file, expected.file)
  assert.ok(values.alt.includes(expected.title))
  assert.equal(await page.locator('#title').textContent(), expected.title)
  assert.equal(await page.locator('#source').textContent(), expected.source)
  assert.equal(await page.locator('#original').getAttribute('href'), expected.file)
  assert.equal(await page.locator('#open').getAttribute('href'), expected.file)
  assert.equal(
    await page.locator('#spec').textContent(),
    values.width + ' × ' + values.height + ' · ' + expected.lang + ' · PNG',
  )
  const original = await readFile(expected.capture)
  const copy = await readFile(root + expected.file)
  assert.ok(copy.equals(original), expected.file + ' must match the browser capture, byte for byte')
  assert.equal(values.width, original.readUInt32BE(16))
  assert.equal(values.height, original.readUInt32BE(20))
}
async function bounds(page, label) {
  const issues = await page.evaluate(() => {
    const errors = []
    const { clientWidth: w, scrollWidth } = document.documentElement
    if (scrollWidth > w) errors.push(['page scroll', w, scrollWidth])
    for (const node of document.querySelectorAll(
      'header,#watch,.play,h1,.folio,article,h2,#source,#original,#caption,.mat,output,.paging button,#mode,footer,#grid button span',
    )) {
      const { x, right, width, height } = node.getBoundingClientRect()
      if (!width && !height) continue
      if (x < -1 || right > w + 1 || node.scrollWidth > node.clientWidth + 1)
        errors.push([node.id || node.tagName, x, right, node.scrollWidth, node.clientWidth])
    }
    const selected = document.querySelector('#strip [aria-current]')
    const rail = document.querySelector('#strip').getBoundingClientRect()
    if (rail.width) {
      const box = selected.getBoundingClientRect()
      if (box.left < rail.left - 1 || box.right > rail.right + 1)
        errors.push(['thumbnail', box.left, box.right, rail.left, rail.right])
    }
    return errors
  })
  assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues))
}
await withRelease('gallery', async ({ dir, create, report }) => {
  const page = await create({ offline: true, viewport: { width: 1440, height: 810 } })
  report.build = root
  const requests = []
  page.context().on('request', (req) => {
    if (/^https?:/.test(req.url())) requests.push(req.url())
  })
  page.on('requestfailed', (req) => {
    if (!req.failure()?.errorText.includes('ERR_ABORTED')) report.errors.push(req.url().slice(0, 200))
  })
  const click = (id) => page.locator('#' + id).click()
  await page.goto(source)
  const metadata = JSON.parse(await page.locator('#data').textContent())
  assert.equal(metadata.photos.length, list.length)
  assert.doesNotMatch(JSON.stringify(metadata), /qa\/lb10|pnpm run|"capture"|"command"/)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('#photo').waitFor()
  assert.equal(await page.locator('#strip button').count(), list.length)
  assert.equal(await page.locator('#topics button').count(), Object.keys(sections).length + 1)
  await photo(page, list[0])
  await frame(page, dir, 'cover')
  const film = page.locator('#film')
  const video = page.locator('#footage')
  const timeline = JSON.parse(await readFile('qa/lb10/films/timeline.json', 'utf8'))
  await click('watch')
  await film.waitFor()
  await page.waitForFunction(() => document.querySelector('#footage').currentTime > 0.05)
  const info = await video.evaluate((v) => ({
    width: v.videoWidth,
    height: v.videoHeight,
    seconds: v.duration,
    muted: v.muted,
  }))
  assert.deepEqual([info.width, info.height, info.muted], [1440, 810, true])
  assert.ok(Math.abs(info.seconds - timeline.frames / timeline.fps) < 0.2)
  await frame(page, dir, 'motion')
  for (const [index, chapter] of timeline.chapters.entries()) {
    await film.locator('.cues button').nth(index).click()
    await page.waitForFunction((start) => {
      const v = document.querySelector('#footage')
      return !v.paused && !v.seeking && v.currentTime >= start && v.currentTime < start + 3
    }, chapter.atFrame / timeline.fps)
    await film
      .locator('.cues button[aria-current="true"]')
      .filter({ hasText: ['Мастерская', 'Урожай', 'Продажа'][index] })
      .waitFor()
    await page.keyboard.press('ArrowRight')
    await photo(page, list[0])
  }
  await page.keyboard.press('Escape')
  await film.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.querySelector('#footage').paused)
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'watch')
  // The first keydown must work. The next one, still held, reaches the
  // other button after autofocus or dialog focus restoration.
  for (const open of [true, false]) {
    await page.keyboard.down('Enter')
    try {
      await film.waitFor({ state: open ? 'visible' : 'hidden' })
      assert.equal(await page.evaluate(() => document.activeElement?.id), open ? 'close-film' : 'watch')
      await page.keyboard.down('Enter')
      assert.equal(await film.evaluate((node) => node.open), open, 'A held Enter toggled the film twice')
    } finally {
      await page.keyboard.up('Enter')
    }
    await page.waitForFunction((playing) => document.querySelector('#footage').paused !== playing, open)
  }
  report.movie = info
  const selected = await page.locator('h2').textContent()
  await page.keyboard.press('End')
  await photo(page, list.at(-1))
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('h2').textContent(), selected)
  await page.keyboard.press('ArrowLeft')
  await photo(page, list.at(-1))
  await page.keyboard.press('Home')
  const thumbnails = page.locator('#strip button')
  await thumbnails.first().focus()
  for (const [key, index] of [
    ['End', list.length - 1],
    ['Home', 0],
  ]) {
    await page.keyboard.press(key)
    const thumb = thumbnails.nth(index)
    assert.equal(await thumb.getAttribute('aria-current'), 'true')
    assert.ok(await thumb.evaluate((node) => node === document.activeElement), key + ' left focus behind')
    await bounds(page, 'Thumbnail focus after ' + key)
    await page.keyboard.press('Enter')
    await photo(page, list[index])
  }
  for (const [i, row] of list.entries()) {
    if (i) await click('next')
    await photo(page, row)
    await bounds(page, row.title)
  }
  for (const key of Object.keys(sections)) {
    const rows = list.filter((r) => r.chapter === key)
    await page.locator('#topics [value="' + key + '"]').click()
    await photo(page, rows[0])
    await click('prev')
    await photo(page, rows.at(-1))
    await click('mode')
    assert.ok(await page.locator('#album').isHidden())
    assert.equal(await page.locator('#grid button').count(), rows.length)
    await page.locator('#grid button').nth(1).click()
    await photo(page, rows[1])
    await page.reload()
    await photo(page, rows[1])
  }

  await page.locator('#topics [value=all]').click()
  const longest = list.reduce((a, b) => (a.description.length > b.description.length ? a : b))
  const portrait = list.find((r) => r.id === 'rotate-turn-en')
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height })
    const tag = width + 'x' + height
    for (const row of [list[0], portrait, longest]) {
      await page.locator('#strip button').nth(list.indexOf(row)).click()
      await photo(page, row)
      await bounds(page, tag + ' · ' + row.title)
      if (row === list[0] || (row === portrait && width === 390)) {
        await page.evaluate(() => window.scrollTo(0, 0))
        const bottom = await page.evaluate(() =>
          ['#open', '.paging', 'footer'].map(
            (selector) => document.querySelector(selector).getBoundingClientRect().bottom,
          ),
        )
        assert.ok(bottom[0] <= height + 1, tag + ' main image below the fold')
        assert.ok(bottom[1] <= height + 1, tag + ' arrows below the fold')
        if (width >= 1024) assert.ok(bottom[2] <= height + 1, tag + ' footer below the fold')
        await frame(page, dir, tag + '-' + row.id)
      }
    }
    await click('mode')
    await bounds(page, 'grid ' + tag)
    await click('watch')
    const extent = await film.evaluate((d) => {
      const r = d.getBoundingClientRect()
      const v = d.querySelector('video').getBoundingClientRect()
      return {
        scroll: d.scrollWidth > d.clientWidth + 1,
        clipped:
          d.scrollHeight > d.clientHeight + 1 ||
          r.y < 0 ||
          r.bottom > innerHeight + 1 ||
          r.right > innerWidth + 1,
        width: v.width,
        height: v.height,
      }
    })
    assert.ok(
      !extent.scroll && !extent.clipped && extent.width > 240 && extent.height > 126,
      tag + ' ' + JSON.stringify(extent),
    )
    await click('close-film')
    await film.waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await page.locator('#album').waitFor()
  }
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.keyboard.press('Home')
  const [big] = await Promise.all([page.waitForEvent('popup'), click('original')])
  await big.waitForLoadState()
  assert.equal(big.url(), new URL(list[0].file, source).href)
  assert.ok(await big.locator('img').evaluate((i) => i.naturalWidth > 0))
  await big.close()
  const [game] = await Promise.all([page.waitForEvent('popup'), page.locator('.play').click()])
  game.on('pageerror', (err) => report.errors.push(err.message))
  await loaded(game)
  await at(game, 'world')
  await launch(game)
  await wrap(game)
  await deliver(game, 1)
  await frame(game, dir, 'first-delivery')
  const sale = (await journal(game)).snapshot
  assert.equal(sale.run.score.served, 1)
  await game.close()
  const mobile = await create({
    offline: true,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await mobile.goto(source + '#all/' + list[0].id)
  await photo(mobile, list[0])
  const session = await mobile.context().newCDPSession(mobile)
  const b = await mobile.locator('#photo').boundingBox()
  const y = Math.round(b.y + b.height / 2)
  const touch = async (type, x) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] })
  await touch('touchStart', 292)
  for (const x of [261, 201, 146, 91]) await touch('touchMove', x)
  await touch('touchEnd')
  await photo(mobile, list[1])
  assert.equal(mobile.context().pages().length, 1)
  await mobile.locator('#mode').tap()
  await mobile.locator('#grid').waitFor({ state: 'visible' })
  assert.equal(await mobile.locator('#grid button').count(), list.length)
  await mobile.locator('#grid button').nth(3).tap()
  await photo(mobile, list[3])
  const topicOffset = () => mobile.locator('#topics').evaluate((nav) => nav.scrollLeft)
  await mobile.locator('#topics-more').tap()
  assert.ok((await topicOffset()) > 0, 'More sections are reachable')
  await mobile.locator('#topics-back').tap()
  assert.equal(await topicOffset(), 0)
  await mobile.locator('#next').tap()
  await photo(mobile, list[4])
  await mobile.locator('#prev').tap()
  await photo(mobile, list[3])
  await mobile.locator('#watch').tap()
  await mobile.locator('#film').waitFor({ state: 'visible' })
  await mobile.locator('#close-film').tap()
  await mobile.locator('#film').waitFor({ state: 'hidden' })
  await mobile.setViewportSize({ width: 844, height: 390 })
  const lastTopic = mobile.locator('#topics button').last()
  await lastTopic.tap()
  const turns = []
  for (const view of ['grid', 'album']) {
    await mobile.locator('#mode').tap()
    for (const [width, height] of [
      [390, 844],
      [844, 390],
    ]) {
      await mobile.setViewportSize({ width, height })
      await mobile.locator('#' + view).waitFor()
      // Check before another tap, which would scroll a hidden topic into view.
      const state = await lastTopic.evaluate(async (button) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const nav = button.parentElement.getBoundingClientRect()
        const box = button.getBoundingClientRect()
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        return {
          active: button.getAttribute('aria-pressed') === 'true',
          visible: box.left >= nav.left - 1 && box.right <= nav.right + 1,
          reachable: button.contains(hit),
        }
      })
      assert.deepEqual(state, { active: true, visible: true, reachable: true }, view + ' ' + width)
      turns.push({ view, width, height, ...state })
    }
  }
  assert.deepEqual(requests, [])
  Object.assign(report, {
    photos: list.length,
    sections: Object.keys(sections),
    viewports,
    gameDelivery: sale.run.score.served,
    swipe: true,
    heldEnter: true,
    thumbnailFocus: ['End', 'Home'],
    turns,
    requests,
  })
  console.log(
    'Album ·',
    list.length,
    'original PNGs ·',
    viewports.length,
    'sizes · filters, grid, deep links, arrows, touch and offline delivery',
  )
})
