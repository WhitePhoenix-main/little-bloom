import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { setTimeout as wait } from 'node:timers/promises'
import { tsImport } from 'tsx/esm/api'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

// Single browser profile. The only test control is the public dev clock used by
// lb10-play. Recipe queries run on read-only profile snapshots in Node.
const { recipeFor, plantingBlock, slotsOpen } = await tsImport('../src/lb10/garden.ts', import.meta.url)
const { campaign, rules, garden, people, social, service, balance, mail, world, shopView } = data.bloom
const { values: options } = parseArgs({
  options: {
    label: { type: 'string', default: 'journey' },
    resume: { type: 'boolean' },
    through: { type: 'string' },
  },
})
assert.match(options.label, /^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$/)
const through = Number(options.through ?? campaign.length)
assert.ok(Number.isInteger(through) && through >= 1 && through <= campaign.length)
const folder = 'collection/' + options.label
const checkpoint = 'qa/lb10/' + folder + '/checkpoint.json'
if (!options.resume && existsSync(checkpoint)) throw Error('Use --resume or supply a fresh --label')
const saved = options.resume ? JSON.parse(await readFile(checkpoint, 'utf8')) : null
const log = saved?.log ?? {
  rows: [],
  plants: [],
  harvests: [],
  letters: [],
  visits: [],
  sessions: [],
  completedAt: [],
  harmonies: [],
}
const route = campaign.flatMap((l) =>
  l.shifts.map((s, part) => ({
    ...s,
    level: l.level,
    part,
    last: part === l.shifts.length - 1,
    event: l.event,
  })),
)
const catalogue = new Map(garden.varieties.map((v) => [v.id, v]))
const species = (id) => garden.species.indexOf(id.split('.')[0])
const keys = ['rainbow', 'family', ...garden.colors, ...garden.specialHarmony]
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0)
const album = (n) => Math.floor(Math.min(n, rules.albumCap) / rules.albumStep) * rules.albumSun
const mailSun = (p) => p.mail.activeDays * mail.taskSun
const bases = () => garden.varieties.filter((v) => v.source === 'base').length
const esc = async (ctx, to) => {
  await ctx.page.keyboard.press('Escape')
  await ctx.at(to)
}
const hud = async (ctx, to) => {
  await ctx.at('world')
  await ctx.hit('garden')
  await ctx.at('garden')
  await ctx.hit(to)
  await ctx.at(to)
}

