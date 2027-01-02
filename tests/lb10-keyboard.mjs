// Real keys on index.html. No direct focus(), pointer events or calls to UI actions.
// The dev clock advances the time taken by wrapping and tying the first order.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const report = { checkpoints: {}, cycles: {}, selection: {}, audio: [], handoffs: {}, held: {} }

// Playwright marks successive down events without an up event as repeats.
async function heldKey(page, key, read) {
  const states = []
  try {
    for (let i = 0; i < 4; i++) {
      await page.keyboard.down(key)
      states.push(await read())
    }
  } finally {
    await page.keyboard.up(key)
  }
  report.held[key] = states
  assert.deepEqual(states.slice(1), Array(3).fill(states[0]), 'Auto-repeat changed the game on ' + key)
  return states[0]
}

function keys(ctx) {
  const { page, top, at, shot } = ctx
  const press = async (key) => page.keyboard.press(key)
  const focused = (target = '') =>
    page.evaluate((target) => {
      const active = document.activeElement
      const host = document.querySelector('#bloom>.screen:last-child')
      const r = active.getBoundingClientRect()
      const style = getComputedStyle(active)
      const center = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      const parent = active.closest('.swatches,.panel-body')
      const viewport = parent?.getBoundingClientRect()
      const crop = Math.max(
        0,
        Math.max(viewport?.left ?? 0, 0) - r.left,
        r.right - Math.min(viewport?.right ?? innerWidth, innerWidth),
        Math.max(viewport?.top ?? 0, 0) - r.top,
        r.bottom - Math.min(viewport?.bottom ?? innerHeight, innerHeight),
      )
      const box = [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10)
      const index = [...host.querySelectorAll('button,input,[tabindex="0"]')].indexOf(active)
      return {
        page: host.dataset.page,
        index,
        action: active.dataset.act || active.tagName,
        id: active.dataset.id,
        css: active.className,
        name: active.getAttribute('aria-label') || active.innerText?.trim().slice(0, 100),
        match: !!target && active.matches(target),
        inTop: host.contains(active) && !active.closest('[inert]'),
        focusRing:
          active.matches(':focus-visible') &&
          (parseFloat(style.outlineWidth) > 0 ||
            (!!active.closest('.name-field:focus-within') &&
              getComputedStyle(active.closest('.name-field')).boxShadow !== 'none')),
        box,
        centerVisible: !!center && active.contains(center),
        clipped: crop > 1,
        crop: Math.round(crop * 10) / 10,
      }
    }, target)

  async function tab(reverse = false, target = '') {
    await press(reverse ? 'Shift+Tab' : 'Tab')
    let f = await focused(target)
    // Let Chrome reveal controls inside horizontal material strips.
    if (f.clipped || !f.centerVisible) {
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      f = await focused(target)
    }
    assert.ok(f.inTop && f.index >= 0, 'Tab left the active screen ' + JSON.stringify(f))
    return f
  }
  async function to(selector, reverse = false) {
    await top.locator(selector).first().waitFor({ state: 'attached' })
    let f = await focused(selector)
    const seen = new Set()
    while (!f.match || !f.inTop) {
      f = await tab(reverse, selector)
      assert.ok(!seen.has(f.index), 'Tab cannot reach ' + selector + ' on ' + f.page)
      seen.add(f.index)
    }
    assert.ok(f.name && f.focusRing, 'Needs a name and a visible focus style ' + JSON.stringify(f))
    return f
  }
  async function tap(action, id, key = 'Enter', reverse = false) {
    await to('[data-act="' + action + '"]' + (id === undefined ? '' : '[data-id="' + id + '"]'), reverse)
    await press(key)
  }
  async function mark(name, save = false) {
    const state = await focused()
    report.checkpoints[name] = state
    if (save) await shot(name)
    return state
  }
  async function esc(page) {
    await press('Escape')
    await at(page)
  }
  async function cycle(name) {
    const first = await tab()
    const items = [first]
    let captured = false
    for (let i = 0; i < 100; i++) {
      let current = await tab()
      if (current.clipped && name === 'editor') {
        await page.waitForTimeout(300)
        current = await focused()
      }
      if (current.action === 'trim' && current.id === 'paper.wine' && !current.clipped)
        await mark('wine', true)
      if ((!current.centerVisible || current.clipped) && !captured) {
        await mark(name + '-covered', true)
        captured = true
      }
      if (current.index === first.index) break
      items.push(current)
    }
    assert.ok(items.length <= 100, 'Tab did not cycle on ' + name)
    assert.equal((await tab(true)).index, items.at(-1).index, 'Reverse Tab failed on ' + name)
    report.cycles[name] = {
      count: items.length,
      order: items.map((i) => [i.action, i.id]),
      hidden: items.filter((i) => !i.centerVisible),
      clipped: items.filter((i) => i.clipped).map((i) => [i.action, i.id, i.crop]),
      noRing: items.filter((i) => !i.focusRing),
      unnamed: items.filter((i) => !i.name),
    }
    assert.ok(!report.cycles[name].unnamed.length, 'Unnamed button on ' + name)
    assert.ok(!report.cycles[name].hidden.length, 'Hidden keyboard target on ' + name)
    assert.ok(!report.cycles[name].noRing.length, 'No visible keyboard focus style on ' + name)
    if (name === 'editor') {
      const trims = items.filter((i) => i.action === 'trim')
      for (const id of ['paper.wine', 'paper.signature', 'ribbon.white', 'charm.emblem'])
        assert.ok(
          trims.some((i) => i.id === id),
          'Tab skipped ' + id,
        )
      assert.deepEqual(
        trims.filter((i) => i.clipped).map((i) => [i.id, i.crop]),
        [],
        'The focused material must fit the strip after scrolling',
      )
    }
    if (name === 'intro') assert.equal(first.action, 'prepare')
  }
  async function selection(name) {
    report.selection[name] = await top
      .locator('.chosen,.picked,.accent .flower-art,[aria-pressed=true]')
      .evaluateAll((items) =>
        items
          .filter((el) => el.matches('button'))
          .map((el) => [el.dataset.act, el.dataset.id, el.getAttribute('aria-pressed')]),
      )
    assert.ok(
      report.selection[name].length && report.selection[name].every(([, , state]) => state === 'true'),
      name + ' choices',
    )
  }
  return { press, tab, to, tap, mark, esc, cycle, selection }
}

