import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { bloomSlots, decode, encodeBloom, slots } from '../src/journal'
import {
  accent,
  actionKey,
  bouquet,
  fillStock,
  fits,
  pickColor,
  reshape,
  saveBouquet,
  signaturePrice,
  stepCount,
  summerMorning,
  templates,
  total,
  validBouquet,
} from '../src/lb10/bouquet'
import { base, catalog, config, shapes, species } from '../src/lb10/catalog'
import { accelerate, addVariety, crossed, grow, harvest, plant, recipeFor } from '../src/lb10/garden'
import { restoreBloom } from '../src/lb10/profile'
import { importProfile, openBloom } from '../src/lb10/storage'
import { studioFixture, through } from '../src/lb10/fixtures'

test('A · exact Summer Morning, all silhouettes and templates have a complete depth permutation', () => {
  const b = summerMorning()
  assert.deepEqual(b.bySlot, config.bouquet.canonical.bySlot)
  assert.equal(signaturePrice(b), 35)
  assert.equal(catalog.size, 117)
  assert.equal(templates.length, 14)
  const key = actionKey(b)
  for (const shape of shapes) {
    assert.ok(reshape(b, shape))
    assert.equal(actionKey(b), key)
    for (let n = 1; n <= 5; n++) {
      const one = bouquet(Array(n).fill('daisy.white'))
      const ok = shape === 'classic' || n >= 3
      assert.equal(reshape(one, shape), ok)
      if (!ok) continue
      const t = templates.find((t) => t.shape === shape && t.n === n)!
      assert.deepEqual(
        [...t.backToFront].sort(),
        Array.from({ length: n }, (_, i) => i),
      )
      assert.equal(t.slots.length, n)
      assert.ok(validBouquet(one))
    }
  }
  assert.equal(stepCount(b, b.main, 1), 'full')
  assert.equal(stepCount(b, b.main, -1), 'changed')
  assert.equal(b.main, 'daisy.white')
  assert.ok(accent(b, 'tulip.red'))
  assert.equal(b.bySlot[0], 'tulip.red')
  stepCount(b, b.main, -1)
  assert.equal(stepCount(b, b.main, -1), 'fallback')
  assert.equal(b.shape, 'classic')
  assert.equal(reshape(b, 'cloud'), false)
  assert.equal(total(b), 2)
})
test('A · replacing a type is explicit, pigment is per species and recipe stats survive edits', () => {
  const p = studioFixture(),
    d = p.display
  const b = d.draft!.value
  assert.equal(pickColor(b, 'daisy.pink', p.garden.known), 'changed')
  assert.equal(b.bySlot.filter((id) => id === 'daisy.pink').length, 2)
  assert.equal(pickColor(b, 'daisy.coral', p.garden.known), 'locked')
  assert.equal(pickColor(b, 'lily.white', p.garden.known), 'replace')
  assert.equal(pickColor(b, 'lily.white', p.garden.known, 'daisy.pink'), 'changed')
  assert.equal(total(b), 5)
  assert.equal(saveBouquet(d, p.garden.known), 'saved')
  const old = d.entries[0]
  old.sales = 4
  old.revenue = 128
  d.draft = { value: structuredClone(old.bouquet), from: 'display', selected: 0 }
  d.draft.value.name = 'New'
  assert.notEqual(d.draft.value.name, old.bouquet.name)
  assert.equal(saveBouquet(d, p.garden.known), 'saved')
  assert.deepEqual([old.sales, old.revenue, old.bouquet.name], [4, 128, 'New'])
  d.draft = { value: { ...old.bouquet, id: '', shape: 'crown' }, from: 'display', selected: 1 }
  assert.equal(saveBouquet(d, p.garden.known), 'duplicate')
  for (const [rank, max] of [1, 3, 5].entries()) {
    d.rank = rank
    while (d.entries.length < max) {
      d.draft = { value: bouquet([base(d.entries.length)], { name: 'One' }), from: 'display', selected: 1 }
      assert.equal(saveBouquet(d, p.garden.known), 'saved')
    }
    d.draft = { value: summerMorning(), from: 'display', selected: 1 }
    assert.equal(saveBouquet(d, p.garden.known), 'full')
  }
  const ids = species.map((_, i) => base(i))
  assert.ok(!fits(old.bouquet, ids.slice(0, 3)))
  assert.ok(fits(old.bouquet, fillStock(old.bouquet, ids.slice(0, 3), ids)))
  d.draft = { value: bouquet([], { name: 'Empty' }), from: 'display', selected: 0 }
  assert.equal(saveBouquet(d, p.garden.known), 'empty')
})
test('B · crossing, reload, failed attempt, duplicated win, harvest, and two daisies on a full draft', () => {
  let p = studioFixture()
  const [left, right, id] = config.bouquet.recipeExample
  const r = recipeFor(p, id)
  assert.deepEqual(r.parents, [left, right])
  assert.equal(crossed(left, right), id)
  assert.equal(crossed(right, left), 'tulip.coral')
  assert.deepEqual([r.type, r.cost, r.duration], ['mix', 3, 5])
  const sun = p.sun
  p.display.draft!.pending = id
  p.display.draft!.target = 'daisy.white'
  assert.equal(plant(p, id, 0), 'planted')
  assert.equal(plant(p, id, 0), 'growing')
  assert.equal(p.sun, sun - 3)
  p = decode(encodeBloom(p), restoreBloom, true).value
  assert.equal(p.display.draft!.value.name, 'Летнее утро')
  const pot = p.garden.pots[0]
  ++p.attempts
  assert.equal(pot.left, 5)
  for (let i = 0; i < 4; i++) assert.equal(grow(p.garden, ++p.attempts), true)
  assert.equal(grow(p.garden, p.attempts), false)
  assert.equal(pot.left, 1)
  assert.equal(harvest(p, pot.serial), undefined)
  grow(p.garden, ++p.attempts)
  assert.equal(harvest(p, pot.serial), id)
  assert.equal(harvest(p, pot.serial), undefined)
  assert.equal(plant(p, id), 'known')
  const draft = p.display.draft!
  assert.equal(pickColor(draft.value, id, p.garden.known), 'changed')
  assert.deepEqual(draft.value.bySlot, [...config.bouquet.canonical.bySlot.slice(0, 3), id, id])
  assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
  assert.equal(restoreBloom(JSON.parse(JSON.stringify(p))).display.entries.length, 1)
})
test('B · story, missing parents, parallel pigment discovery, slot conflict, transfer and sunshine cap', () => {
  const p = studioFixture()
  const id = 'daisy.coral'
  assert.equal(plant(through(33), id), 'story')
  assert.equal(plant(through(75), id), 'parent')
  p.sun = 0
  assert.equal(plant(p, id), 'sun')
  p.sun = 20
  addVariety(p, 'tulip.peach')
  assert.equal(plant(p, id, 3), 'planted')
  assert.equal(plant(p, 'tulip.coral'), 'pigment')
  assert.equal(plant(p, 'tulip.white', 3), 'occupied')
  for (const color of ['white', 'yellow', 'pink']) assert.equal(plant(p, 'tulip.' + color), 'planted')
  assert.equal(plant(p, 'tulip.blue'), 'full')
  const pot = p.garden.pots[0]
  for (let i = 0; i < 4; i++) assert.equal(accelerate(p, pot.serial, 0), true)
  assert.equal(accelerate(p, pot.serial, 1), false)
  assert.ok(accelerate(p, pot.serial, 0))
  assert.equal(harvest(p, pot.serial), id)
  const transfer = recipeFor(p, 'tulip.coral')
  assert.deepEqual([transfer.type, transfer.cost, transfer.duration], ['transfer', 1, 1])
})
test('v16 snapshot remains untouched, v17 recovers one slot and blocks corrupt or conflicting writes', () => {
  const values = new Map<string, string>()
  const store = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v)
    },
  }
  const old = readFileSync('tests/fixtures/lb10/chapter-v16.json', 'utf8')
  values.set(slots[0], old)
  const a = openBloom(store)
  assert.ok(a.migrated)
  assert.equal(a.profile.coins, 5)
  assert.deepEqual(a.profile.legacy?.original, JSON.parse(old).snapshot)
  assert.ok(a.journal.save(a.profile))
  const b = openBloom(store)
  assert.ok(!b.migrated)
  assert.deepEqual(b.profile, a.profile)
  b.profile.coins++
  assert.ok(b.journal.save(b.profile))
  assert.equal(a.journal.save(a.profile), false)
  assert.equal(a.journal.status, 'conflict')
  assert.equal(values.get(slots[0]), old)
  values.set(bloomSlots[0], '{')
  assert.equal(openBloom(store).journal.status, 'recovered')
  values.set(bloomSlots[1], '{')
  const bad = openBloom(store)
  assert.equal(bad.journal.status, 'corrupt')
  assert.equal(bad.journal.save(bad.profile), false)
  assert.throws(() => importProfile(encodeBloom({ ...a.profile, coins: -1 })))
})
