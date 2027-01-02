// End of the real collection → 67 day → all upgrades route. No fixtures,
// profile edits, console actions, or direct purchases via internal functions.
// node tests/lb10-mastery.mjs --source receipts
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { inBrowser } from './lb10-browser.mjs'
import { journal } from './lb10-offline.mjs'
import { player } from './lb10-play.mjs'

const {
  values: { source },
} = parseArgs({ options: { source: { type: 'string', default: 'receipts' } } })
assert.match(source, /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,40}$/)
const {
  bloom: { garden, balance, studio, free, mail },
} = JSON.parse(await readFile('BALANCE.json', 'utf8'))
const { storage, proof, log } = JSON.parse(
  await readFile('qa/lb10/free/' + source + '/checkpoint.json', 'utf8'),
)
const stock = (p) => p.pavilion.kinds.map((i) => p.garden.active[i])
const wallet = (p) => ({ coins: p.coins, sun: p.sun, days: p.friends.freeDays, reputation: p.reputation })
const inventory = (p) => ({
  ...wallet(p),
  active: p.garden.active,
  gear: p.gear,
  pavilion: p.pavilion,
  display: p.display,
})
const ordersPaid = (plan, items) =>
  items.reduce(
    (sum, o) =>
      sum +
      Math.round(
        (o.price * (100 + (plan.bonus ?? 0) + (o.bonus ?? 0) + (o.signature ? studio.price.signature : 0))) /
          100,
      ),
    0,
  )
const mixed = ['daisy.coral', 'iris.legend', 'camellia.red']
const book = [
  ['peony.pink', 'chrysanthemum.yellow', 'camellia.red'],
  mixed,
  ['tulip.peach', 'lavender.violet', 'daisy.white'],
  ['lily.pink', 'iris.sky', 'forgetmenot.blue'],
  ['peony.legend', 'lily.legend', 'lavender.legend'],
  ['chrysanthemum.coral', 'daisy.coral', 'lily.coral'],
]
const plans = [
  { title: 'Рассвет на озере', set: 1, focus: 1, shape: 'waterfall', trim: ['signature', 'gold', 'emblem'] },
  { title: 'Полуденный свет', set: 2, focus: 2, shape: 'classic', trim: ['mint', 'pink', 'butterfly'] },
  { title: 'Шёпот звёзд', set: 4, focus: 0, shape: 'crown', trim: ['wine', 'silver', 'star'] },
  { title: 'Коралловый сад', set: 5, focus: 2, shape: 'cloud', trim: ['pearl', 'violet', 'pearl'] },
]
const look = { view: 'lake', cloth: 'east', trim: 'forest' }
const name = 'Сад на рассвете'