async function order(open, reduced) {
  const ctx = await open({ size: [844, 390], lang: 'ru', touch: false, extra: '&clock=manual', reduced })
  const { page, at, top } = ctx
  const { read, tick } = player(ctx)
  const { press, to, tap, mark, esc, cycle, selection } = keys(ctx)
  const audio = await page.context().newCDPSession(page)
  for (const name of ['WebAudio.contextCreated', 'WebAudio.contextChanged'])
    audio.on(name, ({ context }) => report.audio.push(context.contextState))
  await audio.send('WebAudio.enable')
  await at('world')
  await cycle('intro')
  await to('.play-flag [data-act="prepare"]', true)
  await mark('start', true)
  await press('Enter')
  await at('prepare')
  await tap('launch', undefined, 'Space')
  await at('counter')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await ctx.find('order').first().waitFor()
  if (!reduced) await page.waitForTimeout(320)
  const run = await read()
  const guest = run.guests[0]
  const order = guest.orders[0]
  const b = order.bouquet
  await cycle('shop')
  await to('[data-act="order"]')
  await mark('order', true)
  await press('Enter')
  await at('ticket')
  assert.equal(await top.getAttribute('aria-modal'), 'true')
  await cycle('ticket')
  await mark('ticket-close', true)
  await esc('counter')
  const ticket = await mark('after-ticket')
  assert.ok(ticket.action === 'order' && ticket.id === String(order.id) && ticket.focusRing)
  for (const id of b.bySlot) {
    await to('[data-act="stem"][data-id="' + id + '"]')
    await mark('stem', true)
    await press('Space')
  }
  assert.deepEqual((await read()).tray.stems, b.bySlot)
  assert.equal(await heldKey(page, 'Escape', () => top.getAttribute('data-page')), 'pause')
  await cycle('pause')
  await tap('ask-exit')
  await at('confirmExit')
  await cycle('confirm-exit')
  await esc('pause')
  assert.equal((await mark('after-cancel-exit')).action, 'ask-exit')
  await esc('counter')
  assert.equal((await mark('after-pause')).action, 'stem')
  assert.deepEqual((await read()).tray.stems, b.bySlot)
  for (const group of ['paper', 'ribbon', 'charm']) {
    if (!b[group]) continue
    await tap(group, b[group])
    const tray = (await read()).tray
    assert.equal(tray[group], b[group])
    if (tray.job) await tick(tray.left + 0.01)
  }
  await selection('shop')
  await to('[data-act="guest"][data-id="' + guest.id + '"]', true)
  await mark('handoff', true)
  // Observe the synchronous change of seats before even a short hold can end.
  await page.evaluate(() => {
    document.addEventListener(
      'click',
      () => {
        const departing = document.querySelector('.sb-farewell')
        const incoming = document.querySelector('.sb-seat[data-seat]')
        const flight = document.querySelector('.sb-flight')?.getAnimations()[0]
        window.handoffProbe = {
          original: departing?.querySelector('[data-friend]')?.dataset.friend,
          opacity: departing && getComputedStyle(departing).opacity,
          replacement: incoming && getComputedStyle(incoming).visibility,
          keyframes: flight?.effect.getKeyframes().length,
          duration: flight?.effect.getTiming().duration,
        }
      },
      { once: true },
    )
  })
  await press('Enter')
  const snapshot = await page.evaluate(() => window.handoffProbe)
  report.handoffs[reduced ? 'reduced' : 'animated'] = snapshot
  assert.equal(snapshot.original, guest.friend)
  assert.equal(snapshot.opacity, '1')
  assert.equal(snapshot.replacement, 'hidden')
  assert.equal(snapshot.keyframes === 2, reduced)
  const after = await read()
  assert.equal(after.score.served, 1)
  assert.equal(after.score.errors, 0)
  const next = await mark(reduced ? 'after-handoff' : 'animated-handoff', true)
  assert.ok(['order', 'stem'].includes(next.action) && next.focusRing && next.centerVisible)
  await press('Enter')
  await esc('pause')
  await esc('counter')
  await top.locator('.sb-flight').waitFor({ state: 'detached' })
  await ctx.find('guest').first().waitFor()
  const settled = await read()
  assert.equal(settled.score.served, 1)
  assert.equal(settled.score.revenue, after.score.revenue)
  assert.equal(settled.score.sales, after.score.sales)
  assert.equal(settled.score.errors, after.score.errors)
  assert.equal(await top.locator('.sb-farewell').count(), 0)
  await esc('pause')
  await tap('ask-exit')
  await at('confirmExit')
  await tap('abandon')
  await at('world')
  assert.ok(!(await ctx.state()).run)
  await audio.detach()
  await page.close()
  console.log('Keyboard order served, pause and exit confirmed')
}

