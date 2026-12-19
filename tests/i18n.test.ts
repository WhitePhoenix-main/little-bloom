import assert from 'node:assert/strict'
import { test } from 'node:test'
import { balance } from '../src/shop'
import {
  bouquetName,
  flowerName,
  giftName,
  language,
  orderName,
  orderNote,
  setLanguage,
  tr,
  voyageName,
} from '../src/i18n'

test('switching languages covers all flower, gift, order, voyage and bouquet IDs without changing game data', () => {
  const original = structuredClone(balance)
  const {
    beds,
    gifts,
    orders,
    lake: { voyages },
  } = balance
  const recipes = voyages.flatMap((v) => v.recipes)
  const translated = () => [
    beds.map((_, i) => flowerName(i)),
    gifts.map((_, i) => giftName(i)),
    orders.map((_, i) => orderName(i)),
    orders.map((_, i) => orderNote(i)),
    voyages.map((_, i) => voyageName(i)),
    recipes.map((_, i) => bouquetName(i)),
  ]
  const russian = [
    beds.map((b) => b.name),
    gifts.map((g) => g.name),
    orders.map((o) => o.name),
    orders.map((o) => o.note),
    voyages.map((v) => v.name),
    recipes.map((r) => r.name),
  ]
  assert.equal(language(), 'ru')
  assert.deepEqual(translated(), russian)
  try {
    setLanguage('en')
    assert.equal(language(), 'en')
    assert.equal(tr('Готово', 'Ready'), 'Ready')
    for (const names of translated()) {
      assert.equal(new Set(names).size, names.length)
      for (const text of names) {
        assert.match(text, /[a-z]/i)
        assert.doesNotMatch(text, /\p{Script=Cyrillic}/u)
      }
    }
    assert.equal(flowerName(0), 'Daisies')
    assert.equal(orderName(0), 'Tea with Bunny')
    assert.equal(bouquetName(recipes.length - 1), 'Parade of Sails')
  } finally {
    setLanguage('ru')
  }
  assert.deepEqual(translated(), russian)
  assert.deepEqual(balance, original)
})
