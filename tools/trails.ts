import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Each line is a separate design brief. The random stream is local to that
// level so editing a puzzle does not reshuffle the rest of the campaign.
type Style = 'choice' | 'single' | 'fork' | 'shortcut' | 'bypass'
type Brief = [
  size: number,
  steps: number,
  blooms: number,
  rocks: number,
  style: Style,
  numbers?: number,
  arrows?: number,
  pair?: boolean,
]
type Plan = string | Brief
// 'choice' needs several route lengths, 'fork' also different initial moves.
// 'single' has only one answer. 'shortcut' and 'bypass' both allow skipping
// a portal, rewarding opposite choices with the shortest-path star.
// prettier-ignore
const chapters:Plan[][] = [
  [
    '... SdH ...',
    'S.t .#. H.d',
    'd.S ..t l.H',
    [4,7,3,2,'choice'], [4,8,3,2,'fork'], [4,9,3,3,'single'],
    [4,10,4,2,'choice'], [4,11,4,1,'choice'], [5,11,4,5,'fork'],
    [5,13,5,4,'choice'], [5,14,5,4,'choice'], [5,16,6,4,'single'],
  ],
  [
    'S.1 2.. 3.H',
    [4,8,1,2,'choice',2], [4,9,1,2,'choice',3],
    [4,10,2,2,'single',3], [4,11,2,1,'choice',3], [5,11,2,4,'fork',3],
    [5,12,3,4,'choice',3], [5,13,3,4,'choice',3], [5,14,4,4,'single',3],
    [5,15,4,3,'choice',3], [5,16,4,3,'fork',3], [5,18,5,3,'single',3],
  ],
  [
    'S#H >dt ...',
    [4,7,2,2,'choice',0,1], [4,9,3,2,'single',0,2],
    [4,10,4,1,'choice',0,2], [5,11,4,4,'fork',0,2], [5,12,4,4,'choice',0,3],
    [5,13,5,3,'single',0,2], [5,14,5,3,'choice',0,3], [5,15,5,3,'choice',0,3],
    [5,16,4,3,'fork',2,2], [5,17,4,2,'choice',3,2], [5,18,5,2,'single',3,3],
  ],
  [
    'SdP ### PtH',
    [4,7,2,2,'shortcut',0,0,true], 'S.P. d... ...P ..tH',
    [4,9,3,2,'single',0,0,true], [4,10,4,1,'choice',0,0,true], [5,11,4,4,'shortcut',0,0,true],
    [5,12,4,4,'fork',0,0,true], [5,13,5,4,'single',0,0,true], [5,14,5,4,'shortcut',0,0,true],
    [5,15,5,3,'choice',0,0,true], [5,16,4,3,'bypass',2,0,true], [5,18,5,3,'single',3,0,true],
  ],
  [
    [4,9,2,1,'choice',2,1,true], [5,11,4,3,'shortcut',0,2,true],
    [5,13,3,3,'fork',2,2,true], [5,14,4,3,'single',3,1,true],
    [5,15,4,2,'choice',3,2,true], [5,16,4,3,'shortcut',2,1,true],
    [5,17,4,2,'single',3,3,true], [6,17,5,7,'bypass',3,2,true],
    [6,18,5,7,'fork',3,2,true], [6,19,5,6,'choice',3,3,true],
    [6,20,6,6,'shortcut',3,2,true], [6,22,6,6,'single',3,3,true],
  ],
  [
    [5,16,5,2,'choice',3,3,true], [6,18,5,6,'fork',3,2,true],
    [6,19,5,6,'choice',3,3,true], [6,20,6,6,'single',3,3,true],
    [6,21,6,5,'shortcut',3,3,true], [6,22,6,5,'bypass',3,3,true],
    [6,23,6,5,'fork',3,3,true], [6,24,7,5,'single',3,3,true],
    [6,24,7,4,'shortcut',3,3,true], [6,25,7,4,'choice',3,4,true],
    [6,26,8,4,'choice',3,4,true], [6,27,8,4,'single',3,4,true],
  ],
]

