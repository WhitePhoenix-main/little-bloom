import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preferences, settingsKey } from '../src/lb10/preferences'

function local(start: string | null = null) {
  let text = start
  const getItem = (key: string) => {
    assert.equal(key, settingsKey)
    return text
  }
  const setItem = (key: string, value: string) => {
    assert.equal(key, settingsKey)
    text = value
  }
  return { getItem, setItem, clear: () => (text = null), raw: () => text }
}
const data = (store: ReturnType<typeof local>) => JSON.parse(store.raw()!)

test('P8 · preferences survive a handover even if a click arrives before storage notification', () => {
  const store = local('{"quality":"high","language":"ru"}')
  const a = preferences(() => store)
  const b = preferences(() => store)
  a.change('music', 'ru')
  b.change('effects', 'ru')
  a.change('language', 'ru')
  assert.deepEqual(data(store), { language: 'en', music: false, effects: false, quality: 'high' })
  assert.equal(b.refresh(), true)
  assert.deepEqual(a.values, b.values)
  assert.equal(a.refresh(), false)
  b.change('effects', 'en')
  assert.equal(a.refresh(), true)
  assert.equal(a.values.effects, true)
  assert.equal(a.values.music, false)
  store.clear()
  assert.equal(a.refresh(), true)
  assert.equal(a.values.language, undefined)
  assert.equal(a.values.music, undefined)
})

test('P8 · quota leaves sound off for the current page until another tab changes the record', () => {
  const store = local('{"music":true}')
  const p = preferences(() => ({
    getItem: store.getItem,
    setItem: () => {
      throw Error('quota')
    },
  }))
  p.change('music', 'ru')
  assert.equal(p.values.music, false)
  assert.equal(p.refresh(), false)
  assert.equal(p.values.music, false)
  assert.deepEqual(data(store), { music: true })
  store.setItem(settingsKey, '{"language":"en","effects":false,"music":false}')
  assert.equal(p.refresh(), true)
  assert.equal(p.values.effects, false)
  assert.equal(p.values.music, false)
})

test('P8 · malformed and restricted preferences never reach the profile or unsafe values', () => {
  for (const s of [
    '{',
    '[1]',
    '"oops"',
    'false',
    'null',
    '{"language":"xx","music":1,"effects":"yes","quality":0}',
  ]) {
    const store = local(s)
    const p = preferences(() => store)
    assert.equal(p.values.language, undefined)
    assert.equal(p.values.music, undefined)
    assert.equal(p.values.effects, undefined)
    p.change('language', 'ru')
    p.change('effects', 'en')
    assert.deepEqual(data(store), { language: 'en', effects: false })
  }
  const p = preferences(() => {
    throw Error('access denied')
  })
  p.change('music', 'ru')
  p.change('effects', 'ru')
  assert.deepEqual(p.values, { music: false, effects: false })
})