// Prioritise named visitors, then the parents of the nine legends. Within
// the remaining varieties use the same order as the player's album.
const priority = [
  'daisy.yellow',
  'tulip.pink',
  'tulip.orange',
  'daisy.orange',
  'lavender.lilac',
  'daisy.lilac',
  'lily.sky',
  'daisy.peach',
  'tulip.raspberry',
  'iris.peach',
  'iris.sky',
  'lily.peach',
  'iris.raspberry',
  'lavender.sky',
  'daisy.raspberry',
  'tulip.peach',
  'lavender.peach',
  'lavender.raspberry',
  'daisy.legend',
  'tulip.legend',
  'lavender.legend',
  'daisy.coral',
  'chrysanthemum.white',
  'forgetmenot.sky',
  'camellia.peach',
  'peony.raspberry',
  'tulip.coral',
  'lily.coral',
  'iris.coral',
  'chrysanthemum.peach',
  'chrysanthemum.coral',
  'camellia.coral',
  'camellia.raspberry',
  'lily.legend',
  'camellia.legend',
  'iris.legend',
  'forgetmenot.coral',
  'forgetmenot.legend',
  'peony.coral',
  'peony.legend',
  'chrysanthemum.raspberry',
  'chrysanthemum.legend',
]
const candidates = [...new Set([...priority, ...catalogue.keys()])]
function nextSeed(p) {
  if (p.garden.pots.length >= slotsOpen(p)) return
  for (const id of candidates) {
    const recipe = recipeFor(p, id)
    if (!plantingBlock(p, recipe)) return recipe
  }
}
function totals(p) {
  const sums = (source, key) => sum(source.map((r) => r[key]))
  const byChapter = [1, 2, 3].map((i) =>
    sums(
      log.plants.filter((r) => r.chapter === i),
      'cost',
    ),
  )
  const costs = Object.fromEntries(
    ['gift', 'mix', 'transfer', 'mutation'].map((type) => [
      type,
      sums(
        log.plants.filter((r) => r.type === type),
        'cost',
      ),
    ]),
  )
  const sources = {
    story: sums(log.rows, 'story'),
    album: album(p.garden.known.length),
    visits: sums(log.visits, 'sun'),
    letters: sums(log.letters, 'sun'),
    beds: p.garden.filled.length * rules.sunPerBed,
    fountain: sums(log.rows, 'fountain'),
    mail: mailSun(p),
  }
  const spent = sum(byChapter),
    earned = sum(Object.values(sources))
  const taskCoins = log.rows.map(
    (row, i) => row.coins - (log.rows[i - 1]?.coins ?? 0) - row.storyCoins - row.extra,
  )
  assert.ok(taskCoins.every((amount) => amount === 0 || mail.taskCoins.includes(amount)))
  assert.equal(p.coins, sums(log.rows, 'storyCoins') + sums(log.rows, 'extra') + sum(taskCoins))
  assert.equal(p.sun, earned - spent, JSON.stringify({ earned, spent, sources, byChapter }))
  assert.equal(p.garden.serial, log.plants.length)
  assert.equal(p.garden.pots.length, log.plants.length - log.harvests.length)
  assert.equal(p.friends.letters.length, log.letters.length)
  assert.equal(p.friends.visits.length, log.visits.length)
  assert.equal(p.attempts, log.rows.length)
  assert.equal(p.wins, p.attempts)
  assert.equal(p.ads.credited, 0)
  assert.ok(p.sun >= 0 && !p.legacy && !p.mail.history.length)
  return {
    levels: p.cleared,
    shifts: p.wins,
    served: sums(log.rows, 'served'),
    stars: sums(log.rows, 'stars'),
    known: p.garden.known.length,
    planted: p.garden.serial,
    harvested: log.harvests.length,
    visits: log.visits.length,
    letters: log.letters.length,
    beds: p.garden.filled.length,
    harmonies: p.garden.harmonies.length,
    earned,
    spent,
    sun: p.sun,
    byChapter,
    costs,
    sources,
    coins: p.coins,
    storyCoins: sums(log.rows, 'storyCoins'),
    extraCoins: sums(log.rows, 'extra'),
    mailCoins: sum(taskCoins),
    photo: p.friends.photo,
  }
}
async function atomic(path, value) {
  await writeFile(path + '.tmp', JSON.stringify(value, null, 2) + '\n')
  // Windows can briefly lock a report while another process reads it.
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(path + '.tmp', path)
    } catch (error) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || attempt >= 12) throw error
      await wait(Math.min(1000, 40 * 2 ** attempt))
    }
  }
}
function proof(p) {
  const {
    attempts,
    cleared,
    wins,
    coins,
    sun,
    marks,
    garden,
    friends,
    gear,
    boosters,
    boosterChoices,
    display,
  } = p
  return JSON.parse(
    JSON.stringify({
      attempts,
      cleared,
      wins,
      coins,
      sun,
      marks,
      garden,
      friends,
      gear,
      boosters,
      boosterChoices,
      display,
    }),
  )
}
async function checkpointAtWorld(ctx, context, errors) {
  await ctx.at('world')
  const p = await ctx.state()
  assert.ok(!p.run && !p.payout)
  assert.deepEqual(errors, [])
  const summary = totals(p)
  const storage = await context.storageState()
  assert.equal(storage.origins.length, 1)
  assert.ok(storage.origins[0].localStorage.length)
  await atomic(checkpoint, { storage, proof: proof(p), log })
  await atomic('qa/lb10/' + folder + '/report.json', { summary, ...log })
  return summary
}