async function browsing(open) {
  const ctx = await open({
    size: [568, 320],
    lang: 'ru',
    fixture: 'orders',
    touch: false,
    extra: '&clock=manual',
  })
  const { page, at, top, find } = ctx
  const { press, to, tap, esc, cycle, mark } = keys(ctx)
  const { read, tick } = player(ctx)
  await at('counter')
  assert.equal(await find('order').count(), 6)
  await cycle('queue')
  const paper = top.locator('[data-shelf="paper"] .sb-pager span')
  const first = await paper.textContent()
  await tap('nextMaterial', 'paper', 'Space')
  assert.notEqual(await paper.textContent(), first)
  const material = await mark('after-shelf', true)
  assert.ok(material.action === 'nextMaterial' && material.id === 'paper' && material.focusRing)
  await tap('prevMaterial', 'paper')
  assert.equal(await paper.textContent(), first)
  assert.equal((await mark('after-prev-shelf')).action, 'prevMaterial')
  await to('[data-act="order"]')
  await press('Enter')
  await at('ticket')
  await cycle('several-orders')
  const next = await to('.sb-browse.sb-right')
  await press('Enter')
  await at('ticket')
  assert.equal(await page.evaluate(() => window.bloom.top.id), next.id)
  const nextTicket = await mark('after-browse', true)
  assert.ok(nextTicket.focusRing && nextTicket.css.includes('sb-right'))
  await press('Enter')
  assert.equal(await page.evaluate(() => window.bloom.top.id), nextTicket.id)
  await to('.sb-browse.sb-left')
  await press('Space')
  const prevTicket = await mark('after-prev-browse')
  assert.ok(prevTicket.focusRing && prevTicket.css.includes('sb-left'))
  await esc('counter')
  await mark('after-queue')
  // The first guest has two cards. The first handoff replaces the card strip,
  // the second removes the guest, leaving a different guest in the queue.
  const firstGuest = (await read()).guests[0]
  for (const order of firstGuest.orders) {
    for (const id of order.bouquet.bySlot) {
      const current = await read()
      const bucket = current.buckets.find((b) => b.id === id)
      if (!bucket.stock) await tick(bucket.left + 0.01)
      await tap('stem', id, 'Space')
      assert.equal((await read()).tray.stems.length, current.tray.stems.length + 1)
    }
    for (const group of ['paper', 'ribbon']) {
      const id = order.bouquet[group]
      if (!(await find(group, id).count())) await tap('nextMaterial', group)
      await tap(group, id)
      const tray = (await read()).tray
      assert.equal(tray[group], id)
      if (tray.job) await tick(tray.left + 0.01)
    }
    await tap('order', order.id)
    const remaining = await read()
    const focus = await mark('after-card-' + order.id)
    assert.ok(focus.focusRing && focus.centerVisible)
    assert.equal(focus.id, String(remaining.guests[0].orders[0].id))
    assert.equal(focus.action, 'order')
  }
  assert.equal((await read()).score.served, 2)
  assert.equal((await read()).score.errors, 0)
  await page.close()
  console.log('Six cards, shelf paging and ticket paging confirmed')
}

