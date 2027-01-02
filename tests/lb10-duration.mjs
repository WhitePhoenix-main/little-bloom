import assert from 'node:assert/strict'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { setTimeout as wait } from 'node:timers/promises'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'
import { assertRealtime, playTimed, timing } from './lb10-time-input.mjs'

// A real-time scripted player, not a human playtest. Examples:
// node tests/lb10-duration.mjs --label brief --through 3
// node tests/lb10-duration.mjs --label brief --resume --through 75
// node tests/lb10-duration.mjs --label continuous --through 75
// node tests/lb10-duration.mjs --label retry --through 2 --stall-once L02-S1 --stall-ms 42000
const { campaign, rules } = data.bloom
const path = campaign.flatMap(({ level, shifts }) =>
  shifts.map(({ id, shop }, part) => ({
    id,
    level,
    part,
    shop,
    last: part === shifts.length - 1,
    finale: id === campaign.at(-1).shifts.at(-1).id,
  })),
)
const defaults = {
  'tap-ms': 620,
  'read-ms': 900,
  'brief-ms': 5800,
  'result-ms': 4100,
  'world-ms': 1800,
  'party-ms': 6700,
  'retry-ms': 2800,
  'stall-ms': 42000,
  'stall-once': '',
  variation: 0.12,
  seed: 7109,
}
const strings = [
  'label',
  'through',
  'shifts',
  'max-retries',
  'recoveries',
  'stop-after-orders',
  ...Object.keys(defaults),
]
const { values: cli } = parseArgs({
  options: {
    ...Object.fromEntries(strings.map((k) => [k, { type: 'string' }])),
    resume: { type: 'boolean' },
    help: { type: 'boolean' },
  },
})
if (cli.help) {
  console.log(
    'node tests/lb10-duration.mjs --label <id> [--resume] [--through 3] [--shifts N] [--max-retries 3]',
  )
  console.log(
    'Новый профиль с уровня 1. --through задаёт последний уровень, --shifts ограничивает число новых побед.',
  )
  console.log('Продолжение предыдущего профиля требует --resume. Паузы в мс. Разброс в долях, например 0.12.')
  console.log('Один намеренный простой задаётся --stall-once L02-S1 --stall-ms 42000.')
  console.log(
    'Для проверки возобновления укажите --stop-after-orders 1. --recoveries 2 ограничивает автоперезапуски браузера.',
  )
  console.log(
    Object.entries(defaults)
      .map(([k, v]) => '--' + k + ' ' + (v || '<shift>'))
      .join('  '),
  )
  process.exit(0)
}
if (cli.resume) assert.ok(cli.label, '--resume needs --label')
const label = cli.label ?? 'run-' + Date.now()
assert.match(label, /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,48}$/)
const folder = 'duration/' + label
const dir = 'qa/lb10/' + folder + '/'
const file = dir + 'checkpoint.json'
await mkdir('qa/lb10/duration', { recursive: true })
if (!cli.resume) {
  assert.ok(!existsSync(dir), 'Choose a new --label or use --resume for an existing profile.')
  await mkdir(dir)
}
assert.equal(existsSync(file), !!cli.resume, 'Missing or unexpected checkpoint.')
// Don't let a second invocation overwrite a multi-hour run. Signal 0 only
// checks whether a PID still exists. Crashed processes leave no permanent lock.
const running = dir + 'running'
const lock = running + '/owner.json'
for (const name of [dir + 'running.json', lock]) {
  if (!existsSync(name)) continue
  const { pid, created } = JSON.parse(await readFile(name, 'utf8'))
  assert.ok(Number.isInteger(pid) && pid > 0)
  try {
    process.kill(pid, 0)
  } catch (error) {
    if (error.code === 'ESRCH') {
      if (name === lock) {
        assert.ok(Number.isSafeInteger(created) && created > 0)
        renameSync(running, dir + 'interrupted-' + created + '-' + pid)
      }
      continue
    }
    if (error.code !== 'EPERM') throw error
  }
  throw new Error('Profile already active in process ' + pid)
}
const created = Date.now()
const ownLock = JSON.stringify({ pid: process.pid, created })
const candidate = dir + 'visit-' + created + '-' + process.pid
await mkdir(candidate)
writeFileSync(candidate + '/owner.json', ownLock, { flag: 'wx', flush: true })
renameSync(candidate, running)
process.on('exit', () => {
  if (existsSync(lock) && readFileSync(lock, 'utf8') === ownLock) renameSync(running, candidate)
})
const readCheckpoint = async () => JSON.parse(await readFile(file, 'utf8'))
let saved = cli.resume ? await readCheckpoint() : null
let log = saved?.log ?? { label, settings: {}, visits: [], rows: [] }
assert.equal(log.label, label)
for (const [key, value] of Object.entries(defaults)) {
  const setting =
    cli[key] === undefined
      ? (log.settings[key] ?? value)
      : typeof value === 'number'
        ? Number(cli[key])
        : cli[key]
  if (key === 'stall-once')
    assert.ok(!setting || path.some((s) => s.id === setting), 'Unknown shift ' + setting)
  else if (key === 'variation') assert.ok(setting >= 0 && setting < 1, 'Variation must be between 0 and 1.')
  else assert.ok(Number.isSafeInteger(setting) && setting >= 0 && setting < 1000000000, key)
  if (saved) assert.equal(setting, log.settings[key], 'Cannot change ' + key + ' during a series')
  log.settings[key] = setting
}
const { settings } = log
let { rows, visits } = log
const through = Number(cli.through ?? (cli.shifts ? campaign.length : 3))
const shifts = Number(cli.shifts ?? path.length)
const maxRetries = Number(cli['max-retries'] ?? 3)
const recoveries = Number(cli.recoveries ?? 2)
const stopAfter = Number(cli['stop-after-orders'] ?? Infinity)
assert.ok(Number.isInteger(recoveries) && recoveries >= 0 && recoveries <= 10, 'Invalid --recoveries')
assert.ok(
  (!cli['stop-after-orders'] || Number.isInteger(stopAfter)) && stopAfter > 0,
  'Invalid --stop-after-orders',
)
assert.ok(Number.isInteger(through) && through >= 1 && through <= campaign.length, 'Invalid --through')
assert.ok(Number.isInteger(shifts) && shifts >= 1 && shifts <= path.length, 'Invalid --shifts')
assert.ok(Number.isInteger(maxRetries) && maxRetries >= 0 && maxRetries <= 100, 'Invalid --max-retries')
const count = () => rows.filter((r) => r.won).length
const goal =
  !cli.through && !cli.shifts && saved?.log.goal
    ? saved.log.goal
    : Math.min(count() + shifts, path.filter((s) => s.level <= through).length)
