import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
await inBrowser(
  async ({ open }) => {
    const { page, at, hit, find, top, shot } = await open({
      size: [844, 390],
      fixture: 'level-10',
      touch: true,
    })
    await at('world')
    const pan = () =>
      top
        .locator('.estate-canvas')
        .evaluate((el) => ({
          x: el.getBoundingClientRect().left,
          y: el.getBoundingClientRect().top,
          z: new DOMMatrixReadOnly(getComputedStyle(el).transform).a,
        }))
    const desktop = page.mouse
    const coords = async () => {
      const r = await find('manor').boundingBox()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    const first = await pan()
    const a = await coords()
    await desktop.move(a.x, a.y)
    await desktop.down()
    await desktop.move(a.x - 130, a.y, { steps: 10 })
    await desktop.up()
    await at('world')
    assert.ok((await pan()).x < first.x - 90, 'dragged past tap threshold')
    await hit('overview')
    await hit('manor')
    await at('manor')
    await hit('back')
    await at('world')
    const cdp = await page.context().newCDPSession(page)
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const point = await coords()
    await send('touchStart', [point])
    await send('touchMove', [{ ...point, x: point.x + 4 }])
    await send('touchCancel', [])
    await at('world')
    assert.deepEqual(await pan(), first)
    await send('touchStart', [point])
    await send('touchMove', [{ ...point, x: point.x + 35 }])
    await send('touchMove', [{ ...point, x: point.x + 125 }])
    await send('touchEnd', [])
    await at('world')
    assert.ok((await pan()).x > first.x + 80)
    await hit('overview')
    const hand = (dx) => [0, 1].map((id) => ({ id, x: 422 + (id * 2 - 1) * dx, y: 201 }))
    await send('touchStart', hand(84))
    await send('touchMove', hand(123))
    await send('touchMove', hand(162))
    await send('touchCancel', [])
    await at('world')
    assert.ok((await pan()).z > first.z * 1.6)
    await shot('pinch')
    await hit('overview')
    await desktop.move(400, 200)
    await desktop.wheel(0, -510)
    await page.waitForFunction(() => document.querySelector('.world.zoomed'))
    assert.ok((await pan()).z > first.z * 1.3)
    await hit('overview')
    await hit('zoom', '+')
    await hit('zoom', '-')
    assert.ok(Math.abs((await pan()).z - first.z) < 0.001)
    await hit('manor')
    await at('manor')
    await page.keyboard.press('Escape')
    await at('world')
    console.log('D · real touch, cancelled gesture, pinch, wheel, mouse drag, keyboard and stationary tap')
  },
  { folder: 'world' },
)
