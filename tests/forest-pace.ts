import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { forestLevels, chapter } from '../src/forest'
import { Profile } from '../src/profile'
import { arrange } from '../src/layout'
import { expandBasket } from '../src/purchases'
import { playForest } from './play-forest'

const folder = 'qa/forest-chapter'
mkdirSync(folder, { recursive: true })
const step = 0.75
const gear = ['tray2', 'basket1', 'speed', 'hire', 'basket2', 'auto', 'basket3']
function run(shop: boolean) {
  const layout = arrange(false)
  let p = new Profile(layout)
  p.shift.state.chapter!.seed = 12345678
  let costs = 0
  const rows: (number | string)[][] = []
  for (const l of forestLevels) {
    const ready: number[] = []
    playForest(p, step, true, (_, wait) => ready.push(wait))
    const { game, shift } = p
    for (const [i, r] of shift.state.run!.rounds.entries()) {
      const n = l.phases[i].orders.length
      rows.push([
        l.id,
        i + 1,
        ready[i],
        r.ms / 1000,
        n,
        r.quick,
        ((100 * r.quick) / n).toFixed(1),
        r.combo,
        r.errors,
        i === l.phases.length - 1 ? shift.rating : '',
      ])
    }
    if (shop) {
      for (const u of chapter.upgrades.filter((u) => gear.includes(u.id) && u.afterClear === l.id)) {
        const before = game.coins
        assert.ok(
          u.id === 'tray2'
            ? shift.buyTray(game)
            : u.id.startsWith('basket')
              ? expandBasket(game, u.cost)
              : game.buy(u.id as 'speed' | 'hire' | 'auto'),
        )
        assert.equal(before - game.coins, u.cost)
        costs += u.cost
      }
    }
    p = Profile.restore(p.snapshot(), layout)
  }
  assert.equal(costs, shop ? 910 : 0)
  assert.equal(rows.length, 29)
  const total = (i: number) => rows.reduce((n, r) => n + Number(r[i]), 0)
  const data = [
    'level,part,wait_s,active_s,orders,quick,quick_pct,best_combo,errors,stars_after_level',
    ...rows.map((row) => row.join(',')),
  ]
  writeFileSync(folder + (shop ? '/upgraded.csv' : '/base.csv'), data.join('\n') + '\n')
  return {
    step,
    costs,
    levels: p.cleared(0),
    parts: rows.length,
    orders: total(4),
    quick: total(5),
    errors: total(8),
    stars: p.stars(0),
    wait: total(2),
    active: total(3).toFixed(2),
    coins: p.game.coins,
  }
}
console.table([run(false), run(true)])
