import assert from 'node:assert/strict'
import { inBrowser, sizes } from './lb10-browser.mjs'
const shapes = ['classic', 'cloud', 'waterfall', 'crown']
const variety = 'daisy.coral'
await inBrowser(
  async ({ open }) => {
    for (const size of sizes) {
      for (const lang of ['ru', 'en']) {
        const key = lang + '-' + size.join('x')
        const ctx = await open({
          size,
          lang,
          fixture: 'studio',
          reduced: !(size[0] === 1440 && lang === 'ru'),
        })
        const { page, top, state, at, hit, shot, find, reload, audit } = ctx
        const draft = async () => (await state()).display.draft.value
        const capture = async (name, delay = 70) => {
          await at(name)
          await audit(name, true)
          await shot(name + '-' + key, delay)
        }
        await capture('editor', 410)
        assert.equal(await top.locator('.price .currency').innerText(), '35')
        assert.deepEqual((await draft()).bySlot, [
          'lavender.violet',
          'tulip.red',
          'tulip.red',
          'daisy.white',
          'daisy.white',
        ])
        for (const shape of shapes) {
          await hit('shape', shape)
          assert.equal((await draft()).shape, shape)
        }
        await hit('shape', 'cloud')
        if (size[0] === 844) {
          await page.setViewportSize({ width: 390, height: 844 })
          await page.locator('#rotate[open]').waitFor()
          assert.equal(await page.locator('#bloom').evaluate((el) => el.inert), true)
          await shot('portrait-' + key)
          await page.setViewportSize({ width: 844, height: 390 })
          await page.locator('#rotate').waitFor({ state: 'hidden' })
          assert.equal((await draft()).shape, 'cloud')
        }
        await hit('flowers', '')
        await capture('colors')
        assert.equal(await find('species').count(), 9)
        assert.equal(await find('color').count(), 13)
        await hit('color', 'daisy.pink')
        await hit('choose')
        assert.deepEqual((await draft()).stems[0], { id: 'daisy.pink', count: 2 })
        await hit('flowers', 'daisy.pink')
        await hit('color', 'daisy.white')
        await page.keyboard.press('Escape')
        assert.equal((await draft()).stems[0].id, 'daisy.pink')
        await hit('flowers', 'daisy.pink')
        await hit('species', 7)
        await audit('chrysanthemum', true)
        await hit('color', 'chrysanthemum.legend')
        await at('recipe')
        await audit('mutation', true)
        const parent = find('parent')
          .filter({ has: page.locator('.lock') })
          .first()
        assert.ok(await parent.count())
        await parent.click()
        assert.equal(await page.locator('.screen.recipe').count(), 2)
        await page.keyboard.press('Escape')
        assert.equal(await page.locator('.screen.recipe').count(), 1)
        await page.keyboard.press('Escape')
        await at('colors')
        assert.equal(await find('species', '7').evaluate((el) => el.classList.contains('picked')), true)
        await hit('species', 0)
        await hit('color', variety)
        await capture('recipe')
        assert.equal(await find('parent', 'daisy.peach').locator('.mark').count(), 1)
        assert.equal(await find('parent', 'tulip.red').locator('.mark').count(), 1)
        assert.match(await top.locator('.recipe-meta').innerText(), /3[\s\S]+5 /)
        const wallet = (await state()).sun
        await hit('to-house')
        await capture('greenhouse')
        assert.equal((await state()).sun, wallet)
        await find('plant').dblclick()
        assert.equal((await state()).sun, wallet - 3)
        assert.equal((await state()).garden.pots.length, 1)
        await reload()
        await at('greenhouse')
        assert.equal((await state()).garden.pots[0].left, 5)
        const checkGrowth = async (label) => {
          const fits = await find('pot', 0).evaluate((pot) => {
            const flower = pot.querySelector('canvas').getBoundingClientRect()
            const clay = pot.querySelector('.clay-pot').getBoundingClientRect()
            const text = pot.querySelector('span').getBoundingClientRect()
            return (
              flower.top >= pot.getBoundingClientRect().top - 1 &&
              flower.bottom > clay.top &&
              flower.bottom < text.top
            )
          })
          assert.ok(fits, 'Flower must sit in the pot above the label · ' + key + ' · ' + label)
          if (size[0] === 844) await shot(label + '-' + key)
        }
        await checkGrowth('planted')
        await hit('quicken', 1)
        await hit('quicken', 1)
        await checkGrowth('ready')
        await hit('harvest')
        await at('crop')
        await hit('return-draft')
        await at('colors')
        assert.equal((await draft()).stems[0].id, 'daisy.pink')
        assert.equal((await state()).display.entries.length, 0)
        await hit('choose', variety)
        await at('editor')
        assert.deepEqual((await draft()).stems[0], { id: variety, count: 2 })
        await shot('return-' + key, 400)
        await hit('commit')
        await at('display')
        await audit('display')
        const id = (await state()).display.featured
        assert.ok(id)
        await reload()
        await hit('edit', id)
        await top.locator('input').fill('<img src=x onerror=1>')
        await top.locator('input').press('Enter')
        await at('editor')
        assert.equal(await top.locator('#preview').getAttribute('aria-label'), '<img src=x onerror=1>')
        assert.equal(await find('commit').evaluate((el) => el === document.activeElement), true)
        await hit('commit')
        assert.equal(await top.locator('img').count(), 0)
        assert.equal((await state()).display.entries[0].bouquet.name, '<img src=x onerror=1>')
        await hit('edit', id)
        await top.locator('input').fill('Bloom')
        await hit('leave-editor')
        await hit('cancel-draft')
        assert.equal((await state()).display.entries[0].bouquet.name, '<img src=x onerror=1>')
        await hit('edit', id)
        await hit('flowers', variety)
        await hit('species', 7)
        const chrysanthemum = (await state()).garden.active[7]
        await hit('choose', chrysanthemum)
        await at('replace')
        await hit('swap', variety)
        const oneLine = await find('flowers', chrysanthemum).evaluate((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth + 1
        })
        assert.ok(oneLine, 'Chrysanthemum fits on one line · ' + key)
        console.log('A/B', key, 'OK')
        await page.close()
      }
    }
    const { page, at, top, state, hit, find, audit, shot } = await open({ fixture: 'studio' })
    const read = async () => (await state()).display.draft.value
    await hit('flowers', 'daisy.white')
    await hit('species', '8')
    await hit('choose', 'camellia.red')
    await at('replace')
    await hit('swap', 'tulip.red')
    assert.deepEqual((await read()).stems.at(-1), { id: 'camellia.red', count: 2 })
    await hit('accent', 'daisy.white')
    assert.equal((await read()).bySlot[0], 'daisy.white')
    await hit('scroll-right', 'paper')
    await page.waitForTimeout(140)
    await hit('trim', 'paper.mint')
    assert.equal((await read()).paper, 'mint')
    await hit('trim', 'ribbon.gold')
    await hit('trim', 'charm.heart')
    const tested = []
    for (let n = 5; n >= 1; n--) {
      for (const shape of n < 3 ? ['classic'] : shapes) {
        await hit('shape', shape)
        const b = await read()
        assert.equal(b.shape, shape)
        assert.equal(b.bySlot.length, n)
        const [thumb, phase] = JSON.parse(await find('shape', shape).locator('.bouquet').getAttribute('data-bouquet'))
        assert.deepEqual(thumb.bySlot, b.bySlot)
        assert.equal(thumb.shape, b.shape)
        assert.equal(phase, 'finished')
        if (n <= 2) await shot('classic-' + n)
        tested.push([shape, n])
      }
      const b = await read()
      await hit('minus', b.stems[0].id)
      const next = await read()
      if (n === 3) assert.equal(next.shape, 'classic')
      if (n === 4) assert.equal(next.main, 'lavender.violet')
    }
    assert.equal(tested.length, 14)
    assert.equal(await find('commit').isDisabled(), true)
    await audit('empty draft')
    assert.ok(
      await page.evaluate(() => {
        const message = document.querySelector('#notice')
        return (
          message.hidden ||
          message.getBoundingClientRect().bottom <
            document.querySelector('.composition footer').getBoundingClientRect().top
        )
      }),
      'A shape notice must leave price and Save visible',
    )
    await shot('empty-ru')
    await top.locator('input').fill('Test')
    await hit('flowers', '')
    await hit('species', '0')
    await hit('choose', 'daisy.white')
    await hit('plus', 'daisy.white')
    await hit('plus', 'daisy.white')
    assert.equal((await read()).bySlot.length, 3)
    await hit('leave-editor')
    await hit('keep')
    await hit('resume-editor')
    assert.equal((await read()).name, 'Test')
    await hit('commit')
    await at('display')
    assert.equal((await state()).display.entries.length, 1)
    console.log(
      '14 templates · order independent edits · focal fallback · slots · materials · empty · keep · final sale design OK',
    )
    await page.close()
  },
  { folder: 'studio' },
)
