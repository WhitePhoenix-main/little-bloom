import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bouquet, total } from '../src/lb10/bouquet'
import {
  campaign,
  cap,
  catalog,
  kind,
  rules,
  shades,
  shapes,
  species,
  studio,
  supplies,
  type Shape,
} from '../src/lb10/catalog'
import { createRun, validateRun } from '../src/lb10/counter'
import { through } from '../src/lb10/fixtures'
import { addVariety, setWorking } from '../src/lb10/garden'
import { keepFinale } from '../src/lb10/finale'
import { pavilionStock } from '../src/lb10/pavilion'
import { planFor } from '../src/lb10/plan'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import { finishShift, startShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

function before(level: number) {
  const p = through(level - 1)
  for (const id of catalog.keys()) addVariety(p, id)
  assert.equal(cap(p.cleared), level)
  return p
}
function recolor(p: Bloom, part: number) {
  const ids: string[] = []
  for (const [i, old] of p.garden.active.entries()) {
    if (!p.garden.known.includes(old)) continue
    const alternatives = p.garden.known.filter((id) => id !== old && kind(id) === i)
    if (!alternatives.length) continue
    const chosen = alternatives[(part + i) % alternatives.length]
    assert.ok(setWorking(p, chosen))
    ids.push(chosen)
  }
  return ids
}

test('Contract · switching working varieties between all nine chapter finale shifts preserves gear and settlement', () => {
  let shifts = 0
  for (const level of [25, 50, 75]) {
    let p = before(level)
    for (const [part, shift] of campaign[level - 1].shifts.entries()) {
      const old = planFor(p, level, part)
      const before = structuredClone(p.gear)
      const changed = recolor(p, part)
      const next = planFor(p, level, part)
      assert.deepEqual(p.gear, before)
      assert.equal(next.shop, shift.shop)
      assert.ok(next.buckets.every((b) => changed.includes(b.id)))
      assert.deepEqual(
        next.buckets.map((b) => [b.seconds, b.capacity]),
        old.buckets.map((b) => [b.seconds, b.capacity]),
      )
      assert.deepEqual(
        next.guests.flatMap((g) => g.orders.map((o) => o.price)),
        old.guests.flatMap((g) => g.orders.map((o) => o.price)),
      )
      assert.deepEqual(next.goals, old.goals)
      for (const guest of next.guests)
        for (const card of guest.orders)
          assert.ok(card.bouquet.stems.every((s) => p.garden.active[kind(s.id)] === s.id))
      assert.ok(startShift(p, next))
      p = restoreBloom(structuredClone(p))
      serve(p.run!, 0.75)
      const receipt = finishShift(p)
      assert.ok(receipt?.success)
      assert.equal(receipt.base + receipt.bonus, shift.firstWinTargetCoins)
      p = restoreBloom(structuredClone(p))
      assert.equal(finishShift(p), undefined)
      shifts++
    }
    assert.equal(p.cleared, level)
  }
  assert.equal(shifts, 9)
})

// All multisets of one to five stems over the nine species with at most
// three distinct species. One variety per species, as in the actual editor.
function* arrangements(chosen: number[] = []): Generator<number[]> {
  if (chosen.length) yield chosen
  if (chosen.length === rules.maxStems) return
  const start = chosen.at(-1) ?? 0
  for (let i = start; i < species.length; i++) {
    if (i !== start && new Set(chosen).size >= rules.maxTypes) break
    yield* arrangements([...chosen, i])
  }
}
test('Contract · all final bouquet sizes, species multisets and cross-chapter stock replacements are playable', (t) => {
  const last = campaign.at(-1)!
  let p = before(last.level)
  for (const part of [0, 1]) {
    assert.ok(startShift(p, planFor(p, last.level, part)))
    serve(p.run!, 0.75)
    assert.ok(finishShift(p))
  }
  p = restoreBloom(structuredClone(p))
  const all = new Set<string>(),
    styles = new Set<string>(),
    picked = new Set<string>()
  const papers = supplies('paper', last.level),
    ribbons = supplies('ribbon', last.level),
    charms = supplies('charm', last.level)
  let number = 0,
    settled = 0,
    failures = 0,
    slowest = 0
  for (const types of arrangements()) {
    const k = number++
    const ids = types.map((i) => species[i] + '.' + shades[(k + i) % shades.length])
    const shape: Shape = ids.length < 3 ? 'classic' : shapes[k % shapes.length]
    const b = bouquet(ids, {
      name: 'Florist ' + k,
      shape,
      main: ids[k % ids.length],
      paper: papers[k % papers.length],
      ribbon: ribbons[k % ribbons.length],
      charm: k % 2 ? charms[k % charms.length] : null,
    })
    for (const id of ids) all.add(id)
    styles.add(b.shape + '-' + total(b))
    const plan = planFor(p, last.level, 2, { finale: b })
    assert.deepEqual(plan.guests.at(-1)!.orders.at(-1)!.bouquet, b)
    assert.ok(ids.every((id) => plan.buckets.some((bucket) => bucket.id === id)))
    const run = createRun(plan, p.attempts + 1)
    serve(run, 0.75)
    validateRun(run)
    slowest = Math.max(slowest, run.elapsed)
    if (run.status !== 'won') {
      failures++
      continue
    }
    const novel = ids.some((id) => !picked.has(id))
    if (novel || types[0] === types.at(-1)) {
      ids.forEach((id) => picked.add(id))
      const owner = structuredClone(p)
      owner.display.draft = { from: 'finale', value: b, selected: types[0] }
      assert.ok(keepFinale(owner))
      recolor(owner, number)
      assert.ok(startShift(owner, planFor(owner, last.level, 2)))
      serve(owner.run!, 0.75)
      const result = finishShift(owner)
      assert.ok(result?.firstLevel)
      const saved = restoreBloom(structuredClone(owner))
      assert.equal(saved.display.entries.length, 1)
      const first = saved.display.entries[0].bouquet
      assert.equal(saved.display.featured, first.id)
      assert.deepEqual({ ...first, id: '' }, b)
      assert.ok(ids.every((id) => pavilionStock(saved).includes(id)))
      assert.deepEqual(saved.gear, p.gear)
      settled++
    }
  }
  t.diagnostic(
    JSON.stringify({ number, settled, failures, slowest, distinct: all.size, styles: styles.size }),
  )
  assert.equal(number, 1245)
  assert.equal(all.size, catalog.size)
  assert.equal(styles.size, studio.shapeAt.length * (rules.maxStems - 2) + 2)
  assert.equal(failures, 0)
})
