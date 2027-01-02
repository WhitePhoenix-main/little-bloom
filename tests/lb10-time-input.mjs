import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

// All delays run in Node. Browser clocks, animations, input handlers and game
// state remain untouched. Only learn a shelf location after actually seeing it.
export function timing(settings, attempt, saved) {
  let seed = saved?.seed ?? (settings.seed + Math.imul(attempt, 2654435761)) >>> 0
  const pauses = saved?.pauses ?? {}
  async function measure(kind, action) {
    const start = performance.now()
    const result = await action()
    const p = (pauses[kind] ??= { count: 0, ms: 0 })
    p.count++
    p.ms += Math.round(performance.now() - start)
    return result
  }
  async function delay(kind) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const scale = 1 + settings.variation * ((2 * seed) / 4294967296 - 1)
    const ms = Math.round(settings[kind + '-ms'] * scale)
    await measure(kind, () => wait(ms))
  }
  return { pauses, measure, delay, snapshot: () => ({ seed, pauses }) }
}

export async function assertRealtime(page) {
  assert.deepEqual(
    await page.evaluate(() => ({
      clock: typeof window.stepBloom,
      mock: typeof window.mockBloom,
      visible: document.visibilityState,
      focused: document.hasFocus(),
      route: [...new URL(location.href).searchParams.keys()].sort(),
      ready: !window.bloom.locked && !window.bloom.protected,
    })),
    {
      clock: 'undefined',
      mock: 'undefined',
      visible: 'visible',
      focused: true,
      route: ['lang', 'qa'],
      ready: true,
    },
  )
}

export async function playTimed(ctx, timer, stallMs, previous, onBoundary) {
  const { page, at, find, top } = ctx
  const { measure, delay } = timer
  const shelves = new Map(previous?.shelves)
  const expired = Symbol('expired')
  let turns = previous?.turns ?? 0,
    taps = previous?.taps ?? 0,
    cleared = previous?.discarded ?? 0,
    lastScore = previous?.lastScore
  const snapshot = () => ({ taps, turns, discarded: cleared, lastScore, shelves: [...shelves] })
  async function live() {
    const run = await page.evaluate(() => {
      const r = window.bloom.p.run
      if (!r) return null
      return { status: r.status, tray: r.tray, score: r.score, guests: r.guests, buckets: r.buckets }
    })
    if (run) lastScore = run.score
    return run
  }
  const available = (r, id) =>
    r?.status === 'playing' && (id === undefined || r.guests.some((g) => g.orders.some((o) => o.id === id)))
  async function current(id) {
    const r = await live()
    if (!available(r, id)) throw expired
    return r
  }
  async function tap(action, value, id) {
    await delay('tap')
    await current(id)
    try {
      await find(action, value).first().click({ timeout: 6000 })
      taps++
    } catch (error) {
      // A timed order may have left between the last check and the pointer event.
      if (error.name === 'TimeoutError') await current(id)
      throw error
    }
  }
  async function select(group, value, id) {
    const seen = new Set()
    while (true) {
      await current(id)
      const row = await top.evaluate((host, group) => {
        const ids = Array.from(host.querySelectorAll('[data-act="' + group + '"]'), (b) => b.dataset.id)
        const pager = host.querySelector('[data-act="nextMaterial"][data-id="' + group + '"]')
        const [index, count] = (pager?.parentElement.querySelector(':scope > span').textContent || '1/1')
          .split('/')
          .map(Number)
        return { ids, index, count }
      }, group)
      await current(id)
      assert.ok(!seen.has(row.index), 'No material ' + group + ' ' + value)
      seen.add(row.index)
      for (const item of row.ids) shelves.set(group + ':' + item, row.index)
      if (row.ids.includes(value)) {
        await tap(group, value, id)
        return
      }
      assert.ok(row.count > 1, 'Missing ' + group + ' ' + value)
      const destination = shelves.get(group + ':' + value)
      const distance = destination ? (destination - row.index + row.count) % row.count : 1
      await tap(distance > row.count / 2 ? 'prevMaterial' : 'nextMaterial', group, id)
      turns++
    }
  }

  async function waitFor(kind, id, stems) {
    await measure(kind, () =>
      page.waitForFunction(
        ({ kind, id, stems }) => {
          const r = window.bloom.p.run
          if (r?.status !== 'playing') return true
          if (kind === 'arrival') return r.guests.some((g) => !g.special)
          if (kind === 'bench') return !r.tray.job
          return (
            !r.guests.some((g) => g.orders.some((o) => o.id === id)) ||
            r.buckets.some((b) => stems.includes(b.id) && b.stock > 0)
          )
        },
        { kind, id, stems },
        { timeout: 90000 },
      ),
    )
  }
  async function deliver(order, before) {
    const { id, bouquet: b } = order
    await delay('read')
    const stems = b.bySlot.slice()
    while (stems.length) {
      const r = await current(id)
      const i = stems.findIndex((s) => r.buckets.some((b) => b.id === s && b.stock > 0))
      if (i < 0) {
        await waitFor('refill', id, stems)
        continue
      }
      await tap('stem', stems.splice(i, 1)[0], id)
      assert.equal((await current(id)).tray.stems.length, r.tray.stems.length + 1)
    }
    await select('paper', b.paper, id)
    await waitFor('bench')
    const tray = (await current(id)).tray
    assert.equal(tray.paper, b.paper)
    if (!tray.ribbon) {
      await select('ribbon', b.ribbon, id)
      await waitFor('bench')
    }
    if (b.charm && (await current(id)).tray.charm !== b.charm) await select('charm', b.charm, id)
    const ready = (await current(id)).tray
    assert.equal(ready.ribbon, b.ribbon)
    assert.equal(ready.charm, b.charm)
    await tap('order', id, id)
    const after = await live()
    if (after && after.score.served === before && !available(after, id)) throw expired
    if (after) assert.equal(after.score.served, before + 1)
    else {
      const { payout } = await ctx.state()
      assert.equal(payout.served, before + 1)
      lastScore.served = payout.served
    }
  }

  // Optional fault rehearsal. Keep hands off the controls until the shift
  // ends or the specified inactivity budget expires. Don't charge an open
  // failure screen as time spent arranging bouquets.
  if (stallMs && !timer.pauses.stall) {
    await measure('stall', async () => {
      try {
        await page.waitForFunction(() => window.bloom.p.run?.status !== 'playing', undefined, {
          timeout: stallMs,
        })
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error
      }
    })
    if (await onBoundary(snapshot())) return null
  }
  for (;;) {
    const r = await live()
    if (!available(r)) break
    const order = r.guests.find((g) => !g.special)?.orders[0]
    if (!order) {
      await waitFor('arrival')
      continue
    }
    assert.ok(taps < 2000, 'Unexpected input loop')
    try {
      await deliver(order, r.score.served)
      if (await onBoundary(snapshot())) return null
    } catch (error) {
      if (error !== expired) throw error
      const next = await live()
      if (!available(next)) break
      if (!next.tray.stems.length) continue
      if (next.tray.job) await waitFor('bench')
      try {
        await tap('discard')
        cleared++
      } catch (discardError) {
        if (discardError !== expired) throw discardError
        break
      }
    }
  }
  const result = await live()
  const won = result?.status !== 'failed'
  if (!won) await onBoundary(snapshot())
  await at(won ? 'result' : 'failed')
  return {
    won,
    taps,
    turns,
    discarded: cleared,
    lost: lastScore?.lost ?? 0,
    mistakes: lastScore?.errors ?? 0,
  }
}