assert.ok(
  count() <= goal && goal <= path.length,
  'Target is behind this profile. Specify a higher --through or --shifts.',
)
log.goal = goal
const iso = () => new Date().toISOString()
const sec = (ms) => +(ms / 1000).toFixed(3)
const total = (list, key) => +list.reduce((sum, r) => sum + r[key], 0).toFixed(3)
const sumMs = (pauses, keys) => keys.reduce((n, k) => n + (pauses[k]?.ms ?? 0), 0)
const inputKeys = ['read', 'tap', 'stall']
const workKeys = ['arrival', 'bench', 'refill']
function waiting(row) {
  const playerMs = row.playerMs ?? sumMs(row.pauses, inputKeys)
  const workMs = sumMs(row.pauses, workKeys)
  return {
    withWaitSec: row.counterWallSec,
    withoutInputWaitSec: sec(row.counterWallSec * 1000 - playerMs),
    withoutWaitSec: sec(Math.max(0, row.counterWallSec * 1000 - playerMs - workMs)),
  }
}
function summarize() {
  const wins = rows.filter((r) => r.won)
  const failed = rows.filter((r) => !r.won)
  const activeSec = total(rows, 'activeSec')
  const pauseSec = (kind) => sec(rows.reduce((sum, r) => sum + (r.pauses[kind]?.ms ?? 0), 0))
  const times = rows.map(waiting)
  const counterWallSec = total(rows, 'counterWallSec')
  const counterGameSec = total(rows, 'gameSec')
  const last = visits.at(-1)
  const now = last?.stopped ? Date.parse(last.stopped) : Date.now()
  const wallSpanSec = visits.length ? sec(now - Date.parse(visits[0].started)) : 0
  return {
    humanTest: false,
    continuous: visits.length === 1 && !log.interruptions?.length,
    recoveries: log.interruptions?.length ?? 0,
    wallSpanSec,
    outsideCompletedAttemptsSec: sec((wallSpanSec - activeSec) * 1000),
    checkpointResumes: rows.reduce((n, r) => n + (r.resumes ?? 0), 0),
    unfinished: log.pending
      ? {
          id: log.pending.id,
          attempt: log.pending.number,
          served: log.pending.input.lastScore?.served ?? 0,
          counterSec: sec(log.pending.counterMs),
          menuSec: sec(log.pending.preMs),
        }
      : undefined,
    deliberateStall: rows.some((r) => !!r.pauses.stall),
    levels: wins.at(-1)?.levelComplete ?? 0,
    shifts: wins.length,
    attempts: rows.length,
    failed: failed.length,
    served: total(wins, 'served'),
    lost: total(rows, 'lost'),
    mistakes: total(rows, 'mistakes'),
    stars: total(wins, 'stars'),
    earned: total(wins, 'earned'),
    wallet: rows.at(-1)?.wallet ?? 0,
    sun: rows.at(-1)?.sun ?? 0,
    taps: total(rows, 'taps'),
    turns: total(rows, 'turns'),
    activeSec,
    activeMinutes: +(activeSec / 60).toFixed(2),
    menuSec: total(rows, 'menuSec'),
    counterWallSec,
    counterGameSec,
    counterWallMinusGameSec: sec((counterWallSec - counterGameSec) * 1000),
    counterWithoutInputWaitSec: total(times, 'withoutInputWaitSec'),
    counterWithoutWaitSec: total(times, 'withoutWaitSec'),
    failedSec: total(failed, 'activeSec'),
    readSec: pauseSec('read'),
    tapSec: pauseSec('tap'),
    arrivalSec: pauseSec('arrival'),
    benchSec: pauseSec('bench'),
    refillSec: pauseSec('refill'),
    stallSec: pauseSec('stall'),
    complete: wins.length === path.length,
  }
}
async function atomic(name, value) {
  const temp = dir + name + '.' + process.pid + '.tmp'
  const data = Buffer.isBuffer(value)
    ? value
    : JSON.stringify(value, null, name === 'report.json' ? 2 : 0) + '\n'
  await writeFile(temp, data, { flush: true })
  // Windows can briefly lock a report while another process reads it.
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(temp, dir + name)
    } catch (error) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || attempt >= 12) throw error
      await wait(Math.min(1000, 40 * 2 ** attempt))
    }
  }
}
function progress({ attempts, wins, coins, sun, cleared, marks, run, payout }) {
  // The game clock and guest patience resume as soon as the screen is visible.
  // Compare transactions, not the elapsed milliseconds of a live queue.
  const key =
    run?.status === 'playing'
      ? {
          attempt: run.attempt,
          id: run.plan.id,
          receipts: run.receipts,
          served: run.score.served,
          tray: run.tray,
        }
      : run
  return JSON.parse(JSON.stringify({ attempts, wins, coins, sun, cleared, marks, run: key, payout }))
}