async function sow(ctx, shift) {
  const { hit, at, state, shot, top } = ctx
  while (true) {
    const p = await state()
    const recipe = nextSeed(p)
    if (!recipe) break
    const { id, parents, cost, type, duration } = recipe
    assert.ok(p.sun >= cost && parents.every((id) => p.garden.known.includes(id)))
    assert.notEqual(type, 'base')
    await hud(ctx, 'greenhouse')
    if (type === 'gift') await hit('gift-seed')
    else {
      await hit('catalogue')
      await at('colors')
      await hit('species', species(id))
      await hit('color', id)
      await at('recipe')
      await hit('to-house', id)
      await at('greenhouse')
    }
    const items = await top
      .locator('.equation [data-bloom]')
      .evaluateAll((nodes) => nodes.map((el) => el.dataset.bloom))
    assert.deepEqual(items, [...parents, id], id)
    if (!log.plants.some((r) => r.type === type)) await shot('first-' + type)
    await hit('plant', id)
    const after = await state()
    const pot = after.garden.pots.find((x) => x.id === id)
    assert.ok(pot && !pot.spent && !pot.video, id)
    assert.equal(pot.serial, p.garden.serial + 1)
    assert.equal(pot.left, duration)
    assert.equal(after.sun, p.sun - cost + mailSun(after) - mailSun(p))
    log.plants.push({
      shift: shift.id,
      serial: pot.serial,
      id,
      type,
      chapter: catalogue.get(id).chapter,
      cost,
      parents,
      duration,
      sun: after.sun,
    })
    await hit('home')
    await at('world')
  }
}
async function harvest(ctx, shift) {
  const { at, hit, state, shot } = ctx
  const p = await state()
  const ready = p.garden.pots.filter((pot) => !pot.left)
  if (!ready.length) return
  await hud(ctx, 'greenhouse')
  for (const pot of ready) {
    const before = await state()
    await hit('pot', pot.slot)
    await hit('harvest', pot.serial)
    await at('crop')
    const after = await state()
    assert.equal(after.garden.known.length, before.garden.known.length + 1)
    assert.equal(after.garden.known.at(-1), pot.id)
    assert.ok(!after.garden.pots.some((x) => x.id === pot.id))
    const n = after.garden.known.length
    const prize = album(n) - album(n - 1)
    assert.equal(after.sun, before.sun + prize + mailSun(after) - mailSun(before))
    log.harvests.push({ shift: shift.id, id: pot.id, serial: pot.serial, known: n, prize })
    if (pot.id === 'daisy.yellow' || pot.id.endsWith('legend') || n === catalogue.size)
      await shot('harvest-' + n + '-' + pot.id)
    await hit('back')
    await at('greenhouse')
  }
  await hit('home')
  await at('world')
}
async function deliveries(ctx, shift) {
  const { hit, at, state, shot } = ctx
  const p = await state()
  const ready = people.letters.filter(
    (l) =>
      l.after <= p.cleared &&
      !p.friends.letters.includes(l.after) &&
      l.needs.every((id) => p.garden.known.includes(id)),
  )
  if (!ready.length) return
  await hud(ctx, 'board')
  for (const letter of ready) {
    const before = await state()
    const id = 'letter-' + letter.after
    await hit('read-letter', id)
    await hit('accept-letter', id)
    assert.ok((await state()).friends.active.includes(id))
    // Visit the estate and reload before handing over the first available
    // request. The sign and menu must agree on what is ready to deliver.
    if (!log.letters.length) {
      await esc(ctx, 'garden')
      assert.equal(await ctx.find('board').locator('.alert-dot').count(), 1)
      await esc(ctx, 'world')
      await ctx.reload()
      await at('world')
      assert.equal(await ctx.find('board').locator('.alert-dot').count(), 1)
      assert.equal(await ctx.find('garden').locator('.alert-dot').count(), 1)
      await shot('ready-letter')
      await hud(ctx, 'board')
      await ctx.find('deliver-letter', id).waitFor()
      await shot('active-letter')
    }
    await hit('deliver-letter', id)
    await at('delivery')
    const after = await state()
    assert.equal(after.sun, before.sun + letter.sun)
    assert.ok(after.friends.letters.includes(letter.after) && !after.friends.active.includes(id))
    assert.deepEqual(after.garden.known, before.garden.known)
    log.letters.push({ shift: shift.id, id, sun: letter.sun, needs: letter.needs })
    await shot('thanks-' + id)
    await esc(ctx, 'board')
    assert.equal(await ctx.find('deliver-letter', id).count(), 0)
  }
  await esc(ctx, 'garden')
  assert.equal(await ctx.find('board').locator('.alert-dot').count(), 0)
  await esc(ctx, 'world')
  assert.equal(await ctx.find('board').locator('.alert-dot').count(), 0)
}
async function beds(ctx, shift) {
  const { hit, at, state, shot } = ctx
  const p = await state()
  const capacity = garden.bedsAfter.filter((x) => x <= p.cleared).length * rules.maxTypes
  if (!capacity) return
  const rank = (id) => catalogue.get(id).rarityDraft
  const top = p.garden.known
    .slice()
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, capacity)
  await hud(ctx, 'decor')
  for (const [index, id] of top.entries()) {
    const bed = Math.floor(index / rules.maxTypes),
      slot = index % rules.maxTypes
    const before = await state()
    const previous = before.garden.beds
    if (previous[bed][slot] === id) continue
    await hit('see-bed', bed)
    await hit('pick-bed', slot)
    await at('colors')
    await hit('species', species(id))
    await hit('color', id)
    await hit('choose', id)
    if (previous.some((row, i) => i !== bed && row.includes(id))) {
      await at('relocate')
      await hit('relocate', id)
    }
    await at('decor')
    const after = await state()
    assert.equal(after.garden.beds[bed][slot], id)
    const first = after.garden.filled.length - before.garden.filled.length
    assert.ok(first === 0 || first === 1)
    assert.equal(after.sun, before.sun + first * rules.sunPerBed + mailSun(after) - mailSun(before))
    assert.ok(after.garden.record >= before.garden.record)
  }
  assert.deepEqual((await state()).garden.beds.flat(), top)
  if ([10, 25, 50, 65, 75].includes(shift.level)) await shot('beds-' + shift.level)
  await esc(ctx, 'garden')
  await esc(ctx, 'world')
}

