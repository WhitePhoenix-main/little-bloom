import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLanguage } from '../src/i18n'
import {
  bedValue,
  fountain,
  harmonyHint,
  harmonyName,
  openBeds,
  placeFlower,
  production,
  removeFlower,
  validateBeds,
} from '../src/lb10/beds'
import { colors, garden, harmony, harmonyKeys, opens, species, varieties } from '../src/lb10/catalog'
import { through } from '../src/lb10/fixtures'
import { addVariety, crossed, grow, harvest, plant, recipeFor, slotsOpen } from '../src/lb10/garden'
import { restoreBloom, type Bloom } from '../src/lb10/profile'

function complete() {
  const p = through(75)
  for (const v of varieties) addVariety(p, v.id)
  return p
}

function fill(p: Bloom, i: number, ids: string[]) {
  for (const [slot, id] of ids.entries())
    if (p.garden.beds[i][slot] !== id) assert.ok(placeFlower(p, i, id, slot))
  validateBeds(p)
}

function next(p: Bloom, free = false, success = true, firstLevel = !free) {
  const attempt = ++p.attempts
  p.lastSettlement = attempt
  const event = { attempt, free, success, firstLevel }
  const result = fountain(p, event)
  assert.deepEqual(fountain(p, event), { energy: 0, sun: 0 })
  validateBeds(p)
  return result
}

test('F · 21 / 69 / 117 catalogued varieties and exact chapter boundaries for greenhouse and bed slots', () => {
  assert.equal(new Set(varieties.map((v) => v.id)).size, 117)
  for (const [i, n] of [25, 50, 75].entries())
    assert.equal(varieties.filter((v) => opens(v.id) <= n).length, [21, 69, 117][i])
  for (const [i, n] of [5, 15, 25, 50].entries()) {
    assert.equal(slotsOpen(through(n - 1)), i)
    assert.equal(slotsOpen(through(n)), i + 1)
  }
  for (const [i, n] of [5, 15, 30, 40, 55, 65].entries()) {
    const p = through(n - 1)
    assert.equal(openBeds(p), i)
    assert.equal(placeFlower(p, i, 'daisy.white'), null)
    assert.equal(openBeds(through(n)), i + 1)
  }
})

test('F · all 23 harmonies unlock through actual placements with the strongest single bonus and stable names', () => {
  const p = complete()
  const examples: [string, string[], number][] = [
    ['rainbow', ['daisy.white', 'tulip.red', 'lavender.violet'], 1],
    ['family', ['daisy.white', 'daisy.yellow', 'daisy.red'], 1],
    ...colors.map((c): [string, string[], number] => [c, species.slice(0, 3).map((s) => s + '.' + c), 2]),
    ...garden.specialHarmony.map((key): [string, string[], number] => [
      key,
      key.split(' ').map((color, i) => species[i] + '.' + color),
      3,
    ]),
  ]
  assert.equal(examples.length, 23)
  assert.deepEqual(
    examples.map(([key]) => key),
    harmonyKeys,
  )
  for (const [key, ids, bonus] of examples) {
    fill(p, 0, ids)
    const value = bedValue(ids)
    assert.equal(value.key, key)
    assert.equal(value.bonus, bonus)
    assert.equal(value.total, value.base + bonus)
    assert.deepEqual(harmony([...ids].reverse()), { key, points: bonus })
    assert.ok(p.garden.harmonies.includes(key))
  }
  assert.equal(p.garden.harmonies.length, 23)
  assert.equal(bedValue(['daisy.red', 'daisy.orange', 'daisy.yellow']).bonus, 3)
  assert.equal(bedValue(['daisy.red', 'tulip.yellow', 'daisy.yellow']).bonus, 0)
  assert.equal(bedValue(['daisy.legend', 'tulip.legend', 'lavender.legend']).total, 18)
  assert.equal(bedValue(['daisy.legend', 'tulip.legend']).total, 10)
  assert.deepEqual(p.garden.filled, [0])
  try {
    for (const lang of ['ru', 'en'] as const) {
      setLanguage(lang)
      assert.equal(new Set(harmonyKeys.map(harmonyName)).size, 23)
      for (const k of harmonyKeys)
        for (const text of [harmonyName(k), harmonyHint(k)])
          assert.ok(
            text &&
              !text.includes('undefined') &&
              (lang === 'ru' ? /[А-Яа-яЁё]/.test(text) : !/[А-Яа-яЁё]/.test(text)),
          )
    }
  } finally {
    setLanguage('ru')
  }
})