async function prepare(ctx, shift, timer) {
  const { hit, at, top, page, state } = ctx
  const screen = () => top.getAttribute('data-page')
  if ((await screen()) === 'failed') {
    await timer.delay('retry')
    await hit('retry')
  } else if ((await screen()) === 'result') {
    await hit('more')
    await page.waitForFunction(() => window.bloom.top.page !== 'result')
  }
  if ((await screen()) === 'seeds') {
    await timer.delay('world')
    await hit('gift-later')
    await at('world')
  }
  if ((await screen()) === 'world') {
    await timer.delay('world')
    await hit('prepare', shift.level)
  }
  await at('prepare')
  assert.equal(await page.evaluate(() => window.bloom.top.id), shift.level + '.' + shift.part)
  await timer.delay('brief')
  if (shift.finale && !(await state()).finale) {
    await hit('finale')
    await at('editor')
    await timer.delay('brief')
    await top.locator('input').fill('Лепестки рассвета')
    await timer.delay('tap')
    await hit('shape', 'cloud')
    await timer.delay('tap')
    await hit('commit')
    await at('prepare')
    assert.equal((await state()).finale.shape, 'cloud')
  }
}
let ordersLeft = stopAfter
let stopping = false
process.on('SIGINT', () => {
  stopping = true
  console.warn('Завершаю замер на ближайшей сохранённой выдаче.')
})

