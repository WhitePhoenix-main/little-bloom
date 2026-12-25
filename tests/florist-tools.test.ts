import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrange } from '../src/layout'
import { Game, balance } from '../src/sim'
import { Lake } from '../src/lake'
import { Outlet } from '../src/campaign'
import { shops } from '../src/catalogue'
import { Shift, packed, readyToGive, bowTied, charmValue } from '../src/shifts'
import { orderTask } from '../src/service'
import {
  charmStation,
  charmSet,
  charms,
  type Charm,
  toolLabels,
  toolList,
  hasTools,
  ownedTool,
  isCharm,
  branches,
  type ToolAction,
} from '../src/florist-tools'

const layout = arrange(false)
function fixture(index: number) {
  const game =
    index === 0 ? new Game(layout) : index === 1 ? new Lake(layout) : new Outlet(layout, shops[index - 2])
  const shift = new Shift(game instanceof Outlet ? game : undefined)
  shift.refill(game)
  const [t, other] = shift.state.tickets
  function buy() {
    if (game instanceof Outlet) {
      game.earned = game.coins = game.spec.equipment.reduce((sum, e) => sum + e.cost, 0)
      for (const i of game.spec.equipment.keys()) assert.ok(game.equip(i))
    } else if (game instanceof Lake) {
      game.coins = branches.reduce((sum, b) => sum + game.upgradeCost(b), 0)
      for (const key of branches) assert.ok(game.improve(key))
    } else {
      game.coins = 10000
      assert.ok(game.upgrade(1))
      assert.ok(game.buy('speed'))
      game.sales = balance.hireAfterSales
      assert.ok(game.buy('hire'))
      assert.ok(game.upgrade(2))
      assert.ok(game.buy('auto'))
    }
  }
  const stock = game instanceof Lake ? game.stock : shift.state.stock
  function fill(ticket = t) {
    const basket = game instanceof Lake ? game.stock : shift.state.stock
    ticket.need.forEach((n, i) => {
      basket[i] = n
      for (let j = ticket.packed[i]; j < n; j++) assert.ok(shift.place(game, ticket, i))
    })
  }
  return { game, shift, t, other, buy, stock, fill }
}

test('every equipment purchase in all nine shops unlocks a usable action on the selected tray', () => {
  const seen = new Set<ToolAction>()
  for (let index = 0; index < shops.length + 2; index++) {
    let ornaments = 0
    for (const i of toolList(fixture(index).game).keys()) {
      const { game, shift, t, other, buy, stock, fill } = fixture(index)
      assert.equal(hasTools(game), false)
      assert.ok(!shift.useTool(game, t, i))
      buy()
      const tool = ownedTool(game, i)!
      assert.ok(tool, 'missing tool ' + index + '/' + i)
      const { action } = tool
      const pick = isCharm(action) ? action : i
      if (isCharm(action)) {
        for (const pin of charmSet(action)!) {
          assert.ok(!seen.has(pin))
          seen.add(pin)
        }
        ornaments++
      }
      seen.add(action)
      if (action === 'bunch' || action === 'mix') t.need.forEach((n, j) => (stock[j] = n))
      else if (action !== 'bloom') {
        assert.ok(!shift.useTool(game, t, pick))
        fill()
        if (action === 'knot' || isCharm(action)) assert.ok(shift.wrap(game, t, t.design.paper))
      }
      const before = structuredClone(shift.state)
      game.paused = true
      assert.ok(!shift.useTool(game, t, pick))
      game.paused = false
      shift.approach(t, game.time + 1)
      assert.ok(!shift.useTool(game, t, pick))
      shift.approach(t, game.time)
      assert.deepEqual(shift.state, before)
      assert.ok(shift.useTool(game, t, pick), index + '/' + action)
      assert.deepEqual(other.packed, before.tickets[1].packed)
      assert.notDeepEqual(t, before.tickets[0])
      if (action === 'bunch' || action === 'mix' || action === 'bloom') {
        if (action === 'bunch') assert.equal(t.packed.filter(Boolean).length, 1)
        if (action === 'mix')
          assert.deepEqual(
            t.packed,
            t.need.map((n) => Math.min(n, 1)),
          )
        if (action === 'bloom') {
          assert.equal(shift.state.cut.filter(Boolean).length, 1)
          const j = shift.state.cut.indexOf(true)
          assert.equal(t.packed[j], 1)
          assert.equal(game.beds[j].phase, 'ready')
          assert.ok(!shift.canCut(game, j))
          const copy = new Outlet(layout, (game as Outlet).spec)
          copy.load(game.snapshot(), (game as Outlet).installed)
          new Shift(copy).restore(copy, shift.state)
        }
        while (t.arrangement) assert.ok(shift.undo(game, t))
        assert.deepEqual(t.packed, before.tickets[0].packed)
        if (action !== 'bloom') assert.deepEqual(stock, t.need)
        continue
      }
      assert.ok(!shift.useTool(game, t, pick))
      if (action === 'sprigs') {
        assert.ok(t.arrangement?.sprigs)
        assert.ok(shift.wrap(game, t, t.design.paper))
        assert.equal(t.wrapping, 0)
      }
      if (action === 'press') {
        assert.equal(t.arrangement?.paper, t.design.paper)
        assert.equal(t.wrapping, 0)
      }
      if (action === 'knot') {
        assert.ok(readyToGive(t))
        assert.equal(t.arrangement!.finish, t.design.ribbon)
      }
      if (isCharm(action)) {
        assert.equal(t.arrangement!.charm, action)
        assert.ok(!readyToGive(t))
        shift.advance(game, 0, [])
        shift.advance(game, shift.patience + 1, [])
        assert.ok(shift.tie(game, t, t.design.ribbon))
        const copy = new Shift(shift.outlet)
        copy.restore(game, shift.state)
        const item = copy.state.tickets[0]
        assert.equal(item.arrangement?.charm, action)
        const coins = game.coins
        const receipt = copy.serve(game, item, 0)!
        assert.equal(receipt.tip, balance.counter.charmCoins)
        assert.equal(receipt.design?.charm, action)
        assert.equal(copy.serve(game, item, 0), null)
        assert.equal(game.coins, coins + receipt.amount)
        assert.equal(copy.state.fast, 0)
      }
    }
    assert.equal(ornaments, 1)
  }
  assert.deepEqual(seen, new Set(Object.keys(toolLabels)))
})

