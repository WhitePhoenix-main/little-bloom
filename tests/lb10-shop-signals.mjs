// Real input on the six-order fixture in the game and on the development
// counter's identical recipes. Neither driver edits a tray, guest or payment.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

const screens = [
  [568, 320],
  [844, 390],
  [1024, 768],
  [1440, 810],
]
const measurements = []
const settle = (page) =>
  page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const once = document
      .getAnimations()
      .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === 1)
    await Promise.all(once.map((a) => a.finished.catch(() => {})))
  })

// The pointer belongs to the delivered row even when it extends onto the
// guest. Probe the actual rendered hit target, not just its CSS declaration.
function inspect(host, { prefix, targets, orders }) {
  const box = (el) => el.getBoundingClientRect()
  const siblings = (selector) => [...host.querySelectorAll(selector)]
  const hit = (r) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  const overlap = (a, b) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  const issues = []
  const arrows = []
  const counts = []
  const areas = []
  let implicit = 0
  for (const card of siblings('.sb-order')) {
    const id = Number(card.dataset.id)
    const r = box(card)
    const seat = box(card.closest('.sb-seat'))
    const ready = targets.includes(id)
    const mark = box(card.querySelector('.mark'))
    const pointer = card.querySelector('.sb-deliver')
    const arrow = box(pointer)
    const label = card.getAttribute('aria-label')
    const parts = [...card.querySelectorAll('.sb-parts [data-qty]')]
    const quantities = parts.map((p) => Number(p.dataset.qty))
    const labelled = [...label.matchAll(/(\d+) × /gu)].map((m) => Number(m[1]))
    const narrow = seat.width <= 190 && card.closest('.sb-strip').dataset.size !== '1'
    const problem = (...args) => issues.push([id, ...args])
    if (JSON.stringify(quantities) !== JSON.stringify(orders[id])) problem('visible recipe', quantities)
    if (JSON.stringify(labelled) !== JSON.stringify(orders[id])) problem('accessible recipe', labelled)
    if (label !== (ready ? prefix : '') + card.title) problem('action', label)
    if (ready !== card.classList.contains('sb-match') || !!arrow.width !== ready || !!mark.width !== ready)
      problem('readiness')
    if (r.width < 35.9 || r.height < 35.9 || !card.contains(hit(r))) problem('touch', r.toJSON())
    areas.push(Math.min(r.width, r.height))
    if (ready) {
      const meter = box(card.closest('.sb-ticket').querySelector('.sb-patience'))
      if (!card.contains(hit(arrow)) || pointer.getAttribute('aria-hidden') !== 'true') problem('pointer')
      if (arrow.top < r.top || arrow.bottom > r.bottom || arrow.left < seat.left || arrow.right > meter.left)
        problem('pointer alignment', arrow.toJSON(), meter.toJSON())
      if (Math.abs(arrow.top + arrow.height / 2 - (r.top + r.height / 2)) > 1) problem('wrong row')
      if (overlap(mark, meter) > 4 || overlap(mark, arrow)) problem('marker collision')
      arrows.push(arrow.width)
    }
    const numbers = []
    for (const part of parts) {
      const number = part.querySelector('b')
      const n = box(number)
      const flower = box(part.querySelector('canvas'))
      const qty = part.dataset.qty
      if (!flower.width || number.textContent !== qty) problem('flower', qty)
      if (overlap(mark, flower) || overlap(arrow, flower)) problem('flower covered by signal', qty)
      if (!n.width) {
        implicit++
        if (!narrow || qty !== '1') problem('hidden quantity', qty)
        continue
      }
      const font = parseFloat(getComputedStyle(number).fontSize)
      if (font < 10 || number.scrollWidth > number.clientWidth + 1) problem('quantity size', qty, font)
      if (n.right > r.right + 1 || n.bottom > r.bottom + 1 || n.left < r.left || n.top < r.top - 1)
        problem('outside row', n.toJSON())
      if (overlap(mark, n) || overlap(arrow, n) || numbers.some((other) => overlap(other, n)))
        problem('quantity overlap', qty)
      const uncovered = 1 - overlap(n, flower) / (flower.width * flower.height)
      if (uncovered < 0.4) problem('obscured flower', qty, uncovered)
      numbers.push(n)
      counts.push(font)
    }
  }
  const picked = siblings('.sb-picked')
  const tray = box(host.querySelector('.sb-tray .mark'))
  if (!!tray.width !== !!targets.length) issues.push('tray state')
  for (const el of picked) {
    const m = box(el.querySelector('.mark'))
    if (!m.width || el.getAttribute('aria-pressed') !== 'true' || (tray.width && m.width >= tray.width))
      issues.push(['material', el.dataset.act])
  }
  const layout = siblings('.sb-tray,.sb-slot,.sb-well,.sb-ticket,.sb-order,.sb-bell').map((el) => {
    const r = box(el)
    return [r.x, r.y, r.width, r.height].map((x) => Math.round(x * 10))
  })
  return {
    issues,
    layout,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    cards: areas.length,
    smallest: Math.min(...areas),
    countPx: counts.length ? Math.min(...counts) : null,
    implicit,
    arrows,
    materials: picked.length,
  }
}

