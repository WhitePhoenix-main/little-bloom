// node tests/lb10-pricing.mjs [568 844 1024 1440 1920]
// Use isolated browser contexts. Neither the checkpoint nor the original browser profile is modified.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import balance from '../BALANCE.json' with { type: 'json' }
import { inBrowser, sizes } from './lb10-browser.mjs'

const { storage } = JSON.parse(await readFile('qa/lb10/mastery/checkpoint.json', 'utf8'))
const { studio, garden, people, social } = balance.bloom
const id = 'bouquet-2'
const name = 'Рассвет на озере'
const requested = process.argv.slice(2).map(Number)
const matrix = [[568, 320], ...sizes].filter(([w]) => !requested.length || requested.includes(w))
assert.ok(matrix.length && requested.every((n) => matrix.some(([w]) => w === n)))
const reports = []
const number = async (node) => Number((await node.innerText()).trim())
const percent = (n) => '+' + n + '%'

// Independent calculation for these two recipes. Each has three distinct species and hues.
function calculate(p, b, dawn) {
  const { flat, stem, charm, signature, harmony, festival } = studio.price
  const types = b.stems.map((s) => s.id.split('.')[0])
  const hues = b.stems.map((s) => s.id.split('.')[1]).sort()
  assert.equal(new Set(types).size, 3)
  assert.equal(new Set(hues).size, 3)
  assert.ok(!garden.specialHarmony.some((h) => h.split(' ').sort().join() === hues.join()))
  const earns = (friend) =>
    people.visits.some((v) => v.friend === friend && p.friends.visits.includes(v.level)) &&
    people.letters.some((l) => l.friend === friend && p.friends.letters.includes(l.after))
  const friends = ['rik', 'marta'].reduce((n, k) => n + (earns(k) ? social.bonuses[k] : 0), 0)
  assert.equal(friends, dawn ? 8 : 0)
  const base = flat + stem * b.stems.reduce((n, s) => n + s.count, 0) + (b.charm ? charm : 0)
  const price = (extra) => Math.round((base * (100 + signature + harmony[1] + extra)) / 100)
  const coins = { base, list: price(0), regular: price(friends), festival: price(friends + festival) }
  assert.deepEqual(Object.values(coins), dawn ? [31, 39, 41, 46] : [28, 35, 35, 39])
  return { coins, friends, signature, harmony: harmony[1], festival }
}

async function reach(page, button) {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab')
    if (await button.evaluate((b) => b === document.activeElement && b.matches(':focus-visible'))) return
  }
  assert.fail('Tab could not reach the price')
}

async function measure(button, tag) {
  assert.ok(await button.isEnabled(), tag)
  const metrics = await button.evaluate((b) => {
    const { x, y, width, height } = b.getBoundingClientRect()
    const hit = (u, v) => b.contains(document.elementFromPoint(x + width * u, y + height * v))
    const clear = hit(0.5, 0.5) && hit(0.15, 0.5) && hit(0.85, 0.5)
    return { width, height, clear, crop: b.scrollWidth - b.clientWidth }
  })
  const { width, height, clear, crop } = metrics
  assert.ok(clear && Math.min(width, height) >= 31.95 && crop <= 2, tag + ' ' + JSON.stringify(metrics))
  return [width, height].map((n) => +n.toFixed(1))
}

async function readable(c, tag) {
  await c.audit(tag, true)
  const out = await c.top.evaluate((host) => {
    const panel = host.querySelector('.panel-body')
    const bounds = panel.getBoundingClientRect()
    const errors = []
    const fonts = []
    const boxes = []
    for (const cell of panel.querySelectorAll('[data-price] > b, [data-price] > span, .quote-design, p')) {
      if (!cell.textContent.trim()) continue
      const range = document.createRange()
      range.selectNodeContents(cell)
      const font = parseFloat(getComputedStyle(cell).fontSize)
      fonts.push(font)
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue
        if (
          font < 9.95 ||
          r.left < bounds.left - 1 ||
          r.right > bounds.right + 1 ||
          r.top < bounds.top - 1 ||
          r.bottom > bounds.bottom + 1
        )
          errors.push(['text', cell.textContent, font, r.toJSON()])
        for (const [other, box] of boxes)
          if (
            other !== cell &&
            Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) > 3 &&
            Math.min(r.right, box.right) - Math.max(r.left, box.left) > 2
          )
            errors.push(['overlap', cell.textContent, other.textContent])
        boxes.push([cell, r])
      }
    }
    if (panel.scrollWidth > panel.clientWidth + 2 || panel.scrollHeight > panel.clientHeight + 2)
      errors.push([
        'panel scroll',
        panel.clientHeight,
        panel.scrollHeight,
        panel.clientWidth,
        panel.scrollWidth,
      ])
    return { errors, min: Math.min(...fonts) }
  })
  assert.deepEqual(out.errors, [], tag + ' ' + JSON.stringify(out.errors.slice(0, 3)))
  return out.min
}