const arrows = '>v<^'
const isFlower = (c: string) => 'dtl123'.includes(c)
const heading = (a: number, b: number, n: number) => arrows[[1, n, -1, -n].indexOf(b - a)]
const distance = (a: number, b: number, n: number) =>
  Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n))
function grid(n: number) {
  const cells = Array.from({ length: n * n }, (_, i) => i)
  return cells.map((i) => cells.filter((j) => distance(i, j, n) === 1))
}
const grids = [3, 4, 5, 6].map(grid)
// Discard the whole board if any prefix remains unexplored. Only complete
// searches may certify a shortest path or a unique answer.
const limit = 75000
function solve(cells: string) {
  const n = Math.sqrt(cells.length)
  const start = cells.indexOf('S'),
    hive = cells.indexOf('H')
  const first = cells.indexOf('P'),
    last = cells.lastIndexOf('P')
  const moves = grids[n - 3].map((row, i) =>
    row.filter((j) => cells[j] !== '#' && (!arrows.includes(cells[i]) || heading(i, j, n) === cells[i])),
  )
  const used = new Uint8Array(cells.length)
  used[start] = 1
  const path = [start]
  const wins: { steps: number; path: number[] }[] = []
  let nodes = 0
  function walk(at: number, steps: number, left: number, next: number) {
    if (++nodes > limit) return
    for (const i of moves[at]) {
      if (used[i]) continue
      const c = cells[i]
      if (c === 'H') {
        if (!left) wins.push({ steps: steps + 1, path: [...path, hive] })
        continue
      }
      const numbered = c === '1' || c === '2' || c === '3'
      if (numbered && Number(c) !== next) continue
      path.push(i)
      used[i] = 1
      if (c === 'P') {
        const out = i === first ? last : first
        path.push(out)
        used[out] = 1
        walk(out, steps + 1, left, next)
        path.pop()
        used[out] = 0
      } else walk(i, steps + 1, left - Number(isFlower(c)), next + Number(numbered))
      path.pop()
      used[i] = 0
      if (nodes > limit) return
    }
  }
  walk(start, 0, [...cells].filter(isFlower).length, 1)
  if (nodes > limit || !wins.length) return
  wins.sort((a, b) => a.steps - b.steps)
  const { steps, path: solution } = wins[0]
  const optimal = wins.filter((w) => w.steps === steps)
  const lengths: Record<number, number> = {}
  for (const w of wins) lengths[w.steps] = (lengths[w.steps] ?? 0) + 1
  let decisions = 0,
    wrongTurns = 0,
    bends = 0,
    previous = '',
    next = 1
  const prefix: number[] = []
  for (const [k, i] of solution.entries()) {
    prefix.push(i)
    if (i === hive) break
    const to = solution[k + 1]
    if (cells[i] === 'P' && cells[to] === 'P') {
      previous = ''
      continue
    }
    if (cells[i] === String(next)) next++
    const direction = heading(i, to, n)
    if (previous && previous !== direction) bends++
    previous = direction
    const options = moves[i].filter(
      (j) =>
        !prefix.includes(j) && (j !== hive || j === to) && (!Number(cells[j]) || Number(cells[j]) === next),
    )
    if (options.length > 1) {
      decisions++
      for (const j of options) {
        if (j !== to && !wins.some((w) => w.path[k + 1] === j && prefix.every((a, p) => w.path[p] === a)))
          wrongTurns++
      }
    }
  }
  const metrics = {
    nodes,
    steps,
    decisions,
    wrongTurns,
    bends,
    solutions: wins.length,
    optimal: optimal.length,
    lengths,
    firstMoves: new Set(wins.map((w) => w.path[1])).size,
    withPortal: wins.filter((w) => w.path.includes(first)).length,
    bestUsingPortal: wins.find((w) => w.path.includes(first))?.steps ?? null,
    bestWithoutPortal: wins.find((w) => !w.path.includes(first))?.steps ?? null,
    viaFirst: solution.indexOf(first) >= 0 && solution.indexOf(first) < solution.indexOf(last),
    arrows: solution.filter((i) => arrows.includes(cells[i])).length,
  }
  return { solution, metrics }
}

