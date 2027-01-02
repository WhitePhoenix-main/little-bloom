// Read one immutable snapshot of the real-time campaign runner. No browser,
// game modules or writes. A publication in progress is never joined to another file.
import { open, readFile } from 'node:fs/promises'
import { isDeepStrictEqual as same, parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'

const round = (n) => +n.toFixed(3)
const sec = (ms) => round(ms / 1000)
const sum = (list, key) => round(list.reduce((s, x) => s + (typeof key === 'function' ? key(x) : x[key]), 0))
const count = (n) => Number.isSafeInteger(n) && n >= 0
const validTime = (n) => Number.isFinite(n) && n >= 0
const near = (a, b, delta = 0.0011) => Math.abs(a - b) <= delta
const at = (value) => Date.parse(value)
const pauseMs = (row, kind) => row.pauses[kind]?.ms ?? 0
const work = ['arrival', 'bench', 'refill']
const input = ['read', 'tap', 'stall']
const menu = ['world', 'brief', 'result', 'party', 'retry']
const time = (r, keys) => sum(keys, (k) => pauseMs(r, k))
const focusLost = (e) => !e.focused || e.visibility === 'hidden'
const idOf = (r) => r.id + ' #' + r.attempt

function spread(list) {
  if (!list.length) return null
  const sorted = list.toSorted((a, b) => a - b)
  const percentile = (p) => round(sorted[Math.ceil(sorted.length * p) - 1])
  return {
    n: list.length,
    min: round(sorted[0]),
    median: percentile(0.5),
    p95: percentile(0.95),
    max: round(sorted.at(-1)),
  }
}
function waits(rows) {
  return Object.fromEntries(
    [...input, ...work, ...menu].map((key) => {
      const samples = rows.map((r) => r.pauses[key]).filter((p) => p?.count)
      const n = sum(samples, 'count'),
        ms = sum(samples, 'ms')
      // The runner stores aggregate durations. Per-action percentiles cannot be recovered.
      return [
        key,
        {
          count: n,
          sec: sec(ms),
          meanMs: n ? round(ms / n) : null,
          attemptMeansMs: spread(samples.map((x) => x.ms / x.count)),
        },
      ]
    }),
  )
}
function group(rows) {
  const wins = rows.filter((r) => r.won)
  const failed = rows.filter((r) => !r.won)
  const retries = rows.filter((r) => r.retry > 0)
  const gameSec = sum(rows, 'gameSec'),
    counterWallSec = sum(rows, 'counterWallSec')
  return {
    attempts: rows.length,
    wins: wins.length,
    failed: failed.length,
    retries: retries.length,
    served: sum(wins, 'served'),
    servedInFailures: sum(failed, 'served'),
    planned: sum(wins, 'planned'),
    targetSec: sum(wins, 'targetSec'),
    taps: sum(rows, 'taps'),
    turns: sum(rows, 'turns'),
    lost: sum(rows, 'lost'),
    mistakes: sum(rows, 'mistakes'),
    stars: sum(wins, 'stars'),
    earned: sum(wins, 'earned'),
    activeSec: sum(rows, 'activeSec'),
    menuSec: sum(rows, 'menuSec'),
    counterWallSec,
    gameSec,
    wallMinusGameSec: round(counterWallSec - gameSec),
    inputWaitSec: sec(sum(rows, 'inputMs')),
    serviceWaitSec: sec(sum(rows, 'workMs')),
    withoutInputWaitSec: sum(rows, 'noInput'),
    withoutWaitSec: sum(rows, 'noWait'),
    victorySec: sum(wins, 'activeSec'),
    failedSec: sum(failed, 'activeSec'),
    retrySec: sum(retries, 'activeSec'),
  }
}

function schedule({ campaign, queues, rules, service }) {
  return campaign.flatMap((l) =>
    l.shifts.map((s, part) => {
      const last = part === l.shifts.length - 1
      const planned = Array.from(queues[s.id].queue.replaceAll(' ', '')).length
      const maxLost =
        last && l.level % rules.chapterSize === 0 ? 0 : service.missAt.filter((i) => i <= l.level).length
      const required = planned - Math.min(maxLost, Math.floor(planned * service.maxSkipShare))
      return { ...s, level: l.level, chapter: l.chapter, event: l.event, last, part, planned, required }
    }),
  )
}
function inspectVisits(log, rows, next, until, check, warn) {
  const { visits } = log
  const windows = [],
    inactive = [],
    hidden = [],
    gaps = []
  let observed = 0
  for (const [i, v] of visits.entries()) {
    const start = at(v.started)
    const prior = visits[i - 1]
    const stop = v.stopped ? at(v.stopped) : null
    check(Number.isFinite(start) && (!v.stopped || stop >= start), 'Некорректные даты посещения ' + (i + 1))
    check(
      count(v.fromAttempt) && v.fromAttempt >= 1 && v.fromAttempt <= rows.length + 1,
      'Номер начала посещения ' + (i + 1),
    )
    if (prior) {
      check(
        start >= at(prior.started) && v.fromAttempt >= prior.fromAttempt,
        'Нарушена последовательность посещений',
      )
      if (prior.stopped) {
        const gap = sec(start - at(prior.stopped))
        check(gap >= 0, 'Пересечение посещений ' + i + ' и ' + (i + 1))
        gaps.push({ after: i, sec: gap })
      } else warn('Нет отметки конца посещения ' + i + '. Длительность перерыва неизвестна.')
    }
    if (v.resumed) {
      const owner = rows[v.fromAttempt - 1] ?? log.pending
      check(
        v.resumed.attempt === v.fromAttempt && v.resumed.id === owner?.id,
        'Не совпадает возобновлённая смена #' + v.fromAttempt,
      )
    }
    if (v.inProgress) {
      // The runner publishes inProgress before opening the preparation
      // screen. A pending queue only exists after the launch button.
      const { attempt, id } = v.inProgress
      const owner = attempt === rows.length + 1 ? next : rows[attempt - 1]
      check(attempt >= v.fromAttempt && owner?.id === id, 'Неверная смена в работе ' + id)
    }
    const events = v.focusEvents ?? []
    if (events.length) {
      observed++
      check(events[0].type === 'initial', 'Нет начальной отметки фокуса в посещении ' + (i + 1))
    }
    let previous = start
    for (const e of events) {
      check(
        at(e.at) >= previous &&
          at(e.at) <= (stop ?? until) &&
          ['initial', 'blur', 'focus', 'visibilitychange'].includes(e.type) &&
          typeof e.focused === 'boolean' &&
          ['visible', 'hidden'].includes(e.visibility),
        'Недопустимое событие видимости в посещении ' + (i + 1),
      )
      previous = at(e.at)
    }
    // Overlapping blur and visibilitychange are one interruption. A missing
    // terminator is only a lower bound, never a full overnight absence.
    const observedUntil = stop ?? (i === visits.length - 1 ? until : previous)
    function intervals(matches, list) {
      let from
      const end = (to, open) =>
        list.push({
          visit: i + 1,
          id: from.id ?? null,
          attempt: from.attempt ?? null,
          start: from.at,
          end: open ? null : new Date(to).toISOString(),
          seconds: sec(to - at(from.at)),
          open,
        })
      for (const e of events) {
        if (matches(e)) from ??= e
        else if (from) {
          end(at(e.at), false)
          from = undefined
        }
      }
      if (from) end(observedUntil, true)
    }
    intervals(focusLost, inactive)
    intervals((e) => e.visibility === 'hidden', hidden)
    windows.push({
      started: v.started,
      stopped: v.stopped ?? null,
      seconds: stop === null ? null : sec(stop - start),
      browser: v.browser,
      fromAttempt: v.fromAttempt,
      resumed: v.resumed,
      focusSamples: events.length,
    })
  }
  if (hidden.length) warn('Зафиксировано скрытие вкладки. Интервал уже входит в потерю фокуса.')
  if (inactive.length) warn('Зафиксированы периоды без активного окна. Секунды не вычитаются из попыток.')
  if (observed < visits.length)
    warn('Часть посещений без наблюдателя фокуса. Видимость в эти интервалы неизвестна.')
  return {
    windows,
    gaps,
    knownBreakSec: sum(gaps, 'sec'),
    focus: {
      observedVisits: observed,
      inactive,
      hidden,
      inactiveSec: sum(inactive, 'seconds'),
      hiddenSec: sum(hidden, 'seconds'),
    },
  }
}

function inspectCheckpoint(snapshot, rows, check) {
  const { log, progress, storage } = snapshot
  const pending = log.pending
  const won = rows.filter((r) => r.won)
  if (!progress && !storage && !rows.length && !pending && !log.visits.length) return
  if (!progress || storage?.origins?.length !== 1) {
    check(false, 'Отсутствует состояние игрового профиля')
    return
  }
  const slots = storage.origins[0].localStorage.filter((x) => /^little-bloom:\d+:[ab]$/.test(x.name))
  const saved = slots.map((x) => JSON.parse(x.value)).sort((a, b) => b.revision - a.revision)[0]?.snapshot
  if (!saved) {
    check(false, 'Не найден снимок журнала')
    return
  }
  for (const key of ['attempts', 'wins', 'coins', 'sun', 'cleared', 'marks', 'payout']) {
    check(same(saved[key], progress[key]), 'Журнал и progress расходятся по ' + key)
  }
  const run = saved.run
  const projected =
    run?.status === 'playing'
      ? {
          attempt: run.attempt,
          id: run.plan.id,
          receipts: run.receipts,
          served: run.score.served,
          tray: run.tray,
        }
      : run
  check(same(projected, progress.run), 'Состояние прилавка расходится с журналом')
  const settled = !!pending && !!saved.payout
  const expectedIds = won.map((r) => r.id)
  if (settled) expectedIds.push(pending.id)
  check(
    progress.attempts === rows.length + Number(!!pending) && progress.wins === expectedIds.length,
    'Счётчики попыток и побед в профиле',
  )
  check(
    same(Object.keys(progress.marks).sort(), expectedIds.sort()),
    'Список пройденных смен не совпадает с журналом',
  )
  for (const r of won) {
    check(near(progress.marks[r.id]?.seconds, r.gameSec), 'Время в отметке профиля ' + r.id)
  }
  const last = rows.at(-1)
  if (!pending) {
    check(
      progress.coins === (last?.wallet ?? 0) &&
        progress.sun === (last?.sun ?? 0) &&
        progress.cleared === (last?.levelComplete ?? 0),
      'Баланс или уровень профиля расходится с журналом',
    )
  } else {
    const attempt = saved.run?.attempt ?? saved.payout?.attempt
    const served = saved.run?.score?.served ?? saved.payout?.served
    check(
      attempt === pending.number && served === (pending.input.lastScore?.served ?? 0),
      'Незавершённый прилавок не совпадает с журналом',
    )
    if (saved.run)
      check(
        saved.run.plan.id === pending.id && !saved.run.plan.prep && !saved.run.plan.active,
        'Чужая очередь или усилители',
      )
  }
  check(
    saved.ads?.credited === 0 && saved.garden?.serial === 0 && saved.gear?.estate?.every((x) => x <= 1),
    'Профиль не соответствует серии без рекламы, посадок и покупок',
  )
}

function inspectAttempts(log, path, check, warn) {
  const { settings, visits, pending } = log
  const rows = [],
    gaps = []
  let wins = 0,
    retry = 0
  const slot = (r, id) => {
    const s = path[wins]
    check(s?.id === r.id, id + ' · ожидалась ' + (s?.id ?? 'остановка после финала'))
    if (s)
      check(
        r.planned === s.planned && r.targetSec === s.targetSeconds,
        id + ' · объём очереди или темп расходятся с BALANCE',
      )
    return s
  }
  for (const r of log.rows) {
    const id = idOf(r)
    const s = slot(r, id)
    const prev = rows.at(-1)
    check(r.attempt === rows.length + 1 && r.retry === retry, id + ' · номер попытки или повтора')
    check(
      r.level === s?.level && r.part === s?.part && r.shop === s?.shop,
      id + ' · уровень, часть или лавка',
    )
    if (r.won && r.planned === r.served)
      check(r.earned >= s?.firstWinTargetCoins, id + ' · пропущена часть выплаты за полную очередь')
    check(typeof r.won === 'boolean' && r.won === !r.failure, id + ' · противоречивый исход')
    check(
      ['served', 'taps', 'turns', 'lost', 'mistakes', 'earned', 'stars', 'wallet', 'sun', 'discarded'].every(
        (k) => count(r[k]),
      ),
      id + ' · неверный счётчик',
    )
    check(
      r.turns <= r.taps && r.served <= r.planned && (!r.won || r.served >= s?.required),
      id + ' · несогласованное число выдач или перелистываний',
    )
    check(r.levelComplete === (r.won && s?.last ? r.level : r.level - 1), id + ' · завершённый уровень')
    check(
      r.won && s?.last ? r.stars >= 1 && r.stars <= 3 : r.stars === 0,
      id + ' · звёзды начислены вне конца уровня',
    )
    check(
      (r.won || r.earned === 0) && r.wallet >= (prev?.wallet ?? 0) + r.earned && r.sun >= (prev?.sun ?? 0),
      id + ' · ошибка начислений',
    )
    check(
      [r.activeSec, r.counterWallSec, r.menuSec, r.gameSec].every(validTime) &&
        r.gameSec > 0 &&
        near(r.activeSec, r.counterWallSec + r.menuSec),
      id + ' · сумма времени меню и прилавка',
    )
    check(
      r.counterWallSec + 0.5 * (1 + (r.resumes ?? 0)) + 0.001 >= r.gameSec,
      id + ' · движок обогнал часы стенда',
    )
    const elapsed = sec(at(r.ended) - at(r.started))
    check(elapsed >= 0 && (!prev || at(prev.ended) <= at(r.started)), id + ' · хронология попыток')
    if (!r.resumes && Math.abs(elapsed - r.activeSec) > 1)
      warn(id + ' · метки расходятся с активным временем на ' + round(elapsed - r.activeSec) + ' с')
    if (prev) {
      const seconds = sec(at(r.started) - at(prev.ended))
      gaps.push({ before: r.attempt, seconds })
      if (seconds > 10) warn(id + ' · разрыв после прошлой попытки ' + seconds + ' с')
    }
    const resumes = visits.filter((v) => v.resumed?.attempt === r.attempt).length
    if (r.resumes !== undefined) check(r.resumes === resumes, id + ' · число восстановлений')
    for (const [key, p] of Object.entries(r.pauses)) {
      check(count(p.count) && p.count > 0 && count(p.ms), id + ' · неверная пауза ' + key)
      const requested = settings[key + '-ms']
      if (
        key !== 'stall' &&
        Number.isFinite(requested) &&
        p.ms > p.count * (requested * (1 + settings.variation) + 1) + 500
      )
        warn(id + ' · ' + key + ' превысил верхнюю границу заданных пауз, всего ' + sec(p.ms) + ' с')
      if (work.includes(key) && p.ms > 10000 * p.count) warn(id + ' · среднее ожидание ' + key + ' выше 10 с')
    }
    check(
      (r.pauses.tap?.count ?? 0) >= r.taps && (r.pauses.read?.count ?? 0) >= r.served,
      id + ' · введено больше действий, чем зарегистрировано пауз',
    )
    const recorded = time(r, input)
    const inputMs = r.playerMs ?? recorded,
      workMs = time(r, work)
    const noInput = sec(r.counterWallSec * 1000 - inputMs)
    const noWait = sec(Math.max(0, r.counterWallSec * 1000 - inputMs - workMs))
    check(
      count(inputMs) && inputMs <= recorded && inputMs + workMs <= r.counterWallSec * 1000 + 100,
      id + ' · паузы за прилавком не укладываются в длительность',
    )
    check(
      time(r, menu) + recorded - inputMs <= r.menuSec * 1000 + 100,
      id + ' · паузы меню не укладываются в длительность',
    )
    for (const [key, value] of Object.entries({
      withWaitSec: r.counterWallSec,
      withoutInputWaitSec: noInput,
      withoutWaitSec: noWait,
    }))
      if (key in r) check(near(r[key], value), id + ' · ' + key)
    const drift = round(r.counterWallSec - r.gameSec)
    if (drift > 5 || (drift > 2 && drift > r.counterWallSec * 0.2))
      warn(id + ' · у стенда на ' + drift + ' с больше, чем у движка. Проверьте фокус, кадры и загрузку.')
    rows.push({ ...r, inputMs, workMs, noInput, noWait, drift, elapsed })
    if (r.won) {
      wins++
      retry = 0
    } else retry++
  }
  const goal = log.goal ?? null
  if (goal !== null) check(count(goal) && wins <= goal && goal <= path.length, 'Цель прогона вне маршрута')
  if (pending) {
    const s = slot(pending, 'Текущая смена')
    check(
      pending.resumes === visits.filter((v) => v.resumed?.attempt === pending.number).length,
      'Не сходится число продолжений текущей попытки',
    )
    check(
      count(pending.input?.lastScore?.served ?? 0) &&
        (pending.input?.lastScore?.served ?? 0) <= pending.planned,
      'Недопустимый счётчик выдач в очереди',
    )
    check(count(pending.timer?.seed) && !!pending.timer?.pauses, 'Нет таймера промежуточного снимка')
    check(
      pending.number === rows.length + 1 &&
        pending.required === s?.required &&
        [pending.preMs, pending.counterMs].every(validTime) &&
        at(pending.started) >= (at(rows.at(-1)?.ended) || 0),
      'Противоречивая незавершённая попытка',
    )
  }
  return { rows, gaps, wins, goal }
}

function verifySummary(summary, expected, legacy, check, warn) {
  if (!summary) return
  // Early probes included the time to publish the JSON after the stop marker.
  // Both affected fields must contain exactly the same extra duration. Modern
  // recordings use the stop marker itself and are checked without tolerance.
  const tail = round(summary.wallSpanSec - expected.wallSpanSec)
  if (
    legacy &&
    tail > 0 &&
    tail <= 0.5 &&
    round(summary.outsideCompletedAttemptsSec - expected.outsideCompletedAttemptsSec) === tail
  ) {
    warn('В старой сводке ещё ' + tail + ' с после остановки. Взяты календарные метки.')
    expected.wallSpanSec = summary.wallSpanSec
    expected.outsideCompletedAttemptsSec = summary.outsideCompletedAttemptsSec
  }
  for (const [key, value] of Object.entries(expected)) {
    if (!(key in summary)) continue
    if (legacy && key === 'continuous' && !('recoveries' in summary) && summary.continuous !== value) {
      warn('Старое поле continuous не учитывает прерывание. Используйте пересчитанное значение.')
      continue
    }
    check(summary[key] === value, 'summary.' + key + ' отличается от пересчёта (' + value + ')')
  }
}

export function analyzeDuration(source, bloom, modifiedMs = 0) {
  const checkpoint = 'log' in source
  const log = checkpoint ? source.log : source
  const { settings, visits, pending, interruptions = [] } = log
  if (!settings || !Array.isArray(log.rows) || !Array.isArray(visits) || (!checkpoint && !source.summary))
    throw Error('Нужен report.json или checkpoint.json из lb10-duration')
  const path = schedule(bloom)
  const errors = [],
    warnings = []
  const check = (ok, message) => {
    if (!ok) errors.push(message)
  }
  const warn = (message) => warnings.push(message)
  check(
    count(settings.seed) &&
      validTime(settings.variation) &&
      settings.variation < 1 &&
      [...input, ...menu].every((k) => count(settings[k + '-ms'])),
    'Неверные настройки интервалов',
  )
  const { rows, gaps, wins, goal } = inspectAttempts(log, path, check, warn)
  if (checkpoint) inspectCheckpoint(source, rows, check)

  const totals = group(rows)
  const pauses = waits(rows)
  const last = rows.at(-1)
  const paid = new Set(rows.filter((r) => r.won).map((r) => r.id))
  const missing = path
    .slice(0, wins)
    .filter((s) => !paid.has(s.id))
    .map((s) => s.id)
  check(!missing.length, 'Пропущенные смены: ' + missing.join(', '))
  const complete = wins === path.length && !pending && !missing.length
  const first = visits[0],
    end = visits.at(-1),
    summary = source.summary
  const started = at(first?.started) || 0
  const unfinished = pending
    ? {
        id: pending.id,
        attempt: pending.number,
        served: pending.input.lastScore?.served ?? 0,
        menuSec: sec(pending.preMs),
        counterSec: sec(pending.counterMs),
      }
    : null
  const pendingSec = pending ? sec(pending.preMs + pending.counterMs) : 0
  // Open snapshots are bounded by their publication, never by the clock of
  // a reader that may be inspecting a copied file days later.
  const boundary = end?.stopped
    ? 'stopped'
    : summary?.wallSpanSec !== undefined
      ? 'report'
      : modifiedMs
        ? 'file'
        : 'last sample'
  const lowerBound = Math.max(
    at(end?.started) || 0,
    at(last?.ended) || 0,
    at(end?.focusEvents?.at(-1)?.at) || 0,
    (at(pending?.started) || 0) + pendingSec * 1000,
  )
  const until = !end
    ? 0
    : end.stopped
      ? at(end.stopped)
      : summary?.wallSpanSec !== undefined
        ? started + Math.round(summary.wallSpanSec * 1000)
        : Math.max(Math.round(modifiedMs), lowerBound)
  const wallSpanSec = sec(until - started)
  check(
    !rows.length || (started <= at(rows[0].started) && until >= at(last.ended)),
    'Посещения не покрывают попытки',
  )
  check(
    !end || (until >= started && wallSpanSec + 0.1 >= totals.activeSec + pendingSec),
    'Календарное время короче активных попыток',
  )
  const windows = inspectVisits(log, rows, path[wins], until, check, warn)
  const recoveries = interruptions.length
  const continuous = visits.length === 1 && !recoveries
  const checkpointResumes = sum(rows, (r) => r.resumes ?? 0)
  const stalled = rows.some((r) => r.pauses.stall)
  const standard = !stalled && !settings['stall-once']
  if (!standard) warn('Репетиция с намеренным простоем. Не использовать как замер обычного темпа.')
  if (recoveries) warn('Технических прерываний ' + recoveries + '. Они не равны игровым поражениям.')
  if (rows.some((r) => r.playerMs === undefined)) warn('Старый формат. Ввод рассчитан по сумме пауз.')
  const outside = round(wallSpanSec - totals.activeSec)
  const levels = rows.findLast((r) => r.won)?.levelComplete ?? 0
  const wallet = last?.wallet ?? 0,
    sun = last?.sun ?? 0
  verifySummary(
    summary,
    {
      humanTest: false,
      continuous,
      recoveries,
      checkpointResumes,
      deliberateStall: stalled,
      complete,
      levels,
      shifts: wins,
      attempts: rows.length,
      failed: totals.failed,
      served: totals.served,
      stars: totals.stars,
      lost: totals.lost,
      mistakes: totals.mistakes,
      earned: totals.earned,
      wallet,
      sun,
      taps: totals.taps,
      turns: totals.turns,
      activeSec: totals.activeSec,
      activeMinutes: +(totals.activeSec / 60).toFixed(2),
      menuSec: totals.menuSec,
      counterWallSec: totals.counterWallSec,
      counterGameSec: totals.gameSec,
      counterWallMinusGameSec: totals.wallMinusGameSec,
      counterWithoutInputWaitSec: totals.withoutInputWaitSec,
      counterWithoutWaitSec: totals.withoutWaitSec,
      failedSec: totals.failedSec,
      wallSpanSec,
      outsideCompletedAttemptsSec: outside,
      ...Object.fromEntries([...work, ...input].map((k) => [k + 'Sec', pauses[k].sec])),
    },
    windows.focus.observedVisits === 0,
    check,
    warn,
  )
  if (summary) {
    for (const k of [
      'activeSec',
      'attempts',
      'shifts',
      'complete',
      'failed',
      'menuSec',
      'counterWallSec',
      'counterGameSec',
    ])
      check(k in summary, 'Нет summary.' + k)
    check(same(summary.unfinished ?? null, unfinished), 'Сведения о незавершённой попытке расходятся')
  }
  const block = (name, selected) => {
    const ids = new Set(selected.map((s) => s.id))
    return { name, expectedShifts: ids.size, ...group(rows.filter((r) => ids.has(r.id))) }
  }
  const chapters = [...new Set(path.map((s) => s.chapter))].map((i) =>
    block(
      String(i),
      path.filter((s) => s.chapter === i),
    ),
  )
  const challenges = bloom.campaign
    .filter((l) => l.event)
    .map((l) =>
      block(
        l.level + ' · ' + l.titleRu,
        path.filter((s) => s.level === l.level),
      ),
    )
  const outcomes = []
  for (const repeated of [false, true])
    for (const won of [true, false]) {
      const selected = rows.filter((r) => !!r.retry === repeated && r.won === won)
      outcomes.push({ repeated, won, ...group(selected) })
    }
  const observed = complete && !!end?.stopped && !errors.length && standard
  const phase = pending ? 'counter' : end?.inProgress ? 'preparation' : complete ? 'final' : 'between'
  return {
    label: log.label,
    source: checkpoint ? 'checkpoint' : 'report',
    settings,
    valid: !errors.length,
    errors,
    warnings,
    coverage: {
      phase,
      levels,
      wins,
      totalLevels: bloom.campaign.length,
      totalShifts: path.length,
      goal,
      complete,
      missing,
      closed: !!end?.stopped,
      next: path[wins]?.id ?? null,
      unfinished,
      inProgress: end?.inProgress ?? null,
    },
    totals: {
      ...totals,
      wallet,
      sun,
      activeMinutes: round(totals.activeSec / 60),
      inFourToFiveHours: observed ? totals.activeSec >= 14400 && totals.activeSec <= 18000 : null,
    },
    calendar: {
      continuous,
      checkpointResumes,
      recoveries,
      boundary,
      started: first?.started ?? null,
      through: until ? new Date(until).toISOString() : null,
      wallSpanSec,
      outsideCompletedAttemptsSec: outside,
      pendingSec,
      remainingSec: round(outside - pendingSec - windows.knownBreakSec),
      ...windows,
      interruptions: interruptions.map(({ at, id, attempt, reason }) => ({
        at,
        id,
        attempt,
        reason: reason.split('\n')[0],
      })),
    },
    outcomes,
    chapters,
    challenges,
    pauses,
    distribution: {
      taps: spread(rows.map((r) => r.taps)),
      turns: spread(rows.map((r) => r.turns)),
      tapsPerDelivered: spread(rows.filter((r) => r.won && r.served).map((r) => r.taps / r.served)),
      activeSec: spread(rows.map((r) => r.activeSec)),
      wallMinusGameSec: spread(rows.map((r) => r.drift)),
      betweenAttemptsSec: spread(gaps.map((g) => g.seconds)),
      largestGaps: gaps.toSorted((a, b) => b.seconds - a.seconds).slice(0, 5),
      largestDrifts: rows
        .toSorted((a, b) => b.drift - a.drift)
        .slice(0, 5)
        .map((r) => ({ id: r.id, attempt: r.attempt, seconds: r.drift })),
    },
    attempts: rows.map((r) => ({
      id: r.id,
      attempt: r.attempt,
      retry: r.retry,
      won: r.won,
      failure: r.failure,
      started: r.started,
      ended: r.ended,
      elapsedSec: r.elapsed,
      activeSec: r.activeSec,
      menuSec: r.menuSec,
      counterWallSec: r.counterWallSec,
      gameSec: r.gameSec,
      wallMinusGameSec: r.drift,
      taps: r.taps,
      turns: r.turns,
      inputWaitSec: sec(r.inputMs),
      serviceWaitSec: sec(r.workMs),
    })),
  }
}

function print(a) {
  const { coverage: c, totals: t, calendar: v } = a
  console.log(a.label + ' · ' + a.source + ' · ' + (a.valid ? 'согласовано' : 'ошибки целостности'))
  console.log(
    'Пройдено уровней %d/%d, смен %d/%d. Попыток %d, из них поражений %d. Звёзд %d.',
    c.levels,
    c.totalLevels,
    c.wins,
    c.totalShifts,
    t.attempts,
    t.failed,
    t.stars,
  )
  if (c.unfinished) console.log('Незавершённая попытка, вне итога', c.unfinished)
  else if (c.next)
    console.log(c.phase === 'preparation' ? 'Подготовка по последней записи' : 'Следующая смена', c.next)
  console.log(
    'Активно %d мин · %d с. Меню %d с, прилавок %d с, часы игры %d с.',
    t.activeMinutes,
    t.activeSec,
    t.menuSec,
    t.counterWallSec,
    t.gameSec,
  )
  console.log(
    'Победы %d с + поражения %d с. Повторные попытки %d с уже учтены в этих строках.',
    t.victorySec,
    t.failedSec,
    t.retrySec,
  )
  console.log(
    'За прилавком после вычитания ожидания ввода %d с, после остальных явных ожиданий %d с.',
    t.withoutInputWaitSec,
    t.withoutWaitSec,
  )
  console.log(
    'Календарно %d с · %s — %s (%s). Посещений %d, автоматических восстановлений %d, возвратов в завершённых попытках %d.',
    v.wallSpanSec,
    v.started,
    v.through,
    v.boundary,
    v.windows.length,
    v.recoveries,
    v.checkpointResumes,
  )
  for (const [i, visit] of v.windows.entries()) {
    const r = visit.resumed
    if (r)
      console.log('Посещение %d · %s, попытка %d, уже выдано %d.', i + 1, r.id, r.attempt, r.served)
  }
  const unknown = v.windows.slice(0, -1).filter((visit) => !visit.stopped).length
  if (v.gaps.length) console.log('Между посещениями с обеими отметками времени %d с.', v.knownBreakSec)
  if (unknown) console.log('Перерывов неизвестной длительности %d.', unknown)
  console.log(
    'Незавершённая работа %d с. Нераспределённое календарное время %d с, включая запуск, неизвестные перерывы и неподтверждённые отрезки.',
    v.pendingSec,
    v.remainingSec,
  )
  console.log(
    'Наблюдатель фокуса в %d/%d посещениях. Периодов без фокуса %d, скрытий %d.',
    v.focus.observedVisits,
    v.windows.length,
    v.focus.inactive.length,
    v.focus.hidden.length,
  )
  console.log(
    'Диапазон 4–5 ч · ' +
      (t.inFourToFiveHours === null ? 'итоговая оценка пока недоступна' : t.inFourToFiveHours ? 'да' : 'нет'),
  )
  const table = (blocks) =>
    console.table(
      blocks.map((b) => ({
        Раздел: b.name,
        Смены: b.wins + '/' + b.expectedShifts,
        Поражения: b.failed,
        Выдано: b.served,
        Ввод: b.taps,
        Игра: b.gameSec,
        Прилавок: b.counterWallSec,
        Меню: b.menuSec,
        Всего: b.activeSec,
      })),
    )
  console.log('Главы и испытания в секундах. Испытания входят в главы.')
  table(a.chapters)
  table(a.challenges)
  console.log('Паузы и ожидания. Медиана и P95 относятся к средним по попыткам.')
  console.table(
    Object.entries(a.pauses)
      .filter(([, p]) => p.count)
      .map(([k, p]) => ({
        Вид: k,
        Число: p.count,
        Секунды: p.sec,
        Среднее_мс: p.meanMs,
        Медиана_мс: p.attemptMeansMs.median,
        P95_мс: p.attemptMeansMs.p95,
      })),
  )
  if (t.attempts)
    console.log('Нажатия за попытку', a.distribution.taps, '· перелистывания', a.distribution.turns)
  for (const line of a.warnings) console.log('Проверить · ' + line)
  for (const line of a.errors) console.log('Ошибка · ' + line)
}

async function main() {
  const { values: flags, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      'require-complete': { type: 'boolean' },
      balance: { type: 'string' },
      help: { type: 'boolean' },
    },
  })
  const usage =
    'node tools/duration-report.mjs <report.json|checkpoint.json> [--balance BALANCE.json] [--json] [--require-complete]'
  if (flags.help) return console.log(usage)
  if (positionals.length !== 1) throw Error(usage)
  const file = await open(positionals[0], 'r')
  let raw, modified
  try {
    modified = (await file.stat()).mtimeMs
    raw = await file.readFile('utf8')
  } finally {
    await file.close()
  }
  const balance = JSON.parse(
    await readFile(flags.balance ?? new URL('../BALANCE.json', import.meta.url), 'utf8'),
  )
  const result = analyzeDuration(JSON.parse(raw), balance.bloom, modified)
  if (flags.json) console.log(JSON.stringify(result, null, 2))
  else print(result)
  if (!result.valid) process.exitCode = 1
  else if (flags['require-complete'] && !(result.coverage.complete && result.coverage.closed))
    process.exitCode = 3
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 2
  })
}
