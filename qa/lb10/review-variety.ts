// Run from the repository root with node --import tsx qa/lb10/review-variety.ts.
// The paper trial below only transforms in-memory Plan copies. No saves or balance writes.
import assert from 'node:assert/strict'
import { actionKey } from '../../src/lb10/bouquet'
import { campaign, config, rules, sections, studio, sum, supplies } from '../../src/lb10/catalog'
import { act, advance, createRun } from '../../src/lb10/counter'
import { through } from '../../src/lb10/fixtures'
import { friendBonuses } from '../../src/lb10/friends'
import type { Plan } from '../../src/lb10/order'
import { planFor } from '../../src/lb10/plan'
import { restoreBloom } from '../../src/lb10/profile'
import { visitFor } from '../../src/lb10/requests'
import { startShift } from '../../src/lb10/session'
import { serve } from '../../tests/lb10-pace'

const orders = (p: Plan) => p.guests.flatMap((g) => g.orders)
const first = (p: Plan) => p.guests[0].orders[0].bouquet
const sameKey = (p: Plan) => orders(p).map((o) => actionKey(o.bouquet))
const rows = campaign.flatMap(({ level, shifts }) =>
  shifts.map(({ sequence }, part) => {
    const p = through(level - 1)
    const make = (attempt: number, seed?: number) => {
      p.attempts = attempt - 1
      const plan = planFor(p, level, part, {
        seed,
        ...friendBonuses(p),
        specialVisit: visitFor(p, level, part),
      })
      return createRun(plan, attempt).plan
    }
    const plan = make(sequence),
      keys = sameKey(plan),
      retry = make(sequence + 1)
    const changed = (q: Plan) => sameKey(q).filter((k, i) => k !== keys[i]).length
    return {
      plan,
      retry: changed(retry),
      recast: retry.guests[0].friend !== plan.guests[0].friend,
      visit: retry.special?.at !== plan.special?.at,
      alt: changed(make(sequence, 42)),
    }
  }),
)
const plans = rows.map((r) => r.plan)
const label = (p: { id: string }) => p.id
const tally = (items: (string | number)[]) => {
  const total: Record<string, number> = {}
  for (const it of items) total[it] = (total[it] ?? 0) + 1
  return total
}
function series<T>(items: T[], value: (a: T) => string, id: (a: T) => string) {
  let hits = 0,
    len = 0,
    start = 0,
    best = 0
  items.forEach((v, i) => {
    if (i && value(v) === value(items[i - 1])) {
      hits++
      len++
    } else len = 1
    if (len > best) {
      best = len
      start = i + 1 - len
    }
  })
  return { hits, best, from: id(items[start]), to: id(items[start + best - 1]), value: value(items[start]) }
}

// Ignore order within the stem multiset. The same relabeling applies to every ticket of a shift.
const permutations = ['012', '021', '102', '120', '201', '210']
const forms = plans.map((p) => {
  const variants = permutations.map((map) => {
    const groups = p.guests.map((g) =>
      g.orders.map(({ bouquet: b }) =>
        b.bySlot
          .map((id) => map[p.buckets.findIndex((k) => k.id === id)])
          .sort()
          .join(''),
      ),
    )
    return {
      tags: groups.flatMap((g) => g.map((key, i) => g.length + ':' + i + ':' + key)),
      bag: groups.flat().sort().join('.'),
      grouped: groups
        .map((g) => g.sort().join('.'))
        .sort()
        .join('/'),
    }
  })
  return {
    variants,
    weight: orders(p)
      .map((o) => o.bouquet.bySlot.length)
      .join(''),
  }
})
const duplicates = (field: 'weight' | 'grouped' | 'bag') => {
  const groups = new Map<string, string[]>()
  forms.forEach((f, i) => {
    const key = field === 'weight' ? f.weight : f.variants.map((v) => v[field]).sort()[0]
    groups.set(key, [...(groups.get(key) ?? []), plans[i].id])
  })
  return { unique: groups.size, duplicates: [...groups.values()].filter((g) => g.length > 1) }
}
function edit(a: string[], b: string[]) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = d[0]
    d[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = d[j]
      d[j] = Math.min(above + 1, d[j - 1] + 1, diag + Number(a[i - 1] !== b[j - 1]))
      diag = above
    }
  }
  return d[b.length]
}
function common(a: string[], b: string[]) {
  let best = 0
  for (let i = 0; i < a.length - best; i++)
    for (let j = 0; j < b.length - best; j++) {
      let n = 0
      while (i + n < a.length && j + n < b.length && a[i + n] === b[j + n]) n++
      best = Math.max(best, n)
    }
  return best
}
const pairs = forms
  .flatMap(({ variants }, i) =>
    forms.slice(0, i).map((other, j) => {
      const left = other.variants[0].tags
      const edits = Math.min(...variants.map((v) => edit(left, v.tags)))
      const n = Math.max(left.length, variants[0].tags.length)
      const block = Math.max(...variants.map((v) => common(left, v.tags)))
      return {
        a: plans[j].id,
        b: plans[i].id,
        block,
        edits,
        n,
        similarity: 1 - edits / n,
        adjacent: i === j + 1,
        boundary: i === j + 1 && plans[i].level !== plans[j].level,
        openers: !plans[i].part && !plans[j].part && plans[i].level === plans[j].level + 1,
      }
    }),
  )
  .sort((a, b) => b.similarity - a.similarity || a.edits - b.edits)