test('only new guests after a purchase ask for the local decoration in all nine shops', () => {
  const expected = ['leaf', 'shell', 'bee', 'crystal', 'drop', 'letter', 'seal', 'clover', 'star']
  for (const [index, charm] of expected.entries()) {
    const { game, shift, t, other, buy, fill } = fixture(index)
    assert.ok(shift.state.tickets.every((order) => !order.design.charm))
    fill()
    assert.ok(shift.wrap(game, t, t.design.paper))
    const original = structuredClone(shift.state.tickets)
    buy()
    shift.refill(game)
    assert.deepEqual(
      shift.state.tickets.map((order) => order.design),
      original.map((order) => order.design),
    )
    assert.deepEqual(t.arrangement, original[0].arrangement)
    shift.advance(game, balance.shifts.wrapSeconds, [])
    assert.ok(shift.tie(game, t, t.design.ribbon))
    assert.ok(shift.serve(game, t, 0))
    // On short shifts the entire line was already present when we bought the tool.
    if (original.length === shift.goal) {
      for (const waiting of [...shift.state.tickets]) {
        assert.equal(waiting.design.charm, undefined)
        fill(waiting)
        assert.ok(shift.wrap(game, waiting, waiting.design.paper))
        shift.advance(game, balance.shifts.wrapSeconds, [])
        assert.ok(shift.tie(game, waiting, waiting.design.ribbon))
        assert.ok(shift.serve(game, waiting, 0))
      }
      assert.ok(shift.next(game))
    }
    const request = shift.state.tickets[0]
    assert.equal(request.design.charm, charm, String(index))
    assert.equal(other.design.charm, undefined)
    assert.equal(charmValue(request), balance.counter.charmCoins)
    const pin = request.design.charm!
    assert.ok(!shift.useTool(game, request, pin))
    fill(request)
    assert.ok(shift.wrap(game, request, request.design.paper))
    shift.advance(game, shift.patience + 1, [])
    assert.ok(shift.tie(game, request, request.design.ribbon))
    assert.ok(bowTied(request))
    assert.equal(orderTask({ game, shift }, request).kind, 'charm')
    assert.ok(!readyToGive(request))
    const coins = game.coins
    assert.equal(shift.serve(game, request, 0), null)
    assert.equal(game.coins, coins)
    if (game instanceof Lake) {
      const offer = game.offers.find((o) => o.id === request.recipe)!
      assert.ok(offer.ready && !shift.canDispatch(game, offer))
    }
    assert.ok(shift.useTool(game, request, pin))
    assert.ok(!shift.useTool(game, request, pin))
    assert.equal(orderTask({ game, shift }, request).kind, 'give')
    const sale =
      game instanceof Lake
        ? shift.shipped(game, request.recipe!, game.send(request.recipe!), 0)
        : shift.serve(game, request, 0)
    assert.equal(sale?.design?.charm, charm)
    assert.equal(sale?.tip, balance.counter.charmCoins)
    assert.equal(game.coins, coins + sale!.amount)
  }
})

