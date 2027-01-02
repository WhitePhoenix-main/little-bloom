import assert from 'node:assert/strict'
import { test } from 'node:test'
import { through } from '../src/lb10/fixtures'
import { actionKey, bouquet, fits, templates, type Bouquet } from '../src/lb10/bouquet'
import { base, campaign, cap, supplies, type Shape } from '../src/lb10/catalog'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import { keepFinale, lastShift, validFinale } from '../src/lb10/finale'
import { nextPart, planFor } from '../src/lb10/plan'
import { startShift, finishShift } from '../src/lb10/session'
import { act, advance, outcome } from '../src/lb10/counter'
import { pavilionStock } from '../src/lb10/pavilion'
import { serve } from './lb10-pace'
const reload = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))
const peak = campaign.length
const finalIndex = campaign.at(-1)!.shifts.length - 1
const last = (p: Bloom) => p.run!.plan.guests.at(-1)!.orders.at(-1)!.bouquet
function ready() {
  let p = through(peak - 1)
  const visited = []
  for (let i = 0; i < finalIndex; i++) {
    const plan = planFor(p)
    assert.equal(plan.part, i)
    assert.ok(startShift(p, plan))
    visited.push(plan.shop)
    serve(p.run!, 0.75)
    const result = finishShift(p)!
    assert.equal(result.stars, 0)
    assert.ok(p.payout)
    p = reload(p)
    assert.equal(p.cleared, peak - 1)
    assert.equal(nextPart(p, peak), i + 1)
  }
  assert.deepEqual(visited, ['forest', 'lake'])
  assert.equal(p.display.entries.length, 0)
  delete p.payout
  return p
}
function edit(p: Bloom, b: Bouquet) {
  p.display.draft = { value: b, selected: 0, from: 'finale' }
  assert.equal(keepFinale(p), true)
  assert.ok(!p.display.draft)
  assert.notEqual(p.finale, b)
  assert.ok(validFinale(p, p.finale!))
}
test('E · all fourteen final designs reach the waiting guest with just the default garden', () => {
  const p = ready()
  assert.equal(p.garden.known.length, 9)
  for (const { n, shape } of templates) {
    const b = bouquet(
      Array.from({ length: n }, (_, i) => base([0, 5, 7][i % 3])),
      {
        name: 'Bloom',
        shape: shape as Shape,
        paper: supplies('paper', peak).at(-1),
        ribbon: 'gold',
        charm: 'heart',
      },
    )
    edit(p, b)
    const copy = reload(p)
    assert.ok(startShift(copy, planFor(copy, cap(copy.cleared))))
    const run = copy.run!
    assert.equal(run.plan.id, lastShift.id)
    assert.equal(run.plan.shop, 'east')
    assert.deepEqual(run.plan.guests.at(-1)!.orders.at(-1)!.bouquet, b)
    serve(run, 0.75)
    assert.equal(run.status, 'won', shape + ' n=' + n)
    assert.equal(run.plan.goals.length, 1, 'One optional goal per part of a three-shift level')
    assert.equal(outcome(run).a, true)
    assert.equal(finishShift(copy)?.stars, 3)
    assert.ok(fits(copy.display.entries[0].bouquet, pavilionStock(copy)))
  }
})
test('E · new design survives failure, reload with stems, confirmation, and a replay without overwriting the first showcase entry', () => {
  let p = ready()
  const stems = [base(1), base(1), base(3), base(3), base(6)]
  const b = bouquet(stems, { main: stems[4], name: 'Белая ночь', shape: 'crown', charm: 'heart' })
  edit(p, b)
  assert.ok(startShift(p, planFor(p)))
  const wallet = p.coins
  advance(p.run!, 1e5)
  assert.equal(p.run!.status, 'failed')
  assert.equal(finishShift(p), undefined)
  assert.equal(p.display.entries.length, 0)
  assert.equal(p.coins, wallet)
  p = reload(p)
  delete p.run
  assert.ok(startShift(p, planFor(p)))
  assert.ok(act(p.run!, { type: 'stem', id: p.run!.buckets[0].id }).ok)
  p = reload(p)
  assert.equal(p.run!.tray.stems.length, 1)
  assert.deepEqual(last(p), b)
  assert.ok(act(p.run!, { type: 'discard' }).ok)
  serve(p.run!, 0.75)
  assert.equal(finishShift(p)?.firstLevel, true)
  const first = p.display.entries[0]
  assert.deepEqual(first, { sales: 0, revenue: 0, bouquet: { ...b, id: 'bouquet-1' } })
  assert.equal(p.display.featured, first.bouquet.id)
  assert.ok(fits(first.bouquet, pavilionStock(p)))
  assert.deepEqual(pavilionStock(p), [base(1), base(3), base(6)])
  assert.equal(p.cleared, peak)
  p = reload(p)
  assert.equal(finishShift(p), undefined)
  const stock = pavilionStock(p)
  p.display.entries[0].sales = 2
  p.display.entries[0].revenue = 74
  const second = bouquet([base(2)], { name: 'Другая' })
  edit(p, second)
  assert.ok(startShift(p, planFor(p, peak, finalIndex)))
  assert.deepEqual(last(p), second)
  serve(p.run!, 0.75)
  const replay = finishShift(p)!
  assert.equal(replay.firstLevel, false)
  assert.equal(replay.bonus, 0)
  assert.equal(replay.chest, 0)
  assert.equal(p.display.entries.length, 1)
  assert.equal(p.display.entries[0].revenue, 74)
  assert.equal(actionKey(p.display.entries[0].bouquet), actionKey(b))
  assert.deepEqual(stock, pavilionStock(p))
  reload(p)
})
test('E · the preset costs nothing and a deferred custom design survives the last win', () => {
  const p = ready()
  p.coins = p.sun = 0
  const unconfirmed = bouquet([base(1)], { name: 'Не забыть' })
  p.display.draft = { value: unconfirmed, from: 'finale', selected: 1 }
  assert.ok(startShift(p, planFor(p)))
  const defaultDesign = last(p)
  assert.notDeepEqual(defaultDesign, unconfirmed)
  serve(p.run!, 0.75)
  finishShift(p)
  const restored = reload(p)
  assert.equal(restored.display.draft!.value.name, unconfirmed.name)
  assert.equal(restored.display.draft!.value.id, restored.display.featured)
  assert.equal(restored.display.draft!.from, 'display')
  assert.deepEqual(restored.finale, defaultDesign)
  assert.ok(fits(defaultDesign, pavilionStock(p)))
  assert.throws(() => restoreBloom({ ...p, finale: { ...defaultDesign, name: '' } }))
})
