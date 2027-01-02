import assert from 'node:assert/strict'

// Only clock control is injected. Every choice, including paging a shelf,
// is made by a real pointer or keyboard action in the running browser.
export function player(ctx) {
  const { page, at, hit, find, shot } = ctx
  const tick = (s) => page.evaluate((n) => window.stepBloom(n), s)
  const read = () =>
    page.evaluate(() => {
      const r = window.bloom.p.run
      return (
        r && {
          status: r.status,
          score: r.score,
          guests: r.guests,
          buckets: r.buckets,
          tray: r.tray,
          elapsed: r.elapsed,
          arrives: r.plan.guests[r.next]?.at,
          special: r.special,
        }
      )
    })
  async function choose(group, id) {
    for (let i = 0; i < 5; i++) {
      if (await find(group, id).count()) {
        await hit(group, id)
        return
      }
      if (!(await find('nextMaterial', group).count())) break
      await hit('nextMaterial', group)
    }
    assert.fail('No visible material ' + group + ' ' + id)
  }
  async function assemble(o, options = {}) {
    if (options.beforePick) await options.beforePick(o)
    const b = o.bouquet
    let r = await read()
    assert.equal(r.status, 'playing')
    const stems = options.sequence ?? [...b.bySlot].reverse()
    for (const id of stems) {
      const bucket = r.buckets.find((x) => x.id === id)
      assert.ok(bucket, id)
      if (!bucket.stock) await tick(bucket.left + 0.01)
      const n = r.tray.stems.length
      await hit('stem', id)
      r = await read()
      assert.equal(r.tray.stems.length, n + 1, 'picked ' + id + ' for order ' + o.id)
    }
    if (options.stems) await options.stems(r)
    await choose('paper', b.paper)
    r = await read()
    assert.equal(r.tray.paper, b.paper)
    if (options.paper) await options.paper(r)
    if (r.tray.job) await tick(r.tray.left + 0.01)
    r = await read()
    if (!r.tray.ribbon) {
      await choose('ribbon', b.ribbon)
      r = await read()
      if (r.tray.job) await tick(r.tray.left + 0.01)
    }
    if (b.charm && (await read()).tray.charm !== b.charm) await choose('charm', b.charm)
    r = await read()
    assert.equal(r.tray.ribbon, b.ribbon)
    assert.equal(r.tray.charm, b.charm)
    if (options.beforeGive) await options.beforeGive(r)
  }
  async function sell(o, opts = {}) {
    await assemble(o, opts)
    await hit('order', o.id)
    if (opts.afterGive) await opts.afterGive()
  }
  async function win(options = {}) {
    await at('counter')
    let r = await read()
    let delivered = 0
    while (r?.status === 'playing') {
      const first = r.guests.find((g) => !g.special)
      if (!first && Number.isFinite(r.arrives) && r.arrives > r.elapsed) {
        await tick(r.arrives - r.elapsed + 0.001)
        r = await read()
        continue
      }
      assert.ok(first && delivered < 200)
      const o = first.orders[0]
      const count = r.score.served
      await sell(o, options[delivered] ?? {})
      delivered++
      r = await read()
      if (r) assert.equal(r.score.served, count + 1)
    }
    await at('result')
    if (options.name) await shot(options.name)
    return delivered
  }
  return { tick, read, choose, assemble, sell, win }
}
