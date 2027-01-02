// Run from the repository root with Node 24+ and the local Little Bloom Git history:
// node --import tsx tests/fixtures/lb10/early/generate.mjs
// Default checks existing files only. Add --write to regenerate the fixed JSON
// files below. The game and normal test suite never load historical sources.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { registerHooks, createRequire } from 'node:module'
import { unzipSync } from 'fflate'
import { format } from 'prettier'
import { importProfile } from '../../../../src/lb10/storage.ts'

const early = '0a8265c9041d33086dbaebc1bc9e1baa6c6ab94f'
const later = 'ce338c9e740cbff8db8573723a80df0e4c429f63'
const root = 'tests/fixtures/lb10/early'
const { transformSync } = createRequire(import.meta.resolve('tsx'))('esbuild')

// Read only the pinned local sources. The two authors of v2 records had
// different shift ledgers, so keep their ESM module caches separate.
function tree(commit) {
  const base = 'archive://' + commit + '/'
  const paths =
    commit === early
      ? ['src', 'tests', 'BALANCE.json', 'qa/stage10/designs.json']
      : ['src', 'BALANCE.json', 'tests/campaign.test.ts']
  const archive = unzipSync(
    execFileSync('git', ['archive', '--format=zip', commit, ...paths], { maxBuffer: 48 * 1024 * 1024 }),
    { filter: (entry) => /\.(ts|json)$/.test(entry.name) },
  )
  const txt = (file) => Buffer.from(archive[file]).toString('utf8')
  const lines = (file, a, b) =>
    txt(file)
      .split(/\r?\n/)
      .slice(a - 1, b)
      .join('\n')
  const extra = {}
  const hooks = registerHooks({
    resolve(specifier, ctx, next) {
      if (specifier.startsWith(base) || (specifier.startsWith('.') && ctx.parentURL?.startsWith(base))) {
        const url = new URL(specifier, ctx.parentURL).href
        return { url: url.endsWith('.ts') || url.endsWith('.json') ? url : url + '.ts', shortCircuit: true }
      }
      return next(specifier, ctx)
    },
    load(url, ctx, next) {
      if (!url.startsWith(base)) return next(url, ctx)
      const path = url.slice(base.length)
      const source = extra[path] ?? txt(path)
      return {
        shortCircuit: true,
        format: 'module',
        source: path.endsWith('.json')
          ? 'export default ' + source
          : transformSync(source, { loader: 'ts', format: 'esm', target: 'esnext', sourcefile: path }).code,
      }
    },
  })
  return { txt, lines, extra, load: (path) => import(base + path), close: () => hooks.deregister() }
}

function fixture(path, text) {
  if (process.argv.includes('--write')) writeFileSync(path, text)
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), JSON.parse(text), path)
}

async function model(t) {
  const { Profile } = await t.load('src/profile.ts')
  const { arrange } = await t.load('src/layout.ts')
  const { encode, decode } = await t.load('src/journal.ts')
  function read(text) {
    return decode(text, (d) => Profile.restore(d, arrange(false))).value
  }
  function verify(text, old = read(text)) {
    const { snapshot } = JSON.parse(text)
    const p = importProfile(text)
    assert.deepEqual(p.legacy?.original, snapshot)
    assert.equal(p.sun, old.sunshine)
    const wallet = snapshot.campaign?.outlets.reduce((n, _, i) => n + (old.outletAt(i)?.coins ?? 0), 0) ?? 0
    assert.equal(p.coins, old.forest.coins + (old.lake?.coins ?? 0) + (old.collected ?? 0) + wallet)
    return p
  }
  return { read, verify, encode, arrange }
}

