import {
  activeVisit,
  chapter,
  check,
  forestLevels,
  growPlots,
  meets,
  natural,
  plotsOpen,
  ratingFor,
  sum,
  unlockBeds,
  type Round,
} from './forest'
import type { Shift, State } from './shifts'
import { balance, hz, type Game } from './sim'
import { charmStation } from './florist-tools'
import { validTray } from './free-trays'
import { validateGameState } from './snapshot'

const { rules, hybrids } = chapter
const prices = (game: Game, need: number[]) => sum(need.map((n, i) => n * game.price(i)))
export function currentRound(s: State): Round {
  const r = s.run!
  const tips = sum(r.receipts.map((row) => row.tip)),
    pins = sum(r.receipts.map((row) => row.pin))
  return {
    quick: s.fast,
    combo: s.best,
    errors: r.errors,
    ms: r.ms,
    base: s.revenue - tips - pins,
    tips,
    pins,
    neighbors: 0,
  }
}
function preparePart(s: State) {
  const r = s.run!
  delete r.checkpoint
  r.phase = 'waiting'
  r.receipts = []
  r.ms = r.fraction = r.errors = 0
  s.preparing = true
  s.tickets = []
  s.revenue = s.best = s.streak = s.comboLeft = s.fast = s.served = 0
}
export function retryPart(s: State, game: Game) {
  const cp = s.run!.checkpoint!
  // Rare sales are the only forest payments allowed during a pending part.
  const credit = s.chapter!.rareCoins - cp.rareCoins
  game.restore(cp.game)
  game.earned += credit
  game.coins += credit
  s.stock = cp.stock
  s.cut = cp.cut
  s.trays = cp.trays
  if (cp.pendingTray) s.pendingTray = cp.pendingTray
  else delete s.pendingTray
  preparePart(s)
}

export function closePart(shift: Shift, game: Game) {
  const s = shift.state,
    b = s.chapter!,
    r = s.run!,
    part = shift.part!,
    level = shift.story!
  if (!r.checkpoint || !['playing', 'decision'].includes(r.phase)) return
  const visit = activeVisit(r)
  if (visit) {
    r.phase = 'decision'
    visit.open = true
    return
  }
  const row = currentRound(s)
  if (s.served !== part.orders.length || !meets(part.required, row)) {
    r.phase = 'retry'
    return
  }
  // Until this point neither the till nor the optional neighbor order has moved.
  for (const entry of r.receipts) {
    const need = part.orders[entry.guest].need
    row.neighbors += game.sellBouquet(need) - prices(game, need)
  }
  r.rounds.push(row)
  b.bouquets += s.served
  let credit = row.tips + row.pins
  delete r.checkpoint
  if (r.part + 1 < level.phases.length) {
    r.part++
    preparePart(s)
  } else {
    const stars = ratingFor(level, r.rounds)
    const first = s.day === b.best.length
    const prev = b.best[s.day] ?? 0
    const improved = Math.max(0, stars - Math.max(1, prev))
    const bonus = (first ? level.firstClearBonus : rules.repeatClearBonus) + improved * rules.extraStarCoins
    credit += bonus
    r.result = { first, stars, bonus, improved }
    b.best[s.day] = Math.max(prev, stars)
    // An ambiguous old aggregate remains a floor until individual grades are known.
    s.stars =
      Math.max(b.legacyStars, sum(b.best.slice(0, b.inherited).map((n) => n ?? 0))) +
      sum(b.best.slice(b.inherited) as number[])
    b.wreath = b.best.length === forestLevels.length && b.best.every((n) => n === 3)
    r.phase = 'won'
    s.revenue = sum(r.rounds.map((v) => v.base + v.pins + v.tips + v.neighbors)) + bonus
    unlockBeds(game, b)
    growPlots(b)
  }
  game.earned += credit
  game.coins += credit
}

