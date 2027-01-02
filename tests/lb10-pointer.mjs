import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'

// Real Chromium input on the running game. Only the compatibility click
// shape, unavailable APIs and a suspended audio device are simulated.
const extra = '&clock=manual'
const before = (page) =>
  page.addInitScript(() => {
    delete HTMLElement.prototype.inert
    const log = (window.pointerLog = { mode: 'native', clicks: [], audio: [], last: null })
    for (const type of ['pointerdown', 'pointerup']) {
      window.addEventListener(
        type,
        (e) => {
          if (e.isTrusted) log.last = { type, id: e.pointerId, source: e.pointerType }
        },
        true,
      )
    }
    Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' })
    AudioContext.prototype.resume = function () {
      log.audio.push(log.last?.type + '-' + log.last?.source)
      return Promise.resolve()
    }
    window.addEventListener(
      'click',
      (e) => {
        if (!e.isTrusted || !e.detail || log.mode === 'native') return
        e.stopImmediatePropagation()
        e.preventDefault()
        const mode = log.mode
        const init = {
          bubbles: true,
          cancelable: true,
          detail: e.detail,
          clientX: e.clientX,
          clientY: e.clientY,
        }
        if (mode === 'omit') return
        const replacement =
          mode === 'legacy'
            ? new MouseEvent('click', init)
            : new PointerEvent('click', { ...init, pointerType: 'mouse', pointerId: log.last.id + 90 })
        const accepted = e.target.dispatchEvent(replacement)
        log.clicks.push({ mode, accepted, id: 'pointerId' in replacement, source: log.last.source })
      },
      true,
    )
  })
