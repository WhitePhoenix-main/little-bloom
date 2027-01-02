import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeBloom, oversized } from '../src/journal'
import type { Bouquet } from '../src/lb10/bouquet'
import { freePlan } from '../src/lb10/free'
import { planFor } from '../src/lb10/plan'
import { startShift } from '../src/lb10/session'
import { importProfile, openBloom } from '../src/lb10/storage'
import earned from './fixtures/lb10/earned-v17.json'

function read() {
  const local = new Map(earned.storage.origins[0].localStorage.map(({ name, value }) => [name, value]))
  return openBloom({
    getItem: (key) => local.get(key) ?? null,
    setItem: (key, value) => {
      local.set(key, value)
    },
  }).profile
}
// v17 permits unrecognized extensions. Keep the saved original, but never
// multiply unrelated metadata with the number of copies ordered by guests.
function extend(b: Bouquet) {
  Object.assign(b, { annotation: 'x'.repeat(12000) })
  Object.assign(b.stems[0], { notes: 'y'.repeat(12000) })
}

test('A, H · extra recipe data stays on the shelf once, not repeated in each sale or card', () => {
  const clean = read()
  const plan = freePlan(clean, 'own', 2, 'flora')
  assert.ok(plan.guests.flatMap((g) => g.orders).filter((o) => o.signature).length >= 2)
  const p = read()
  extend(p.display.entries[0].bouquet)
  const shelf = structuredClone(p.display)
  const restored = importProfile(encodeBloom(p))
  const day = freePlan(restored, 'own', 2, 'flora')
  assert.equal(JSON.stringify(day).includes('annotation'), false)
  assert.equal(JSON.stringify(day).includes('notes'), false)
  assert.deepEqual(day, plan)
  assert.deepEqual(restored.display, shelf)
  assert.ok(startShift(restored, day))
  assert.ok(startShift(clean, plan))
  assert.deepEqual(restored.run, clean.run)
  const save = encodeBloom(restored)
  assert.ok(!oversized(save))
  const resume = importProfile(save)
  assert.deepEqual(resume.display, shelf)
  assert.deepEqual(resume.run, JSON.parse(JSON.stringify(clean.run)))
})
test('E · a replay reads only the playable fields of a saved finale design', () => {
  const p = read()
  const expected = planFor(p, 75, 2)
  extend(p.finale!)
  const source = structuredClone(p.finale)
  const proposal = planFor(p, 75, 2)
  assert.equal(JSON.stringify(proposal).includes('annotation'), false)
  assert.deepEqual(proposal, expected)
  assert.deepEqual(p.finale, source)
  assert.ok(startShift(p, proposal))
  assert.deepEqual(importProfile(encodeBloom(p)).finale, source)
})