test('F · moving the same trio never combines disjoint records or pays a second first fill', () => {
  const p = complete(),
    before = p.sun
  const trio = ['daisy.legend', 'tulip.legend', 'lavender.legend']
  fill(p, 0, trio)
  assert.equal(p.garden.record, 18)
  for (const i of [1, 2, 3, 4, 5, 0, 5, 0]) {
    fill(p, i, trio)
    assert.equal(p.garden.record, 18)
    assert.equal(production(p), 18)
    assert.equal(p.garden.beds.flat().length, 3)
    assert.equal(new Set(p.garden.beds.flat()).size, 3)
  }
  assert.equal(p.sun, before + 6)
  assert.deepEqual(p.garden.filled, [0, 1, 2, 3, 4, 5])
  for (let n = 0; n < 3; n++) assert.ok(removeFlower(p, 0, 0))
  assert.equal(production(p), 0)
  assert.equal(p.garden.record, 18)
  assert.equal(next(p).energy, 18)
  fill(p, 0, trio)
  assert.equal(p.sun, before + 6)
  assert.ok(restoreBloom(structuredClone(p)))
})

test('F · exchanging flowers across full beds is atomic, free, reversible and independent of working colours', () => {
  const p = complete()
  const active = p.garden.active.slice()
  fill(p, 0, ['daisy.white', 'tulip.red', 'lavender.violet'])
  fill(p, 1, ['iris.coral', 'peony.coral', 'lily.coral'])
  const before = p.sun,
    original = structuredClone(p.garden.beds)
  const first = placeFlower(p, 1, 'daisy.white', 0)
  assert.ok(first && !first.first && !first.sun)
  assert.equal(p.garden.beds[0][0], 'iris.coral')
  assert.equal(p.garden.beds[1][0], 'daisy.white')
  assert.equal(p.garden.beds.flat().length, 6)
  assert.equal(p.garden.record, Math.max(18, production(p)))
  assert.ok(placeFlower(p, 0, 'daisy.white', 0))
  assert.deepEqual(p.garden.beds, original)
  assert.deepEqual(p.garden.active, active)
  assert.equal(p.sun, before)
  assert.equal(placeFlower(p, 1, 'daisy.red'), null)
  assert.equal(placeFlower(p, 1, 'daisy.red', 3), null)
  assert.equal(placeFlower(p, 0, 'daisy.white'), null)
  assert.equal(placeFlower(p, 8, 'daisy.white'), null)
  assert.equal(placeFlower(p, 1, 'not-a-variety', 0), null)
  assert.equal(removeFlower(p, 1, 5), null)
  assert.deepEqual(p.garden.beds, original)
  validateBeds(p)
})