const closest = (set: typeof pairs) => {
  const n = set.length,
    i = Math.floor(n / 2)
  return {
    n,
    best: set[0],
    longest: Math.max(...set.map((s) => s.block)),
    median: (set[i].similarity + set[n - 1 - i].similarity) / 2,
  }
}

// A zero denotes no arrow, including a ticket without a pin. Ties go forward.
const locations = (p: Plan) => {
  const cursor = { paper: 0, ribbon: 0, charm: 0 }
  const pages = sections.map((s) => supplies(s, p.level) as string[])
  const size = config.shopView.pageSize
  return orders(p).map(({ bouquet: b }) =>
    sections
      .map((s, i) => {
        const id = b[s]
        if (!id) return '0'
        const page = Math.floor(pages[i].indexOf(id) / size),
          n = Math.ceil(pages[i].length / size)
        assert.ok(page >= 0)
        const gap = (page - cursor[s] + n) % n
        cursor[s] = page
        return gap === 0 ? '0' : gap <= n / 2 ? '+'.repeat(gap) : '-'.repeat(n - gap)
      })
      .join(''),
  )
}
const turns = (p: Plan) => locations(p).join('').replaceAll('0', '').length
const touches = (p: Plan) =>
  sum(orders(p).map(({ bouquet: b }) => b.bySlot.length + 3 + Number(!!b.charm))) + turns(p)
const featured = (p: Plan) => Object.hasOwn(config.service.featured, p.id)
const summary = (ps: Plan[]) => {
  const keys = ps.map(sameKey)
  const overlaps = keys.flatMap((later, i) =>
    keys.slice(0, i).map((prior, j) => ({ n: common(later, prior), adjacent: i === j + 1 })),
  )
  const adjacent = ps.slice(1).map((b, i) => ({ a: ps[i], b }))
  const same = adjacent.filter(({ a, b }) => first(a).paper === first(b).paper)
  const arrows = ({ a, b }: (typeof adjacent)[number]) => locations(a)[0] === locations(b)[0]
  const repeat = same.filter(({ a, b }) => first(a).ribbon === first(b).ribbon)
  return {
    paper: series(ps, (p) => first(p).paper, label),
    shared: tally(overlaps.map((g) => g.n)),
    sharedNeighbors: tally(overlaps.filter((g) => g.adjacent).map((g) => g.n)),
    byChapter: [1, 2, 3].map((c) =>
      series(
        ps.filter((p) => campaign[p.level - 1].chapter === c),
        (p) => first(p).paper,
        label,
      ),
    ),
    ribbon: repeat.length,
    wrap: repeat.filter(({ a, b }) => first(a).charm === first(b).charm).length,
    key: repeat
      .filter(({ a, b }) => actionKey(first(a)) === actionKey(first(b)))
      .map(({ a, b }) => [a.id, b.id]),
    adjacentArrows: adjacent.filter(arrows).length,
    sameArrows: same.filter(arrows).length,
    anyMovement: adjacent.filter(arrows).filter(({ a }) => locations(a)[0] !== '000').length,
    sameRibbonAndArrows: repeat.filter(arrows).length,
    repeatsWithPaperArrows: same.filter(({ a }) => locations(a)[0][0] !== '0').length,
    allRibbons: adjacent.filter(({ a, b }) => first(a).ribbon === first(b).ribbon).length,
    nonEmpty: same.filter(arrows).filter(({ a }) => locations(a)[0] !== '000').length,
    boundaries: same.filter(({ a, b }) => a.level !== b.level).length,
    openers: series(
      ps.filter((p) => !p.part),
      (p) => first(p).paper,
      label,
    ).hits,
    scene: series(ps, (p) => (featured(p) ? orders(p).at(-1)!.bouquet.paper : first(p).paper), label).hits,
    inShift: sum(
      ps.map(
        (p) =>
          series(
            orders(p),
            (o) => o.bouquet.paper,
            () => p.id,
          ).hits,
      ),
    ),
    turns: sum(ps.map(turns)),
  }
}
// In a win without an ad continue, a rush deadline can end the shift before anybody leaves.
const effects = (p: Plan) =>
  p.goals.flatMap((g) => {
    if (!g) return []
    const pay = orders(p).map((o) => o.price)
    if (
      (g.kind === 'served' && g.value === pay.length) ||
      (g.kind === 'guests' && g.value === p.guests.length) ||
      (g.kind === 'lost' && !g.value && !p.limit) ||
      (g.kind === 'sales' && sum(pay) - Math.min(...pay) < g.value)
    )
      return ['all']
    return [g.kind]
  })
