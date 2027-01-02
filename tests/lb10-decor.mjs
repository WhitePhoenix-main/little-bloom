// Real browser input from the world map through a free shift. One isolated
// development fixture supplies an unlocked shop, rank and starting wallet.
// No direct purchases, style changes or launches through the model.
import assert from 'node:assert/strict'
import { inBrowser, sizes } from './lb10-browser.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const {
  reputation,
  ownShopCosts: { decor: costs },
} = balance.bloom.balance
const classic = { view: 'own', cloth: 'own', trim: 'own' }
const mixed = { view: 'lake', cloth: 'east', trim: 'forest' }
const names = ['own', 'forest', 'lake', 'east']
async function openShop(open, size, lang, rank, decor) {
  const g = await open({ size, lang, fixture: 'level-75', extra: '&clock=manual' })
  g.page.setDefaultTimeout(20000)
  await g.at('world')
  await g.page.evaluate(
    async ({ rep, decor, cash }) => {
      const ui = window.bloom,
        p = ui.p
      const { setStock } = await import('/src/lb10/pavilion.ts')
      p.reputation = rep
      p.coins = cash
      p.pavilion.decor = decor
      if (
        !setStock(
          p,
          [0, 4, 8].map((i) => p.garden.active[i]),
        ) ||
        !ui.save()
      )
        throw Error('invalid fixture')
    },
    { rep: reputation[rank - 1], decor, cash: costs[0] + costs[1] },
  )
  await enter(g)
  return g
}
async function enter(g) {
  await g.hit('pavilion')
  await g.at('pavilion')
  await g.hit('shop-decor')
  await g.at('shop-decor')
}
async function escapeTo(g, destination) {
  await g.page.keyboard.press('Escape')
  await g.at(destination)
}
async function layout(g, name) {
  await g.audit(name, true)
  const defects = await g.top.evaluate((host) => {
    const problems = []
    for (const n of host.querySelectorAll('.look-tab,.look-tile b,.look-awards b,.look-actions button')) {
      if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1)
        problems.push([n.textContent, 'overflow'])
    }
    const active = host.querySelectorAll('.look-counter [data-act],.look-counter button')
    if (active.length) problems.push(['active controls in preview', active.length])
    if (!getComputedStyle(host.querySelector('.look-counter .sb-room')).backgroundImage.includes('url('))
      problems.push(['No room'])
    return problems
  })
  assert.deepEqual(defects, [], name)
}
async function art(g) {
  return g.top.evaluate((host) => {
    const board = host.querySelector('.sb-board')
    const bounds = (n) => {
      const r = n.getBoundingClientRect()
      return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10)
    }
    const layer = document.createElement('canvas')
    layer.width = 460
    layer.height = 213
    const c = layer.getContext('2d')
    for (const n of board.querySelectorAll('canvas.sb-landscape'))
      c.drawImage(n, 0, 0, layer.width, (n.height * layer.height) / 853)
    return {
      room: getComputedStyle(board.querySelector('.sb-room')).backgroundImage.slice(-120),
      geometry: [...board.querySelectorAll('.sb-room,.sb-slot,.sb-well,.sb-dish,.sb-bell,.sb-compost')].map(
        bounds,
      ),
      stock: [...board.querySelectorAll('canvas[data-goods]')].map((c) => c.dataset.goods),
      scenery: layer.toDataURL(),
    }
  })
}
async function checkout(g, rank) {
  const before = await g.state()
  await g.hit('invest', 'decor')
  await g.at('invest')
  assert.equal(await g.top.locator('.invest-card.chosen [data-id="decor"]').count(), 1)
  await g.hit('invest-buy', 'decor')
  const after = await g.state()
  assert.equal(after.coins, before.coins - costs[rank - 1])
  assert.equal(after.pavilion.decor, rank)
  assert.deepEqual(after.pavilion.look, before.pavilion.look)
  await escapeTo(g, 'shop-decor')
}
async function purchases(open) {
  const g = await openShop(open, sizes[0], 'ru', 10, 0)
  const { page, hit, find, top, state, shot } = g
  const initial = await state()
  await layout(g, 'classic')
  assert.equal(await find('pick-piece', 'trim').isDisabled(), true)
  await shot('classic-ru-844')
  await hit('pick-style', 'east')
  assert.equal(await find('apply-look').count(), 0)
  await hit('revert-look')
  assert.deepEqual(await state(), initial)
  await hit('pick-style', 'lake')
  await checkout(g, 1)
  assert.equal(await find('pick-style', 'lake').getAttribute('aria-pressed'), 'true')
  await hit('apply-look')
  const lake = { view: 'lake', cloth: 'lake', trim: 'lake' }
  assert.deepEqual((await state()).pavilion.look, lake)
  await hit('pick-piece', 'cloth')
  await hit('pick-style', 'east')
  assert.equal(await find('apply-look').count(), 0)
  await layout(g, 'trying material')
  await checkout(g, 2)
  assert.equal((await state()).coins, 0)
  assert.equal(await find('pick-style', 'east').getAttribute('aria-pressed'), 'true')
  await hit('pick-piece', 'trim')
  await hit('pick-style', 'forest')
  await hit('rename-shop')
  await g.at('rename-shop')
  const literal = '<b>Розы & чай</b>'
  await top.locator('input').fill(literal)
  await hit('save-sign')
  await g.at('shop-decor')
  assert.equal(await top.locator('.look-name span').innerText(), literal)
  assert.equal(await top.locator('.look-name b').count(), 0)
  await shot('literal-name-844')
  await hit('rename-shop')
  const wide = 'Ш'.repeat(balance.bloom.rules.maxName)
  await top.locator('input').fill(wide)
  await top.locator('input').press('Enter')
  await g.at('shop-decor')
  await layout(g, 'longest name')
  const name = top.locator('.look-name span')
  assert.equal(await name.innerText(), wide)
  assert.ok(
    await name.evaluate((n) => {
      const holder = n.parentElement.getBoundingClientRect()
      const pencil = n.nextElementSibling.getBoundingClientRect()
      const text = document.createRange()
      text.selectNodeContents(n)
      const lines = Array.from(text.getClientRects())
      return (
        lines.length === 2 &&
        Math.abs(lines[0].width - lines[1].width) < 1 &&
        lines.every(
          (line) =>
            line.left > holder.left &&
            line.right < pencil.left &&
            line.top >= holder.top &&
            line.bottom <= holder.bottom,
        )
      )
    }),
    'all characters must fit in the two-line name field',
  )
  await shot('wide-844')
  await hit('show-look')
  await g.at('show-look')
  await shot('wide-actual-844')
  await escapeTo(g, 'shop-decor')
  await hit('rename-shop')
  const sign = 'Утренняя роса'
  await top.locator('input').fill(sign)
  await top.locator('input').press('Enter')
  await g.at('shop-decor')
  assert.deepEqual((await state()).pavilion.look, lake)
  await hit('reputation')
  await g.at('reputation')
  await escapeTo(g, 'shop-decor')
  await layout(g, 'mixed')
  await shot('mix-ru-844')
  await hit('show-look')
  await g.at('show-look')
  await layout(g, 'full')
  const fullscreen = await art(g)
  await shot('preview-ru-844')
  await page.setViewportSize({ width: 1024, height: 768 })
  await g.audit('larger screen', true)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  assert.deepEqual(await art(g), fullscreen, 'preview after resize')
  await escapeTo(g, 'shop-decor')
  await hit('apply-look')
  assert.deepEqual((await state()).pavilion.look, mixed)
  assert.equal((await state()).attempts, initial.attempts)
  assert.equal((await state()).friends.freeDays, initial.friends.freeDays)
  await hit('pick-piece', 'all')
  await hit('pick-style', 'forest')
  await escapeTo(g, 'pavilion')
  await g.reload()
  await g.at('world')
  assert.deepEqual((await state()).pavilion.look, mixed)
  assert.equal((await state()).pavilion.name, sign)
  await hit('settings')
  await hit('language')
  await escapeTo(g, 'world')
  await enter(g)
  assert.equal(await top.locator('h1').innerText(), 'Shop style')
  await hit('pick-piece', 'view')
  assert.equal(await find('pick-style', 'lake').getAttribute('aria-pressed'), 'true')
  await layout(g, 'English switched')
  await shot('saved-en-844')
  await escapeTo(g, 'pavilion')
  await hit('free', 'own')
  await g.at('free')
  await hit('launch-free')
  await g.at('counter')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await shot('counter-en-844', 480)
  const actual = await art(g)
  assert.equal(
    actual.scenery === fullscreen.scenery,
    true,
    'window, cloth, trim and sign in the actual shift',
  )
  assert.deepEqual(actual.geometry, fullscreen.geometry, 'counter, shelves, buckets and tray positions')
  assert.deepEqual(actual.stock, fullscreen.stock, 'actual shelf contents and three chosen varieties')
  assert.equal(actual.room, fullscreen.room, 'same oak interior')
  const images = await page.evaluate(
    () => performance.getEntriesByType('resource').filter((r) => r.name.includes('oak-room.webp')).length,
  )
  assert.ok(images <= 1, 'shared WebP loads once on the current document')
  await page.close()
  console.log(
    'Both upgrades, unsaved preview, revert, rename, ranks, reload and language change. The live counter matches full preview.',
  )
}
async function variants(open, size, lang, rank) {
  const g = await openShop(open, size, lang, rank, 2)
  const { top, hit, page, shot } = g
  const initial = await g.state()
  assert.deepEqual(initial.pavilion.look, classic)
  assert.equal(await top.locator('.look-awards .won').count(), rank - 1)
  assert.equal(await top.locator('.sb-insignia').count(), Number(rank >= 2))
  for (const mode of ['all', 'view', 'cloth', 'trim']) {
    await hit('pick-piece', mode)
    const pictures = new Set()
    const thumbs = await top
      .locator('.look-tile canvas')
      .evaluateAll((nodes) => new Set(nodes.map((n) => n.toDataURL())).size)
    assert.equal(thumbs, 4, 'each thumbnail differs ' + mode)
    const options = rank === 1 || rank === 10 ? names : [mixed[mode] ?? 'east']
    for (const style of options) {
      await hit('pick-style', style)
      pictures.add((await art(g)).scenery)
    }
    assert.equal(pictures.size, options.length, 'each style visibly changes ' + mode + ' at rank ' + rank)
    await layout(g, mode)
    await shot(mode + '-' + lang + '-' + size[0])
  }
  assert.deepEqual(await g.state(), initial, 'no automatic charge or silent save')
  if (rank === 6) {
    await hit('rename-shop')
    await top.locator('input').fill('Ш'.repeat(balance.bloom.rules.maxName))
    await top.locator('input').press('Enter')
    await hit('apply-look')
    await hit('show-look')
    const wide = await art(g)
    await escapeTo(g, 'shop-decor')
    await escapeTo(g, 'pavilion')
    await hit('free', 'own')
    await hit('launch-free')
    await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
    await shot('wide-shift-1440', 480)
    assert.equal(
      (await art(g)).scenery === wide.scenery,
      true,
      'the full-length nameplate appears in the live shop',
    )
  }
  await page.close()
  console.log(size.join('x'), lang, 'reputation rank', rank, '· four styles and three kinds of material')
}
await inBrowser(
  async ({ open }) => {
    await purchases(open)
    await variants(open, sizes[1], 'en', 1)
    await variants(open, sizes[2], 'ru', 6)
    await variants(open, sizes[3], 'en', 10)
  },
  { folder: 'decor' },
)