async function checkPrice(c, tag, role, lang, width) {
  const { at, page, find, hit, top, state, shot } = c
  const display = role === 'display'
  const source = display ? 'display' : 'editor'
  const key = display ? id : undefined
  const button = find('pricing', key)
  const before = await state()
  const b = display
    ? before.display.entries.find((e) => e.bouquet.id === id).bouquet
    : before.display.draft.value
  const expected = calculate(before, b, role !== 'studio')
  const { coins, friends, signature, harmony, festival } = expected
  assert.equal(await number(button.locator('.currency')), coins.list)
  const label = await button.getAttribute('aria-label')
  assert.match(label, lang === 'ru' ? /цен/i : /price/i)
  assert.ok(label.includes(String(coins.list)) && label.includes(b.name), tag)
  const labelSize = await measure(button, tag)
  const shotKey = role + '-' + tag
  if (display) {
    await shot('shelf-' + tag)
    const errors = await top.locator('.show-item:not(.create-card)').evaluateAll((cards) => {
      const failures = []
      for (const card of cards) {
        const label = card.querySelector('.edit-card b')
        const price = card.querySelector('.tag-sale').getBoundingClientRect()
        const canvas = card.querySelector('.edit-card canvas')
        const r = label.getBoundingClientRect()
        const line = card.querySelector('.sold-line').getBoundingClientRect()
        const controls = card.querySelector('.choices').getBoundingClientRect()
        const h = canvas.getBoundingClientRect().height - parseFloat(getComputedStyle(canvas).paddingTop)
        if (price.bottom + 2 > r.top || r.bottom > line.top + 1 || line.bottom > controls.top + 1 || h < 30)
          failures.push([
            label.textContent,
            price.bottom,
            r.top,
            r.bottom,
            line.top,
            line.bottom,
            controls.top,
            h,
          ])
      }
      return failures
    })
    assert.deepEqual(errors, [], tag + ' display overlaps ' + JSON.stringify(errors))
  }
  if (role === 'edit' && [844, 1440].includes(width)) await shot('editor-' + tag)
  await hit('pricing', key)
  await at('pricing')
  const heading = await top.locator('h1 > span').innerText()
  assert.match(heading, lang === 'ru' ? /цена/i : /price/i)
  for (const [line, value] of Object.entries(coins))
    assert.equal(await number(top.locator(`[data-price="${line}"] .currency`)), value, shotKey + ' ' + line)
  const design = await top.locator('.quote-design').innerText()
  assert.ok(design.includes(percent(signature)) && design.includes(percent(harmony)), design)
  assert.ok((await top.locator('[data-price=regular]').innerText()).includes(percent(friends)))
  assert.ok((await top.locator('[data-price=festival]').innerText()).includes(percent(festival)))
  const min = await readable(c, shotKey)
  const done = find('back').filter({ hasText: lang === 'ru' ? /Понятно/ : /Got it/ })
  const doneSize = await measure(done, shotKey + ' confirm')
  await measure(top.locator('button.close'), shotKey + ' close')
  if (display || (role === 'studio' && width === 844)) await shot(shotKey)
  assert.ok(isDeepStrictEqual(before, await state()), shotKey + ' changed profile on open')
  if (width <= 1024) await done.tap()
  else await done.click()
  await at(source)
  assert.ok(isDeepStrictEqual(before, await state()), shotKey + ' changed profile on close')
  if ([568, 1440].includes(width) || requested.length) {
    await reach(page, button)
    await page.keyboard.press('Enter')
    await at('pricing')
    await page.keyboard.press('Escape')
    await at(source)
    assert.ok(
      await button.evaluate((b) => b === document.activeElement && b.matches(':focus-visible')),
      shotKey,
    )
    assert.ok(isDeepStrictEqual(before, await state()), shotKey + ' changed profile via keyboard')
  }
  reports.push({ shotKey, labelSize, doneSize, min, ...expected })
}

// Touch the artwork immediately beside the tag. A dead zone or an oversized
// overlay here can make the editor unreachable while the label still works.
async function openNeighbor(c, touch, tag) {
  const edit = c.find('edit', id)
  const point = await edit.evaluate((el) => {
    const price = el.closest('.show-item').querySelector('[data-act=pricing]').getBoundingClientRect()
    const area = el.getBoundingClientRect()
    const x = price.left - 7
    const y = Math.max(area.top + 6, price.top + price.height / 2)
    if (!el.contains(document.elementFromPoint(x, y))) return null
    return { x, y }
  })
  assert.ok(point, 'Edit button covered next to price ' + tag)
  if (touch) await c.page.touchscreen.tap(point.x, point.y)
  else await c.page.mouse.click(point.x, point.y)
  await c.at('editor')
  assert.equal(await c.top.locator('.name-field input').inputValue(), name)
}

async function resize(c, [width, height]) {
  await c.page.setViewportSize({ width, height })
  await c.page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
}

async function studioCases(api, lang, group) {
  const c = await api.open({ size: group[0], lang, fixture: 'studio' })
  await c.at('editor')
  for (const size of group) {
    await resize(c, size)
    const tag = lang + '-' + size[0]
    await c.audit('canonical ' + tag)
    await checkPrice(c, tag, 'studio', lang, size[0])
  }
  const b = (await c.state()).display.draft.value
  for (const flower of b.bySlot) await c.hit('minus', flower)
  assert.deepEqual((await c.state()).display.draft.value.bySlot, [])
  assert.equal(await c.find('pricing').count(), 0)
  assert.equal(await number(c.top.locator('.price .currency')), 0)
  assert.ok(await c.find('commit').isDisabled())
  await c.page.close()
}