const stats = (ps: Plan[]) => {
  const bs = ps.flatMap(orders).map((o) => o.bouquet)
  return {
    n: ps.length,
    tickets: bs.length,
    counts: tally(bs.map((b) => b.bySlot.length)),
    groups: tally(ps.flatMap((p) => p.guests.map((g) => g.orders.length))),
    pins: bs.filter((b) => b.charm).length,
    turns: sum(ps.map(turns)),
    touches: sum(ps.map(touches)),
    timed: ps.filter((p) => p.limit).length,
    kinds: tally(ps.flatMap((p) => p.goals.flatMap((g) => (g ? [g.kind] : [])))),
    effects: tally(ps.flatMap(effects)),
    spare: tally(ps.map((p) => orders(p).length - p.required)),
  }
}
const intros = sections.flatMap((s) =>
  Object.keys(studio[s]).map((id) => {
    const p = plans.find((p) => orders(p).some((o) => o.bouquet[s] === id))
    if (p) assert.equal(first(p)[s], id)
    return { id: s + '.' + id, level: (studio[s] as Record<string, number>)[id], first: p?.level }
  }),
)
assert.ok(intros.filter((i) => i.first).every((i) => i.first === i.level))
const tickets = plans.flatMap((p) => orders(p).map(({ bouquet: b }, i) => ({ id: p.id + '.' + (i + 1), b })))
const lead = (p: Plan) => p.guests[0].friend
const repeated = (value: (p: Plan) => string, n: number) => {
  const groups: Plan[][] = []
  for (const p of plans) {
    const group = groups.at(-1)
    if (group && value(group[0]) === value(p)) group.push(p)
    else groups.push([p])
  }
  return groups.filter((g) => g.length >= n).map((g) => [g[0].id, g.at(-1)!.id, value(g[0]), g.length])
}
const breaks = campaign
  .filter((l) => l.event && l.level < campaign.length)
  .map(({ level }) => {
    const event = plans.filter((p) => p.level === level),
      next = plans.filter((p) => p.level === level + 1)
    const last = event.at(-1)!
    return {
      level,
      parts: next.length,
      limits: next.filter((p) => p.limit).length,
      total: [sum(event.map(touches)), sum(next.map(touches))],
      opening: [touches(last), touches(next[0])],
      turns: [turns(last), turns(next[0])],
    }
  })
const examples = plans
  .filter((p) => [5, 9, 10, 15, 26, 28, 34, 42, 43, 51, 55].includes(p.level))
  .map((p) => ({
    id: p.id,
    tickets: p.guests
      .map((g) =>
        g.orders
          .map(
            ({ bouquet: b }) =>
              b.bySlot
                .map((id) => p.buckets.findIndex((k) => k.id === id))
                .sort()
                .join('') + (b.charm ? '*' : ''),
          )
          .join('+'),
      )
      .join(' '),
    first: first(p).bySlot,
    style: first(p).shape,
    goals: p.goals,
    limit: p.limit,
    required: p.required,
    maxLost: p.maxLost,
    turns: turns(p),
    touches: touches(p),
  }))
const goalSeries = (p: Plan) => effects(p).join('+')