test('other equipment alone never enables requests, including when a legacy order is loaded', () => {
  for (let index = 0; index < shops.length + 2; index++) {
    const { game, shift } = fixture(index)
    game.coins = 10000
    if (game instanceof Outlet) {
      for (const [slot, tool] of game.spec.equipment.entries())
        if (!isCharm(tool.action)) assert.ok(game.equip(slot))
    } else if (game instanceof Lake) assert.ok(game.improve('basket'))
    else assert.ok(game.buy('speed'))
    const fresh = new Shift(shift.outlet)
    fresh.refill(game)
    assert.ok(!charmStation(game))
    assert.ok(fresh.state.tickets.every((t) => !t.design.charm))
    const save = structuredClone(fresh.state)
    Reflect.deleteProperty(save.tickets[0], 'design')
    fresh.restore(game, save)
    assert.deepEqual(fresh.state.tickets[0].design, shift.state.tickets[0].design)
  }
})

test('decoration cadence survives reload and serving the second guest first', () => {
  const { game, shift, buy, fill } = fixture(5)
  buy()
  // All waiting orders from before the purchase remain ordinary.
  shift.restore(game, shift.state)
  const waiting = shift.state.tickets.length
  for (let i = 0; i < shift.goal - 1; i++) {
    const t = shift.state.tickets[1]
    fill(t)
    assert.ok(shift.wrap(game, t, t.design.paper))
    if (t.design.charm) assert.ok(shift.useTool(game, t, t.design.charm))
    shift.advance(game, balance.shifts.wrapSeconds, [])
    assert.ok(shift.tie(game, t, t.design.ribbon))
    assert.ok(shift.serve(game, t, 0))
    const before = structuredClone(shift.state)
    shift.restore(game, shift.state)
    shift.refill(game)
    assert.deepEqual(shift.state, before)
    for (const order of shift.state.tickets)
      assert.equal(order.design.charm, ['letter', undefined, 'postage'][order.guest - waiting])
    assert.equal(shift.state.tickets[0].design.charm, undefined)
  }
})

test('wrong shop, unpaid requests and invalid decoration counters are rejected on load', () => {
  const { game, shift, buy } = fixture(5)
  const save = structuredClone(shift.state)
  save.tickets[0].design.charm = 'letter'
  assert.throws(() => shift.restore(game, save))
  buy()
  save.tickets[0].design.charm = 'shell'
  assert.throws(() => shift.restore(game, save))
  save.tickets[0].design.charm = 'letter'
  save.untilCharm = -1
  assert.throws(() => shift.restore(game, save))
  save.untilCharm = 0
  save.nextCharm = 3
  assert.throws(() => shift.restore(game, save))
  delete save.nextCharm
  save.tickets[0].packed = [...save.tickets[0].need]
  save.tickets[0].patience = 0
  assert.throws(() => shift.restore(game, save))
})

test('a save from the single-pin counter keeps its card and queues the next design', () => {
  const { game, shift, buy, fill, t } = fixture(5)
  buy()
  t.design.charm = 'letter'
  shift.state.untilCharm = 0
  fill()
  assert.ok(shift.wrap(game, t, t.design.paper))
  assert.ok(shift.useTool(game, t, 'letter'))
  const original = structuredClone(shift.state)
  shift.restore(game, original)
  assert.equal(original.nextCharm, undefined)
  const current = shift.state.tickets[0]
  assert.equal(current.arrangement?.charm, 'letter')
  shift.advance(game, balance.shifts.wrapSeconds, [])
  assert.ok(shift.tie(game, current, current.design.ribbon))
  assert.ok(shift.serve(game, current, 0))
  assert.equal(shift.state.tickets[0].design.charm, 'postage')
})

