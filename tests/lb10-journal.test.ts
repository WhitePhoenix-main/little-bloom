import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { bloomSlots, encode, encodeBloom, Journal, slots } from '../src/journal'
import { fresh } from '../src/lb10/profile'
import { planFor } from '../src/lb10/plan'
import { startShift } from '../src/lb10/session'
import { importProfile, openBloom } from '../src/lb10/storage'

const [a, b] = bloomSlots
const backup = readFileSync('tests/fixtures/lb10/legacy-forest10-v16.json', 'utf8').trim()
const original = fresh()
assert.ok(startShift(original, planFor(original)))
const onDisk = encodeBloom(original, 1, 123)

class Memory {
  records = new Map<string, string>([
    [a, onDisk],
    [slots[0], backup],
  ])
  reads: string[] = []
  writes: string[] = []
  next: 'normal' | 'deny-read' | 'full' | 'discard' | 'foreign' = 'normal'
  denyRead = false

  getItem(key: string) {
    this.reads.push(key)
    if (this.denyRead) {
      this.denyRead = false
      throw new DOMException('Access temporarily unavailable', 'SecurityError')
    }
    return this.records.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.writes.push(key)
    const mode = this.next
    this.next = 'normal'
    if (mode === 'full') throw new DOMException('Full', 'QuotaExceededError')
    if (mode === 'discard') return
    this.records.set(key, mode === 'foreign' ? encodeBloom(fresh(), 44, 456) : value)
    this.denyRead = mode === 'deny-read'
  }
}

test('Automatic checkpoints compare both slots, skip only identical v17 state and retain manual saves', () => {
  const store = new Memory()
  const { journal, profile } = openBloom(store)
  store.reads.length = 0
  assert.ok(journal.autosave(profile))
  assert.deepEqual(store.reads, [a, b])
  assert.deepEqual(store.writes, [])
  assert.equal(journal.savedAt, 123)
  assert.ok(journal.save(profile))
  assert.deepEqual(store.writes, [b])
  assert.equal(JSON.parse(store.records.get(b)!).revision, 2)
  assert.ok(journal.autosave(structuredClone(profile)))
  assert.deepEqual(store.writes, [b])
  profile.coins++
  assert.ok(journal.autosave(profile))
  assert.deepEqual(store.writes, [b, a])
  assert.equal(JSON.parse(store.records.get(a)!).revision, 3)
  assert.ok(journal.autosave(profile))
  assert.deepEqual(store.writes, [b, a])
  assert.equal(openBloom(store).profile.coins, profile.coins)
})

test('Unchanged pagehide cannot replace a completed import or ignore a removed sibling', () => {
  for (const change of ['remove', 'import', 'future']) {
    const store = new Memory()
    store.records.set(b, encodeBloom(original, 2, 124))
    const { journal, profile } = openBloom(store)
    assert.ok(journal.autosave(profile))
    assert.deepEqual(store.writes, [])
    if (change === 'remove') store.records.delete(a)
    if (change === 'import') assert.ok(openBloom(store).journal.save(importProfile(backup)))
    if (change === 'future') store.records.set(a, '{"version":99}')
    const committed = new Map(store.records)
    assert.equal(journal.autosave(profile), false)
    assert.equal(journal.status, 'conflict')
    assert.equal(journal.unconfirmed, undefined)
    assert.equal(journal.save(profile, true), false)
    assert.deepEqual(store.records, committed)
    if (change === 'import') assert.equal(openBloom(store).profile.cleared, 9)
  }
})

test('A damaged sibling, quota recovery, first migration and explicit repair really write', () => {
  const store = new Memory()
  store.records.set(b, '{')
  const recovered = openBloom(store)
  assert.equal(recovered.journal.status, 'recovered')
  assert.ok(recovered.journal.autosave(recovered.profile))
  assert.deepEqual(store.writes, [b])
  store.next = 'full'
  assert.equal(recovered.journal.save(recovered.profile), false)
  assert.equal(recovered.journal.status, 'unavailable')
  assert.equal(recovered.journal.unconfirmed, undefined)
  assert.ok(recovered.journal.autosave(recovered.profile))
  assert.deepEqual(store.writes, [b, a, a])
  assert.equal(recovered.journal.status, 'ok')
  store.records.delete(a)
  store.records.delete(b)
  const migrated = openBloom(store)
  assert.ok(migrated.migrated)
  assert.ok(migrated.journal.autosave(migrated.profile))
  assert.equal(openBloom(store).profile.cleared, 9)
  store.records.set(a, '{')
  const damaged = openBloom(store)
  assert.equal(damaged.journal.autosave(damaged.profile), false)
  store.next = 'full'
  assert.equal(damaged.journal.save(fresh(), true), false)
  assert.equal(damaged.journal.status, 'corrupt')
  assert.equal(damaged.journal.unconfirmed, undefined)
  assert.ok(damaged.journal.save(migrated.profile, true))
  assert.equal(openBloom(store).profile.cleared, 9)
  assert.equal(store.records.get(slots[0]), backup)
})

for (const mode of ['import', 'repair', 'auto'] as const) {
  test('An unreadable confirmation locks the tab after ' + mode, () => {
    const store = new Memory()
    if (mode === 'repair') store.records.set(a, '{')
    const { journal, profile } = openBloom(store)
    const next = importProfile(backup)
    store.next = 'deny-read'
    const ok = mode === 'auto' ? journal.autosave(next) : journal.save(next, mode === 'repair')
    assert.equal(ok, false)
    assert.equal(journal.unconfirmed, mode === 'repair' ? 'repair' : 'save')
    assert.equal(journal.status, 'conflict')
    const committed = new Map(store.records)
    assert.equal(openBloom(store).profile.cleared, 9)
    assert.ok(journal.changed())
    assert.equal(journal.useTemporaryProfile(true), false)
    assert.equal(journal.save(profile, true), false)
    assert.equal(journal.autosave(profile), false)
    assert.deepEqual(store.records, committed)
    assert.equal(store.records.get(slots[0]), backup)
  })
}

test('Distinguish a silent non-write from an intervening record and protect both outcomes', () => {
  for (const mode of ['discard', 'foreign'] as const) {
    const store = new Memory()
    const { journal, profile } = openBloom(store)
    store.next = mode
    assert.equal(journal.save(importProfile(backup)), false)
    assert.equal(journal.status, 'conflict')
    assert.equal(journal.unconfirmed, mode === 'discard' ? 'save' : undefined)
    assert.equal(journal.autosave(profile), false)
    assert.deepEqual(store.writes, [b])
    assert.equal(store.records.get(a), onDisk)
  }
})

test('Classic always rotates its own slots and retains its previous read failure semantics', () => {
  const store = new Memory()
  store.records.set(slots[0], encode(7, 1, 123))
  const classic = new Journal(store)
  assert.equal(
    classic.load((x) => x),
    7,
  )
  assert.ok(classic.autosave(7))
  assert.deepEqual(store.writes, [slots[1]])
  store.next = 'deny-read'
  assert.equal(classic.save(8), false)
  assert.equal(classic.status, 'unavailable')
  assert.equal(classic.unconfirmed, undefined)
  assert.equal(store.records.get(a), onDisk)
  const archive = new Journal(store, 'archive')
  archive.load((x) => x)
  assert.equal(archive.autosave(8), false)
  assert.equal(archive.save(8), false)
})
