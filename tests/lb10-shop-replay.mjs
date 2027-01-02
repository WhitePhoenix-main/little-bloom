// Compare the visible offer, each ticket, each handoff, the running till
// and the final credited amount. No intervention in the active shift.
import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import data from '../BALANCE.json' with { type: 'json' }

const share = data.bloom.service.replayShare
async function watch(page) {
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await page.evaluate(() => {
    window.salesSeen = []
    new MutationObserver((changes) => {
      for (const change of changes)
        for (const node of change.addedNodes) {
          if (!node.matches?.('.sb-earned')) continue
          window.salesSeen.push({
            earned: Number(node.querySelector('.currency').textContent),
            till: Number(document.querySelector('.sb-wallet b').textContent),
            sales: window.bloom.p.run.score.sales,
            paid: window.bloom.p.run.score.revenue,
          })
        }
    }).observe(document.querySelector('#bloom'), { childList: true, subtree: true })
  })
}

async function replay(open, id, size, lang, marta = false) {
  const g = await open({ size, lang, fixture: 'level-75', extra: '&clock=manual', reduced: false })
  const { page, state, hit, at, top, shot } = g
  const { tick, read, sell } = player(g)
  const name = 'replay-' + id.split('.')[0] + '-' + lang
  page.setDefaultTimeout(18000)
  await at('world')
  await page.evaluate(
    async ({ id, marta }) => {
      const ui = window.bloom
      if (marta) {
        // Supply an isolated starting journal with Marta's visit and letter.
        const { people } = await import('/src/lb10/catalog.ts')
        const { syncFriends, validateFriends } = await import('/src/lb10/friends.ts')
        const { addVariety } = await import('/src/lb10/garden.ts')
        const visit = people.visits.find((v) => v.friend === 'marta')
        const letter = people.letters.find((l) => l.friend === 'marta')
        for (const id of [visit.request, ...letter.needs]) addVariety(ui.p, id)
        ui.p.friends.visits.push(visit.level)
        ui.p.friends.letters.push(letter.after)
        syncFriends(ui.p)
        validateFriends(ui.p)
        ui.change()
      }
      ui.act('prepare', id)
    },
    { id, marta },
  )
  await at('prepare')
  const offered = Number(await top.locator('.prep-prize .currency').first().innerText())
  await hit('launch', id)
  await at('counter')
  await watch(page)
  const start = await state()
  const plan = start.run.plan
  assert.ok(start.marks[plan.id])
  assert.equal(!!plan.bonus, marta)
  const prices = plan.guests.flatMap((guest) => guest.orders.map((o) => o.price))
  const max = prices.reduce((a, b) => a + b, 0)
  const net = (base) => Math.round(share * Math.min(max, base))
  assert.equal(offered, net(max))
  assert.equal(offered, id === '30.1' ? 72 : 8)
  const increments = []
  let base = 0,
    gross = 0
  while (increments.length < prices.length) {
    const r = await read()
    assert.equal(r.status, 'playing')
    const guest = r.guests.find((g) => !g.special)
    if (!guest && Number.isFinite(r.arrives) && r.arrives > r.elapsed) {
      await tick(r.arrives - r.elapsed + 0.001)
      continue
    }
    assert.ok(guest)
    const order = guest.orders[0]
    const before = net(base)
    base += order.price
    const earned = net(base) - before
    await page.waitForFunction(() => !document.querySelector('.sb-flight'))
    assert.equal(Number(await top.locator('.sb-wallet b').innerText()), before)
    await hit('order', order.id)
    await at('ticket')
    const title = top.locator('.sb-heading')
    assert.equal(Number(await title.locator('.currency').innerText()), earned)
    assert.equal(
      await title.locator('.sb-replay').innerText(),
      (lang === 'ru' ? 'База ' : 'Base ') +
        order.price +
        (lang === 'ru' ? ' · Повтор ' : ' · Replay ') +
        Math.round(share * 100) +
        '%',
    )
    assert.deepEqual(
      await title.evaluate((h) => {
        const x = h.querySelector('.currency').getBoundingClientRect()
        const close = document.querySelector('.sb-close').getBoundingClientRect()
        return [h.scrollWidth > h.clientWidth + 1, x.right > close.left && x.top < close.bottom]
      }),
      [false, false],
    )
    if (!increments.length) await shot(name + '-ticket')
    await hit('back')
    await at('counter')
    await sell(order)
    const event = await page.evaluate(() => window.salesSeen.shift())
    assert.ok(event, 'Missing visible handoff')
    assert.equal(event.earned, earned)
    assert.equal(event.till, net(base))
    assert.equal(event.sales, base, 'Objective progress remains gross base sales')
    gross = event.paid
    if (!increments.length) await shot(name + '-handoff', 390)
    increments.push(earned)
    if (id === '1.0' && increments.length === 1) {
      await page.waitForFunction(() => !document.querySelector('.sb-flight'))
      await g.reload()
      await at('counter')
      await watch(page)
      assert.equal(Number(await top.locator('.sb-wallet b').innerText()), net(base))
    }
  }
  await at('result')
  const end = await state()
  assert.equal(end.payout.firstShift, false)
  assert.equal(end.payout.base, offered)
  assert.equal(end.payout.extra, 0)
  assert.equal(end.payout.coins, offered)
  const mail = (end.payout.post ?? []).reduce((n, r) => n + (r.kind === 'coins' ? r.amount : 0), 0)
  assert.equal(end.coins - start.coins, offered + mail)
  assert.equal(
    increments.reduce((a, b) => a + b, 0),
    offered,
  )
  assert.equal(Number(await top.locator('.pay-total .currency').first().innerText()), offered)
  if (id === '1.0') assert.deepEqual(increments, [3, 2, 3])
  if (marta) assert.ok(gross > base)
  await shot(name + '-result')
  await page.close()
  console.log(name, { marta, base, gross, increments, offered, mail })
}