const originals = new Map()
async function originalsAndRules() {
  const t = tree(early)
  const { txt, lines, extra, load } = t
  // Expose the private location tables to this extractor. All historic
  // actions, saves, replay decisions and assertions use the original code.
  extra['src/festival-voyage-rules.ts'] =
    txt('src/festival-voyage-rules.ts') + '\nexport {roads,detours,visits,tides}'
  const { read, verify, encode } = await model(t)
  let body = (lines('tests/trails.test.ts', 1, 367) + '\n' + lines('tests/trails.test.ts', 502, 541))
    .replace(
      "import { test } from 'node:test'",
      'export const queue=[];const test=(title,fn)=>queue.push(fn)',
    )
    .replace(
      "import { decode, encode, fileLimit } from '../src/journal'",
      `
 import { decode, encode as oldWriter, fileLimit } from '../src/journal'
 export const records = new Map(), progress=[]
 const stage=p=>progress.push(oldWriter(p.snapshot()))
 const hold=text=>{const entry=JSON.parse(text);records.set(JSON.stringify(entry.snapshot),text);return text}
 const encode=(...args)=>hold(oldWriter(...args))
 `,
    )
    .replace('const copy = decode(old,', 'hold(old); const copy = decode(old,')
    .replace(
      'assert.equal(Profile.restore(restored.snapshot(), arrange(false)).sunshine, 0)',
      'encode(restored.snapshot()); assert.equal(Profile.restore(restored.snapshot(), arrange(false)).sunshine, 0)',
    )
  // Also read unfinished routes and shops at the boundaries between orders.
  for (const [needle, owner] of [
    ['solve(t, i)', 'p'],
    ['assert.ok(n.select(i))', 'profile'],
    ['assert.ok(s.select(i))', 'p'],
    ['while (m.plan.length) assert.ok(m.sail())', 'p'],
    ['assert.ok(c.deliver())', 'street'],
    ['assert.ok(park.open() && park.open())', 'visitor'],
    ['assert.ok(f.begin())', 'guest'],
    ['if (!f.making) continue', 'guest'],
  ]) {
    assert.ok(body.includes(needle))
    body = body.replace(needle, 'stage(' + owner + '); ' + needle)
  }
  extra['tests/reader.ts'] = body
  const { queue, records, progress } = await load('tests/reader.ts')
  assert.equal(queue.length, 4)
  for (const fn of queue) await fn({ diagnostic: () => {} })
  const accepted = new Map()
  for (const text of records.values()) {
    let old
    try {
      old = read(text)
    } catch {
      // Negative cases in the original suite have already asserted failure.
      assert.throws(() => importProfile(text))
      continue
    }
    verify(text, old)
    const { version, snapshot } = JSON.parse(text)
    if (!accepted.has(version)) accepted.set(version, [])
    accepted.get(version).push({ text, snapshot, sun: old.sunshine })
  }
  for (const text of progress) verify(text)
  const count = [...accepted.values()].flat().length
  assert.equal(count, 30)
  for (const [version, records] of [...accepted.entries()].sort()) {
    const longest = records.reduce((a, b) => (a.text.length > b.text.length ? a : b))
    const richest = records.reduce((a, b) => (a.sun > b.sun ? a : b))
    function save(record, label = '') {
      const text = version === 1 ? record.text : encode(record.snapshot, 33, 1712345678901)
      const p = verify(text)
      assert.equal(p.sun, record.sun)
      const name = version + label
      originals.set(name, text)
      fixture(root + '/v' + name + '.json', text + '\n')
    }
    save(version === 8 ? richest : longest)
    if (version === 2 || version === 5) save(records.at(-1), '-spent')
    if (version === 8) save(longest, '-active')
  }
  console.log('0.11.0 ·', count, 'verified saves,', progress.length, 'intermediate checkpoints')

  const { levels, rules } = await load('src/trails')
  const { greenhouse, requests } = await load('src/nursery')
  const { streamRules, fields } = await load('src/stream')
  const { mailRules } = await load('src/mail-rules')
  const { voyages } = await load('src/mail')
  const { craftRules } = await load('src/craft-rules')
  const { parkRules, parks } = await load('src/park-levels')
  const { festivalRules } = await load('src/festival-acts')
  const scenes = {
    levels,
    rules,
    greenhouse,
    requests,
    streamRules,
    fields,
    mailRules,
    voyages,
    craftRules,
    parkRules,
    parks,
    festivalRules,
  }

  const { orderFor, budget, episodeOf } = await load('src/craft-rules')
  const orders = []
  for (let i = 0; i < 42; i++) {
    const sides = episodeOf(i).branch ? [0, 1] : [-1]
    orders.push(
      sides.map((side) => {
        const job = orderFor(i, side)
        return { job, budget: budget(job) }
      }),
    )
  }
  const { festivalGrow, festivalVoyage, festival, lake } = JSON.parse(txt('BALANCE.json'))

  const { roads, detours, visits, tides } = await load('src/festival-voyage-rules')
  const data = buildTables(scenes, { orders, festivalGrow, festivalVoyage, festival, lake })
  const list = (a) => a.map((n) => n.toString(36)).join('')
  data.festival = {
    ...data.festival,
    traits: festivalGrow.traits,
    supports: festivalGrow.supports,
    deep: festivalGrow.deep,
    roads: detours.map(([skip, extra]) =>
      list(
        roads
          .filter((_, k) => !skip.includes(k))
          .concat(extra)
          .flat(),
      ),
    ),
    visits: visits.flat().map(list),
    tides: tides.map(list),
  }
  data.lake = lake.capacity
  const file = 'src/lb10/legacy-early-data.json'
  fixture(file, await format(JSON.stringify(data), { parser: 'json', printWidth: 110 }))
  t.close()
}
function buildTables(h, x) {
  const digit = (n) => {
    if (!Number.isInteger(n) || n < 0 || n > 35) throw Error('digit ' + n)
    return n.toString(36)
  }
  const list = (a) => a.map(digit).join('')
  const p = h.parkRules
  const codes = [
    'beds',
    'trees',
    'seats',
    'tea',
    'shade',
    'shore',
    'hives',
    'garden',
    'bridges',
    'view',
    'lakes',
    'picnic',
    'perfume',
    'plaza',
    'ring',
    'avenue',
    'grove',
    'orchard',
    'lit',
    'pair',
    'lamps',
    'warm',
    'junction',
  ]
  const goals = (b) => list(Object.entries(b.goals).flatMap(([k, n]) => [codes.indexOf(k), n]))
  const rules = h.craftRules
  const recipeAt = rules.recipes.map((_, i) =>
    x.orders.findIndex((a) => a[0].job.list.some((r) => r.id === i)),
  )
  for (const [i, pair] of x.orders.entries())
    for (const { job } of pair)
      for (const [j, recipe] of rules.recipes.entries())
        if (job.list.some((r) => r.id === j) !== i >= recipeAt[j]) throw Error('recipe')
  return {
    trail: {
      pierStars: h.rules.pierStars,
      size: h.rules.chapterSize,
      choices: h.rules.choices,
      min: h.rules.toBloom,
      levels: h.levels.map(
        (l) => digit(l.solution.length - Number(l.solution.includes(l.cells.indexOf('P')))) + l.cells,
      ),
    },
    nursery: {
      seeds: h.greenhouse.starterSamples,
      garden: h.greenhouse.gardenSamples,
      size: h.greenhouse.tasksPerStory,
      choices: h.greenhouse.storyChoices,
      perSun: h.greenhouse.storiesPerSunshine,
      tasks: h.requests.map(
        (m) =>
          list([
            Number(m.mode.includes('kin')) +
              2 * Number(m.mode.includes('relay')) +
              4 * Number(m.mode.includes('cycle')),
            m.offset,
            m.solution.length,
            ...m.sources,
          ]) +
          '.' +
          list(m.goals),
      ),
    },
    stream: {
      size: h.streamRules.chapterSize,
      choices: h.streamRules.choices,
      limit: h.streamRules.gateLimit,
      fields: h.fields.map(
        (f) =>
          list([
            f.base,
            f.capacity,
            f.start,
            f.boards,
            f.gates,
            f.solution.reduce((n, p) => p.pour.reduce((a, b) => a + b, n), 0),
          ]) +
          f.flowers
            .map((id, i) => (id === -1 ? '-' : id === -2 ? '#' : digit(f.needs[i] * 2 + (id % 2))))
            .join('') +
          list(
            f.weather.map((w, i) => f.blocked[i] * 5 + ['sun', 'cloud', 'rain', 'heat', 'fog'].indexOf(w)),
          ),
      ),
    },
    mail: {
      size: h.mailRules.chapterSize,
      choices: h.mailRules.choices,
      weights: h.mailRules.weights,
      fragile: h.mailRules.fragile,
      history: h.mailRules.history,
      draft: h.mailRules.draftSize,
      visits: h.voyages.map((v) => {
        const lanes = Array(12).fill('-')
        for (const l of v.lanes) {
          const i = l.b === 6 ? 6 + l.a : l.a
          if (l.b !== 6 && l.b !== (l.a + 1) % 6) throw Error('endpoint')
          lanes[i] = digit((l.cost - 1) * 4 + l.rule)
        }
        return (
          list([
            v.capacity,
            v.limit,
            v.budget,
            v.crews.reduce((a, k) => a + (1 << k), 0),
            v.tides.length,
            ...v.tides,
          ]) +
          lanes.join('') +
          list(v.cargo.flatMap((p) => [p.from, p.to, p.kind + 4 * Number(p.via)]))
        )
      }),
    },
    craft: {
      size: rules.storySize,
      history: rules.history,
      count: rules.signature.length,
      at: list(recipeAt),
      recipes: rules.recipes.map(list),
      supplies: rules.shipments.map(list),
      boosts: rules.boosts.map(list),
      jobs: x.orders.map((pair) =>
        pair
          .map(
            ({ job, budget }) =>
              list([job.event, budget, ...job.full]) +
              '.' +
              list(job.trades.flatMap((t) => [t.product, t.qty, ...t.needs])),
          )
          .join('/'),
      ),
    },
    park: {
      size: p.seasonSize,
      choices: p.choices,
      archive: p.archiveLimit,
      history: p.history,
      unlock: p.unlocks,
      goals: codes,
      plots: h.parks.map((x) => digit(x.w) + x.terrain.join('') + '/' + x.briefs.map(goals).join('/')),
    },
    festival: {
      seasons: x.festival.requiredSeasons,
      history: x.festival.history,
      sow: x.festivalGrow.history,
      sail: x.festivalVoyage.history,
      supplies: x.festival.supplies,
      props: x.festival.props.flatMap((acts) => acts.flatMap((level) => level.map(list))),
    },
  }
}

