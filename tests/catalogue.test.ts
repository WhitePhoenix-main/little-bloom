import assert from 'node:assert/strict'
import { test } from 'node:test'
import balance from '../BALANCE.json'
import { flowerIcon, shops } from '../src/catalogue'

const rules = balance.shifts
const positive = (n: number) => Number.isSafeInteger(n) && n > 0
const hex = /^#[0-9a-f]{6}$/i

test('each shop, flower, recipe and tool has a distinct name in both languages', () => {
  for (const items of [
    shops,
    shops.flatMap((s) => s.flowers),
    shops.flatMap((s) => s.recipes),
    shops.flatMap((s) => s.equipment),
  ]) {
    for (const i of [0, 1]) {
      const names = items.map((item) => item.name[i]?.trim())
      assert.ok(names.every(Boolean))
      assert.equal(new Set(names).size, names.length)
    }
  }
})

test('the three beds match three recognizable order icons in every shop', () => {
  for (const shop of shops) {
    assert.match(shop.color, hex)
    assert.equal(shop.flowers.length, balance.beds.length)
    assert.equal(new Set(shop.flowers.map((f) => f.shape)).size, shop.flowers.length)
    for (const flower of shop.flowers) {
      assert.match(flower.color, hex)
      assert.match(flower.center, hex)
      assert.ok(positive(flower.price) && flower.seconds > 0)
      const icon = flowerIcon(flower)
      assert.match(icon, /^<svg viewBox="0 0 48 48"/)
      assert.ok(icon.includes(flower.color) && icon.includes(flower.center))
      assert.doesNotMatch(icon, /undefined|NaN/)
    }
  }
})

test('each level adds a recipe, uses all beds and fits at least one full combo in the basket', () => {
  assert.ok(positive(balance.campaign.introLevels))
  for (const { levels, recipes, flowers } of shops) {
    const seen = new Set<number>()
    assert.equal(new Set(recipes.map((r) => r.need.join())).size, recipes.length)
    for (const { need } of recipes) {
      assert.equal(need.length, flowers.length)
      assert.ok(need.some(Boolean))
      assert.ok(need.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= rules.basket))
    }
    for (const { orders, tipSeconds, bonus } of levels) {
      assert.ok(orders.length >= rules.starCombo && tipSeconds > rules.wrapSeconds)
      assert.ok(positive(bonus))
      assert.ok(orders.some((n) => !seen.has(n)))
      for (const n of orders) {
        assert.ok(Number.isInteger(n) && recipes[n])
        seen.add(n)
      }
      flowers.forEach((_, i) => assert.ok(orders.some((n) => recipes[n].need[i] > 0)))
      const comboFits = orders.some((_, start) => {
        const run = orders.slice(start, start + rules.starCombo)
        return (
          run.length === rules.starCombo &&
          flowers.every((_, i) => run.reduce((sum, id) => sum + recipes[id].need[i], 0) <= rules.basket)
        )
      })
      assert.ok(comboFits)
    }
    assert.equal(seen.size, recipes.length)
  }
})

test('equipment is affordable from the local order book alone without repeats, tips or retail sales', () => {
  for (const { equipment, levels, recipes, flowers } of shops) {
    assert.equal(new Set(equipment.map((item) => item.kind)).size, equipment.length)
    assert.ok(equipment.some((item) => item.kind === 'auto'))
    for (const { cost, kind, value } of equipment) {
      assert.ok(positive(cost))
      if (kind === 'grow' || kind === 'wrap') assert.ok(value > 0 && value < 1)
      else if (kind === 'auto') assert.equal(value, 1)
      else {
        assert.ok(['tip', 'yield', 'price'].includes(kind) && positive(value))
        if (kind === 'yield') assert.ok(rules.stemsAtHarvest + rules.handCutExtra + value <= rules.basket)
      }
    }
    const rewards = recipes.map(({ need }) => need.reduce((sum, n, i) => sum + n * flowers[i].price, 0))
    const revenue = levels.map(({ bonus, orders }) => orders.reduce((sum, id) => sum + rewards[id], bonus))
    assert.ok(equipment.some(({ cost }) => cost <= revenue[0]))
    assert.ok(equipment.reduce((sum, item) => sum + item.cost, 0) <= revenue.reduce((a, b) => a + b, 0))
  }
})