async function verify(open, root, lang, reduced) {
  const ctx = await open({
    lang,
    reduced,
    size: screens[0],
    fixture: 'orders',
    touch: true,
    extra: '&clock=manual',
  })
  const { page, at, top, hit, find, shot } = ctx
  const { read, assemble } = player(ctx)
  page.setDefaultTimeout(18000)
  const prefix = lang === 'ru' ? 'Отдать букет · ' : 'Give bouquet · '
  const key = lang + (reduced ? '-reduced' : '-normal')
  const view = async (size) => {
    const [width, height] = size
    await page.setViewportSize({ width, height })
    await settle(page)
  }
  const tapArrow = async (id) => {
    const rect = await find('order', id).locator('.sb-deliver').boundingBox()
    assert.ok(rect)
    await page.touchscreen.tap(rect.x + rect.width * 0.5, rect.y + rect.height * 0.5)
    await settle(page)
    assert.equal(await top.locator('.sb-order.sb-match,.sb-deliver:visible').count(), 0)
  }
  const check = async (stage, run, targets, capture = false) => {
    const orders = Object.fromEntries(
      run.guests.flatMap((g) => g.orders.map((o) => [o.id, o.bouquet.stems.map((s) => s.count)])),
    )
    const frames = []
    for (const size of screens) {
      await view(size)
      const name = [stage, key, size[0]].join('-')
      const { issues, layout, ...metrics } = await top.evaluate(inspect, { prefix, targets, orders })
      assert.deepEqual(issues, [], name + ' ' + JSON.stringify(issues))
      assert.equal(metrics.reduced, reduced)
      assert.equal(metrics.cards, Object.keys(orders).length)
      assert.equal(metrics.arrows.length, targets.length)
      const { paper, ribbon, charm } = run.tray
      assert.equal(metrics.materials, [paper, ribbon, charm].filter(Boolean).length)
      if (stage === 'queue') assert.equal(metrics.implicit > 0, size[0] <= 844)
      frames.push(layout)
      measurements.push({ name, targets, ...metrics })
      if (capture && ((lang === 'ru' && !reduced) || (lang === 'en' && reduced))) await shot(name)
    }
    return frames
  }

  await at('counter')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  const start = await read()
  assert.deepEqual(
    start.guests.map((g) => g.orders.length),
    [2, 1, 3],
  )
  const [a, , c, d, e, f] = start.guests.flatMap((g) => g.orders)
  const before = await check('queue', start, [])
  await view(screens[0])
  for (const o of [a, c, f]) {
    await hit('order', o.id)
    await at('ticket')
    const counts = await top.locator('.sb-stems b').allTextContents()
    assert.deepEqual(
      counts,
      o.bouquet.stems.map((s) => s.count + '×'),
    )
    await hit('back')
    await at('counter')
  }
  const unfinished = async () => assert.equal(await top.locator('.sb-deliver:visible').count(), 0)
  await assemble(f, { stems: unfinished, paper: unfinished })
  const ready = await read()
  const after = await check('triple', ready, [f.id], true)
  assert.deepEqual(after, before, 'Handoff cues must not change any work surface or ticket target')
  await view(screens[0])
  await hit('order', e.id)
  assert.equal((await read()).score.served, 0)
  assert.deepEqual((await read()).tray, ready.tray)
  const flash = top.locator('.sb-flash')
  assert.match(await flash.innerText(), lang === 'ru' ? /галочкой и стрелкой/ : /check mark and arrow/)
  if (!reduced) await shot('correction-' + key + '-568')
  await tapArrow(f.id)
  assert.equal((await read()).score.served, 1)

  // Matching stems and paper alone are insufficient. Changing the ribbon
  // distinguishes the first guest from the third without binding the tray.
  for (const order of [a, d]) {
    await assemble(order, { stems: unfinished, paper: unfinished })
    await check('ribbon-' + order.id, await read(), [order.id])
    await hit('discard')
    await unfinished()
  }
  await assemble(c)
  await check('single', await read(), [c.id], true)
  await view(screens[1])
  await tapArrow(c.id)
  assert.equal((await read()).score.served, 2)
  assert.deepEqual(
    (await ctx.state()).run.receipts.map((s) => s.order),
    [f.id, c.id],
  )

  // The development counter starts with three identical payable recipes
  // and a different bow. Every remaining duplicate stays eligible.
  await page.goto(root + 'qa/lb10/shop/index.html?ambiguous&lang=' + lang)
  await page.waitForFunction(() => window.ready)
  await page.evaluate(() => document.fonts.ready)
  await settle(page)
  const sample = () => page.evaluate(() => window.run)
  const stems = (await sample()).buckets.map((bucket) => bucket.id)
  const apply = async (group, id) => {
    await hit(group, id)
    await page.evaluate(() => window.tick(window.run.tray.left + 0.01))
  }
  for (const [ids, size] of [
    [[2, 4, 7], screens[3]],
    [[2, 4], screens[2]],
    [[2], screens[0]],
  ]) {
    for (const id of stems) await hit('stem', id)
    await apply('paper', 'cream')
    await apply('ribbon', 'red')
    await unfinished()
    await hit('charm', 'heart')
    await check('same-' + ids.length, await sample(), ids, ids.length === 2)
    await view(size)
    await tapArrow(ids.at(-1))
    assert.equal(await page.evaluate(() => window.check()), 4 - ids.length)
  }
  assert.deepEqual(
    (await sample()).receipts.map((s) => s.order),
    [7, 4, 2],
  )
  await page.close()
}

await inBrowser(
  async ({ open, root, folder, browser }) => {
    for (const lang of ['ru', 'en']) {
      for (const reduced of [false, true]) await verify(open, root, lang, reduced)
    }
    await writeFile(
      folder + '/measurements.json',
      JSON.stringify({ browser: browser.version(), measurements }, null, 2),
    )
    console.log(measurements.length, 'counter states with geometry, quantities and paid deliveries verified')
  },
  { folder: 'shop/signals' },
)
