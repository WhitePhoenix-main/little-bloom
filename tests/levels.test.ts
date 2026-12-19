import assert from 'node:assert/strict'
import { test } from 'node:test'
import pack from '../src/trails.json' with { type: 'json' }
import stats from '../qa/stage5/difficulty.json' with { type: 'json' }
import type { TrailLevel } from '../src/trail-types'

// Neither the generator nor the hint engine is used as an oracle. Count every
// legal prefix, storing whole paths so even a repeated portal end is rejected.
function paths({ size, cells }: TrailLevel) {
  const flowers = [...cells].flatMap((token, index) => (/[dtl123]/.test(token) ? [index] : []))
  const gates = [...cells].flatMap((token, index) => (token === 'P' ? [index] : []))
  const stack = [{ path: [cells.indexOf('S')], steps: 0 }]
  const wins: { path: number[]; steps: number; portal: boolean }[] = []
  const directions: Record<string, number> = { '^': -size, '<': -1, '>': 1, v: size }
  let nodes = 0
  while (stack.length) {
    const { path, steps } = stack.pop()!
    const here = path.at(-1)!
    if (cells[here] === 'H') {
      wins.push({ path, steps, portal: path.includes(gates[0]) })
      continue
    }
    if (++nodes > 100_000) assert.fail('Too many paths in ' + cells)
    const wind = directions[cells[here]]
    for (const delta of wind ? [wind] : Object.values(directions)) {
      const target = here + delta
      const token = cells[target]
      if (!token || token === '#' || path.includes(target)) continue
      if (Math.abs(delta) === 1 && Math.floor(target / size) !== Math.floor(here / size)) continue
      if ((token === '2' || token === '3') && !path.includes(cells.indexOf(String(Number(token) - 1))))
        continue
      if (token === 'H' && !flowers.every((i) => path.includes(i))) continue
      const next = [...path, target]
      if (token === 'P') {
        const exit = gates.find((i) => i !== target)!
        assert.ok(!next.includes(exit))
        next.push(exit)
      }
      stack.push({ path: next, steps: steps + 1 })
    }
  }
  return { nodes, wins }
}

function orientations({ size, cells }: TrailLevel) {
  const marks = cells
    .replace(/[dtl]/g, '*')
    .replace(/[123]/g, '!')
    .replace(/[<>v^]/g, '~')
    .replace(/[SH]/g, 'o')
  const rows = Array.from({ length: size }, (_, i) => [...marks.slice(i * size, (i + 1) * size)])
  const columns = rows.map((_, x) => rows.map((row) => row[x]))
  const forms: string[] = []
  for (const a of [rows, columns])
    for (const b of [a, a.slice().reverse()]) {
      forms.push(
        b.flat().join(''),
        b
          .map((row) => row.slice().reverse())
          .flat()
          .join(''),
      )
    }
  return forms.sort()[0]
}

test('six distinct gardens introduce order, wind and paired gates in turn', () => {
  assert.equal(pack.length, 6 * 12)
  assert.equal(stats.length, pack.length)
  assert.equal(new Set(pack.map(orientations)).size, pack.length)
  for (const [i, level] of pack.entries()) {
    const { size, cells } = level
    const chapter = Math.floor(i / 12) + 1
    assert.ok([3, 4, 5, 6].includes(size) && cells.length === size * size)
    assert.match(cells, /^[SH#\.dtl123^>v<P]+$/)
    assert.match(cells, /[dtl123]/)
    for (const end of 'SH') assert.equal(cells.split(end).length, 2)
    const digits = [...cells]
      .filter((c) => /[123]/.test(c))
      .sort()
      .join('')
    assert.equal(digits, '123'.slice(0, digits.length))
    if (chapter === 1) assert.equal(digits, '')
    if (chapter === 2 || chapter === 6) assert.ok(digits.length >= 2)
    assert.equal(/[<>v^]/.test(cells), chapter === 3 || chapter >= 5)
    assert.equal(cells.split('P').length - 1, chapter >= 4 ? 2 : 0)
    assert.equal(stats[i].chapter, chapter)
    assert.equal(stats[i].id, i + 1)
  }
})

test('all 72 published solutions are legal, shortest and agree with the complete path histogram', () => {
  for (const [i, level] of pack.entries()) {
    const m = stats[i]
    const name = 'Puzzle ' + m.id
    const { nodes, wins } = paths(level)
    const lengths: Record<number, number> = {}
    for (const { steps } of wins) lengths[steps] = (lengths[steps] ?? 0) + 1
    const shortest = Math.min(...wins.map((w) => w.steps))
    const best = (portal: boolean) => Math.min(...wins.filter((w) => w.portal === portal).map((w) => w.steps))
    assert.ok(
      wins.some((w) => w.steps === shortest && w.path.join() === level.solution.join()),
      name,
    )
    assert.deepEqual(lengths, m.lengths, name)
    assert.equal(nodes, m.nodes, name)
    assert.equal(shortest, m.steps, name)
    assert.equal(wins.length, m.solutions, name)
    assert.equal(lengths[shortest], m.optimal, name)
    assert.equal(wins.filter((w) => w.portal).length, m.withPortal, name)
    assert.equal(best(true), m.bestUsingPortal ?? Infinity, name)
    assert.equal(best(false), m.bestWithoutPortal ?? Infinity, name)
  }
})

test('wind and order each rule out routes, and portals reward both taking and avoiding them', () => {
  for (const [i, level] of pack.entries()) {
    const { cells } = level
    for (const relaxed of [cells.replace(/[<>v^]/g, '.'), cells.replace(/[123]/g, 'd')]) {
      if (relaxed === cells) continue
      assert.ok(
        paths({ ...level, cells: relaxed }).wins.length > stats[i].solutions,
        'Inert rule in puzzle ' + (i + 1),
      )
    }
  }
  for (let i = 0; i < pack.length; i += 12) {
    const chapter = stats.slice(i, i + 12)
    assert.ok(chapter.some((m) => m.solutions === 1))
    assert.ok(chapter.filter((m) => Object.keys(m.lengths).length > 1).length >= 6)
    if (chapter[0].chapter < 4) continue
    const options = chapter.filter((m) => m.withPortal && m.withPortal < m.solutions)
    assert.ok(options.some((m) => m.bestUsingPortal! < m.bestWithoutPortal!))
    assert.ok(options.some((m) => m.bestUsingPortal! > m.bestWithoutPortal!))
    assert.ok(chapter.some((m) => m.withPortal === m.solutions))
  }
})
