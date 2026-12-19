import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { start, finished, mailRules, moves, next, load, lane, tide, rough, closed } from '../src/mail-rules'
import type { Leg, Sailing, Voyage } from '../src/mail-types'

// Each column describes one port 0..5. Coast edges lead clockwise to
// the next port, spokes to 6. Digits are lane rules, A..D the same rules
// with a fare of two. Capital cargo letters require sorting at 6.
type Chart = [
  coast: string,
  spokes: string,
  cycle: string,
  capacity: number,
  manifest: string,
  crews?: string,
]
// prettier-ignore
const charts:Chart[]=[
  ['000000','00-00-','01',2,'01l 13l 34b','0'],
  ['000000','00-0--','01',2,'05l 04b 51l','0'],
  ['000000','0-00--','01',2,'02c 03l 25b','0'],
  ['110000','-1--00','01',2,'01l 14b 40l','0'],
  ['300003','3--0--','010',2,'03b 34c 41l','01'],
  ['030200','0-10-3','001',2,'04v 05l 52b 20l','01'],

  ['000000','00-00-','01',2,'01l 14B 42l 20l','01'],
  ['012201','2-0-20','110',2,'02l 24L 41b 15l'],
  ['030103','1-3A-0','001',2,'05v 03b 54l 42B'],
  ['310023','--32A1','01',4,'04c 05v 21L 40b'],
  ['1203-0','3-0201','0011',2,'02b 35V 51l 14B'],
  ['32-013','3-20-0','1100',2,'03V 02b 24l 51B'],

  ['0-3010','01-0A2','110',2,'05c 03b 52B 24V 31l'],
  ['-23230','21A-30','0110',3,'03B 24v 53l 31V 12c'],
  ['31A230','1-23-3','00101',2,'04b 41c 35V 13b 20B'],
  ['22-1A0','31-230','101',2,'02V 51b 40L 34c 12B'],
  ['3C231-','0130-2','0100',3,'03v 04c 52B 13L 21v'],
  ['1-33A2','-32B13','0100',2,'04V 53l 15c 40B 21L'],

  ['3-0B03','121-32','11001',2,'02L 05b 24V 53v 31B 40c'],
  ['A2-3C1','-30B23','001',4,'04V 02v 35c 23b 51L 12B'],
  ['-3A02C','23B-13','1100',2,'01v 42L 51V 24l 30b 13C'],
  ['301-23','A2-31C','0011',2,'05L 31V 43b 25v 12c 50B'],
  ['-1303C','31B203','01011',3,'03v 05c 42V 21B 14l 50C'],
  ['B3-21A','-312C3','00101',2,'03V 04b 51C 42v 14B 20l'],
]

// Permit an extra turn on most voyages. Some deadlines and fares make
// speed and economy come from different routes, or even different crews.
// prettier-ignore
const awards:[limit:number,budget:number][]=[
  [5,5],[6,6],[6,8],[7,7],[7,6],[7,9],
  [8,8],[8,9],[7,9],[9,10],[10,11],[10,13],
  [10,14],[11,14],[12,15],[13,15],[11,15],[13,15],
  [13,17],[12,20],[16,18],[14,18],[13,18],[16,22],
]

