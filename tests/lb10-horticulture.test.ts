import assert from 'node:assert/strict'
import { test } from 'node:test'
import { through } from '../src/lb10/fixtures'
import { catalog, harmony, harmonyKeys, rules, unique } from '../src/lb10/catalog'
import { addVariety, plant, grow, harvest } from '../src/lb10/garden'
import { harmonyExample, pairIdeas, pairRecipe, parentDefaults } from '../src/lb10/horticulture'
import { arrangeBed, production, tradeBeds, validateBeds } from '../src/lb10/beds'

test('F · the chosen parents survive the workshop, including reversed forms and cheaper transfers', () => {
  const p = through(10)
  const pair = parentDefaults(p, 'mix')
  assert.deepEqual(pair, ['daisy.white', 'tulip.red'])
  assert.equal(pairRecipe(p, pair, 'mix')!.id, 'daisy.pink')
  const reversed = pairRecipe(p, [pair[1], pair[0]], 'mix')!
  assert.equal(reversed.id, 'tulip.pink')
  assert.equal(reversed.cost, 0)
  assert.equal(plant(p, reversed.id, 0, reversed.parents), 'planted')
  assert.ok(!pairIdeas(p, 'mix').some((s) => s.recipe.id === 'daisy.pink'))
  for (let n = 0; n < reversed.duration; n++) grow(p.garden, ++p.attempts)
  assert.equal(harvest(p, p.garden.serial), reversed.id)
  const mixed = pairRecipe(p, pair, 'mix')!
  assert.equal(mixed.type, 'transfer')
  assert.deepEqual(mixed.parents, ['daisy.white', 'tulip.pink'])
  const copy = pairRecipe(p, ['tulip.pink', 'daisy.white'], 'copy')!
  assert.deepEqual(copy.parents, ['tulip.pink', 'daisy.white'])
  const before = p.sun
  assert.equal(plant(p, copy.id, 0, ['daisy.white', 'tulip.pink']), 'parent')
  assert.equal(p.sun, before)
  assert.equal(plant(p, copy.id, 0, copy.parents), 'planted')
  assert.equal(before - p.sun, 1)
  assert.equal(pairRecipe(p, ['tulip.pink', 'daisy.pink'], 'copy'), undefined)
  assert.equal(pairRecipe(p, ['tulip.pink', 'tulip.red'], 'copy'), undefined)
})
test('F · all 23 album examples work both before and after the collection is full', () => {
  const p = through(75)
  for (const full of [false, true]) {
    if (full) for (const id of catalog.keys()) addVariety(p, id)
    for (const key of harmonyKeys) {
      const ids = harmonyExample(p, key)
      assert.equal(harmony(ids).key, key, ids.join())
      assert.ok(ids.every((id) => catalog.has(id)))
      if (full) {
        const g = p.garden
        const before = g.record
        arrangeBed(p, 0, ids)
        assert.equal(g.record, Math.max(production(p), before))
        assert.ok(g.harmonies.includes(key))
        validateBeds(p)
      }
    }
  }
  assert.equal(p.garden.harmonies.length, 23)
  assert.equal(pairIdeas(p, 'copy').length + pairIdeas(p, 'mix').length, 0)
  assert.equal(pairRecipe(p, ['daisy.white', 'tulip.legend'], 'copy'), undefined)
  assert.equal(pairRecipe(p, ['daisy.peach', 'daisy.raspberry'], 'mix')!.id, 'daisy.legend')
})
test('F · swap and replace a full planter without ever scoring two copies or a temporary record', () => {
  const p = through(75)
  for (const id of catalog.keys()) addVariety(p, id)
  const first = ['daisy.white', 'tulip.red', 'lavender.violet']
  const second = ['daisy.legend', 'tulip.legend', 'lavender.legend']
  const g = p.garden
  const original = p.sun
  assert.ok(arrangeBed(p, 0, first)?.first)
  assert.ok(arrangeBed(p, 1, second)?.first)
  const max = production(p)
  assert.equal(tradeBeds(p, 0, 1)?.record, max)
  assert.deepEqual(g.beds.slice(0, 2), [second, first])
  assert.deepEqual(g.active.slice(0, 3), first)
  assert.ok(tradeBeds(p, 0, 2)?.first)
  assert.equal(p.sun, original + 3 * rules.sunPerBed)
  assert.ok(!tradeBeds(p, 2, 0)?.first)
  assert.equal(production(p), max)
  const snapshot = structuredClone(p)
  for (const invalid of [first, [...first.slice(0, 2), first[0]], ['unknown', ...first.slice(1)], []]) {
    assert.equal(arrangeBed(p, 1, invalid), null)
    assert.deepEqual(p, snapshot)
  }
  const want = [...second.slice(0, 2), first[0]]
  const done = arrangeBed(p, 1, want)!
  assert.ok(!done.first)
  assert.deepEqual(g.beds[1], want)
  assert.ok(unique(g.beds.flat()))
  assert.equal(g.beds.flat().length, 6)
  assert.equal(g.record, Math.max(production(p), max))
  assert.equal(p.sun, snapshot.sun)
  validateBeds(p)
})