async function catalogue(open) {
  const ctx = await open({ size: [1024, 768], lang: 'en', touch: false, fixture: 'level-75' })
  const { page, at, top, state } = ctx
  const { press, to, tap, mark, esc, cycle, selection } = keys(ctx)
  await at('world')
  const transform = () => top.locator('.estate-canvas').evaluate((el) => el.style.transform)
  const overview = await transform()
  await to('.play-flag [data-act="pavilion"]', true)
  await press('=')
  const zoom = await transform()
  assert.notEqual(zoom, overview)
  await press('ArrowRight')
  assert.notEqual(await transform(), zoom)
  await esc('world')
  await page.locator('.world:not(.zoomed)').waitFor()
  await tap('map', undefined, 'Enter', true)
  await at('map')
  await tap('zone', 0)
  await at('world')
  await page.locator('.world.zoomed').waitFor()
  await cycle('zoomed-map')
  await esc('world')
  await page.locator('.world:not(.zoomed)').waitFor()
  await esc('settings')
  await cycle('settings')
  await esc('world')
  await to('.estate-shortcuts [data-act="garden"]', true)
  await press('Space')
  await at('garden')
  await tap('album')
  await at('album')
  await tap('catalogue')
  await at('colors')
  await cycle('catalogue')
  await mark('catalogue-open')
  await tap('species', 1)
  await tap('color', 'tulip.red', 'Space')
  await mark('colour', true)
  await selection('catalogue')
  await tap('color', 'tulip.legend')
  await at('recipe')
  await esc('colors')
  await mark('after-recipe')
  await esc('album')
  await mark('after-catalogue')
  await esc('garden')
  await esc('world')
  await to('.play-flag [data-act="pavilion"]', true)
  await press('Enter')
  await at('pavilion')
  await tap('display')
  await at('display')
  await tap('new-design')
  await at('editor')
  await to('button.all[data-act="flowers"]')
  const all = await mark('all-flowers')
  await press('Enter')
  await at('colors')
  await esc('editor')
  const restored = await mark('after-all-flowers', true)
  assert.equal(restored.index, all.index)
  assert.ok(restored.focusRing && restored.css.includes('all'))
  await to('button.all[data-act="flowers"]')
  await press('Enter')
  await at('colors')
  await tap('species', 0)
  await tap('color', 'daisy.white')
  await tap('choose', 'daisy.white', 'Space', true)
  await at('editor')
  assert.equal((await state()).display.draft.value.main, 'daisy.white')
  await to('.name-field input')
  await page.keyboard.type('Moonleaf')
  await mark('input', true)
  await esc('editor')
  assert.equal((await mark('after-input')).action, 'commit')
  assert.equal(await top.locator('input').inputValue(), 'Moonleaf')
  const count = () => top.locator('.stepper b').first().textContent()
  await to('[data-act="plus"]', true)
  assert.equal(await heldKey(page, 'Enter', count), '2')
  await tap('minus', 'daisy.white', 'Space', true)
  assert.equal(await count(), '1')
  await cycle('editor')
  await tap('shape', 'classic')
  await tap('trim', 'paper.cream')
  await selection('editor')
  await mark('trim', true)
  await esc('leave')
  await cycle('draft')
  await esc('editor')
  await mark('after-draft')
  await tap('leave-editor')
  await at('leave')
  await tap('keep')
  await at('display')
  assert.equal((await state()).display.draft.value.name, 'Moonleaf')
  await esc('pavilion')
  await esc('world')
  await page.close()
  console.log('Keyboard catalogue, recipe, draft and map exit confirmed')
}

