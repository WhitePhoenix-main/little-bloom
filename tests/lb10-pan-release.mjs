import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { at, loaded, portable, withRelease } from './lb10-offline.mjs'

const label = process.argv[2]
assert.ok(!label || ['before', 'after'].includes(label), 'Optional label: before | after')

// Observe the real DOM. A compatibility click can be absent, or be suppressed
// after handling pointerup. Count actual screen openings even if one is replaced.
function monitor() {
  const root = document.querySelector('#bloom')
  const notice = document.querySelector('#notice')
  const view = () => {
    const rect = root.querySelector('.estate-canvas')?.getBoundingClientRect()
    return (
      rect && { x: rect.x, width: rect.width, zoomed: root.firstElementChild.classList.contains('zoomed') }
    )
  }
  let row
  const scenes = new MutationObserver((changes) => {
    for (const change of changes) {
      for (const node of change.addedNodes) {
        if (node.dataset?.page) row.opened.push(node.dataset.page)
        if (change.target === notice) row.notices.push(node.textContent)
      }
    }
  })
  for (const element of [root, notice]) scenes.observe(element, { childList: true })
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'touchend']) {
    window.addEventListener(
      type,
      (event) => {
        if (!row) return
        const action = event.target.closest?.('[data-act]')?.dataset.act
        row.events.push({
          type,
          action,
          device: event.pointerType,
          id: event.pointerId,
          ms: Math.round(performance.now() - row.start),
          view: type === 'pointerdown' ? view() : undefined,
        })
      },
      { capture: true, passive: true },
    )
  }
  return {
    begin(name) {
      row = { name, start: performance.now(), before: view(), events: [], opened: [], notices: [] }
      return row.before
    },
    async read() {
      // Only after the last input, include the next paint and compatibility events.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return { ...row, after: view(), stack: [...root.children].map((e) => e.dataset.page) }
    },
  }
}

await withRelease('pan-release' + (label ? '/' + label : ''), async ({ create, dir, report }) => {
  const page = await create({
    offline: true,
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) report.errors.push(r.url())
  })
  await page.goto(pathToFileURL(portable).href)
  await loaded(page)
  await at(page, 'world')
  const cdp = await page.context().newCDPSession(page)
  const trace = await page.evaluateHandle(monitor)
  const rows = (report.steps = [])
  const begin = (name) => trace.evaluate((t, n) => t.begin(n), name)
  const end = async (target = 'world') => {
    const row = await trace.evaluate((t) => t.read())
    rows.push(row)
    const screens = target === 'world' ? [] : [target]
    assert.deepEqual(row.notices, [], row.name + ' activated a locked landmark')
    assert.deepEqual(row.opened, screens, row.name + ' must open each expected dialog exactly once')
    assert.deepEqual(row.stack, ['world', ...screens], row.name)
    return row
  }
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  const button = (action) => page.locator('#bloom>.world [data-act="' + action + '"]').first()
  const back = page.locator('#bloom>.screen:last-child [data-act="back"]').first()
  const checkPress = (row, action, device = 'touch') => {
    const events = row.events.filter((e) => e.action === action && e.type.startsWith('pointer'))
    assert.deepEqual(
      events.map((e) => e.type),
      ['pointerdown', 'pointerup'],
      row.name,
    )
    assert.ok(
      events.every((e) => e.device === device && e.id === events[0].id),
      row.name,
    )
    return events[0]
  }
  const pan = async (dir, action, [x, y] = [412, 200]) => {
    const target = button(action)
    await begin('pan ' + (dir < 0 ? 'left' : 'right') + ' then ' + action)
    await touch('touchStart', [x, y])
    for (const dx of [35, 78, 129]) await touch('touchMove', [x + dir * dx, y])
    await touch('touchEnd')
    // Critical order: no wait, screenshot, query or extra gesture between these two calls.
    await target.tap()
    const row = await end(action === 'overview' ? 'world' : action)
    const down = checkPress(row, action)
    assert.ok((down.view.x - row.before.x) * dir > 70, row.name + ' did not move the camera')
    assert.equal(down.view.zoomed, true)
    assert.equal(row.events.filter((e) => e.type === 'pointerdown').length, 2)
    row.releaseToTapMs = down.ms - row.events.find((e) => e.type === 'touchend').ms
    return row
  }
  const manor = () =>
    button('manor').evaluate((el) => {
      const r = el.getBoundingClientRect()
      const x = Math.round(r.x + r.width / 2)
      const y = Math.round(r.y + r.height / 2)
      if (!el.contains(document.elementFromPoint(x, y))) throw Error('Manor is not under the contact')
      return [x, y]
    })
  try {
    const { before: origin } = await pan(-1, 'settings')
    await back.tap()
    await at(page, 'world')
    // Recenter before the opposite pan so its release leaves Overview visible.
    await button('overview').click()
    const reset = await pan(1, 'overview')
    assert.ok(Math.abs(reset.after.x - origin.x) < 1)
    assert.equal(reset.after.zoomed, false)

    for (const device of ['mouse', 'touch']) {
      const method = device === 'mouse' ? 'click' : 'tap'
      await begin(device + ' settings')
      await button('settings')[method]()
      checkPress(await end('settings'), 'settings', device)
      await back[method]()
      await at(page, 'world')
    }

    // Exercise an actual clickable landmark, including a no-movement cancel
    // and a second contact. Neither may enter the manor or open any other view.
    const [x, y] = await manor()
    await begin('cancel on manor')
    await touch('touchStart', [x, y])
    await touch('touchCancel')
    const cancelled = await end()
    assert.equal(cancelled.events[0].action, 'manor')
    assert.ok(cancelled.events.some((e) => e.type === 'pointercancel'))
    assert.deepEqual(cancelled.before, cancelled.after)

    await begin('pinch on manor')
    await touch('touchStart', [x, y], [x + 130, y])
    await touch('touchMove', [x - 22, y], [x + 152, y])
    await touch('touchEnd')
    const pinch = await end()
    assert.equal(pinch.events[0].action, 'manor')
    assert.equal(pinch.events.filter((e) => e.type === 'pointerdown').length, 2)
    assert.ok(pinch.after.width > pinch.before.width * 1.15)
    await button('overview').tap()

    const story = await pan(-1, 'prepare', await manor())
    assert.equal(story.events[0].action, 'manor')
    assert.ok(await page.locator('.prepare [data-act="launch"][data-id="1.0"]').isVisible())
    await back.tap()
    await at(page, 'world')
    console.log('Offline touch map ·', rows.length, 'single-interaction checks passed')
  } catch (error) {
    await page.screenshot({ path: dir + '/failure.png' }).catch(() => {})
    throw error
  } finally {
    await trace.dispose()
    await cdp.detach()
  }
})