async function visitor(ctx, shift, bot, visit) {
  const { hit, at, state, shot, page } = ctx
  const { read, sell, tick } = bot
  const pending = (await state()).run.plan.special
  assert.ok(pending?.available, shift.id + ' · ' + visit.request)
  assert.equal(pending.bouquet.main, visit.request)
  let r = await read()
  while (r.special === 'pending') {
    const order = r.guests.find((g) => !g.special)?.orders[0]
    assert.ok(order)
    // Serve regular guests while the named visitor travels to the shop.
    await tick(0.5 * (order.bouquet.bySlot.length + 3))
    await sell(order)
    r = await read()
    assert.equal(r?.status, 'playing')
  }
  assert.equal(r.special, 'waiting')
  const ticket = r.guests.find((g) => g.special).orders[0]
  await page.waitForTimeout(shopView.enterMs + 60)
  await hit('order', ticket.id)
  await at('ticket')
  await shot('visit-' + shift.level)
  const before = await state()
  await hit('reserve')
  await at('counter')
  assert.ok((await read()).tray.special)
  await sell(ticket, { sequence: [] })
  const after = await state()
  assert.equal(after.run.special, 'served')
  assert.equal(after.run.score.served, before.run.score.served)
  assert.deepEqual(after.run.buckets, before.run.buckets)
  assert.ok(after.friends.visits.includes(visit.level))
  assert.equal(after.sun, before.sun + visit.sun)
  log.visits.push({ shift: shift.id, level: visit.level, request: visit.request, sun: visit.sun })
}
async function counter(ctx, shift) {
  const { id, level, part, last } = shift
  const { hit, at, top, state, shot } = ctx
  const before = await state()
  await hit('prepare', level)
  await at('prepare')
  assert.equal(await ctx.page.evaluate(() => window.bloom.top.id), level + '.' + part)
  const finale = last && level === campaign.length
  if (finale) {
    await hit('finale')
    await at('editor')
    await top.locator('input').fill('Сад друзей')
    await hit('shape', 'cloud')
    await hit('commit')
    await at('prepare')
    assert.equal((await state()).finale.name, 'Сад друзей')
  }
  await hit('launch')
  await at('counter')
  await ctx.page.waitForFunction(() => !window.bloom.locked)
  const p = await state()
  const plan = p.run.plan
  assert.equal(plan.id, id)
  assert.ok(!plan.prep && !plan.active && !plan.free)
  const expected = plan.guests.flatMap((g) => g.orders)
  if (finale) assert.deepEqual(expected.at(-1).bouquet, p.finale)
  const bot = player(ctx)
  const visit = people.visits.find((v) => v.level === level && part === social.visitPart)
  assert.equal(!!visit, !!plan.special)
  if (visit) await visitor(ctx, shift, bot, visit)
  await bot.win()
  await at('result')
  const after = await state(),
    pay = after.payout
  assert.ok(pay.success && pay.firstShift)
  assert.equal(pay.firstLevel, last)
  assert.equal(pay.served, expected.length)
  assert.equal(pay.level, level)
  assert.equal(pay.part, part)
  assert.equal(pay.base + pay.bonus, shift.firstWinTargetCoins)
  assert.equal(pay.stars, last ? 3 : 0)
  assert.equal(after.sun, before.sun + pay.sun + (visit?.sun ?? 0) + mailSun(after) - mailSun(before))
  assert.ok(after.coins >= before.coins + pay.coins)
  for (const pot of before.garden.pots) {
    const grown = after.garden.pots.find((x) => x.serial === pot.serial)
    assert.equal(grown.left, pot.left - 1)
    assert.ok(!grown.video && !grown.spent)
  }
  const story = last
    ? (service.gardenPrizes[level] ?? 0) +
      (level % rules.chapterSize === 0 ? balance.bossSun[level / rules.chapterSize - 1] : 0)
    : 0
  const fountain = pay.sun - story - (album(after.garden.known.length) - album(before.garden.known.length))
  assert.ok(Number.isInteger(fountain) && fountain >= 0)
  const row = {
    id,
    level,
    part,
    served: pay.served,
    stars: pay.gained,
    storyCoins: pay.base + pay.bonus + pay.chest,
    extra: pay.extra,
    story,
    fountain,
  }
  log.rows.push(row)
  if (last && level % rules.chapterSize === 0) {
    await hit('more')
    await at('party')
    await shot('chapter-' + level)
    await hit('home')
  } else await hit('end-home')
  if (last && level === rules.gardenAfter) {
    await at('seeds')
    await hit('gift-later')
  }
  await at('world')
  return row
}
async function finishAlbum(ctx) {
  const { hit, at, state, find, shot } = ctx
  const start = await state()
  assert.equal(start.garden.known.length, catalogue.size)
  await hud(ctx, 'album')
  await shot('finished-flowers')
  await hit('harmonies')
  for (const [i, key] of keys.entries()) {
    if (i) await hit('harmonies')
    await at('harmonies')
    for (let n = 0; n < Math.floor(i / world.harmonyPage); n++) await hit('leaf-through', 1)
    await hit('harmony-entry', i)
    await at('harmonyDetail')
    const index = i % garden.bedsAfter.length
    await hit('aim', index)
    if (await find('arrange').isDisabled()) await hit('aim', (index + 1) % garden.bedsAfter.length)
    await hit('arrange')
    await at('decor')
    const p = await state()
    assert.ok(p.garden.harmonies.includes(key), key)
    const ids = p.garden.beds.flat()
    assert.equal(ids.length, new Set(ids).size)
    assert.equal(p.sun, start.sun + mailSun(p) - mailSun(start))
    log.harmonies.push(key)
    if (i === keys.length - 1) await shot('legends')
  }
  await esc(ctx, 'album')
  await shot('complete-album')
  await hit('friends')
  await at('friends')
  await shot('friends')
  await hit('festival')
  await at('festival')
  await hit('take-photo')
  assert.equal((await state()).friends.photo, true)
  await shot('festival-photo')
  await esc(ctx, 'friends')
  await esc(ctx, 'album')
  await esc(ctx, 'garden')
  await esc(ctx, 'world')
}

