import { inBrowser, sizes } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import saved from './fixtures/lb10/earned-v17.json' with { type: 'json' }
import data from '../BALANCE.json' with { type: 'json' }
import assert from 'node:assert/strict'

// Both local slots are from the Chrome collection run, all 144 shifts played.
// Each journey forks a separate browser context and uses only real inputs.
const { garden, balance, studio } = data.bloom
const stock = (p) => p.pavilion.kinds.map((i) => p.garden.active[i])
const first = saved.proof.display.entries[0].bouquet.id
const knownStock = stock({
  ...saved.proof,
  pavilion: JSON.parse(saved.storage.origins[0].localStorage[1].value).snapshot.pavilion,
})
const mixed = ['daisy.coral', 'iris.legend', 'camellia.red']
const wide = 'Ш'.repeat(24)
const asText = '<b title="&">Роса</b>'
async function earned({ open, root, browser }, size = [844, 390], lang = 'ru', s = saved.storage) {
  const storageState = structuredClone(s)
  assert.equal(storageState.origins.length, 1)
  storageState.origins[0].origin = new URL(root).origin
  const context = await browser.newContext({
    storageState,
    viewport: { width: size[0], height: size[1] },
    locale: lang === 'ru' ? 'ru-RU' : 'en-US',
    deviceScaleFactor: 1,
    hasTouch: size[0] <= 1024,
    isMobile: size[0] <= 1024,
    reducedMotion: 'reduce',
  })
  const c = await open({ context, size, lang, extra: '&clock=manual' })
  c.page.setDefaultTimeout(18000)
  await c.at('world')
  const p = await c.state()
  assert.equal(p.cleared, 75)
  assert.equal(p.garden.known.length, 117)
  assert.equal(p.wins, saved.proof.wins)
  const verify = async (name) => {
    await c.shot(name + '-' + lang + '-' + size[0])
    await c.audit(name, true)
    const errors = await c.top.evaluate((el) => {
      const bad = []
      for (const a of el.querySelectorAll(
        '.panel-body,.stock-card,.book-set,.shelf-title,.show-item,.stock-row,.stock-explain,.station-times,.shop-name-tag,.day-photo .price,.boost-slot,.boost-slot b,.boost-slot small,.boutique-tile,.set-top,.set-bottom,.edit-card b',
      )) {
        const name = a.className
        if (a.scrollWidth > a.clientWidth + 3 || a.scrollHeight > a.clientHeight + 4)
          bad.push([
            name,
            a.scrollWidth - a.clientWidth,
            a.scrollHeight - a.clientHeight,
            a.textContent.slice(0, 40),
          ])
      }
      return bad
    })
    assert.deepEqual(errors, [], name + ' · ' + lang + ' ' + size)
  }
  const color = async (id) => {
    const i = garden.species.indexOf(id.split('.')[0])
    assert.ok(i >= 0)
    await c.hit('species', i)
    await c.hit('color', id)
    await c.hit('choose', id)
  }
  const swap = async (i, id) => {
    await c.hit('stock-slot', i)
    await color(id)
    await c.at('stock')
  }
  const fill = async (ids, title) => {
    await c.hit('new-design')
    await c.top.locator('input').fill(title)
    for (const id of ids) {
      await c.hit('flowers')
      await color(id)
    }
    await c.hit('commit')
    await c.at('display')
    const entry = (await c.state()).display.entries.at(-1)
    assert.equal(entry.bouquet.name, title)
    assert.deepEqual(entry.bouquet.stems.map((x) => x.id).sort(), [...ids].sort())
    return entry.bouquet.id
  }
  return { ...c, context, verify, swap, fill }
}
async function ranks(api) {
  for (const [size, lang] of [
    [[844, 390], 'ru'],
    [[1024, 768], 'en'],
    [[1920, 1080], 'ru'],
  ]) {
    const { hit, at, verify, top, context } = await earned(api, size, lang)
    await hit('pavilion')
    await hit('reputation')
    assert.equal(await top.locator('.rank-card').count(), 9)
    for (let i = 0; i < 9; i++) {
      await hit('rank-info', i)
      await at('rank-info')
      const detail = await top.textContent()
      assert.ok(detail.includes(String(balance.reputation[i + 1])))
      assert.ok(detail.includes(lang === 'ru' ? 'Ранг' : 'Rank'))
      await verify('rank-' + (i + 2))
    }
    await hit('back')
    await at('reputation')
    await hit('back')
    await at('pavilion')
    await context.close()
    console.log('H · nine rank details', lang, size.join('×'))
  }
}
async function branches(api) {
  for (const [size, lang] of [
    [[844, 390], 'ru'],
    [[1024, 768], 'en'],
  ]) {
    const c = await earned(api, size, lang)
    const { hit, at, state, verify, top, find, context } = c
    await hit('pavilion')
    await hit('display')
    await hit('edit', first)
    for (const id of knownStock.slice(1)) {
      const count = (await state()).display.draft.value.stems.find((s) => s.id === id).count
      for (let i = 0; i < count; i++) await hit('minus', id)
    }
    for (let i = 0; i < 4; i++) await hit('plus', knownStock[0])
    await top.locator('input').fill(wide)
    await hit('commit')
    await hit('back')
    await hit('free')
    await hit('event', 'flora')
    await hit('difficulty', 2)
    await verify('low-stock')
    assert.match(await find('supply-note').textContent(), /2\/5/)
    await hit('supply-note')
    await verify('advice')
    const text = await top.textContent()
    assert.ok(text.includes(wide) && text.includes('×5') && text.includes('×2') && text.includes('6'))
    await hit('supply-upgrade')
    await at('upgrades')
    for (const old of [2, 3, 4]) await hit('buyGear', 'bucket.6.' + old)
    assert.equal((await state()).gear.bucket[6], 5)
    await hit('back')
    await at('free')
    assert.equal(await find('supply-note').count(), 0)
    await verify('larger-bucket')
    await context.close()
    console.log('H · five peonies, stock advice and real upgrade', lang, size.join('×'))
  }
}
await inBrowser(
  async (api) => {
    if (!process.argv.includes('--supply')) await ranks(api)
    if (process.argv.includes('--ranks')) return
    await branches(api)
    if (process.argv.includes('--supply')) return
    const c = await earned(api)
    const { state, hit, find, at, top, context, verify, reload, swap, fill } = c
    const p0 = await state()
    assert.deepEqual(p0.display, saved.proof.display)
    assert.deepEqual(stock(p0), knownStock)
    await hit('pavilion')
    await hit('rename-shop')
    await top.locator('input').fill(asText)
    await top.locator('input').press('Enter')
    await at('pavilion')
    assert.equal(await top.locator('.shop-name-tag span').textContent(), asText)
    assert.equal(await top.locator('.shop-name-tag b').count(), 0)
    await hit('rename-shop')
    await top.locator('input').fill(wide)
    await hit('save-sign')
    await verify('sign')
    await hit('sets')
    await verify('book-empty')
    await hit('keep-set')
    assert.deepEqual((await state()).pavilion.sets, [knownStock])
    await verify('book-one')
    await hit('invest', 'sets')
    await hit('invest-buy', 'sets')
    await hit('back')
    assert.equal(await top.locator('.set-slots>*').count(), 3)
    await verify('book-three')
    await hit('back')
    await hit('display')
    await verify('display-one')
    assert.equal(await find('new-design').count(), 0)
    await hit('invest', 'display')
    await hit('invest-buy', 'display')
    await hit('back')
    const solo = await fill(['tulip.peach'], asText)
    await hit('assortment', solo)
    assert.equal(await find('stock-slot').count(), 2)
    await verify('partial')
    const openSlot = await find('stock-slot').first().getAttribute('data-id')
    await swap(openSlot, 'lavender.legend')
    await hit('back')
    assert.deepEqual(stock(await state()), knownStock)
    const duo = await fill(mixed.slice(0, 2), 'Капли росы')
    await verify('display-three')
    assert.equal(await find('new-design').count(), 0)
    await hit('assortment', duo)
    assert.equal(await find('stock-slot').count(), 1)
    await swap(await find('stock-slot').getAttribute('data-id'), mixed[2])
    await verify('extra')
    await hit('apply-stock')
    assert.deepEqual(stock(await state()).sort(), [...mixed].sort())
    await hit('invest', 'display')
    for (const id of ['display', 'sets', 'decor', 'decor']) await hit('invest-buy', id)
    await verify('invested')
    assert.equal(await find('invest-buy').count(), 0)
    const spent = p0.coins - (await state()).coins
    assert.equal(
      spent,
      Object.values(balance.ownShopCosts)
        .flat()
        .reduce((s, c) => s + c, 0),
    )
    assert.equal(spent, 4500)
    await hit('back')
    await hit('show-page', 1)
    const bouquet = await fill(mixed, wide)
    await hit('feature', bouquet)
    assert.equal((await state()).display.featured, bouquet)
    await fill(['lily.peach', 'forgetmenot.pink', 'peony.sky'], 'Свет у озера')
    await verify('display-five')
    assert.equal(await find('new-design').count(), 0)
    await hit('edit', bouquet)
    await top.locator('input').fill('Отмена')
    await hit('leave-editor')
    await hit('cancel-draft')
    assert.equal((await state()).display.entries[3].bouquet.name, wide)
    await hit('show-page', 0)
    await hit('assortment', first)
    assert.equal(await find('stock-slot').count(), 0)
    await verify('restore')
    await hit('apply-stock')
    assert.deepEqual(stock(await state()).sort(), [...knownStock].sort())
    await hit('back')
    await hit('stock')
    await swap(0, mixed[0])
    await swap(1, mixed[1])
    await swap(2, mixed[2])
    await verify('mix')
    await hit('apply-stock')
    assert.deepEqual(stock(await state()), mixed)
    await hit('sets')
    await hit('keep-set')
    await hit('back')
    for (const shade of ['red', 'blue', 'peach', 'violet']) {
      await hit('stock')
      await swap(0, 'daisy.' + shade)
      await hit('apply-stock')
      await hit('sets')
      await hit('keep-set')
      await hit('back')
    }
    assert.equal((await state()).pavilion.sets.length, studio.sets.at(-1))
    await hit('sets')
    await verify('book-six')
    await hit('use-set', 0)
    await verify('compare')
    await hit('back')
    assert.equal(stock(await state())[0], 'daisy.violet')
    await hit('remove-set', 5)
    await hit('back')
    assert.equal((await state()).pavilion.sets.length, 6)
    await hit('back')
    await hit('stock')
    await swap(0, 'daisy.pink')
    await hit('apply-stock')
    await hit('sets')
    await hit('replace-set', 4)
    await verify('overwrite')
    await hit('commit-set')
    assert.equal((await state()).pavilion.sets[4][0], 'daisy.pink')
    await hit('use-set', 1)
    await hit('commit-set')
    assert.deepEqual(stock(await state()), mixed)
    await hit('back')
    assert.equal((await state()).coins, p0.coins - spent)
    const full = await context.storageState()
    console.log('H · display 1/3/5, sets 1/3/6, six purchases', spent, 'coins')
    await hit('sets')
    await hit('remove-set', 5)
    await hit('commit-set')
    assert.equal((await state()).pavilion.sets.length, 5)
    await hit('back')
    await hit('back')
    await hit('garden')
    await hit('work-garden')
    await hit('working', 0)
    assert.equal(await top.locator('[data-act="sow"].chosen').getAttribute('data-id'), mixed[0])
    await hit('sow', 'daisy.yellow')
    await hit('upgrades', 0)
    await hit('buyGear', 'bucket.0.1')
    await hit('gearSection', 2)
    await hit('buyGear', 'paper.0.1')
    await hit('back')
    await hit('back')
    await hit('back')
    await hit('back')
    await at('world')
    await hit('pavilion')
    await hit('stock')
    const pinned = await state()
    assert.deepEqual(stock(pinned), ['daisy.yellow', ...mixed.slice(1)])
    assert.deepEqual(pinned.pavilion.sets[1], mixed)
    await hit('upgrades', 1)
    await hit('buyGear', 'bucket.4.2')
    await hit('gearSection', 1)
    await hit('buyGear', 'bed.4.1')
    await hit('shopGear', 2)
    await hit('gearSection', 2)
    await hit('buyGear', 'bow.2.1')
    await hit('back')
    await verify('upgrades')
    await hit('back')
    await hit('sets')
    await hit('use-set', 1)
    await hit('commit-set')
    await hit('back')
    await reload()
    await at('world')
    const ready = await state()
    assert.deepEqual(stock(ready), mixed)
    assert.equal(ready.pavilion.sets.length, 5)
    assert.equal(ready.display.entries.length, 5)
    await hit('pavilion')
    await hit('free')
    await hit('difficulty', 1)
    await hit('event', 'flora')
    await verify('flora')
    await hit('launch-free')
    await at('counter')
    const { plan } = (await state()).run
    assert.deepEqual(
      plan.buckets.map((b) => b.id),
      mixed,
    )
    assert.deepEqual(
      plan.buckets.map((b) => b.capacity),
      [2, 3, 2],
    )
    assert.deepEqual(
      plan.buckets.map((b) => b.seconds),
      [balance.bedSeconds[0][0], balance.bedSeconds[1][1], balance.bedSeconds[2][0]],
    )
    assert.equal(plan.paperSeconds, balance.paperSeconds[1])
    assert.equal(plan.bowSeconds, balance.bowSeconds[1])
    const expected = plan.guests.flatMap((g) => g.orders).filter((o) => o.signature === bouquet).length
    assert.ok(expected > 0)
    const r = player(c)
    let photos = 0
    const snaps = Object.fromEntries(
      plan.guests
        .flatMap((g) => g.orders)
        .map((o, i) => [
          i,
          o.signature === bouquet && !photos++ ? { beforeGive: () => c.shot('signature-on-counter') } : {},
        ]),
    )
    await r.win({ ...snaps, name: 'ledger' })
    const after = await state()
    const entry = after.display.entries.find((e) => e.bouquet.id === bouquet)
    assert.equal(entry.sales, expected)
    assert.ok(entry.revenue >= entry.sales)
    assert.ok(after.payout.signatures >= expected)
    await hit('end-home')
    await hit('pavilion')
    await hit('display')
    await hit('show-page', 1)
    await verify('sales')
    await hit('edit', bouquet)
    await top.locator('input').fill('Лепестки')
    await hit('commit')
    await at('display')
    await verify('renamed')
    await reload()
    const copy = (await state()).display.entries.find((e) => e.bouquet.id === bouquet)
    assert.deepEqual(copy, { ...entry, bouquet: { ...entry.bouquet, name: 'Лепестки' } })
    console.log('H · bidirectional stock and gear, sales after rename and reload', entry.sales, entry.revenue)
    await context.close()
    for (const size of sizes)
      for (const lang of ['ru', 'en']) {
        const view = await earned(api, size, lang, full)
        await view.hit('pavilion')
        await view.verify('shop')
        for (const name of ['reputation', 'invest', 'sets', 'stock', 'free', 'display']) {
          await view.hit(name)
          await view.verify(name)
          if (name === 'display') {
            await view.hit('show-page', 1)
            await view.verify('page-two')
            await view.hit('assortment', bouquet)
            await view.verify('proposal')
            await view.hit('back')
          }
          await view.hit('back')
          await view.at('pavilion')
        }
        await view.context.close()
        console.log('H · owner layout', lang, size.join('×'))
      }
  },
  { folder: 'pavilion' },
)