async function adBreak(open) {
  const { mockDelayMs, fountainSun } = balance.bloom.ads
  const ctx = await open({
    size: [844, 390],
    lang: 'ru',
    fixture: 'level-9',
    touch: false,
    extra: '&ads=duplicate',
    before: (page) => page.clock.install(),
  })
  const { page, at, ready, state, top } = ctx
  const { press, tap, to, mark, esc } = keys(ctx)
  await at('world')
  await tap('garden')
  await at('garden')
  await tap('fountain')
  await at('fountain')
  const before = await state()
  const button = await to('[data-act="ad-fountain"]')
  const overlay = page.locator('#ad-break')
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(new Date(now + 2500))
  await press('Enter')
  await page.clock.runFor(90)
  assert.equal(await overlay.isVisible(), true)
  for (const key of ['Tab', 'Shift+Tab', 'Escape', 'Space', 'Enter']) {
    await press(key)
    assert.equal(await top.getAttribute('data-page'), 'fountain')
    assert.equal(await overlay.isVisible(), true)
    assert.ok(await overlay.evaluate((el) => document.activeElement === el))
    assert.ok(
      await page.evaluate(() => document.hasFocus() && window.bloom.busy && window.bloom.root.inert),
      'Keyboard escaped the test ad on ' + key,
    )
  }
  const pending = await state()
  assert.equal(pending.ads.serial, before.ads.serial + 1)
  assert.equal(pending.sun, before.sun)
  await page.clock.fastForward(mockDelayMs + 20)
  await page.clock.resume()
  await ready()
  assert.equal(await overlay.isVisible(), false)
  const after = await state()
  assert.equal(after.sun, before.sun + fountainSun)
  assert.equal(after.ads.serial, pending.ads.serial)
  assert.equal(after.ads.credited, pending.ads.serial)
  const restored = await mark('after-video', true)
  assert.equal(restored.action, button.action)
  assert.ok(restored.focusRing && restored.centerVisible)
  await esc('garden')
  await esc('world')
  await page.close()
  console.log('Keyboard test ad contained focus, paid once and restored its button')
}

await inBrowser(
  async ({ open, folder }) => {
    try {
      await order(open, false)
      await order(open, true)
      await catalogue(open)
      await browsing(open)
      await adBreak(open)
    } finally {
      await writeFile(folder + '/results.json', JSON.stringify(report, null, 2) + '\n')
    }
  },
  { folder: 'keyboard' },
)