async function openProfile(api, store, [width, height] = [1440, 810], lang = 'ru') {
  const storageState = structuredClone(store)
  assert.equal(storageState.origins.length, 1)
  const site = storageState.origins[0]
  assert.equal(new URL(site.origin).hostname, '127.0.0.1')
  site.origin = new URL(api.root).origin
  const touch = width <= 1024
  const context = await api.browser.newContext({
    storageState,
    viewport: { width, height },
    locale: lang === 'ru' ? 'ru-RU' : 'en-US',
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  const c = await api.open({ context, size: [width, height], lang, extra: '&clock=manual' })
  c.page.setDefaultTimeout(20000)
  await c.at('world')
  return { ...c, context }
}
async function purchaseGear(c) {
  const { hit, at, state, shot, top } = c
  const spent = []
  const buy = async (section) => {
    await hit('gearSection', section)
    const choice = top.locator('[data-act=buyGear]:enabled').first()
    while (await choice.count()) {
      const id = await choice.getAttribute('data-id')
      const cost = Number(await choice.textContent())
      const [type, i, rank] = id.split('.')
      const p = await state()
      assert.equal(p.gear[type][i], Number(rank))
      assert.ok(cost > 0 && cost <= p.coins && spent.length < 99, id)
      await choice.click()
      const next = await state()
      assert.equal(next.gear[type][i], Number(rank) + 1, id)
      assert.equal(next.coins, p.coins - cost)
      spent.push({ id, cost })
    }
    const cards = await top.locator('.gear-card').count()
    assert.ok(cards > 0)
    assert.equal(await top.locator('.gear-max').count(), cards)
  }
  await hit('basket')
  await at('upgrades')
  await hit('shopGear', 1)
  await hit('shopGear', 0)
  for (let i = 0; i < 3; i++) {
    if (i) await hit('shopGear', i)
    for (let section = 0; section < 3; section++) {
      await buy(section)
      if (i === 2 && section === 0) await shot('max-buckets')
    }
  }
  await buy(3)
  await shot('max-garden')
  assert.equal(spent.length, 99)
  assert.equal(new Set(spent.map((o) => o.id)).size, 99)
  assert.equal(
    spent.reduce((sum, o) => sum + o.cost, 0),
    37800,
  )
  assert.deepEqual((await state()).gear, {
    bucket: Array(9).fill(6),
    bed: Array(9).fill(5),
    paper: Array(3).fill(4),
    bow: Array(3).fill(4),
    estate: [3, 3, 3],
  })
  await hit('back')
  await at('world')
  return spent
}
async function invest(c) {
  const { hit, at, state, shot, top, find } = c
  await hit('pavilion')
  await hit('rename-shop')
  await top.locator('input').fill(name)
  await hit('save-sign')
  assert.equal((await state()).pavilion.name, name)
  await hit('invest')
  const spent = []
  for (const key of ['display', 'sets', 'decor']) {
    for (const cost of balance.ownShopCosts[key]) {
      const before = (await state()).coins
      await hit('invest-buy', key)
      assert.equal((await state()).coins, before - cost)
      spent.push({ key, cost })
    }
  }
  assert.equal(spent.length, 6)
  assert.equal(
    spent.reduce((s, o) => s + o.cost, 0),
    4500,
  )
  assert.equal(await find('invest-buy').count(), 0)
  await shot('invested')
  await hit('back')
  await hit('shop-decor')
  for (const [piece, style] of Object.entries(look)) {
    await hit('pick-piece', piece)
    await hit('pick-style', style)
  }
  await hit('apply-look')
  assert.deepEqual((await state()).pavilion.look, look)
  await shot('look')
  await hit('back')
  await at('pavilion')
  return spent
}
async function choose(c, id) {
  const species = garden.species.indexOf(id.split('.')[0])
  assert.ok(species >= 0, id)
  await c.hit('species', species)
  await c.hit('color', id)
  await c.hit('choose', id)
}
async function assortments(c) {
  const { hit, at, state, shot } = c
  for (const [i, set] of book.entries()) {
    if (i) {
      await hit('stock')
      for (const [pos, id] of set.entries()) {
        await hit('stock-slot', pos)
        await choose(c, id)
        await at('stock')
      }
      await hit('apply-stock')
      await at('pavilion')
    }
    assert.deepEqual(stock(await state()), set)
    await hit('sets')
    await hit('keep-set')
    assert.deepEqual((await state()).pavilion.sets, book.slice(0, i + 1))
    await hit('back')
  }
  await hit('sets')
  await hit('use-set', 1)
  await hit('commit-set')
  await at('sets')
  assert.deepEqual(stock(await state()), mixed)
  await shot('book')
  await hit('back')
}
async function showcase(c) {
  const { hit, at, state, find, top, shot } = c
  await hit('display')
  for (const [i, { title, set, focus, shape, trim }] of plans.entries()) {
    if (!(await find('new-design').count())) await hit('show-page', 1)
    await hit('new-design')
    await top.locator('input').fill(title)
    const ids = book[set]
    const stems = ids.map((id, j) => ({ id, count: j === focus ? 1 : 2 }))
    for (const { id, count } of stems) {
      await hit('flowers', '')
      await choose(c, id)
      await at('editor')
      if (count === 2) await hit('plus', id)
    }
    await hit('accent', ids[focus])
    await hit('shape', shape)
    for (const [j, key] of ['paper', 'ribbon', 'charm'].entries()) {
      const id = key + '.' + trim[j]
      await find('trim', id).scrollIntoViewIfNeeded()
      await hit('trim', id)
    }
    const b = (await state()).display.draft.value
    const species = (stem) => garden.species.indexOf(stem.id.split('.')[0])
    assert.deepEqual(
      b.stems,
      [...stems].sort((a, b) => species(a) - species(b)),
    )
    assert.equal(b.main, ids[focus])
    assert.equal(b.name, title)
    assert.equal(b.shape, shape)
    assert.deepEqual([b.paper, b.ribbon, b.charm], trim)
    await shot('design-' + shape, 220)
    await hit('commit')
    await at('display')
    const { entries } = (await state()).display
    assert.equal(entries.length, i + 2)
    assert.equal(entries.at(-1).bouquet.name, title)
    if (!i) await hit('feature', entries.at(-1).bouquet.id)
  }
  assert.equal(await find('new-design').count(), 0)
  await shot('showcase-2')
  await hit('show-page', 0)
  await shot('showcase')
  await hit('back')
  await at('pavilion')
  await shot('pavilion')
  const { featured, entries } = (await state()).display
  assert.equal(featured, entries[1].bouquet.id)
  return featured
}
async function sell(c, id) {
  const { hit, at, state, shot, find, reload } = c
  const days = []
  let total = 0
  for (let n = 0; n <= free.eventEvery && !total; n++) {
    const before = await state()
    await hit('pavilion')
    await hit('free')
    await hit('difficulty', 1)
    const scheduled = !!(await find('event', 'flora').count())
    if (scheduled) await hit('event', 'flora')
    if (n === 0 || scheduled) await shot('day')
    await hit('launch-free')
    await at('counter')
    const { plan } = (await state()).run
    assert.equal(plan.day.difficulty, 1)
    assert.equal(plan.shop, 'own')
    assert.equal(plan.prep, undefined)
    assert.equal(plan.active, undefined)
    if (scheduled) assert.equal(plan.day.event, 'flora')
    assert.deepEqual(
      plan.buckets.map((b) => b.id),
      mixed,
    )
    assert.deepEqual(
      plan.buckets.map((b) => b.capacity),
      [6, 6, 6],
    )
    assert.deepEqual(
      plan.buckets.map((b) => b.seconds),
      balance.bedSeconds.map((t) => t.at(-1)),
    )
    assert.equal(plan.bowSeconds, balance.bowSeconds.at(-1))
    assert.equal(plan.paperSeconds, balance.paperSeconds.at(-1))
    assert.deepEqual(plan.helpers, [3, 3, 3])
    const orders = plan.guests.flatMap((g) => g.orders)
    const signatures = orders.filter((o) => o.signature === id)
    assert.equal(orders.filter((o) => o.signature).length, signatures.length)
    let snaps = 0
    const hooks = Object.fromEntries(
      orders.map((o, i) => [
        i,
        o.signature === id && !snaps++ ? { beforeGive: () => shot('signature-on-counter', 120) } : {},
      ]),
    )
    const count = await player(c).win({ ...hooks, name: 'ledger' })
    assert.equal(count, orders.length)
    const after = await state()
    assert.ok(after.payout.success)
    assert.equal(after.payout.mistakes, 0)
    assert.equal(after.payout.signatures, signatures.length)
    assert.equal(after.payout.coins, ordersPaid(plan, orders))
    assert.equal(after.friends.freeDays, before.friends.freeDays + 1)
    assert.equal(after.reputation, before.reputation + after.payout.reputation)
    const mailCoins = after.coins - before.coins - after.payout.coins
    assert.ok(mailCoins === 0 || mail.taskCoins.includes(mailCoins))
    const start = before.display.entries[1],
      end = after.display.entries[1]
    assert.equal(end.sales - start.sales, signatures.length)
    assert.equal(end.revenue - start.revenue, ordersPaid(plan, signatures))
    total += signatures.length
    days.push({
      ...plan.day,
      count,
      coins: after.payout.coins,
      mailCoins,
      signatures: signatures.length,
      signatureRevenue: end.revenue - start.revenue,
      rankPoints: after.payout.reputation,
    })
    await reload()
    await at('result')
    assert.deepEqual(inventory(await state()), inventory(after))
    await hit('end-home')
    await at('world')
    await reload()
    await at('world')
    assert.deepEqual(inventory(await state()), inventory(after))
  }
  assert.ok(total > 0, 'Expected a signature order in the first theme cycle')
  return days
}

async function verifyTouch(api, saved, size, lang) {
  const c = await openProfile(api, saved.storage, size, lang)
  const { hit, at, shot, page, audit, context, state } = c
  const tag = lang + '-' + size.join('x')
  assert.deepEqual(inventory(await state()), saved.inventory)
  await hit('pavilion')
  for (const key of ['sets', 'shop-decor', 'reputation', 'display']) {
    await hit(key)
    await at(key)
    await audit(key + ' ' + tag)
    await shot(key + '-' + tag)
    await page.keyboard.press('Escape')
    await at('pavilion')
  }
  await hit('free')
  await hit('difficulty', 2)
  await audit('free ' + tag)
  await shot('free-' + tag)
  await context.close()
}
await inBrowser(
  async (api) => {
    const c = await openProfile(api, storage)
    const { page, at, state, hit, shot, reload, context } = c
    const start = await state()
    assert.deepEqual(inventory(start), inventory(proof))
    assert.equal(start.cleared, 75)
    assert.equal(Object.keys(start.marks).length, 144)
    assert.equal(start.garden.known.length, 117)
    assert.equal(start.garden.harmonies.length, 23)
    assert.ok(start.friends.photo && start.friends.rewards.includes(18))
    assert.equal(log.rows.filter((r) => r.productive).length, start.friends.freeDays)
    assert.ok(start.reputation >= balance.reputation.at(-1))
    assert.ok(!start.legacy && !start.run && !start.payout && !start.ads.credited)
    await shot('estate', 240)
    const panels = ['world', 'garden', 'album', 'friends', 'festival']
    for (const key of panels.slice(1)) {
      await hit(key)
      await at(key)
      await shot(key)
    }
    for (const key of panels.slice(0, -1).reverse()) {
      await page.keyboard.press('Escape')
      await at(key)
    }
    const upgrades = await purchaseGear(c)
    assert.equal((await state()).coins, start.coins - 37800)
    const additions = await invest(c)
    await assortments(c)
    const featured = await showcase(c)
    const owned = await state()
    assert.equal(owned.coins, start.coins - 42300)
    assert.equal(owned.sun, start.sun)
    assert.deepEqual(owned.marks, start.marks)
    assert.equal(owned.display.entries.length, 5)
    assert.equal(owned.pavilion.sets.length, 6)
    assert.equal(owned.reputation, start.reputation)
    await reload()
    await at('world')
    assert.deepEqual(inventory(await state()), inventory(owned))
    const days = await sell(c, featured)
    await hit('pavilion')
    await hit('display')
    await shot('sales')
    const last = await state()
    assert.equal(last.ads.credited, 0)
    assert.deepEqual(last.marks, start.marks)
    const j = await journal(page)
    assert.deepEqual(inventory(j.snapshot), inventory(last))
    const saved = { storage: await context.storageState(), inventory: inventory(last) }
    await context.close()
    const views = [
      [[844, 390], 'ru'],
      [[1024, 768], 'en'],
      [[1920, 1080], 'ru'],
    ]
    for (const [size, lang] of views) await verifyTouch(api, saved, size, lang)
    const report = {
      source,
      begin: wallet(start),
      afterPurchases: wallet(owned),
      end: wallet(last),
      upgrades,
      additions,
      volume: 42300,
      book,
      look,
      entries: last.display.entries,
      days,
      views,
      revision: j.revision,
    }
    await writeFile(api.folder + '/checkpoint.json', JSON.stringify(saved, null, 2) + '\n')
    await writeFile(api.folder + '/report.json', JSON.stringify(report, null, 2) + '\n')
    console.log(
      'Mastery',
      source,
      '· 99 + 6 · 37 800 + 4 500 ·',
      start.coins,
      '→',
      owned.coins,
      '→',
      last.coins,
      days,
    )
  },
  { folder: 'mastery' },
)