// Three simultaneous visitors carrying two, one and three orders. Inspect
// all six tickets on two phones and a tablet, using the reader arrows.
async function queue(open, lang) {
  const g = await open({ size: [568, 320], lang, fixture: 'level-75', extra: '&clock=manual' })
  const { page, at, hit, top, shot } = g
  const { tick, read } = player(g)
  page.setDefaultTimeout(18000)
  await at('world')
  await page.evaluate(() => window.bloom.act('prepare', '63.0'))
  await at('prepare')
  await hit('launch', '63.0')
  await at('counter')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await tick(3.4)
  const run = await read()
  assert.deepEqual(
    run.guests.map((g) => g.orders.length),
    [2, 1, 3],
  )
  const orders = run.guests.flatMap((g) => g.orders)
  const detail = (o) => o.bouquet.stems.length * 2 + Number(!!o.bouquet.charm)
  const busiest = orders.reduce((a, b) => (detail(b) > detail(a) ? b : a))
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [1024, 768],
  ]) {
    const key = 'replay-63-' + lang + '-' + width
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    await g.audit(key, true)
    const boxes = []
    for (const [i, o] of orders.entries()) {
      await hit(i ? 'browse' : 'order', o.id)
      await at('ticket')
      await g.audit(key + '-' + o.id, true)
      const measure = await top.evaluate((host) => {
        const head = host.querySelector('.sb-heading')
        const price = head.querySelector('.currency')
        const tag = head.querySelector('.sb-replay')
        const close = host.querySelector('.sb-close').getBoundingClientRect()
        const firstItem = Math.min(
          ...[...host.querySelectorAll('.sb-materials > span,.sb-stems > span')].map(
            (n) => n.getBoundingClientRect().top,
          ),
        )
        const clipped = [head, ...head.children]
          .filter((n) => n.scrollWidth > n.clientWidth + 1)
          .map((n) => n.textContent)
        const overlap = [...head.children].some(
          (n, i, arr) => i && n.getBoundingClientRect().left < arr[i - 1].getBoundingClientRect().right,
        )
        return {
          text: tag.innerText,
          paid: Number(price.textContent),
          clipped,
          overlap,
          font: parseFloat(getComputedStyle(price).fontSize),
          gapToClose: close.left - price.getBoundingClientRect().right,
          gapToRow: firstItem - head.getBoundingClientRect().bottom,
        }
      })
      assert.equal(measure.paid, Math.round(o.price * share))
      assert.deepEqual(measure.clipped, [], key + ' clipped heading')
      assert.ok(
        !measure.overlap && measure.gapToClose >= 6 && measure.gapToRow >= 1 && measure.font >= 11,
        key + ' ' + JSON.stringify(measure),
      )
      boxes.push(measure)
      if (o === busiest) await shot(key)
    }
    console.log(
      key,
      '6 tickets',
      ...['font', 'gapToClose', 'gapToRow'].map(
        (k) => k + ' ' + Math.min(...boxes.map((v) => v[k])).toFixed(1),
      ),
    )
    await hit('back')
    await at('counter')
    assert.deepEqual(await read(), run)
  }
  await page.close()
}

await inBrowser(
  async ({ open }) => {
    for (const lang of ['ru', 'en']) await queue(open, lang)
    await replay(open, '1.0', [568, 320], 'en')
    await replay(open, '30.1', [844, 390], 'ru')
    await replay(open, '30.1', [1024, 768], 'en', true)
  },
  { folder: 'shop' },
)
