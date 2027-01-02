import { chromium } from 'playwright-core'
import { classicDist } from './legacy-server.mjs'
import { pressHud } from './hud.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }

const { gift } = balance.welcome
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 768, height: 1024 },
    offline: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('requestfailed', (r) => errors.push(r.url()))
  const welcome = page.locator('#welcome[open]')
  const loaded = () => page.locator('#loading').waitFor({ state: 'hidden', timeout: 8000 })
  const reload = async () => {
    await page.reload()
    await loaded()
    assert.ok(await welcome.isHidden())
    assert.equal(await page.locator('main').evaluate((main) => main.inert), false)
  }
  const checkGift = async () => {
    assert.equal(await page.textContent('#money'), String(gift.coins))
    assert.equal(await page.textContent('.plan-have'), String(gift.daisies))
    assert.equal(await page.textContent('#forest-power b'), String(gift.sun))
    assert.equal(await page.textContent('#dew span'), gift.dew + '×' + balance.dew.multiplier)
  }
  await page.goto(pathToFileURL(classicDist + '/Little-Bloom.html').href)
  await loaded()
  assert.equal(await page.evaluate(() => typeof window.qa), 'undefined')
  await page.locator('#rotate:modal').waitFor()
  await page.locator('#rotate img').evaluate((img) => img.decode())
  await page.keyboard.press('Escape')
  assert.ok(await page.isVisible('#rotate:modal'))
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.locator('#rotate').waitFor({ state: 'hidden' })
  await welcome.waitFor()
  assert.ok(await page.locator('main').evaluate((main) => main.inert))
  // The standalone file must include both paintings and all sprite sheets.
  for (const [width, height] of [
    [1024, 768],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('.forest-picture').evaluate((img) => img.decode())
    const missing = await page.evaluate(async () => {
      const art = new Set(
        Array.from(document.querySelectorAll('.forest img, .forest-resource img'), (img) => img.currentSrc),
      )
      for (const [selector, pseudo] of [
        ['main header'],
        ['.fb-part'],
        ['#forest-pier'],
        ['#open-map', '::before'],
        ['#forest-profile', '::before'],
        ['#settings'],
        ['#wallet .coin'],
      ]) {
        const elements = document.querySelectorAll(selector)
        if (!elements.length) return selector
        for (const el of elements) {
          const src = getComputedStyle(el, pseudo).backgroundImage
          const url = src.match(/url\("([^"]+)"\)/)?.[1]
          if (!url) return selector
          art.add(url)
        }
      }
      for (const url of art) {
        if (!url.startsWith('data:image/webp')) return url.slice(0, 60)
        const image = new Image()
        image.src = url
        await image.decode()
      }
      return null
    })
    assert.equal(missing, null)
  }
  assert.equal(await page.innerText('.plan-need'), '3')
  await page.locator('#welcome-claim').click()
  await welcome.waitFor({ state: 'hidden' })
  await checkGift()
  await reload()
  await checkGift()
  // With a gift stem in stock the counter box selects it. Plant in the garden
  // so the test still covers manual sowing and the bear's first harvest.
  await page.locator('#prepare-garden').click()
  const bed = page.locator('#garden-stock button:first-child')
  await bed.click()
  assert.ok(await bed.isDisabled())
  await page.locator('#garden-note').click()
  await page.locator('.bloom-step.today').click()
  const icons = await page.locator('#florist-book img').evaluateAll(async (images) => {
    await Promise.all(images.map((image) => image.decode()))
    return images.length > 0 && images.every((image) => image.src.startsWith('data:image/webp'))
  })
  assert.ok(icons)
  await page.locator('#florist-book [data-action=play]').click()
  await page.waitForSelector('.counter-guest [data-head]')
  assert.ok((await page.locator('.counter-guest [data-paw]').count()) >= 2)
  const counterArt = await page.evaluate(async () => {
    const pictures = Array.from(document.querySelectorAll('.shop-front img'))
    for (const guest of document.querySelectorAll('.counter-guest')) {
      if (!guest.querySelector('[data-head] path') || !guest.querySelector('[data-torso] rect'))
        return 'incomplete guest'
      const sheets = guest.querySelectorAll('image')
      if (!sheets.length) return 'missing guest art'
      for (const sheet of sheets) {
        const source = sheet.getAttribute('href')
        if (!source?.startsWith('data:image/webp;base64,')) return 'invalid guest texture'
        const img = new Image()
        img.src = source
        pictures.push(img)
      }
      for (const element of guest.querySelectorAll('use, [fill], [stroke], [mask], [clip-path], [filter]')) {
        if (element.localName === 'use' && !element.hasAttribute('href')) return 'missing guest reference'
        for (const attr of Array.from(element.attributes)) {
          const link = element.localName === 'use' && attr.name === 'href'
          if (!link && !attr.value.startsWith('url(')) continue
          const target = attr.value.match(link ? /^#([\w-]+)$/ : /^url\(#([\w-]+)\)$/)?.[1]
          if (!target || !guest.contains(document.getElementById(target)))
            return 'unresolved guest ' + attr.value
        }
      }
    }
    for (const [selector, pseudo] of [
      ['.customer-room'],
      ['.flower-desk', '::before'],
      ['.counter-pot'],
      ['#scissors', '::after'],
      ['#register', '::before'],
      ['#rack-peach', '::after'],
      ['#rack-sky', '::after'],
      ['#rack-lilac', '::after'],
      ['#rack-mint', '::after'],
      ['#rack-berry', '::after'],
      ['#rack-gold', '::after'],
    ]) {
      const style = getComputedStyle(document.querySelector(selector), pseudo)
      const src = style.backgroundImage.match(/url\("([^"]+)"\)/)?.[1]
      if (!src) return selector
      const img = new Image()
      img.src = src
      pictures.push(img)
    }
    await Promise.all(pictures.map((img) => img.decode()))
    const external = pictures.find((img) => !/^data:image\/(webp|png);base64,/.test(img.src))
    return external?.src.slice(0, 60) ?? null
  })
  assert.equal(counterArt, null)
  await page.setViewportSize({ width: 390, height: 844 })
  const turn = page.locator('#rotate:modal')
  await turn.waitFor()
  await turn.locator('img').evaluate((img) => img.decode())
  assert.ok((await turn.locator('img').getAttribute('src')).startsWith('data:image/webp'))
  assert.ok(await page.locator('main').evaluate((el) => el.inert))
  await page.setViewportSize({ width: 844, height: 390 })
  await page.locator('main:not([inert])').waitFor()
  const harvested = gift.daisies + balance.shifts.stemsAtHarvest
  await page.waitForFunction(
    (total) => Number(document.querySelector('#pot-0 .quantity').textContent) >= total,
    harvested,
    { timeout: 24000 },
  )
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.waitForTimeout(1400)
  assert.equal(await page.textContent('#money'), String(gift.coins))
  await reload()
  assert.equal(await page.textContent('#money'), String(gift.coins))
  assert.ok(Number(await page.textContent('#pot-0 .quantity')) >= harvested)
  const first = page.locator('#ticket-0')
  await first.locator('.sample .bouquet-art').waitFor({ state: 'visible' })
  await page.waitForFunction(
    () => document.querySelectorAll('.ticket:not(.approaching):not([hidden])').length === 1,
  )
  assert.ok(await page.isVisible('#pad-1.locked'))
  await page.locator('#pot-0[data-action=select]').click()
  await page.locator('#pad-0[data-action=place]').click()
  assert.ok(await page.isDisabled('#rack-sky'))
  assert.ok(await page.isDisabled('#rack-gold'))
  await first.click()
  assert.equal(await page.textContent('#money'), String(gift.coins))
  await page.locator('#discard-0').click()
  await page.locator('#pot-0[data-action=select]').click()
  await page.locator('#pad-0[data-action=place]').click()
  await page.locator('#rack-peach').dragTo(page.locator('#pad-0'))
  await page.locator('#rack-mint').dragTo(page.locator('#pad-0[data-action=tie]'))
  await page.waitForSelector('.tray-bouquet[data-lane="0"] .bouquet-bow:not([transform])')
  const sameDrawing = await page.evaluate(() => {
    const sources = (selector) =>
      Array.from(document.querySelectorAll(selector + ' .bouquet-art image'), (el) => el.getAttribute('href'))
    const card = sources('#ticket-0 .sample')
    const tray = sources('.tray-bouquet[data-lane="0"]')
    return (
      card.length === tray.length &&
      card.length > 0 &&
      tray.every((src, i) => src.startsWith('data:image/webp') && src === card[i])
    )
  })
  assert.ok(sameDrawing, 'offline tray and order use the same embedded artwork')
  await page.locator('#ticket-0[data-action=give]').click()
  assert.equal(await page.textContent('#money'), String(gift.coins))
  for (let i = 1; i < 3; i++) {
    await page.locator('#ticket-0:visible').waitFor()
    await page.locator('#pot-0[data-action=select]').click()
    await page.locator('#pad-0[data-action=place]').click()
    await page.locator('#rack-peach').dragTo(page.locator('#pad-0'))
    await page.locator('#rack-mint').dragTo(page.locator('#pad-0[data-action=tie]'))
    await page.locator('#ticket-0[data-action=give]').click()
  }
  if (await page.isVisible('[data-forest=decline]')) await page.locator('[data-forest=decline]').click()
  await page.waitForFunction(
    (minimum) => Number(document.querySelector('#money').textContent) >= minimum,
    gift.coins + balance.beds[0].prices[0],
  )
  const paid = await page.locator('#money').textContent()
  await reload()
  assert.equal(await page.locator('#money').textContent(), paid)
  await pressHud(page, '#wallet')
  assert.ok(
    await page
      .locator('#save-status')
      .innerText()
      .then((s) => s.includes('Сохранено')),
  )
  assert.deepEqual(errors, [])
  console.log(
    'Offline HTML kept the gift, harvest and manual sale after a discard, rotation and three reloads.',
    paid,
    'coins',
  )
} finally {
  await browser.close()
}
