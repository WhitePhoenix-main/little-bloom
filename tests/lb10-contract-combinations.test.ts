import assert from 'node:assert/strict'
import { test } from 'node:test'
import { language, setLanguage } from '../src/i18n'
import { harmonyName, harmonyHint } from '../src/lb10/beds'
import { bouquet, harmonyRate, ownBase, signaturePrice, templates, validBouquet } from '../src/lb10/bouquet'
import {
  campaign,
  catalog,
  config,
  flower,
  garden,
  harmony,
  harmonyKeys,
  hue,
  kind,
  materialIds,
  materialName,
  sections,
  shades,
  shapeName,
  shapes,
  species,
  varietyName,
  type Shape,
} from '../src/lb10/catalog'
import { priceFor } from '../src/lb10/counter-orders'
import { postalDecorName } from '../src/lb10/daily'
import { offers } from '../src/lb10/equipment'
import { completeAlbum } from '../src/lb10/fixtures'
import { freePlan } from '../src/lb10/free'
import { friendIds, friendInfo } from '../src/lb10/friends'
import { pairRecipe } from '../src/lb10/horticulture'
import { board } from '../src/lb10/requests'
import { focus, levelTitle, periodName, story } from '../src/lb10/story'

test('Contract · every ordered pair uses the first species, an authored mix or a distinct transferable shade', (t) => {
  const p = completeAlbum()
  const key = (a: string, b: string) => [a, b].sort().join('/')
  const map = new Map(Object.entries(garden.mix).map(([shade, [a, b]]) => [key(a, b), shade]))
  let mixes = 0,
    copies = 0,
    legends = 0
  for (const first of p.garden.known)
    for (const second of p.garden.known) {
      const same = flower(first) === flower(second)
      const shade = hue(second)
      const expected = same || shade === 'legend' ? undefined : flower(first) + '.' + shade
      const copy = pairRecipe(p, [first, second], 'copy')
      assert.equal(copy?.id, expected)
      if (copy) copies++
      const [a, b] = garden.mutationParentsDraft[Math.floor(kind(first) / 3)]
      const pair = key(hue(first), shade)
      const result = same && key(a, b) === pair ? 'legend' : map.get(pair)
      const mix = pairRecipe(p, [first, second], 'mix')
      assert.equal(mix?.id, result ? flower(first) + '.' + result : undefined)
      if (mix) mixes++
      if (mix?.type === 'mutation') legends++
    }
  assert.equal(legends, 18)
  assert.equal(copies, species.length * (species.length - 1) * shades.length * (shades.length - 1))
  assert.equal(mixes, legends + 2 * map.size * species.length ** 2)
  t.diagnostic(JSON.stringify({ parentPairs: p.garden.known.length ** 2, copies, mixes, legends }))
})

test('Contract · all shade triples obey the single best harmony and bouquet species limit', (t) => {
  const trials = new Set<string>(),
    usable = new Set<string>()
  const groups = new Map(garden.specialHarmony.map((k) => [k.split(' ').sort().join('/'), k]))
  let triples = 0
  for (const a of shades)
    for (const b of shades)
      for (const c of shades) {
        const colors = [a, b, c]
        const group = groups.get([...colors].sort().join('/'))
        const palette = new Set(colors).size
        for (const pattern of [
          [0, 0, 0],
          [0, 0, 1],
          [0, 1, 2],
        ]) {
          const ids = pattern.map((n, i) => species[n] + '.' + colors[i])
          if (new Set(ids).size < 3) continue
          const types = new Set(pattern).size
          const expected =
            group ??
            (palette === 1 ? a : palette === 3 ? (types === 3 ? 'rainbow' : types === 1 ? 'family' : '') : '')
          const tier = group ? 3 : palette === 1 ? 2 : expected ? 1 : 0
          const actual = harmony(ids)
          assert.deepEqual(actual, { key: expected, points: tier })
          if (expected) trials.add(expected)
          triples++
          if (types === 3) {
            if (expected) usable.add(expected)
            const b = bouquet(ids)
            assert.equal(harmonyRate(b), [0, 5, 10, 15][tier])
            assert.equal(signaturePrice(b), Math.round((20 * (120 + 5 * tier)) / 100))
          }
        }
      }
  assert.deepEqual(trials, new Set(harmonyKeys))
  assert.deepEqual(usable, new Set(harmonyKeys.filter((k) => k !== 'family')))
  assert.throws(() => bouquet(['daisy.red', 'daisy.white', 'daisy.yellow']))
  t.diagnostic(JSON.stringify({ triples, bedHarmonies: trials.size, bouquetHarmonies: usable.size }))
})