await inBrowser(
  async ({ open, browser, root, errors }) => {
    const storageState = saved?.storage
    if (storageState) {
      assert.equal(storageState.origins.length, 1)
      const source = storageState.origins[0]
      assert.equal(new URL(source.origin).hostname, '127.0.0.1')
      source.origin = new URL(root).origin
    }
    const context = await browser.newContext({
      viewport: { width: 1440, height: 810 },
      locale: 'ru-RU',
      reducedMotion: 'reduce',
      storageState,
    })
    const ctx = await open({ context, extra: '&clock=manual' })
    ctx.page.setDefaultTimeout(90000)
    await ctx.at('world')
    const start = await ctx.state()
    if (saved) assert.deepEqual(proof(start), saved.proof, 'Checkpoint did not restore')
    else {
      assert.equal(start.coins + start.sun + start.attempts + start.cleared, 0)
      assert.deepEqual(start.garden.known, ['daisy.white'])
    }
    const session = { started: new Date().toISOString(), from: log.rows.length, browser: browser.version() }
    log.sessions.push(session)
    await checkpointAtWorld(ctx, context, errors)
    for (const shift of route.slice(log.rows.length)) {
      if (shift.level > through) break
      const row = await counter(ctx, shift)
      await harvest(ctx, shift)
      await deliveries(ctx, shift)
      if (shift.last && shift.event) await beds(ctx, shift)
      await sow(ctx, shift)
      const p = await ctx.state()
      for (const i of [1, 2, 3]) {
        if (
          !log.completedAt[i - 1] &&
          garden.varieties.every((v) => v.chapter > i || p.garden.known.includes(v.id))
        ) {
          log.completedAt[i - 1] = shift.id
          await hud(ctx, 'album')
          await ctx.shot('completed-' + i)
          await esc(ctx, 'garden')
          await esc(ctx, 'world')
        }
      }
      Object.assign(row, {
        sun: p.sun,
        coins: p.coins,
        known: p.garden.known.length,
        record: p.garden.record,
        growing: p.garden.pots.map((pot) => [pot.id, pot.left]),
        visits: log.visits.length,
        letters: log.letters.length,
      })
      const t = await checkpointAtWorld(ctx, context, errors)
      if (shift.last) {
        console.log(
          shift.id,
          '·',
          t.shifts,
          'shifts ·',
          t.known,
          'flowers ·',
          t.sun,
          'left /',
          t.spent,
          'spent ·',
          t.visits,
          'visits ·',
          t.letters,
          'letters',
        )
        if ([5, 10, 25, 50, 65, 75].includes(shift.level)) {
          await ctx.reload()
          await ctx.at('world')
          assert.deepEqual(proof(await ctx.state()), proof(p))
        }
      }
    }
    if (log.rows.length === route.length && !log.harmonies.length) await finishAlbum(ctx)
    session.stopped = new Date().toISOString()
    const t = await checkpointAtWorld(ctx, context, errors)
    console.log(t, log.completedAt)
    if (through === campaign.length) {
      assert.equal(t.levels, 75)
      assert.equal(t.shifts, 144)
      assert.equal(t.served, 1788)
      assert.equal(t.stars, 225)
      assert.equal(t.storyCoins, 37800)
      assert.equal(t.known, 117)
      assert.equal(t.planted, catalogue.size - bases())
      assert.equal(t.harvested, t.planted)
      assert.deepEqual(t.byChapter, [20, 66, 77])
      assert.deepEqual(t.costs, { gift: 0, mix: 18, transfer: 91, mutation: 54 })
      assert.equal(t.spent, 163)
      assert.equal(t.sources.story, 130)
      assert.equal(t.sources.album, 33)
      assert.equal(t.sources.visits, 12)
      assert.equal(t.sources.letters, 18)
      assert.equal(t.visits, 12)
      assert.equal(t.letters, 9)
      assert.equal(t.beds, 6)
      assert.equal(t.harmonies, 23)
      assert.equal(t.photo, true)
      await ctx.reload()
      await ctx.at('world')
      const last = await ctx.state()
      assert.deepEqual(totals(last), t)
      assert.deepEqual(last.garden.known.toSorted(), [...catalogue.keys()].sort())
      await hud(ctx, 'album')
      await ctx.shot('proof-after-reload')
    }
  },
  { folder },
)