async function rewrites() {
  const t = tree(later)
  const { read, verify, encode, arrange } = await model(t)
  const selection = new Map([
    ['rewrite-1', '2-pier'],
    ['rewrite-2', '2-rewritten'],
    ['rewrite-2-spent', '2-rewritten-spent'],
    ['prepare-5-spent', '11-mail'],
    ['gift-8', '15-festival'],
  ])
  let count = 0
  function save(key, text) {
    verify(text)
    count++
    if (selection.has(key)) fixture(root + '/v' + selection.get(key) + '.json', text + '\n')
  }
  for (const [name, text] of originals) {
    const p = read(text)
    save('rewrite-' + name, encode(p.snapshot(), 34, 1712345678902))
    if (!p.trail || p.trail.active) continue
    assert.ok(p.go(0, arrange(false), true))
    save('prepare-' + name, encode(p.snapshot(), 35, 1712345678903))
    assert.ok(p.claimWelcome())
    save('gift-' + name, encode(p.snapshot(), 36, 1712345678904))
  }
  assert.equal(count, 17)
  console.log('ce338c9 ·', count, 'verified re-saves and prepared shifts')
  t.close()
}

async function resumedShops() {
  const releases = [
    '03a38b2321dd982c7a0b392f09491737da8eb91c',
    '9f3d038b4553ab034a0f605505b27f2272f45560',
    later,
  ]
  let count = 0
  for (const revision of releases) {
    const t = tree(revision)
    const { read, verify, encode, arrange } = await model(t)
    // Replay the transition used by the old app at load time. An unlocked
    // minigame allowed its own counter before the previous counter was won.
    const run = revision === later
    if (run) t.extra['tests/action.ts'] = t.lines('tests/campaign.test.ts', 1, 70) + '\nexport {playLevel}'
    const play = run ? (await t.load('tests/action.ts')).playLevel : undefined
    for (const [name, text] of originals) {
      const p = read(text)
      if (!p.trail) continue
      if (p.trail.active) p.resumeCampaign(arrange(false))
      else assert.ok(p.go(2, arrange(false)))
      const resumed = encode(p.snapshot(), 37, 1712345678905)
      const open = verify(resumed)
      assert.equal(open.cleared, 25)
      count++
      if (revision === releases[0] && name === '2-spent') fixture(root + '/v9-resumed.json', resumed + '\n')
      if (!play) continue
      if (name === '8-active') fixture(root + '/v11-festival.json', resumed + '\n')
      const restored = read(resumed)
      if (restored.shift.preparing) assert.ok(restored.shift.start(restored.game))
      play(restored)
      const result = encode(restored.snapshot(), 38, 1712345678906)
      const won = verify(result)
      assert.equal(won.cleared, 26)
      count++
      if (name === '2') fixture(root + '/v14-trail.json', result + '\n')
      if (name === '8-active') fixture(root + '/v14-festival.json', result + '\n')
    }
    t.close()
  }
  assert.equal(count, 40)
  console.log('03a38b2 to ce338c9 ·', count, 'resumed counters and verified wins')
}

await originalsAndRules()
await rewrites()
await resumedShops()
console.log('Verified all archived tables and 20 original files')