function randomSource(seed: number) {
  return (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((max * seed) / 4294967296)
  }
}
// Grow one self-avoiding walk before decorating it. It guarantees feasibility,
// but the actual shortest path on the resulting board may be a different walk.
function candidate(
  random: ReturnType<typeof randomSource>,
  [n, steps, blooms, rocks, style, numbers = 0, wind = 0, pair]: Brief,
) {
  const board = Array<string>(n * n).fill('.')
  const graph = grids[n - 3]
  const path = [random(n * n)]
  const via = pair && style !== 'bypass'
  const length = steps + 1 + Number(!!via)
  const jump = via ? 2 + random(length - 4) : -1
  function shuffle<T>(values: T[]) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = random(i + 1)
      ;[values[i], values[j]] = [values[j], values[i]]
    }
    return values
  }
  let budget = 220
  function grow(at: number): boolean {
    if (path.length === length) return true
    if (--budget < 0) return false
    const options =
      path.length === jump + 1
        ? graph.map((_, i) => i).filter((i) => distance(at, i, n) >= 3)
        : [...graph[at]]
    for (const i of shuffle(options)) {
      if (path.includes(i)) continue
      path.push(i)
      if (grow(i)) return true
      path.pop()
    }
    return false
  }
  if (!grow(path[0])) return
  board[path[0]] = 'S'
  board[path[length - 1]] = 'H'
  if (via) board[path[jump]] = board[path[jump + 1]] = 'P'
  const free = shuffle(board.map((_, i) => i).filter((i) => !path.includes(i)))
  for (const i of free.slice(0, rocks)) board[i] = '#'
  if (style === 'bypass') {
    const [a, b] = free.slice(rocks)
    if (b === undefined || distance(a, b, n) < 3) return
    board[a] = board[b] = 'P'
  }
  // Keep the playable cells connected, allowing the two portal ends to bridge islands.
  const seen = new Set(path)
  for (const i of seen) for (const j of graph[i]) if (board[j] !== '#') seen.add(j)
  if (seen.size !== n * n - rocks) return
  const blank = () => path.map((_, i) => i).filter((i) => board[path[i]] === '.')
  const gusts = shuffle(
    blank().filter((i) => graph[path[i]].filter((j) => board[j] !== '#').length >= 3),
  ).slice(0, wind)
  if (gusts.length !== wind) return
  for (const k of gusts) board[path[k]] = heading(path[k], path[k + 1], n)
  const sequence = shuffle(blank())
    .slice(0, numbers)
    .sort((a, b) => a - b)
  sequence.forEach((k, i) => (board[path[k]] = String(i + 1)))
  const colors = shuffle(['d', 't', 'l'])
  const petals = shuffle(blank()).slice(0, blooms)
  if (petals.length !== blooms) return
  petals.forEach((k, i) => (board[path[k]] = colors[i % colors.length]))
  return board.join('')
}