function voyage([coast, spokes, cycle, capacity, manifest, crews = '012']: Chart): Voyage {
  assert.ok(
    coast.length === 6 &&
      spokes.length === 6 &&
      /^[01]{2,5}$/.test(cycle) &&
      cycle.includes('0') &&
      cycle.includes('1'),
  )
  assert.ok([2, 3, 4].includes(capacity))
  assert.ok(/^[012]+$/.test(crews) && new Set(crews).size === crews.length)
  const lanes = [...(coast + spokes)].flatMap((mark, k) => {
    if (mark === '-') return []
    const n = '0123ABCD'.indexOf(mark)
    assert.ok(n >= 0)
    return [{ a: k % 6, b: k < 6 ? (k + 1) % 6 : 6, rule: n % 4, cost: n < 4 ? 1 : 2 }]
  })
  const cargo = manifest.split(' ').map((item) => {
    const [a, b, c] = item
    const kind = 'lbvc'.indexOf(c.toLowerCase())
    assert.ok(item.length === 3 && a !== b && kind >= 0 && /^[0-5]{2}/.test(item))
    return { from: Number(a), to: Number(b), kind, via: c === c.toUpperCase() }
  })
  assert.ok(cargo.length <= 6 && cargo.some((p) => !p.from) && cargo.filter((p) => p.via).length <= 3)
  assert.ok(cargo.every((p) => cargo.filter((q) => q.from === p.from).length <= 2))
  const connected = new Set([0])
  for (let n = 0; n < 6; n++)
    for (const l of lanes) {
      if (connected.has(l.a)) connected.add(l.b)
      if (connected.has(l.b)) connected.add(l.a)
    }
  assert.equal(connected.size, 7)
  return {
    lanes,
    cargo,
    tides: [...cycle].map(Number),
    capacity,
    crews: [...crews].map(Number),
    limit: 0,
    budget: 0,
    crew: 0,
    solution: [],
  }
}

type Point = { turn: number; cost: number; damage: number }
type Label = { s: Sailing; prev?: Label; leg?: Leg; ways: number }
const dominates = (a: Point, b: Point) => a.turn <= b.turn && a.cost <= b.cost && a.damage <= b.damage
const faster = (a: Point, b: Point) => a.turn - b.turn || a.cost - b.cost || a.damage - b.damage
const cheaper = (a: Point, b: Point) => a.cost - b.cost || a.turn - b.turn || a.damage - b.damage
function unpack(label: Label) {
  const legs: Leg[] = []
  let node: Label | undefined = label
  while (node?.leg) {
    legs.push(node.leg)
    node = node.prev
  }
  const { turn, cost, damage } = label.s
  return { turn, cost, damage, ways: label.ways, legs: legs.reverse() }
}
type Route = ReturnType<typeof unpack>
const same = (a: Point, b: Point) => a.cost === b.cost && a.damage === b.damage && a.turn === b.turn

// Multi-objective breadth-first search. At equal port, cargo stages and
// tide phase, a later and no cheaper or safer visit cannot help. Preserve
// all incomparable labels, including cheaper longer routes and shortcuts
// which harm a parcel. Counts include waiting and distinct loading choices.
function solve(v: Voyage, crew: number) {
  const known = new Map<number, Label[]>()
  const root = { s: start(v), ways: 1 }
  known.set(0, [root])
  const finals: Label[] = []
  let layer: Label[] = [root],
    states = 0,
    edges = 0
  while (layer.length) {
    const touched = new Set<number>()
    for (const node of layer) {
      if (finals.some((x) => dominates(x.s, node.s))) continue
      states++
      for (const leg of moves(v, node.s, crew)) {
        edges++
        const s = next(v, node.s, crew, leg)!
        const done = finished(s)
        const k = s.status.reduce((key, j) => key * 5 + j, (s.turn % v.tides.length) * 7 + s.at)
        const list = done ? finals : (known.get(k) ?? [])
        const old = list.find((x) => dominates(x.s, s))
        if (old) {
          if (same(old.s, s)) old.ways += node.ways
          continue
        }
        for (let j = list.length - 1; j >= 0; j--) if (dominates(s, list[j].s)) list.splice(j, 1)
        list.push({ s, prev: node, leg, ways: node.ways })
        if (!done) {
          known.set(k, list)
          touched.add(k)
        }
      }
    }
    const turn = layer[0].s.turn + 1
    layer = []
    for (const key of touched)
      for (const label of known.get(key)!) if (label.s.turn === turn) layer.push(label)
  }
  const front = finals.map(unpack).sort(faster)
  const clean = front.filter((r) => !r.damage)
  assert.ok(clean.length, 'No intact delivery on crew ' + crew)
  return {
    crew,
    states,
    edges,
    front,
    fastest: front[0],
    cheap: [...front].sort(cheaper)[0],
    clean: clean[0],
    economy: clean.at(-1)!,
  }
}