test('F/H · fountain carries exact fractional energy across days, ignores replays, inactivity and early free days', () => {
  const early = through(74)
  fill(early, 0, early.garden.known.slice(0, 3))
  assert.equal(next(early, true).energy, 0)
  const p = complete()
  for (let i = 0; i < 6; i++)
    fill(
      p,
      i,
      species.slice((i % 3) * 3, ((i % 3) + 1) * 3).map((s) => s + (i < 3 ? '.legend' : '.coral')),
    )
  assert.equal(p.garden.record, 96)
  assert.equal(next(p, false, true, false).energy, 0)
  assert.equal(next(p, true, false).energy, 0)
  assert.equal(next(p, true).energy, 24)
  p.friends.visits.push(22)
  p.friends.letters.push(61)
  assert.equal(next(p).energy, 100.8)
  const before = p.sun
  const payment = next(p, true)
  assert.deepEqual(payment, { energy: 25.2, sun: 1 })
  assert.equal(p.garden.energy, 0)
  assert.equal(p.sun, before + 1)
  for (let i = 0; i < 6; i++) next(p, true)
  assert.equal(p.garden.energy, 1.2)
  assert.equal(p.sun, before + 2)
  const tiny = through(75)
  tiny.friends.visits.push(22)
  tiny.friends.letters.push(61)
  assert.ok(placeFlower(tiny, 0, 'daisy.white'))
  for (let i = 0; i < 571; i++) assert.equal(next(tiny, true).sun, 0)
  assert.deepEqual(next(tiny, true), { energy: 0.2625, sun: 1 })
  assert.equal(tiny.garden.energy, 0.15)
})

test('F · the first parent chooses the species and a second pot cannot buy the same new hue twice', () => {
  const p = through(15)
  p.sun = 0
  assert.ok(addVariety(p, 'daisy.yellow'))
  assert.equal(crossed('daisy.white', 'tulip.red'), 'daisy.pink')
  assert.equal(crossed('tulip.red', 'daisy.white'), 'tulip.pink')
  assert.equal(plant(p, 'daisy.pink', 0, ['tulip.red', 'daisy.white']), 'parent')
  assert.equal(plant(p, 'daisy.pink', 0, ['daisy.white', 'tulip.red']), 'planted')
  assert.equal(plant(p, 'tulip.pink', 1), 'pigment')
  assert.equal(plant(p, 'daisy.orange', 1), 'sun')
  assert.equal(p.sun, 0)
  const parents = p.garden.known.slice()
  const serial = p.garden.pots[0].serial
  for (let i = 0; i < 2; i++) {
    grow(p.garden, ++p.attempts)
    assert.ok(!grow(p.garden, p.attempts))
  }
  assert.equal(harvest(p, serial), 'daisy.pink')
  assert.ok(parents.every((id) => p.garden.known.includes(id)))
  assert.equal(recipeFor(p, 'tulip.pink').cost, 1)
  p.sun = 5
  assert.equal(plant(p, 'tulip.orange', 0), 'planted')
  assert.equal(p.sun, 2)
  assert.equal(plant(p, 'daisy.orange', 1), 'pigment')
  assert.equal(p.sun, 2)
  assert.equal(plant(p, 'tulip.pink', 1), 'planted')
  assert.equal(p.sun, 1)
})

test('F · corrupted bed occupancy, impossible records and duplicate unlocks are rejected before restoration', () => {
  const p = through(15)
  fill(p, 0, p.garden.known.slice(0, 3))
  for (const corrupt of [
    (x: Bloom) => {
      x.garden.beds[1].push(x.garden.beds[0][0])
    },
    (x: Bloom) => {
      x.garden.beds[1].push('daisy.legend')
    },
    (x: Bloom) => {
      x.garden.beds[3].push(x.garden.beds[0].pop()!)
    },
    (x: Bloom) => {
      x.garden.record = Infinity
    },
    (x: Bloom) => {
      x.garden.record = 0
    },
    (x: Bloom) => {
      x.garden.record = 999
    },
    (x: Bloom) => {
      x.garden.energy = -1
    },
    (x: Bloom) => {
      x.garden.energy = 150
    },
    (x: Bloom) => {
      x.garden.harmonies = []
    },
    (x: Bloom) => {
      x.garden.harmonies.push('forged')
    },
    (x: Bloom) => {
      x.garden.filled.push(0)
    },
    (x: Bloom) => {
      x.garden.filled = []
    },
  ]) {
    const copy = structuredClone(p)
    corrupt(copy)
    assert.throws(() => validateBeds(copy))
  }
})