// Ignore flower colors, number order, arrow directions and which end is home
// when rejecting boards equivalent under reflection or rotation.
function signature(cells: string) {
  const n = Math.sqrt(cells.length)
  const marks = cells
    .replace(/[dtl]/g, '*')
    .replace(/[123]/g, '!')
    .replace(/[<>v^]/g, '~')
    .replace(/[SH]/g, 'o')
  const forms: string[] = []
  let row = marks
  for (let turn = 0; turn < 4; turn++) {
    forms.push(row, [...row].map((_, i) => row[i + n - 1 - 2 * (i % n)]).join(''))
    row = [...row].map((_, i) => row[(i % n) * n + n - 1 - Math.floor(i / n)]).join('')
  }
  return forms.sort()[0]
}
const shapes = new Set<string>()
function design(plan: Plan, index: number) {
  if (typeof plan === 'string') {
    const cells = plan.replaceAll(' ', '')
    const answer = solve(cells)
    assert.ok(answer, 'Invalid tutorial ' + (index + 1))
    return { cells, ...answer }
  }
  const [size, steps, , , style, numbers = 0, wind = 0, pair] = plan
  const random = randomSource(357912327 + index * 7919)
  let best:
    | { cells: string; solution: number[]; metrics: NonNullable<ReturnType<typeof solve>>['metrics'] }
    | undefined
  let score = -Infinity,
    qualified = 0
  for (let attempt = 0; attempt < 12000; attempt++) {
    const cells = candidate(random, plan)
    if (!cells) continue
    if (wind >= 2 && new Set([...cells].filter((c) => arrows.includes(c))).size < 2) continue
    const answer = solve(cells)
    if (!answer) continue
    const { metrics: m, solution } = answer
    if (m.steps !== steps || m.arrows !== wind) continue
    if (pair && style !== 'bypass' && m.bestUsingPortal !== steps) continue
    if (
      wind &&
      !solution.some((p, i) => arrows.includes(cells[p]) && heading(solution[i - 1], p, size) !== cells[p])
    )
      continue
    if (style === 'single' && m.solutions !== 1) continue
    if (style !== 'single' && Object.keys(m.lengths).length < 2) continue
    if (style === 'fork' && m.firstMoves < 2) continue
    if (style === 'shortcut' && (m.bestWithoutPortal === null || m.bestWithoutPortal === steps)) continue
    if (style === 'bypass' && (m.bestUsingPortal === null || m.bestUsingPortal === steps)) continue
    if (shapes.has(signature(cells))) continue
    // Prefer puzzles where relaxing the featured rule would enable a new solution.
    const windMatters = wind && (solve(cells.replace(/[<>v^]/g, '.'))?.metrics.solutions ?? 0) > m.solutions
    const orderMatters =
      numbers && (solve(cells.replace(/[123]/g, 'd'))?.metrics.solutions ?? 0) > m.solutions
    const difficulty = m.decisions + m.wrongTurns * 0.45 + Math.log2(m.nodes) * 0.65
    const rating =
      difficulty +
      m.bends * 0.4 -
      Math.log2(m.optimal) * 1.3 +
      Number(m.viaFirst === !!(index % 2)) +
      5 * Number(windMatters) +
      5 * Number(orderMatters)
    if (rating > score) {
      best = { cells, ...answer }
      score = rating
    }
    if (++qualified === 24) break
  }
  assert.ok(best, 'No candidate for ' + (index + 1) + ' ' + JSON.stringify(plan))
  return best
}

const levels = chapters.flat().map((plan, i) => {
  const { cells, solution, metrics } = design(plan, i)
  const size = Math.sqrt(cells.length)
  const key = signature(cells)
  assert.ok(!shapes.has(key))
  shapes.add(key)
  console.log(
    i + 1,
    size,
    metrics.steps,
    metrics.decisions,
    metrics.nodes,
    metrics.solutions,
    metrics.optimal,
    cells,
  )
  return {
    level: { size, cells, solution },
    stats: { id: i + 1, chapter: Math.floor(i / 12) + 1, ...metrics },
  }
})
await mkdir('qa/stage5', { recursive: true })
await writeFile(
  'src/trails.json',
  '[\n' + levels.map(({ level }) => '  ' + JSON.stringify(level)).join(',\n') + '\n]\n',
)
await writeFile(
  'qa/stage5/difficulty.json',
  JSON.stringify(
    levels.map(({ stats }) => stats),
    null,
    2,
  ) + '\n',
)