async function earnedCases(api, lang, group, touch) {
  const storageState = structuredClone(storage)
  assert.equal(storageState.origins.length, 1)
  const site = storageState.origins[0]
  assert.equal(new URL(site.origin).hostname, '127.0.0.1')
  site.origin = new URL(api.root).origin
  const context = await api.browser.newContext({
    storageState,
    viewport: { width: group[0][0], height: group[0][1] },
    locale: lang === 'ru' ? 'ru-RU' : 'en-US',
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  const c = await api.open({ size: group[0], lang, context })
  await c.at('world')
  await c.hit('pavilion')
  await c.hit('display')
  await c.at('display')
  const before = await c.state()
  const sale = before.display.entries.find((e) => e.bouquet.id === id)
  assert.equal(sale.bouquet.name, name)
  const { regular } = calculate(before, sale.bouquet, true).coins
  assert.deepEqual([sale.sales, sale.revenue], [5, 205])
  assert.equal(sale.revenue, sale.sales * regular)
  for (const size of group) {
    await resize(c, size)
    const tag = lang + '-' + size[0]
    const sold = c.find('edit', id).locator('..').locator('.sold-line')
    assert.match(await sold.innerText(), lang === 'ru' ? /Продано\s*×5\b/ : /Sold\s*×5\b/)
    assert.equal(await number(sold.locator('.currency')), sale.revenue)
    await c.audit('showcase ' + tag)
    await checkPrice(c, tag, 'display', lang, size[0])
    await openNeighbor(c, touch, tag)
    assert.deepEqual((await c.state()).display.draft.value, sale.bouquet)
    await c.audit('custom editor ' + tag)
    await checkPrice(c, tag, 'edit', lang, size[0])
    await c.hit('leave-editor')
    await c.hit('cancel-draft')
    await c.at('display')
    assert.ok(isDeepStrictEqual((await c.state()).display, before.display), tag + ' changed showcase')
  }
  // Keep the original display intact for all reference frames. This disposable
  // context now exercises the widest names entered through the real keyboard.
  const extreme = group.find(([w]) => w === (touch ? 568 : 1440))
  if (extreme) {
    await resize(c, extreme)
    await c.hit('edit', id)
    const input = c.top.locator('.name-field input')
    const longName = (lang === 'ru' ? 'Щ' : 'W').repeat(Number(await input.getAttribute('maxlength')))
    const price = c.find('pricing', '')
    for (const typed of ['<i>A & "B"</i>', longName]) {
      await input.fill(typed)
      assert.equal(await c.top.locator('#preview').getAttribute('aria-label'), typed)
      const title = await price.getAttribute('title')
      assert.equal(await price.getAttribute('aria-label'), title)
      assert.ok(title.endsWith(' · ' + typed))
    }
    await c.hit('commit')
    await c.at('display')
    const nameBox = c.find('edit', id).locator('b')
    assert.equal(await nameBox.innerText(), longName)
    for (const action of ['edit', 'pricing']) {
      const card = c.find(action, id)
      const title = await card.getAttribute('title')
      assert.equal(await card.getAttribute('aria-label'), title)
      assert.ok(title.endsWith(' · ' + longName))
    }
    const shape = await nameBox.evaluate((node) => {
      const card = node.closest('.show-item')
      const price = card.querySelector('.tag-sale').getBoundingClientRect()
      const line = card.querySelector('.sold-line').getBoundingClientRect()
      const r = node.getBoundingClientRect()
      const canvas = card.querySelector('canvas')
      const height = canvas.getBoundingClientRect().height - parseFloat(getComputedStyle(canvas).paddingTop)
      return {
        clear: r.top >= price.bottom + 2 && r.bottom <= line.top + 1,
        height,
        crop: node.scrollWidth - node.clientWidth,
      }
    })
    await c.shot('long-' + lang + '-' + extreme[0])
    assert.ok(shape.clear && shape.crop < 2 && shape.height >= 30, JSON.stringify(shape))
  }
  await context.close()
}

await inBrowser(
  async (api) => {
    for (const lang of ['ru', 'en']) {
      for (const touch of [true, false]) {
        const group = matrix.filter(([w]) => w <= 1024 === touch)
        if (!group.length) continue
        await studioCases(api, lang, group)
        await earnedCases(api, lang, group, touch)
      }
    }
    assert.equal(reports.length, 6 * matrix.length)
    const file = requested.length ? 'subset-' + matrix.map(([w]) => w).join('-') : 'summary'
    await writeFile(api.folder + '/' + file + '.json', JSON.stringify(reports, null, 2) + '\n')
    console.log(reports.length, 'price checks · 28/35/35/39 · 31/39/41/46 · 5 × 41 = 205')
  },
  { folder: 'pricing' },
)