async function attempt(ctx, shift, retry, save) {
  const { id, level, part, last, finale, shop } = shift
  const { page, at, hit, state } = ctx
  const number = rows.length + 1
  const timer = timing(settings, number, log.pending?.timer)
  if (!log.pending) {
    const { coins, gear, marks } = await state()
    const started = iso(),
      start = performance.now()
    await prepare(ctx, shift, timer)
    const preMs = performance.now() - start
    const launch = performance.now()
    await hit('launch')
    await at('counter')
    await page.waitForFunction(() => !window.bloom.root.inert)
    await assertRealtime(page)
    const { run, finale: design } = await state()
    assert.equal(run.attempt, number)
    assert.equal(run.plan.id, id)
    assert.equal(run.plan.shop, shop)
    assert.ok(!run.plan.prep && !run.plan.active)
    const expected = run.plan.guests.flatMap((g) => g.orders)
    if (finale) assert.deepEqual(expected.at(-1).bouquet, design)
    log.pending = {
      id,
      number,
      started,
      preMs,
      counterMs: performance.now() - launch,
      resumes: 0,
      before: { coins, gear, marks },
      planned: expected.length,
      targetSec: run.plan.targetSeconds,
      required: run.plan.required,
      design,
      menuInputMs: sumMs(timer.pauses, inputKeys),
    }
  } else {
    assert.equal(log.pending.id, id)
    assert.equal(log.pending.number, number)
    log.pending.resumes++
  }
  const pending = log.pending
  const { before, design, planned, targetSec, started, preMs, resumes } = pending
  const broughtForwardMs = pending.counterMs
  const launch = performance.now()
  const elapsed = () => broughtForwardMs + performance.now() - launch
  async function snapshot(input) {
    const previous = pending.input?.lastScore?.served ?? 0
    pending.input = input
    pending.timer = timer.snapshot()
    pending.counterMs = elapsed()
    await save(false)
    ordersLeft -= (input.lastScore?.served ?? previous) - previous
    if (ordersLeft <= 0 || stopping) {
      stopping = true
      return true
    }
    return false
  }
  if (!resumes && (await snapshot({}))) return null
  const stall = retry === 0 && id === settings['stall-once'] ? settings['stall-ms'] : 0
  const input = await playTimed(ctx, timer, stall, pending.input, snapshot)
  if (!input) return null
  const counterMs = elapsed()
  const settled = performance.now()
  const playerMs = sumMs(timer.pauses, inputKeys) - pending.menuInputMs
  await assertRealtime(page)
  const finished = await state()
  const result = input.won ? finished.payout : finished.run
  assert.equal(finished.attempts, number)
  assert.equal(finished.ads.credited, 0)
  assert.equal(finished.garden.serial, 0)
  // The story grants rank 1 to estate helpers. No purchases are made.
  assert.ok(finished.gear.estate.every((rank) => rank <= 1))
  assert.deepEqual(finished.gear, { ...before.gear, estate: finished.gear.estate })
  assert.equal(result.attempt, number)
  assert.ok(result.elapsed > 0 && result.elapsed <= counterMs / 1000 + 0.5 * (1 + resumes))
  if (input.won) {
    assert.ok(result.success && result.firstShift && !result.free)
    assert.equal(result.firstLevel, last)
    assert.equal(result.level, level)
    assert.equal(result.part, part)
    assert.ok(result.served >= pending.required && result.served <= planned)
    assert.ok(finished.coins >= before.coins + result.coins)
    assert.equal(finished.cleared, last ? level : level - 1)
    assert.equal(finished.wins, count() + 1)
    if (finale) assert.deepEqual(finished.display.entries[0].bouquet, { ...design, id: 'bouquet-1' })
    await timer.delay('result')
    if (last && level % rules.chapterSize === 0) {
      await hit('more')
      await at('party')
      await timer.delay('party')
      await hit('home')
      await at('world')
    }
  } else {
    assert.equal(result.status, 'failed')
    assert.equal(result.plan.id, id)
    assert.equal(finished.wins, count())
    assert.deepEqual(finished.marks, before.marks)
  }
  const menuMs = preMs + performance.now() - settled
  const row = {
    id,
    level,
    part,
    shop,
    attempt: number,
    retry,
    started,
    ended: iso(),
    resumes,
    ...input,
    failure: result.failure ?? null,
    targetSec,
    gameSec: +result.elapsed.toFixed(3),
    counterWallSec: sec(counterMs),
    menuSec: sec(menuMs),
    activeSec: sec(menuMs + counterMs),
    served: input.won ? result.served : result.score.served,
    planned,
    earned: input.won ? result.coins : 0,
    stars: input.won ? result.gained : 0,
    levelComplete: finished.cleared,
    wallet: finished.coins,
    sun: finished.sun,
    playerMs,
    pauses: timer.pauses,
  }
  return { ...row, ...waiting(row) }
}