test('Contract · every material, size and silhouette gives the advertised additive integer prices', (t) => {
  const p = completeAlbum()
  p.reputation = 1600
  const plan = freePlan(p, 'own', 2, 'flora', { prep: 'basket' })
  const signature = 'bouquet-1'
  let checked = 0
  for (const { n, shape } of templates) {
    const ids = ['daisy.white', 'tulip.red', 'lavender.violet', 'tulip.red', 'daisy.white'].slice(0, n)
    for (const paper of materialIds('paper'))
      for (const ribbon of materialIds('ribbon'))
        for (const charm of [null, ...materialIds('charm')]) {
          const b = bouquet(ids, {
            paper,
            ribbon,
            charm,
            shape: shape as Shape,
            id: signature,
            name: 'Pricing',
          })
          assert.ok(validBouquet(b, p.garden.known))
          assert.equal(b.shape, shape)
          const price = 8 + 4 * n + (charm ? 3 : 0)
          const bonus = n >= 3 ? 5 : 0
          assert.equal(ownBase(b), price)
          assert.equal(signaturePrice(b), Math.round((price * (100 + 20 + bonus)) / 100))
          for (const shift of [0, 3, 5, 8, 15, 18, 20, 23])
            assert.equal(signaturePrice(b, shift), Math.round((price * (100 + 20 + bonus + shift)) / 100))
          assert.equal(
            priceFor(plan, { bouquet: b, price, bonus, signature }),
            Math.round((price * (100 + 20 + 15 + 30 + bonus)) / 100),
          )
          checked++
        }
  }
  assert.equal(checked, 7840)
  t.diagnostic(checked + ' compositions')
})

test('Contract · story, friendship, letters, supplies, harmonies and equipment text follow RU and EN without reloading the model', (t) => {
  const prior = language()
  const p = completeAlbum()
  let strings = 0
  try {
    for (const lang of ['ru', 'en'] as const) {
      setLanguage(lang)
      const list = [
        ...campaign.flatMap((l) => [
          levelTitle(l.level),
          focus(l.level),
          ...l.shifts.flatMap((_, i) => [periodName(l.level, i), story(l.level, i)]),
        ]),
        ...friendIds.flatMap((id) => {
          const f = friendInfo(id)
          return [f.place, f.line, f.bonus]
        }),
        ...board(p).map((card) => card.title),
        ...config.mail.parcels.map(postalDecorName),
        ...Array.from(catalog.keys(), varietyName),
        ...shapes.map(shapeName),
        ...sections.flatMap((group) => materialIds(group).map((id) => materialName(group, id))),
        ...harmonyKeys.flatMap((key) => [harmonyName(key), harmonyHint(key)]),
        ...[0, 1, 2].flatMap((index) =>
          offers(p, index).flatMap((o) => [o.title, o.value, o.next].filter(Boolean)),
        ),
      ]
      for (const value of list) {
        assert.ok(value.trim())
        assert.doesNotMatch(value, lang === 'en' ? /[\u0400-\u04ff]/ : /[a-z]{2,}/i)
        assert.doesNotMatch(value, /undefined|NaN|\[object /)
      }
      strings += list.length
    }
  } finally {
    setLanguage(prior)
  }
  t.diagnostic(strings + ' localized strings')
})
