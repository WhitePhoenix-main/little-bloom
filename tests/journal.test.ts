import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Journal, slots, decode, encode } from '../src/journal'

class Memory {
  records = new Map<string, string>()
  full = false
  unreadable = false
  getItem(key: string) {
    if (this.unreadable) throw Error('Storage disabled')
    return this.records.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.full) throw Error('QuotaExceeded')
    this.records.set(key, value)
  }
}
function parse(raw: unknown) {
  if (typeof raw !== 'number' || raw < 0) throw Error('invalid')
  return { coins: raw }
}

test('rotating records preserve the previous checkpoint if a save is invalid', () => {
  for (const damage of [
    (s: string) => s.slice(0, -10),
    (s: string) => s.replace('"snapshot":22', '"snapshot":23'),
    () => encode(-3, 6),
  ]) {
    const store = new Memory()
    const first = new Journal(store)
    assert.equal(first.load(parse), null)
    assert.ok(first.save(11) && first.save(22))
    store.setItem(slots[1], damage(store.getItem(slots[1])!))
    const second = new Journal(store)
    assert.deepEqual(second.load(parse), { coins: 11 })
    assert.equal(second.status, 'recovered')
    assert.ok(second.save(33))
    assert.deepEqual(new Journal(store).load(parse), { coins: 33 })
  }
})
test('unreadable, corrupt and newer saves are not silently replaced', () => {
  for (const value of ['not json', JSON.stringify({ version: 77 })]) {
    const store = new Memory()
    store.setItem(slots[0], value)
    const journal = new Journal(store)
    assert.equal(journal.load(parse), null)
    assert.ok(!journal.save(42))
    assert.equal(store.getItem(slots[0]), value)
    assert.equal(journal.save(42, true), value === 'not json')
  }
  for (const store of [
    null,
    {
      getItem() {
        throw Error()
      },
      setItem() {
        assert.fail()
      },
    },
  ]) {
    const journal = new Journal(store)
    assert.equal(journal.load(parse), null)
    assert.ok(!journal.save(42))
    assert.equal(journal.status, 'unavailable')
  }
})
test('quota failure keeps the last good record and retries safely', () => {
  const store = new Memory()
  const journal = new Journal(store)
  journal.load(parse)
  assert.ok(journal.save(10))
  store.full = true
  assert.ok(!journal.save(11))
  assert.deepEqual(new Journal(store).load(parse), { coins: 10 })
  store.full = false
  assert.ok(journal.save(12))
  assert.deepEqual(new Journal(store).load(parse), { coins: 12 })
})
test('transient storage errors preserve newer, corrupt and conflict protections', () => {
  for (const status of ['newer', 'corrupt', 'conflict'] as const) {
    const store = new Memory()
    if (status === 'newer') {
      store.setItem(slots[0], encode(17))
      store.setItem(slots[1], JSON.stringify({ version: 99 }))
    }
    if (status === 'corrupt') store.setItem(slots[0], 'partial')
    const journal = new Journal(store)
    journal.load(parse)
    if (status === 'conflict') {
      store.setItem(slots[0], encode(25))
      assert.ok(journal.changed())
    }
    const original = new Map(store.records)
    assert.equal(journal.status, status)
    store.unreadable = true
    assert.equal(journal.changed(), status === 'conflict')
    assert.equal(journal.status, status)
    assert.equal(journal.save(2, true), false)
    assert.equal(journal.status, status)
    store.unreadable = false
    journal.changed()
    assert.equal(journal.status, status)
    assert.equal(journal.save(9), false)
    assert.equal(journal.useTemporaryProfile(), false)
    assert.deepEqual(store.records, original)
    if (status === 'corrupt') assert.ok(journal.save(9, true))
  }
})
test('a temporary import stays detached after quota recovers, including forced checkpoints', () => {
  const store = new Memory()
  const journal = new Journal(store)
  journal.load(parse)
  assert.ok(journal.save(10) && journal.save(20))
  const original = new Map(store.records)
  store.full = true
  assert.equal(journal.save(30), false)
  assert.equal(journal.status, 'unavailable')
  assert.ok(journal.useTemporaryProfile())
  store.full = false
  assert.equal(journal.save(99), false)
  assert.equal(journal.save(100, true), false)
  assert.deepEqual(store.records, original)
  const reloaded = new Journal(store)
  assert.deepEqual(reloaded.load(parse), { coins: 20 })
  assert.ok(reloaded.save(21))
  assert.equal(journal.changed(), false)
  assert.equal(journal.status, 'temporary')
  assert.equal(journal.savedAt, 0)
  assert.equal(journal.load(parse), null)
  assert.ok(journal.useTemporaryProfile())
  assert.equal(journal.save(101), false)
  assert.deepEqual(new Journal(store).load(parse), { coins: 21 })
})
test('another tab cannot write its stale checkpoint over the newer session', () => {
  const store = new Memory()
  const a = new Journal(store),
    b = new Journal(store)
  a.load(parse)
  b.load(parse)
  assert.ok(a.save(13))
  assert.ok(!b.save(2))
  assert.equal(b.status, 'conflict')
  assert.deepEqual(new Journal(store).load(parse), { coins: 13 })
})
test('file round trip preserves data and rejects wrong formats', () => {
  assert.equal(decode(encode(112), parse).value.coins, 112)
  for (const value of ['{}', 'null', encode(-1), encode(0, 0), 'x'.repeat(300000)]) {
    assert.throws(() => decode(value, parse))
  }
})