function printSummary() {
  const s = summarize()
  console.log(s)
  console.table([
    { segment: 'Прилавок со всеми ожиданиями', sec: s.counterWallSec },
    { segment: 'Прилавок без пауз чтения, ввода и намеренного простоя', sec: s.counterWithoutInputWaitSec },
    { segment: 'Прилавок без пауз ввода, ожидания гостя, сборки и пополнения', sec: s.counterWithoutWaitSec },
    { segment: 'Меню и переходы', sec: s.menuSec },
    { segment: 'Весь маршрут с меню и ожиданиями', sec: s.activeSec },
  ])
  if (log.pending)
    console.log(
      'Сохранена незавершённая попытка',
      log.pending.id,
      log.pending.number,
      '· букетов',
      log.pending.input?.lastScore?.served ?? 0,
    )
}

// Observe the real document. No polling, simulated events or changes to its
// clock. The initial sample distinguishes old logs from a quiet foreground tab.
async function observeFocus(page, visit) {
  visit.focusEvents = []
  await page.exposeBinding('__lbDurationFocus', ({ frame }, event) => {
    if (frame !== page.mainFrame() || visit.stopped) return
    const active = visit.inProgress
    visit.focusEvents.push(active ? { ...event, attempt: active.attempt, id: active.id } : event)
  })
  await page.evaluate(() => {
    const record = (type) =>
      window.__lbDurationFocus({
        type,
        at: new Date().toISOString(),
        visibility: document.visibilityState,
        focused: document.hasFocus(),
      })
    const changed = (event) => void record(event.type)
    window.addEventListener('blur', changed)
    window.addEventListener('focus', changed)
    document.addEventListener('visibilitychange', changed)
    return record('initial')
  })
}

