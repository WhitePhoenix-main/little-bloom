// Exercise simultaneous greenhouse requests through the same buttons as the player.
// The fixture gives the draft its starting pigments. Every pot, win and harvest is real.
import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

const newColors = [
  ['daisy.white', 'daisy.coral'],
  ['tulip.red', 'tulip.white'],
  ['lavender.violet', 'lavender.sky'],
  ['lavender.violet', 'lavender.red'],
]
await inBrowser(
  async ({ open }) => {
    for (const [lang, width, height] of [
      ['ru', 844, 390],
      ['en', 1024, 768],
      ['ru', 568, 320],
    ]) {
      const ctx = await open({ fixture: 'studio', lang, size: [width, height], extra: '&clock=manual' })
      const { page, top, state, hit, at, shot, audit, find, reload } = ctx
      const { win } = player(ctx)
      const prefix = lang + '-' + width + '-'
      const draft = async () => (await state()).display.draft
      const values = async () => (await draft()).value
      const cancelPicker = async () => {
        await hit('back')
        await at('recipe')
        await hit('back')
        await at('colors')
        await hit('back')
        await at('editor')
      }
      await at('editor')
      const initial = await values()
      const balance = (await state()).sun
      for (const [old, id] of newColors) {
        await hit('flowers', old)
        await hit('color', id)
        await at('recipe')
        await hit('to-house', id)
        await at('greenhouse')
        assert.equal(await find('plant', id).count(), 1, id)
        await hit('plant', id)
        assert.ok((await state()).garden.pots.some((x) => x.id === id))
        await cancelPicker()
        assert.deepEqual(await values(), initial)
      }
      assert.equal((await state()).sun, balance - 6)
      // An unrelated confirmation and a fifth unavailable pot must keep all previous requests.
      await hit('flowers', 'tulip.red')
      await hit('choose', 'tulip.red')
      await hit('flowers', 'tulip.red')
      await hit('color', 'tulip.peach')
      await hit('to-house')
      await at('greenhouse')
      assert.match(await top.innerText(), /Все горшки заняты|All pots are full/)
      assert.equal(await find('plant').count(), 0)
      await audit('Full pots', true)
      await shot(prefix + 'full')
      await cancelPicker()
      await reload()
      await at('greenhouse')
      assert.equal((await state()).sun, balance - 6)
      const start = (await state()).wins
      for (let i = 0; i < 5; i++) {
        await hit('rehearse')
        await at('counter')
        await win()
        await hit('more')
        await at('greenhouse')
      }
      const p = await state()
      assert.equal(p.wins, start + 5)
      assert.equal(p.garden.pots.length, 4)
      assert.ok(p.garden.pots.every((x) => x.left === 0))
      await shot(prefix + 'all-ready')
      for (const i of [1, 0, 3, 2]) {
        const id = newColors[i][1]
        const before = await values()
        const pot = (await state()).garden.pots.find((x) => x.id === id)
        await hit('pot', pot.slot)
        await hit('harvest', pot.serial)
        await at('crop')
        await audit('Pick ' + id, true)
        await hit('return-draft', id)
        await at('colors')
        assert.equal(await find('choose', id).count(), 1)
        assert.equal(await top.locator('.current [data-bloom="' + id + '"]').count(), 1)
        assert.match(await top.locator('.current').innerText(), /Примерка|Preview/)
        assert.deepEqual(await values(), before)
        if (i === 0) {
          await audit('Preview', true)
          await shot(prefix + 'preview')
          await hit('back')
          await at('editor')
          assert.deepEqual(await values(), before)
          await reload()
          await at('colors')
          assert.equal(await find('choose', id).count(), 1)
        }
        await hit('choose', id)
        await at('editor')
        const next = await values()
        assert.deepEqual(next.stems[i < 2 ? i : 2], { id, count: i < 2 ? 2 : 1 })
        assert.equal(next.shape, initial.shape)
        assert.equal(next.name, initial.name)
        assert.equal((await state()).display.entries.length, 0)
        if (i !== 2) {
          await reload()
          await at('greenhouse')
        }
      }
      const expected = ['lavender.sky', 'tulip.white', 'tulip.white', 'daisy.coral', 'daisy.coral']
      assert.deepEqual((await values()).bySlot, expected)
      await shot(prefix + 'result')
      await hit('commit')
      await at('display')
      await reload()
      await at('display')
      const stored = await state()
      assert.equal(stored.display.draft, undefined)
      assert.equal(stored.garden.pots.length, 0)
      assert.deepEqual(stored.display.entries[0].bouquet.bySlot, expected)
      assert.equal(stored.display.entries.length, 1)
      console.log(
        prefix,
        'four requests including two of the same kind, full house, five wins, four crop returns and one save',
      )
      await page.close()
    }
  },
  { folder: 'drafts' },
)