function inspect(v: Voyage, crew: number, route: Route) {
  let s = start(v)
  let waits = 0,
    pilot = 0,
    waves = 0,
    heavy = 0,
    shared = 0,
    maxLoad = 0
  const ports = [0]
  for (const leg of route.legs) {
    const l = lane(v, s.at, leg.to)
    if (!l) waits++
    else {
      const w = load(v, s, leg.take)
      maxLoad = Math.max(maxLoad, w)
      if (w > mailRules.heavyAbove) heavy++
      if (rough(l, tide(v, s.turn))) waves++
      if (closed(l, tide(v, s.turn))) pilot++
      if (leg.take && leg.take & (leg.take - 1)) shared++
    }
    const nextState = next(v, s, crew, leg)
    assert.ok(nextState)
    s = nextState
    ports.push(s.at)
  }
  assert.ok(finished(s) && same(s, route))
  return { ports: ports.join(''), waits, pilot, waves, heavy, shared, maxLoad }
}

function create(chart: Chart, index: number) {
  const v = voyage(chart)
  const teams = v.crews.map((c) => solve(v, c))
  const clean = teams
    .flatMap((c) => c.front.filter((p) => !p.damage).map((r) => ({ ...r, crew: c.crew })))
    .sort(faster)
  const [limit, budget] = awards[index]
  v.limit = limit
  v.budget = budget
  const qualified = clean.filter((r) => r.turn <= limit && r.cost <= budget)
  const best = qualified[0]
  assert.ok(best, 'No three-star delivery on voyage ' + (index + 1))
  v.crew = best.crew
  v.solution = best.legs
  const gold = [...new Set(qualified.map((r) => r.crew))]
  const chapter = Math.floor(index / mailRules.chapterSize) + 1
  const stats = {
    id: index + 1,
    chapter,
    crew: v.crew,
    limit,
    budget,
    cargo: v.cargo.length,
    transfers: v.cargo.filter((p) => p.via).length,
    solution: inspect(v, best.crew, best),
    gold,
    teams,
  }
  console.log(
    stats.id,
    best.turn,
    best.cost,
    stats.solution.ports,
    'crew',
    gold.join(''),
    teams
      .map((t) =>
        [
          t.clean.turn,
          t.clean.cost,
          t.economy.turn,
          t.economy.cost,
          t.fastest.damage,
          t.cheap.damage,
          t.states,
        ].join('/'),
      )
      .join(' '),
  )
  return { v, stats }
}

async function update(filename: string, text: string) {
  const prev = await readFile(filename, 'utf8').catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'ENOENT') throw e
    return ''
  })
  if (prev !== text) await writeFile(filename, text)
}
async function generate() {
  const pack = charts.map(create)
  assert.equal(pack.length, 4 * mailRules.chapterSize)
  assert.equal(new Set(pack.map((x) => x.stats.solution.ports)).size, pack.length)
  for (const { v, stats } of pack) {
    const [min, max] = [
      [4, 7],
      [6, 10],
      [9, 13],
      [11, 16],
    ][stats.chapter - 1]
    assert.ok(v.solution.length >= min && v.solution.length <= max)
    for (const team of stats.teams) for (const route of team.front) inspect(v, team.crew, route)
  }
  for (const captain of [0, 1, 2]) {
    const required = pack.filter(
      (x) => x.v.crews.length > 1 && x.stats.gold.length === 1 && x.stats.gold[0] === captain,
    )
    assert.ok(required.length >= 3)
  }
  assert.deepEqual(pack[0].v.solution[0], { to: 1, take: 1 })
  assert.ok(pack[1].stats.solution.shared && pack[2].stats.solution.heavy)
  assert.ok(pack[3].stats.solution.waits && pack[4].stats.solution.waves)
  assert.ok(pack[6].stats.transfers && pack[7].stats.solution.pilot)
  if (!process.argv.includes('--preview')) {
    await mkdir('qa/stage8', { recursive: true })
    await update(
      'src/voyages.json',
      '[\n' + pack.map((x) => '  ' + JSON.stringify(x.v)).join(',\n') + '\n]\n',
    )
    await update(
      'qa/stage8/difficulty.json',
      '[\n' + pack.map((x) => '  ' + JSON.stringify(x.stats)).join(',\n') + '\n]\n',
    )
  }
}
await generate()