const mode = (page, m) => page.evaluate((m) => (window.pointerLog.mode = m), m)
const clicks = (page) => page.evaluate(() => window.pointerLog.clicks)
async function center(el) {
  const box = await el.boundingBox()
  return [box.x + box.width / 2, box.y + box.height / 2]
}
async function world(open) {
  const { page, find, at, hit, top } = await open({ size: [844, 390], before, extra })
  await at('world')
  assert.deepEqual(
    await page.evaluate(() => [
      'inert' in HTMLElement.prototype,
      document.querySelector('#bloom').hasAttribute('inert'),
    ]),
    [false, false],
  )
  await mode(page, 'legacy')
  await hit('settings')
  await at('settings')
  const audio = await page.evaluate(() => window.pointerLog.audio)
  assert.ok(audio.includes('pointerup-touch'), JSON.stringify(audio))
  assert.equal(await page.locator('#bloom>.world[inert]').count(), 1)
  await page.keyboard.press('Tab')
  assert.ok(await top.evaluate((el) => el.contains(document.activeElement)))
  await page.keyboard.press('Escape')
  await at('world')
  const gear = find('settings')
  // An interrupted contact must not activate Settings on a MouseEvent
  // or a compatibility PointerEvent that claims a different device.
  const cdp = await page.context().newCDPSession(page)
  for (const type of ['legacy', 'wrong-id']) {
    await mode(page, type)
    const [x, y] = await center(gear)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] })
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await at('world')
    assert.deepEqual((await clicks(page)).at(-1), {
      mode: type,
      accepted: false,
      id: type !== 'legacy',
      source: 'touch',
    })
    await mode(page, 'legacy')
    await gear.click()
    await at('settings')
    assert.deepEqual((await clicks(page)).at(-1), {
      mode: 'legacy',
      accepted: true,
      id: false,
      source: 'mouse',
    })
    await page.keyboard.press('Escape')
    await at('world')
  }
  await mode(page, 'native')
  await hit('zoom', '+')
  const viewport = page.locator('.estate-viewport')
  const transform = () => page.locator('.estate-canvas').evaluate((el) => el.style.transform)
  const origin = await transform()
  const start = [320, 170]
  await viewport.evaluate((host) => {
    window.mapEvents = []
    for (const type of ['pointerdown', 'pointerup', 'pointermove'])
      host.addEventListener(type, (e) => window.mapEvents.push([type, e.buttons]))
  })
  // Jump directly to a sibling HUD button before the drag threshold.
  await page.mouse.move(...start)
  await page.mouse.down()
  await page.mouse.move(...(await center(gear)))
  await page.mouse.up()
  await page.mouse.move(400, 180)
  const events = await page.evaluate(() => window.mapEvents)
  assert.ok(
    events.some(([type]) => type === 'pointerdown') && !events.some(([type]) => type === 'pointerup'),
    JSON.stringify(events),
  )
  assert.deepEqual(events.at(-1), ['pointermove', 0])
  assert.equal(await transform(), origin, 'hover moved an abandoned map drag')
  await viewport.evaluate((el) => {
    el.setPointerCapture = () => {
      throw new DOMException('Inactive', 'NotFoundError')
    }
  })
  const pan = async () => {
    await page.mouse.move(...start)
    await page.mouse.down()
    await page.mouse.move(400, 180, { steps: 3 })
    await page.mouse.up()
  }
  await pan()
  assert.equal(await transform(), origin, 'capture rejection did not end the gesture')
  await viewport.evaluate((el) => delete el.setPointerCapture)
  await pan()
  assert.notEqual(await transform(), origin, 'fresh map drag must work')
  await page.close()
  console.log(
    'Map · inert reflection absent, non-mouse audio retry, blur, pointer release outside and capture fallback',
  )
}
async function shop(open) {
  const g = await open({ size: [1024, 768], fixture: 'orders', before, extra })
  const { page, at, find } = g
  await at('counter')
  const [a, b] = (await g.state()).run.guests[0].orders[0].bouquet.bySlot
  const undo = find('undo')
  const stems = () => page.evaluate(() => window.bloom.p.run.tray.stems)
  async function fill() {
    await mode(page, 'native')
    await page.evaluate(() => window.stepBloom(8))
    await find('stem', a).click()
    await find('stem', b).click()
    assert.deepEqual(await stems(), [a, b])
  }
  for (const type of ['legacy', 'wrong-id', 'native']) {
    await fill()
    await mode(page, type)
    const beforeCount = (await clicks(page)).length
    await undo.tap()
    assert.deepEqual(await stems(), [a], type + ' touch should issue one undo')
    if (type !== 'native') {
      const issued = (await clicks(page)).slice(beforeCount)
      assert.deepEqual(issued, [{ mode: type, accepted: false, id: type !== 'legacy', source: 'touch' }])
    }
    await mode(page, 'legacy')
    await undo.click()
    assert.deepEqual(await stems(), [], 'the next real mouse press must work without pointerId')
    assert.deepEqual((await clicks(page)).at(-1), {
      mode: 'legacy',
      accepted: true,
      id: false,
      source: 'mouse',
    })
  }
  for (const key of ['Enter', 'Space', 'detail-zero', 'mouse']) {
    await fill()
    await mode(page, 'omit')
    await undo.tap()
    assert.deepEqual(await stems(), [a])
    await mode(page, 'legacy')
    if (key === 'detail-zero') await undo.evaluate((el) => el.click())
    else if (key === 'mouse') await undo.click()
    else await undo.press(key)
    assert.deepEqual(await stems(), [], key + ' after a tap without compatibility click')
  }
  await fill()
  await undo.evaluate((el) => {
    el.setPointerCapture = () => {
      throw new DOMException('Inactive', 'NotFoundError')
    }
  })
  await undo.tap()
  assert.deepEqual(await stems(), [a], 'capture failure should leave native click available')
  await undo.evaluate((el) => delete el.setPointerCapture)
  await undo.click()
  assert.deepEqual(await stems(), [])
  await page.close()
  console.log(
    'Shop · one undo on touch with native or emulated clicks, fresh mouse, Enter, Space, detail 0 and capture fallback',
  )
}
await inBrowser(
  async ({ open }) => {
    await world(open)
    await shop(open)
  },
  { folder: 'pointer' },
)
