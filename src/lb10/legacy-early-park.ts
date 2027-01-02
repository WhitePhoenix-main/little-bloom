import data from './legacy-early-data.json'
import { check, digit, integer, size, unique, type Section } from './legacy-early-checks'
const { park } = data
type Page = { design: string; earlier: string[]; later: string[]; best: string | null }
export type Park = Section & { brief: number; pages: (Page | null)[]; order: number[] }

// Each feature has twelve possible orientations and colours. Only the
// mandatory brief and traversable exits can unlock a season and its sunshine.
function plot(index: number) {
  const [map, ...goals] = park.plots[index].split('/')
  const width = digit(map[0]),
    cells = [...map.slice(1)]
  const links = cells.map((_, i) =>
    [i + width, i - 1, i - width, i + 1].map((j) =>
      cells[j] && Math.abs((i % width) - (j % width)) <= 1 ? j : -1,
    ),
  )
  function read(s: string) {
    check(typeof s === 'string' && s.length === cells.length)
    return Array.from({ length: cells.length }, (_, i) => {
      const id = s.charCodeAt(i) - 256,
        k = Math.floor(id / 12)
      check(index >= park.unlock[k] && (k === 0 ? id === 0 : cells[i] === (k === 8 ? '~' : '.')))
      return { k, turn: Math.floor(id / 3) % 4 }
    })
  }
  function won(s: string, side: number) {
    const features = read(s),
      kind = (i: number) => features[i]?.k,
      turn = (i: number) => features[i]?.turn
    const road = (i: number) => kind(i) === 1 || kind(i) === 8
    const crosses = (i: number, d: number) => kind(i) !== 8 || turn(i) % 2 === d % 2
    const open = (i: number, d: number) => crosses(i, d) && crosses(links[i][d], d)
    const paths = new Set([cells.indexOf('S')])
    for (const i of paths)
      for (const [d, j] of links[i].entries()) if ((road(j) || cells[j] === 'G') && open(i, d)) paths.add(j)
    const values: Record<string, number> = {}
    const add = (metric: string, ok = true) => {
      if (ok) values[metric] = (values[metric] ?? 0) + 1
    }
    const near = (i: number, j: number, r = 1) =>
      i !== j &&
      Math.abs((i % width) - (j % width)) <= r &&
      Math.abs(Math.floor(i / width) - Math.floor(j / width)) <= r
    const touches = (i: number) => links[i].some((j) => paths.has(j))
    const outside = new Set(links.flatMap((v, i) => (v.includes(-1) && !paths.has(i) ? [i] : [])))
    for (const i of outside)
      for (let j = 0; j < cells.length; j++) if (near(i, j) && !paths.has(j)) outside.add(j)
    for (const [i, tile] of cells.entries()) {
      const k = kind(i),
        d = turn(i),
        next = links[i][d]
      if (tile === 'G' || road(i)) check(paths.has(i))
      const has = (n: number, r = 1) =>
        cells.some((_, j) => near(i, j, r) && kind(j) === n && (n !== 6 || touches(j)))
      const wet = () => has(5) || has(9) || cells.some((v, j) => v === '~' && near(i, j))
      if (road(i)) {
        if (k === 8) {
          for (const dir of [d, (d + 2) % 4]) check(paths.has(links[i][dir]) && open(i, dir))
          add('bridges')
        }
        add('lit', has(6))
        add('junction', links[i].filter((j, t) => paths.has(j) && open(i, t)).length >= 3)
      }
      if (k === 9) add('ring', !outside.has(i))
      if (k === 4 || k === 7) {
        check(paths.has(next) && open(i, d))
        add(k === 4 ? 'seats' : 'tea')
        if (k === 4) {
          const other = links[next][d]
          add('shade', has(3))
          add('perfume', has(2))
          add('warm', has(6))
          add('view', wet())
          add('picnic', has(7, 2))
          add('pair', other > i && kind(other) === 4 && turn(other) === (d + 2) % 4)
        }
      }
      if (!touches(i)) continue
      if (k === 2) {
        add('beds')
        add('garden', has(2))
        add('shore', wet())
      }
      if (k === 3) {
        add('trees')
        add('grove', has(3))
        add('orchard', has(7, 2))
      }
      if (k === 5) add('lakes')
      if (k === 6) add('lamps')
      if (k === 9) add('plaza', links[i].filter((j) => paths.has(j)).length >= 3)
      if (k === 10) add('hives', cells.filter((_, j) => near(i, j) && kind(j) === 2).length >= 2)
    }
    for (const i of paths)
      for (const d of [0, 3]) {
        if (paths.has(links[i][(d + 2) % 4]) && open(i, (d + 2) % 4)) continue
        let length = 1,
          j = i
        while (paths.has(links[j][d]) && open(j, d)) {
          length++
          j = links[j][d]
        }
        add('avenue', length >= 4)
      }
    const goal = goals[side]
    for (let i = 0; i < goal.length; i += 2) check(values[park.goals[digit(goal[i])]] >= digit(goal[i + 1]))
  }
  return { read, won }
}

export function seasons(p: Park) {
  check(size(p.pages, park.plots.length * 2) && integer(p.index, park.plots.length) && integer(p.brief, 2))
  check(
    p.pages[2 * p.index + p.brief] &&
      Array.isArray(p.order) &&
      p.order.length <= p.pages.length &&
      unique(p.order),
  )
  check(p.order.every((i) => integer(i, p.pages.length) && p.pages[i]))
  let count = 0,
    total = 0
  for (let i = 0; i < park.plots.length; i++) {
    const pair = p.pages.slice(2 * i, 2 * i + 2)
    if (pair.every((v) => v === null)) continue
    check(Math.floor(i / park.size) <= Math.floor(count / park.size) && i < count + park.choices)
    const { read, won } = plot(i)
    let proof = false
    for (const [side, page] of pair.entries()) {
      if (page === null) continue
      check(Array.isArray(page.earlier) && Array.isArray(page.later))
      const n = page.earlier.length + page.later.length
      total += n
      check(n <= park.history && total <= park.archive && p.order.includes(2 * i + side) === n > 0)
      read(page.design)
      page.earlier.forEach(read)
      page.later.forEach(read)
      if (page.best !== null) {
        won(page.best, side)
        proof = true
      }
    }
    if (proof) count++
  }
  return Math.floor(count / park.size)
}