// Freeze introductions, scripted examples, paired ribbons, gift paper and lessons.
// Only choose even shifts in the interior of a run of identical opening papers.
const protect = new Set([
  ...intros.map((g) => g.level),
  ...studio.shapeAt,
  ...config.garden.unlockAtLevel,
  config.service.ribbonPairsAt,
  34,
  35,
  43,
  66,
])
const swap = (p: Plan, i: number, preserveEvents: boolean) => {
  const chapter = campaign[p.level - 1]
  if (
    chapter.chapter === 1 ||
    !(p.level % rules.chapterSize) ||
    featured(p) ||
    protect.has(p.level) ||
    (preserveEvents && chapter.event) ||
    !i ||
    !(i % 2) ||
    i === plans.length - 1
  )
    return p
  const a = first(p).paper
  if (a === 'cream' || a !== first(plans[i - 1]).paper || a !== first(plans[i + 1]).paper) return p
  const sheet = (id: typeof a) =>
    Math.floor(supplies('paper', p.level).indexOf(id) / config.shopView.pageSize)
  const b = orders(p)
    .map((o) => o.bouquet.paper)
    .find((q) => q !== a && q !== 'cream' && sheet(q) === sheet(a))
  if (!b) return p
  const transform = (src: Plan) => {
    const copy = structuredClone(src)
    for (const g of copy.guests)
      g.orders = g.orders.map((o) => {
        const paper = o.bouquet.paper === a ? b : o.bouquet.paper === b ? a : o.bouquet.paper
        return { ...o, bouquet: { ...o.bouquet, paper } }
      })
    return createRun(copy, i + 1).plan
  }
  const next = transform(p)
  assert.deepEqual(transform(next), p)
  assert.deepEqual(locations(next), locations(p))
  const partition = (plan: Plan) => sameKey(plan).map((k, _, all) => all.indexOf(k))
  assert.deepEqual(partition(next), partition(p))
  return next
}
function trial(keepEvents: boolean) {
  const after = plans.map((p, i) => swap(p, i, keepEvents))
  const changed = after.filter((p, i) => p !== plans[i])
  const touched = sum(
    after.map((p, i) => {
      const prev = sameKey(plans[i])
      return sameKey(p).filter((k, j) => k !== prev[j]).length
    }),
  )
  return { ids: changed.map(label), touched, stats: summary(after) }
}
// One old v17 save with a paper job in flight and its trial counterpart.
// Save, restore and finish the first ticket. Separately compare the normal pace fixture.
const proposed = plans.map((p, i) => swap(p, i, true))
const sample = proposed.findIndex(
  (p, i) => p !== plans[i] && !p.part && !p.special && first(p).bySlot.length === 1,
)
assert.ok(sample >= 0)
const check = (plan: Plan) => {
  const p = through(plan.level - 1)
  assert.equal(p.version, 17)
  assert.ok(startShift(p, plan))
  const run = p.run!,
    b = first(plan)
  assert.ok(act(run, { type: 'stem', id: b.bySlot[0] }).ok)
  assert.ok(act(run, { type: 'paper', id: b.paper }).ok)
  assert.equal(run.tray.job, 'paper')
  const resume = restoreBloom(JSON.parse(JSON.stringify(p))).run!
  assert.equal(JSON.stringify(resume.plan), JSON.stringify(plan))
  assert.deepEqual(resume.tray, run.tray)
  advance(resume, resume.tray.left)
  if (!resume.tray.ribbon) assert.ok(act(resume, { type: 'ribbon', id: b.ribbon }).ok)
  advance(resume, resume.tray.left)
  if (b.charm && !resume.tray.charm) assert.ok(act(resume, { type: 'charm', id: b.charm }).ok)
  assert.ok(act(resume, { type: 'give', guest: resume.guests[0].id }).ok)
  assert.equal(resume.score.served, 1)
  const test = createRun(plan, sample + 1),
    work = serve(test, 0.75)
  assert.equal(test.status, 'won')
  return { id: plan.id, work, time: test.elapsed, score: test.score }
}
const old = check(plans[sample])
assert.deepEqual(check(proposed[sample]), old)
console.log(
  JSON.stringify(
    {
      structural: {
        weight: duplicates('weight'),
        grouped: duplicates('grouped'),
        bag: duplicates('bag'),
        all: closest(pairs),
        within: closest(pairs.filter((p) => p.adjacent)),
        boundaries: closest(pairs.filter((p) => p.boundary)),
        openers: closest(pairs.filter((p) => p.openers)),
      },
      chapters: [1, 2, 3].map((c) => stats(plans.filter((p) => campaign[p.level - 1].chapter === c))),
      all: stats(plans),
      intros,
      lead: series(plans, lead, label),
      leadByLevel: series(
        plans.filter((p) => !p.part),
        lead,
        label,
      ),
      firstStem: series(plans, (p) => first(p).bySlot.slice().sort().join(','), label),
      sameTicket: series(tickets, (t) => actionKey(t.b), label),
      sameStem: series(tickets, (t) => t.b.bySlot.slice().sort().join(','), label),
      objectives: series(plans, goalSeries, label),
      identical: campaign
        .filter(({ level }) => new Set(plans.filter((p) => p.level === level).flatMap(effects)).size === 1)
        .map((l) => l.level),
      replay: {
        changed: sum(rows.map((r) => r.retry)),
        recast: rows.filter((r) => r.recast).length,
        visits: rows.filter((r) => r.visit).length,
        seed42: sum(rows.map((r) => r.alt)),
      },
      runs: { lead: repeated(lead, 4), paper: repeated((p) => first(p).paper, 8) },
      examples,
      breaks,
      current: summary(plans),
      trial: trial(false),
      ordinaryOnly: trial(true),
      restored: old,
    },
    null,
    2,
  ),
)
