import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import data from '../BALANCE.json' with { type: 'json' }

const { balance, mail, rules } = data.bloom
const extra = '&clock=manual'
let samples = 0

async function verify(c, pages) {
  const { coins, sun } = await c.state()
  const actual = await c.page
    .locator('#bloom [data-wallet]')
    .evaluateAll((nodes) =>
      nodes.map((node) => [
        node.closest('.screen').dataset.page,
        node.dataset.wallet,
        node.querySelector('.pic')?.className,
        node.textContent.trim(),
      ]),
    )
  const wanted = Object.entries(pages).flatMap(([page, keys]) =>
    keys.map((id) => [
      page,
      id,
      'pic pic-' + (id === 'coins' ? 'coin' : 'sun'),
      String(id === 'coins' ? coins : sun),
    ]),
  )
  assert.deepEqual(actual, wanted)
  assert.equal(await c.page.locator('button [data-wallet]').count(), 0, 'prices are separate from balances')
  samples += actual.length
}

await inBrowser(
  async ({ open }) => {
    for (const [size, lang] of [
      [[1440, 810], 'ru'],
      [[844, 390], 'en'],
    ]) {
      const tag = lang + '-' + size[0]
      const c = await open({ size, lang, fixture: 'level-55', extra })
      const world = ['coins', 'sun']
      await c.at('world')
      await verify(c, { world })
      const before = await c.state()
      const bank = await c.page.locator('.estate-bank').elementHandle()
      await c.hit('mail')
      await verify(c, { world, mail: world })
      await c.hit('claimDay')
      const after = await c.state()
      assert.equal(after.coins, before.coins + mail.calendar[0].amount[2])
      assert.equal(after.sun, before.sun)
      await verify(c, { world, mail: world })
      await c.hit('mailTab', 'tasks')
      await verify(c, { world, mail: world })
      assert.equal(
        await bank.evaluate((node) => node === document.querySelector('.estate-bank')),
        true,
        'camera surface was reused',
      )
      await c.shot('tasks-' + tag)
      await c.hit('back')
      await c.at('world')
      await c.hit('basket')
      await c.at('upgrades')
      await c.hit('shopGear', 1)
      await c.hit('shopGear', 0)
      await c.hit('gearSection', 1)
      const gear = 'bed.0.1'
      const cost = Number(await c.find('buyGear', gear).textContent())
      assert.ok(cost > 0 && cost <= after.coins)
      await c.hit('buyGear', gear)
      await verify(c, { world, upgrades: ['coins'] })
      assert.equal((await c.state()).coins, after.coins - cost)
      await c.reload()
      await c.at('world')
      await verify(c, { world })
      assert.equal((await c.state()).coins, after.coins - cost)
      await c.page.close()

      const s = await open({ size, lang, fixture: 'album', extra })
      await s.at('world')
      const start = await s.state()
      await s.hit('pavilion')
      if (size[0] === 844) {
        await s.hit('rename-shop')
        const field = s.top.locator('.paper-sign input')
        await field.tap()
        await field.fill('Sunlit Garden')
        // Simulate an OS reducing and scrolling only the visual viewport.
        // This is geometry coverage, not an actual phone keyboard.
        for (const y of [0, 100]) {
          const issues = await s.top.evaluate((host, y) => {
            const v = window.visualViewport
            Object.defineProperties(v, {
              height: { configurable: true, value: 190 },
              offsetTop: { configurable: true, value: y },
            })
            v.dispatchEvent(new Event(y ? 'scroll' : 'resize'))
            return [...host.querySelectorAll('input,button,h1')].flatMap((node) => {
              const { top, bottom } = node.getBoundingClientRect()
              return top >= y - 1 && bottom <= y + 191 ? [] : [[node.tagName, top, bottom]]
            })
          }, y)
          assert.deepEqual(issues, [])
          if (!y) await s.shot('sign-narrow-window')
        }
        await s.page.evaluate(() => {
          delete visualViewport.height
          delete visualViewport.offsetTop
          visualViewport.dispatchEvent(new Event('resize'))
        })
        await field.press('Enter')
        await s.at('pavilion')
        assert.equal((await s.state()).pavilion.name, 'Sunlit Garden')
      }
      await s.hit('invest')
      await verify(s, { world, pavilion: world, invest: ['coins'] })
      const price = async (key) => Number(await s.find('invest-buy', key).locator('.currency').textContent())
      assert.equal(await price('display'), balance.ownShopCosts.display[0])
      await s.hit('invest-buy', 'display')
      assert.equal((await s.state()).coins, start.coins - balance.ownShopCosts.display[0])
      await verify(s, { world, pavilion: world, invest: ['coins'] })
      assert.equal(await price('display'), balance.ownShopCosts.display[1])
      assert.equal(await price('decor'), balance.ownShopCosts.decor[0])
      await s.shot('invest-' + tag)
      await s.hit('back')
      await verify(s, { world, pavilion: world })
      await s.hit('back')
      await s.at('world')
      await s.hit('garden')
      await s.hit('album')
      await s.hit('harmonies')
      await s.hit('harmony-entry', 0)
      await s.hit('aim', 0)
      await s.hit('arrange')
      await s.at('decor')
      assert.equal((await s.state()).sun, start.sun + rules.sunPerBed)
      await verify(s, { world, garden: ['sun'] })
      await s.shot('planted-' + tag)
      await s.page.close()
    }
  },
  { folder: 'wallet' },
)

console.log('Live balances on retained screens · mail, equipment, pavilion and garden ·', samples, 'verified')
