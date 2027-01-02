import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'

await inBrowser(
  async ({ open }) => {
    const { page, top, at, find, hit, state } = await open({
      fixture: 'studio',
      size: [844, 390],
      touch: true,
      extra: '&clock=manual',
    })
    await at('editor')
    const initial = (await state()).display
    const draft = async () => (await state()).display.draft.value
    const counts = async () => (await draft()).stems.map(({ count }) => count)
    assert.deepEqual(await counts(), [2, 2, 1])

    // Start on a different, unlocked paper, where a stray tap would actually change the draft.
    const rack = top.locator('.swatches[data-scroll="paper"]')
    const start = await rack.evaluate((el) => {
      const strip = el.getBoundingClientRect()
      const tiles = el.querySelectorAll('button[data-act="trim"]:enabled:not(.chosen)')
      for (const tile of Array.from(tiles).reverse()) {
        const r = tile.getBoundingClientRect()
        const x = r.left + r.width / 2
        const y = r.top + r.height / 2
        if (x < strip.left + strip.width / 2 || x >= strip.right || tile.querySelector('.lock')) continue
        if (document.elementFromPoint(x, y)?.closest('button') === tile)
          return { x, y, end: strip.left + 10, left: el.scrollLeft }
      }
      throw new Error('No visible unlocked alternative on the paper shelf')
    })
    const minus = await find('minus', 'daisy.white').boundingBox()
    assert.ok(minus)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, x) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: start.y, id: 0 }],
      })
    await touch('touchStart', start.x)
    for (let i = 1; i <= 6; i++) await touch('touchMove', start.x + ((start.end - start.x) * i) / 6)
    await page.waitForFunction(
      (left) => document.querySelector('.swatches[data-scroll="paper"]').scrollLeft > left + 10,
      start.left,
      { timeout: 2000 },
    )
    assert.deepEqual(await draft(), initial.draft.value, 'panning must leave the bouquet alone')
    // No actionability wait or locator auto-scroll between lifting the finger and the next tap.
    await touch('touchEnd')
    await page.touchscreen.tap(minus.x + minus.width / 2, minus.y + minus.height / 2)
    assert.deepEqual(await counts(), [1, 2, 1], 'one minus immediately after the pan')
    assert.equal((await draft()).paper, initial.draft.value.paper, 'release must not select a paper')
    await cdp.detach()

    const input = top.locator('.name-field input')
    await input.tap()
    assert.ok(await input.evaluate((el) => document.activeElement === el))
    await input.fill('Солнечный май')
    // Let the real pointer sequence through, withholding the browser's optional click for one tap.
    await page.evaluate(() => {
      window.omitStudioClick = (event) => {
        if (!event.isTrusted || !event.detail) return
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      window.addEventListener('click', window.omitStudioClick, true)
    })
    await hit('minus', 'tulip.red')
    await page.evaluate(() => window.removeEventListener('click', window.omitStudioClick, true))
    assert.deepEqual(await counts(), [1, 1, 1], 'touch must work without a click after editing the name')
    await hit('plus', 'tulip.red')
    assert.deepEqual(await counts(), [1, 2, 1], 'native tap must not add two stems')
    const edited = await draft()
    assert.equal(edited.name, 'Солнечный май')
    await hit('leave-editor')
    await at('leave')
    await hit('keep')
    await at('display')
    await hit('resume-editor')
    await at('editor')
    assert.deepEqual(await draft(), edited)
    assert.equal(await input.inputValue(), edited.name)
    assert.deepEqual((await state()).display.entries, initial.entries)
    await page.close()
    console.log('Studio 844×390 · native pan, immediate tap, name focus, omitted click and draft return')
  },
  { folder: 'touch-studio' },
)