async function visitBrowser({ open, browser, root, errors }) {
  const origin = new URL(root).origin
  const storageState = saved?.storage
  if (storageState) {
    // Vite is assigned a new loopback port on every launch. Transfer the
    // unmodified localStorage entries of this one QA profile to that origin.
    assert.equal(storageState.origins.length, 1)
    assert.equal(new URL(storageState.origins[0].origin).hostname, '127.0.0.1')
    storageState.origins[0].origin = origin
  }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 810 },
    locale: 'ru-RU',
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
    storageState,
  })
  const ctx = await open({
    context,
    reduced: false,
    before: async (page) => {
      page.setDefaultTimeout(90000)
      page.setDefaultNavigationTimeout(90000)
    },
  })
  await assertRealtime(ctx.page)
  const p = await ctx.state()
  const pending = log.pending
  if (!storageState) {
    assert.deepEqual([p.attempts, p.wins, p.coins, p.sun, p.cleared], [0, 0, 0, 0, 0])
  } else if (pending && p.payout) {
    // A won queue can settle naturally while the game is opening.
    assert.equal(p.payout.attempt, pending.number)
    assert.equal(p.payout.served, pending.input.lastScore.served)
    assert.equal(p.wins, count() + 1)
  } else {
    assert.deepEqual(progress(p), saved.progress, 'Profile changed between sessions')
  }
  assert.equal(p.wins, count() + Number(!!pending && !!p.payout))
  assert.equal(p.attempts, rows.length + Number(!!pending))
  await ctx.at(p.payout ? 'result' : p.run?.status === 'failed' ? 'failed' : p.run ? 'counter' : 'world')
  const visit = { started: iso(), fromAttempt: rows.length + 1, browser: browser.version() }
  await observeFocus(ctx.page, visit)
  if (pending)
    visit.resumed = { id: pending.id, attempt: pending.number, served: pending.input.lastScore?.served ?? 0 }
  visits.push(visit)
  async function save(report = true) {
    // Read the same journal snapshot that will be restored. An animation can
    // settle a queue between two browser calls; never pair it with stale data.
    const storage = await context.storageState()
    const items = storage.origins.find((o) => o.origin === origin)?.localStorage ?? []
    const journal = items
      .filter(({ name }) => /^little-bloom:\d+:[ab]$/.test(name))
      .map(({ value }) => JSON.parse(value))
      .sort((a, b) => b.revision - a.revision)[0]
    assert.ok(journal?.snapshot)
    const snapshot = journal.snapshot
    assert.equal(snapshot.attempts, rows.length + Number(!!log.pending))
    if (log.pending) {
      assert.equal(snapshot.run?.attempt ?? snapshot.payout?.attempt, log.pending.number)
      assert.equal(
        snapshot.run?.score.served ?? snapshot.payout?.served,
        log.pending.input.lastScore?.served ?? 0,
      )
    }
    assert.deepEqual(errors, [])
    await atomic('checkpoint.json', { log, progress: progress(snapshot), storage })
    if (report) await atomic('report.json', { summary: summarize(), ...log })
  }
  while (count() < goal && !stopping) {
    const shift = path[count()]
    const retry = rows.filter((r) => r.id === shift.id).length
    assert.ok(retry <= maxRetries, 'Retry limit reached on ' + shift.id)
    visit.inProgress = { id: shift.id, attempt: rows.length + 1, started: iso() }
    if (!log.pending) await save()
    const row = await attempt(ctx, shift, retry, save)
    if (!row) break
    rows.push(row)
    delete log.pending
    delete visit.inProgress
    await save()
    console.log(
      row.id,
      row.won ? 'won' : row.failure,
      '·',
      row.attempt,
      '·',
      row.served + '/' + row.planned,
      '· counter',
      row.counterWallSec,
      's · menu',
      row.menuSec,
      's · total',
      summarize().activeMinutes,
      'min',
    )
    if (!row.won || [1, 3, 10, 24, 25, 50, 75].includes(row.level)) {
      await ctx.page.waitForTimeout(40)
      await atomic(row.id + '-' + row.attempt + '.png', await ctx.page.screenshot())
    }
  }
  if (count() === path.length) assert.equal((await ctx.state()).cleared, campaign.length)
  visit.stopped = iso()
  await save()
  printSummary()
}
async function recover(error, n) {
  if (
    n >= recoveries ||
    stopping ||
    !(
      error.name === 'TimeoutError' ||
      /Target (page, context or browser has been )?closed|[Pp]age crashed|[Bb]rowser (?:has been )?closed|net::ERR_(CONNECTION|TIMED_OUT)|[Nn]avigation timeout/.test(
        error.message,
      )
    )
  )
    throw error
  const interrupted = visits.at(-1)
  saved = await readCheckpoint()
  log = saved.log
  rows = log.rows
  visits = log.visits
  // Keep evidence collected after the most recent sale, while restoring
  // the attempt and profile strictly from the committed checkpoint.
  if (interrupted?.focusEvents && interrupted.started === visits.at(-1)?.started)
    visits.at(-1).focusEvents = interrupted.focusEvents.slice()
  log.goal = goal
  const why = {
    at: iso(),
    reason: String(error.message).slice(0, 600),
    id: path[count()]?.id,
    attempt: rows.length + 1,
  }
  ;(log.interruptions ??= []).push(why)
  await atomic('checkpoint.json', saved)
  await atomic('report.json', { summary: summarize(), ...log })
  console.warn('Автовосстановление', n + 1, 'из', recoveries, why)
  await wait(1000)
}
if (!saved) await atomic('checkpoint.json', { log, progress: null, storage: null })
// A hard exit after the final checkpoint may leave report.json one row behind.
// Re-publish it from the committed snapshot without replaying the last sale.
if (saved && count() === goal) {
  assert.ok(!log.pending && rows.length)
  const last = visits.at(-1)
  last.stopped ??= rows.at(-1).ended
  await atomic('report.json', { summary: summarize(), ...log })
  printSummary()
  process.exit(0)
}
console.log('Real RAF, scripted input ·', dir, '·', count(), '→', goal, 'shifts')
for (let n = 0; ; n++) {
  try {
    await inBrowser(visitBrowser, { folder })
    break
  } catch (error) {
    await recover(error, n)
  }
}