export function validateForest(shift: Shift, game: Game) {
  const s = shift.state,
    b = s.chapter!,
    r = s.run,
    level = shift.story
  check(
    b.version === chapter.campaignVersion && Array.isArray(b.best) && b.best.length <= forestLevels.length,
  )
  const n = b.best.length
  check(
    natural(b.inherited, Math.min(n, balance.campaign.introLevels)) &&
      typeof b.legacyPier === 'boolean' &&
      typeof b.legacyDecor === 'boolean',
  )
  check(b.best.every((v, i) => (v === null ? i < b.inherited : natural(v, 3) && v > 0)))
  check(natural(b.legacyStars))
  check(!b.legacyDecor || game.beds[1].level > 0)
  check(b.inherited < balance.campaign.introLevels || b.legacyPier)
  check(b.legacyStars >= b.inherited && (!b.inherited ? !b.legacyStars : true))
  check(
    s.stars ===
      Math.max(b.legacyStars, sum(b.best.slice(0, b.inherited).map((n) => n ?? 0))) +
        sum(b.best.slice(b.inherited) as number[]),
  )
  check(b.wreath === (n === forestLevels.length && b.best.every((v) => v === 3)))
  check(
    natural(b.bouquets, game.bouquetStems) &&
      natural(b.attempts) &&
      natural(b.free) &&
      natural(b.wins, b.attempts + b.free),
  )
  check(b.wins >= n - b.inherited + b.free && (n === forestLevels.length || !b.free))
  const minimum = forestLevels.slice(b.inherited, n).flatMap((l) => l.phases.flatMap((p) => p.orders))
  check(b.bouquets >= minimum.length && game.bouquetStems >= sum(minimum.map((o) => sum(o.need))))
  check(natural(b.seed, 0xffffffff) && s.shortIntro === undefined && s.forestStars === undefined)
  check(Array.isArray(b.freeBeds) && new Set(b.freeBeds).size === b.freeBeds.length)
  check(
    b.freeBeds.every(
      (i) => i > 0 && natural(i, game.beds.length - 1) && n >= chapter.flowers[i].availableAfterClear,
    ),
  )
  check(chapter.flowers.every((f, i) => n < f.availableAfterClear || game.beds[i].level))
  check(
    Array.isArray(b.rare) &&
      b.rare.length === hybrids.length &&
      Array.isArray(b.plots) &&
      b.plots.length === plotsOpen(n),
  )
  for (const p of b.plots)
    if (p !== null) {
      check(
        natural(p.kind, hybrids.length - 1) &&
          b.rare[p.kind].known &&
          natural(p.growth, Math.min(b.wins, hybrids[p.kind].growthClears)),
      )
    }
  for (const [i, f] of b.rare.entries()) {
    const h = hybrids[i]
    check([f.known, f.seen, f.bloomed].every((v) => typeof v === 'boolean') && (!f.bloomed || f.known))
    if (h.cross) check(!f.known || n >= h.afterClear)
    else check(f.known === (n >= h.afterClear || b.rare[0].sold > 0))
    check(
      natural(f.cut, f.bloomed ? b.wins * b.plots.length : 0) &&
        natural(f.sold, f.cut) &&
        natural(f.stock, f.cut),
    )
    const used = hybrids.filter((child, j) => child.cross?.includes(h.id) && b.rare[j].known).length
    check(f.stock + f.sold + used === f.cut)
  }
  check(
    natural(b.rareCoins, game.earned) && b.rareCoins === sum(b.rare.map((f, i) => f.sold * hybrids[i].price)),
  )
  check(typeof b.lastSale === 'string' && (b.rareCoins ? /^\d+-\d+$/.test(b.lastSale) : !b.lastSale))
  if (!level) {
    check(!r && n === forestLevels.length && s.day === n + b.free - Number(s.served === shift.goal))
    return
  }
  check(s.day <= n && s.forestTier === undefined && s.untilCharm === undefined)
  // Random pins rotate only in free play. Preserve the cursor across story replays.
  if (s.nextCharm !== undefined) {
    const tool = charmStation(game)
    check(!!tool && natural(s.nextCharm, tool.choices.length - 1))
  }
  const part = shift.part!
  check(
    !!part &&
      natural(s.served, part.orders.length) &&
      natural(s.fast, s.served) &&
      natural(s.best, s.fast) &&
      natural(s.streak, s.best),
  )
  check(
    Number.isFinite(s.comboLeft) && s.comboLeft >= 0 && s.comboLeft <= rules.comboSec && natural(s.revenue),
  )
  const validateStock = (state: Pick<State, 'stock' | 'cut' | 'trays' | 'pendingTray'>, beds = game.beds) => {
    const trays = state.trays
    check(Array.isArray(trays) && [1, 2].includes(trays.length) && trays.length === s.trays.length)
    check(!state.pendingTray || (trays.length === 1 && state.pendingTray.packed.some(Boolean)))
    const all = state.pendingTray ? [...trays, state.pendingTray] : trays
    check(all.every((t) => validTray(t, game, rules.wrapSec)))
    check(
      Array.isArray(state.cut) &&
        state.cut.length === beds.length &&
        state.cut.every((v, i) => typeof v === 'boolean' && (!v || beds[i].phase === 'ready')),
    )
    check(Array.isArray(state.stock) && state.stock.length === beds.length)
    state.stock.forEach((v, i) => {
      const held = sum(
        all.map((t) =>
          t.arrangement?.finish === 'loose'
            ? t.arrangement.order.slice(t.arrangement.prior ?? 0).filter((k) => k === i).length
            : 0,
        ),
      )
      check(natural(v, beds[i].level ? game.capacity - held : 0))
    })
  }
  validateStock(s)
  check(Array.isArray(s.tickets))
  if (s.preparing !== undefined)
    check(s.preparing === true && !s.served && !s.tickets.length && !s.revenue && !s.comboLeft)
  if (!r) {
    check(s.preparing)
    return
  }
  check(typeof r.phase === 'string' && Array.isArray(r.receipts))
  check(Number.isFinite(r.fraction) && r.fraction >= -1e-6 && r.fraction < 1)
  check(
    Array.isArray(r.prices) &&
      r.prices.length === game.beds.length &&
      r.prices.every(
        (v, i) =>
          v === game.price(i) ||
          (r.phase === 'won' && (v === 0 || balance.beds[i].prices.slice(0, game.beds[i].level).includes(v))),
      ),
  )
  const quoted = (need: number[]) => sum(need.map((v, i) => v * r.prices[i]))
  check(r.id === b.attempts && r.id > 0 && r.key === level.key && natural(r.part, level.phases.length - 1))
  check(
    ['playing', 'waiting', 'retry', 'won', 'decision'].includes(r.phase) &&
      (r.phase === 'waiting') === !!s.preparing,
  )
  check(natural(r.errors) && natural(r.ms) && natural(r.elapsed) && r.elapsed >= r.ms && natural(r.nextRoll))
  check(Array.isArray(r.visits) && r.visits.length <= level.special.limit)
  for (const [i, v] of r.visits.entries()) {
    const h = hybrids[v.kind]
    check(
      v.id === r.id + '-' + (i + 1) &&
        natural(v.kind, hybrids.length - 1) &&
        level.special.weights[h.id] > 0 &&
        v.price === h.price,
    )
    check(
      typeof v.available === 'boolean' && typeof v.open === 'boolean' && natural(v.step, v.available ? 3 : 0),
    )
    if (v.decision === undefined) check(i === r.visits.length - 1 && v.available === b.rare[v.kind].stock > 0)
    else
      check(
        !v.open &&
          (v.decision === 'declined' || (v.decision === 'sold' && v.step === 3 && b.rare[v.kind].sold)),
      )
  }
  const won = r.phase === 'won'
  check(Array.isArray(r.rounds) && r.rounds.length === r.part + Number(won))
  for (const [i, row] of r.rounds.entries()) {
    const p = level.phases[i]
    check(
      ['quick', 'combo', 'errors', 'ms', 'base', 'tips', 'pins', 'neighbors'].every((k) =>
        natural(row[k as keyof Round]),
      ),
    )
    check(row.quick <= p.orders.length && row.combo <= row.quick && meets(p.required, row))
    check(
      row.base === sum(p.orders.map((o) => quoted(o.need))) &&
        row.pins >= p.orders.filter((o) => o.charm).length * rules.charmCoins,
    )
  }
  check(
    (r.phase === 'decision') ===
      !!(
        activeVisit(r)?.open &&
        (s.served === shift.goal ||
          r.ms > (part.required.maxActiveSec ?? Infinity) * 1000 ||
          r.errors > (part.required.maxErrors ?? Infinity))
      ),
  )
  const failedLimit =
    r.ms > (part.required.maxActiveSec ?? Infinity) * 1000 || r.errors > (part.required.maxErrors ?? Infinity)
  if (r.phase === 'playing') check(!failedLimit && s.served < shift.goal)
  if (r.phase === 'retry')
    check(!activeVisit(r) && (failedLimit || (s.served === shift.goal && !meets(part.required, shift.round))))
  if (r.phase === 'waiting') check(!activeVisit(r) && !r.ms && !r.errors)
  if (won) {
    check(typeof r.result?.first === 'boolean' && (!r.result.first || n === s.day + 1))
    check(
      !activeVisit(r) &&
        n > s.day &&
        s.served === shift.goal &&
        r.result?.stars === ratingFor(level, r.rounds) &&
        r.result.stars > 0 &&
        r.result.stars <= b.best[s.day]!,
    )
    check(
      natural(r.result.improved, r.result.stars - 1) &&
        r.result.bonus ===
          (r.result.first ? level.firstClearBonus : rules.repeatClearBonus) +
            rules.extraStarCoins * r.result.improved,
    )
    check(
      s.revenue ===
        sum(r.rounds.map((row) => row.base + row.tips + row.pins + row.neighbors)) + r.result.bonus,
    )
  } else check(!r.result)
  const cp = r.checkpoint
  if (won || r.phase === 'waiting') check(!cp)
  else {
    check(cp && cp.id === r.id && cp.part === r.part && natural(cp.rareCoins, b.rareCoins))
    const snap = cp.game
    validateGameState(snap, hz)
    check(
      snap.earned + b.rareCoins - cp.rareCoins === game.earned &&
        snap.coins + b.rareCoins - cp.rareCoins === game.coins,
    )
    check(
      snap.beds.every((v, i) => v.level === game.beds[i].level) &&
        snap.auto === game.auto &&
        snap.speed === game.speed &&
        snap.hired === game.hired &&
        (snap.basketLevel ?? 0) === game.basketLevel,
    )
    check(
      snap.bouquetStems === game.bouquetStems &&
        JSON.stringify(snap.remaining) === JSON.stringify(game.remaining),
    )
    validateStock(cp, snap.beds)
  }
  const issued = s.served + s.tickets.length
  check(s.tickets.length === (s.preparing ? 0 : Math.min(part.seats, shift.goal - s.served)))
  check(Array.isArray(r.receipts) && r.receipts.length === s.served)
  const ids = [...s.tickets, ...r.receipts].map((t) => t.guest)
  check(new Set(ids).size === issued && ids.every((v) => natural(v, issued - 1)))
  for (const t of s.tickets) {
    const o = part.orders[t.guest]
    check(
      t.key === r.part + '-' + t.guest &&
        t.recipe === null &&
        t.design.paper === o.paper &&
        t.design.ribbon === o.ribbon &&
        t.design.charm === o.charm,
    )
    check(
      t.need.length === o.need.length &&
        o.need.every((v, i) => v === t.need[i]) &&
        t.packed.length === o.need.length &&
        t.packed.every((v) => v === 0),
    )
    check(
      !t.wrapping &&
        !t.arrangement &&
        (t.patience === null ||
          (Number.isFinite(t.patience) && t.patience >= 0 && t.patience <= part.tipSec)),
    )
  }
  let due = 0
  for (const v of r.receipts) {
    const o = part.orders[v.guest]
    check(
      natural(
        v.tip,
        rules.quickTip * rules.comboTipCap + balance.campaign.shops.length * balance.shifts.chapterTip,
      ),
    )
    check(v.pin === rules.charmCoins || (!o.charm && v.pin === 0))
    due += quoted(o.need) + v.pin + v.tip
  }
  if (!won) check(s.revenue === due)
  else {
    const final = r.rounds.at(-1)!
    check(
      final.base + final.pins + final.tips === due &&
        final.errors === r.errors &&
        final.ms === r.ms &&
        final.quick === s.fast &&
        final.combo === s.best,
    )
  }
}