test('all 27 pins rotate across shifts and only the pictured design completes a required order', () => {
  const all = new Set<Charm>()
  for (let index = 0; index < shops.length + 2; index++) {
    const { game, shift, fill, buy } = fixture(index)
    buy()
    const { slot, choices } = charmStation(game)!
    assert.equal(choices.length, 3)
    const seen: Charm[] = []
    for (let visit = 0; visit < 20 && seen.length <= choices.length; visit++) {
      if (shift.done) assert.ok(shift.next(game))
      // Check rotation in arrival order, independent of the vacated slot.
      const t = shift.state.tickets.reduce((a, b) => (a.guest < b.guest ? a : b))
      const slotIndex = shift.state.tickets.indexOf(t)
      fill(t)
      assert.ok(shift.wrap(game, t, t.design.paper))
      const wanted = t.design.charm
      if (wanted) {
        const before = structuredClone(shift.state)
        const other = choices.find((pin) => pin !== wanted)!
        assert.ok(!shift.useTool(game, t, slot), 'the station cannot choose for the player')
        for (const wrong of choices.filter((pin) => pin !== wanted)) {
          assert.ok(!shift.canUseTool(game, t, wrong))
          assert.ok(!shift.useTool(game, t, wrong))
        }
        assert.deepEqual(shift.state, before)
        before.tickets[slotIndex].arrangement!.charm = other
        assert.throws(() => shift.restore(game, before))
        if (seen.length % 2 === 0) assert.ok(shift.useTool(game, t, wanted))
        all.add(wanted)
        seen.push(wanted)
      }
      shift.advance(game, shift.patience + 1, [])
      assert.ok(shift.tie(game, t, t.design.ribbon))
      if (wanted && !t.arrangement?.charm) {
        assert.equal(shift.serve(game, t, 0), null)
        assert.ok(shift.useTool(game, t, wanted))
      }
      shift.restore(game, shift.state)
      const restored = shift.state.tickets[slotIndex]
      const sale = shift.serve(game, restored, 0)!
      assert.equal(sale.design?.charm, wanted)
      assert.equal(sale.tip, wanted ? balance.counter.charmCoins : 0)
    }
    assert.deepEqual(new Set(seen.slice(0, choices.length)), new Set(choices))
    assert.equal(seen.at(-1), seen[0])
  }
  assert.deepEqual(all, new Set(Object.keys(charms)))
})

test('optional pins are local, require a purchase, and survive loading an older ticket', () => {
  for (const [index, choices] of Object.values(balance.counter.charmSets).entries()) {
    for (const pin of choices as Charm[]) {
      const { game, shift, t, fill, buy } = fixture(index)
      fill()
      assert.ok(shift.wrap(game, t, t.design.paper))
      assert.ok(!shift.useTool(game, t, pin))
      buy()
      assert.ok(!shift.useTool(game, t, index === 0 ? 'fish' : 'mushroom'))
      assert.ok(shift.useTool(game, t, pin))
      shift.advance(game, balance.shifts.wrapSeconds, [])
      assert.ok(shift.tie(game, t, t.design.ribbon))
      assert.equal(shift.state.nextCharm, undefined)
      shift.restore(game, shift.state)
      const item = shift.state.tickets[0]
      assert.ok(!item.design.charm)
      assert.equal(item.arrangement?.charm, pin)
      assert.ok(readyToGive(item))
    }
  }
})

test('the pier basket cannot steal a reserved stem or block both orders', () => {
  const { game, shift, t, other, buy, stock } = fixture(1)
  buy()
  const cap = (game as Lake).capacity
  stock.fill(cap)
  t.need = other.need = [cap, 0, 0]
  assert.ok(shift.useTool(game, t, 0))
  assert.ok(!shift.canUseTool(game, other, 0))
  assert.ok(!shift.useTool(game, other, 0))
  assert.equal(shift.available(game, 0), cap - 1)
  assert.equal(stock[0], cap)
  assert.ok(shift.undo(game, t))
  assert.equal(shift.available(game, 0), cap)
})

test('a stem bunch follows the last placed kind, undo removes sprigs with the last flower', () => {
  const { game, shift, t, buy, stock } = fixture(6)
  buy()
  t.need = [3, 2, 1]
  stock.fill(3)
  assert.ok(shift.place(game, t, 1))
  assert.ok(shift.useTool(game, t, 0))
  assert.deepEqual(t.packed, [0, 2, 0])
  assert.ok(shift.useTool(game, t, 3))
  assert.ok(shift.undo(game, t) && shift.undo(game, t))
  assert.equal(t.arrangement, undefined)
  assert.deepEqual(stock, [3, 3, 3])
})

test('unpaid, mismatched and premature decorations cannot be restored', () => {
  const { game, shift, t, buy, fill } = fixture(5)
  fill()
  assert.ok(packed(t))
  for (const change of [{ charm: 'letter' }, { sprigs: true }]) {
    const bad = structuredClone(shift.state)
    Object.assign(bad.tickets[0].arrangement!, change)
    assert.throws(() => shift.restore(game, bad))
  }
  buy()
  assert.ok(shift.wrap(game, t, t.design.paper))
  assert.ok(shift.useTool(game, t, 'letter'))
  const bad = structuredClone(shift.state)
  bad.tickets[0].arrangement!.charm = 'bee'
  assert.throws(() => shift.restore(game, bad))
  const empty = fixture(5)
  assert.throws(() => empty.shift.restore(empty.game, shift.state))
})
