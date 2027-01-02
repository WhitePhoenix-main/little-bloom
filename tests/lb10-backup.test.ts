import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { bloomSlots, encodeBloom, fileLimit, oversized } from '../src/journal'
import { prepareBackup } from '../src/lb10/backup'
import { act, advance } from '../src/lb10/counter'
import { planFor } from '../src/lb10/plan'
import { fresh, type Bloom } from '../src/lb10/profile'
import { startShift } from '../src/lb10/session'
import { importProfile, legacyLimit, openBloom } from '../src/lb10/storage'

const bytes = (text: string) => Buffer.byteLength(text, 'utf8')
function migrated(name: string) {
  return importProfile(readFileSync('tests/fixtures/lb10/legacy-' + name + '.json', 'utf8'))
}

// Former v17 previews could carry a larger original than the current importer.
// Keep the original QA snapshot and pad a non-gameplay field to hit exact bytes.
function archived(size: number, name = 'shops58-v16') {
  const p = migrated(name)
  const archive = p.legacy!
  const old = archive.original as Record<string, unknown>
  old.notes = ''
  const delta = size - bytes(JSON.stringify(archive))
  old.notes = '花'.repeat(Math.floor(delta / 3)) + 'x'.repeat(delta % 3)
  assert.equal(bytes(JSON.stringify(archive)), size)
  return p
}

function checkBoth(p: Bloom) {
  const snapshot = JSON.parse(JSON.stringify(p))
  const { legacy, ...current } = snapshot
  Object.freeze(p.legacy)
  Object.freeze(p)
  const result = prepareBackup(p)
  assert.ok(result.current)
  assert.equal(result.tooLarge, oversized(result.full))
  assert.equal(JSON.parse(result.full).version, 17)
  assert.deepEqual(JSON.parse(result.full).snapshot, snapshot)
  assert.deepEqual(importProfile(result.current), current)
  assert.deepEqual(p.legacy, legacy)
  assert.deepEqual(JSON.parse(JSON.stringify(p)), snapshot)
  return result
}

test('backups · common profiles and the exact 192 KiB archive keep their one-click complete file', () => {
  for (const p of [fresh(), migrated('shops58-v16'), migrated('pilot28'), archived(legacyLimit)]) {
    const { full, current, tooLarge } = prepareBackup(p)
    assert.equal(tooLarge, false)
    assert.equal(current, undefined)
    assert.deepEqual(importProfile(full), p)
  }
})

test('backups · a single byte over the legacy reserve offers two independently playable copies', () => {
  for (const name of ['shops58-v16', 'pilot28']) {
    const p = archived(legacyLimit + 1, name)
    const result = checkBoth(p)
    assert.equal(result.tooLarge, false)
    assert.ok(result.full.length < legacyLimit, 'UTF-8 size is larger than the UTF-16 code unit count')
    assert.deepEqual(importProfile(result.full), p)
  }
})

test('backups · failed oversized checkpoint preserves both slots and the interrupted wrapping job', () => {
  const room = bytes(encodeBloom(archived(legacyLimit))) - legacyLimit
  const p = archived(fileLimit - room - 32)
  const input = encodeBloom(p)
  const values = new Map<string, string>([
    [bloomSlots[0], input],
    [bloomSlots[1], encodeBloom(p, 2)],
  ])
  const { journal, profile } = openBloom({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  })
  const before = new Map(values)
  assert.equal(journal.status, 'ok')
  assert.ok(startShift(profile, planFor(profile, 1, 0)))
  const run = profile.run!
  const first = run.guests[0].orders[0].bouquet
  for (const id of first.bySlot) assert.ok(act(run, { type: 'stem', id }).ok)
  assert.ok(act(run, { type: 'paper', id: first.paper }).ok)
  advance(run, run.tray.left * 0.4)
  assert.equal(run.tray.job, 'paper')
  assert.ok(run.tray.left > 0 && run.tray.left < run.tray.duration)
  assert.equal(journal.autosave(profile), false)
  assert.equal(journal.status, 'unavailable')
  const result = checkBoth(profile)
  assert.equal(result.tooLarge, true)
  assert.throws(() => importProfile(result.full), /Oversized save/)
  const resumed = importProfile(result.current!)
  assert.equal(resumed.run?.tray.left, run.tray.left)
  assert.equal(resumed.attempts, p.attempts + 1)
  assert.equal(resumed.legacy, undefined)
  assert.equal(journal.status, 'unavailable')
  assert.deepEqual(values, before)
})

test('backups · never offer a compact copy if its size or contents prevent reloading', () => {
  const oversizedCurrent = Object.assign(archived(legacyLimit), { notes: 'x'.repeat(fileLimit) })
  const invalidCurrent = archived(legacyLimit + 1)
  invalidCurrent.coins = -1
  const withoutLegacy = Object.assign(fresh(), { notes: 'x'.repeat(fileLimit) })
  for (const p of [oversizedCurrent, invalidCurrent, withoutLegacy]) {
    const choice = prepareBackup(p)
    assert.equal(choice.current, undefined)
    assert.equal(choice.tooLarge, oversized(choice.full))
    assert.deepEqual(JSON.parse(choice.full).snapshot, p)
  }
})
