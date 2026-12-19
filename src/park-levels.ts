import config from '../BALANCE.json'

export const parkRules = config.park
export type Metric =
  | 'beds'
  | 'trees'
  | 'seats'
  | 'hues'
  | 'garden'
  | 'shade'
  | 'shore'
  | 'hives'
  | 'grove'
  | 'view'
  | 'tea'
  | 'picnic'
  | 'cool'
  | 'lamps'
  | 'lit'
  | 'plaza'
  | 'bridges'
  | 'pair'
  | 'ring'
  | 'avenue'
  | 'warm'
  | 'colours'
  | 'orchard'
  | 'junction'
  | 'lakes'
  | 'beacons'
  | 'perfume'
  | 'winter'
export type Targets = Partial<Record<Metric, number>>
export type Brief = { goals: Targets; special: Targets; budget: number }
const task = (goals: Targets, special: Targets): Brief => ({ goals, special, budget: 0 })
type Text = [string, string]
function parcel(title: Text, rows: string[], tools: number[], a: Brief, b: Brief) {
  const w = rows[0].length,
    h = rows.length
  const terrain = rows.join('').split('')
  return {
    title,
    w,
    h,
    terrain,
    tools,
    briefs: [a, b],
    entry: terrain.indexOf('S'),
    exits: terrain.flatMap((t, i) => (t === 'G' ? [i] : [])),
  }
}
// The tool pair is a design reference for each plot.
export const parks = [
  parcel(
    ['Первая аллея', 'First avenue'],
    ['..G..', '.....', '.....', '.....', '..S..'],
    [2, 4],
    task({ beds: 3, seats: 1 }, { hues: 3 }),
    task({ trees: 2, seats: 2 }, { pair: 1 }),
  ),
  parcel(
    ['Сиреневый склон', 'Lilac hill'],
    ['x...G.', '..#...', '......', '...##.', 'S....x'],
    [3, 5],
    task({ trees: 3, shade: 2 }, { perfume: 2 }),
    task({ beds: 4, shore: 2 }, { lakes: 1, hues: 3 }),
  ),
  parcel(
    ['Пчелиная поляна', 'Honey meadow'],
    ['...G..', '.#....', '.....#', 'S.....', '..#..G', 'x....x'],
    [10, 2],
    task({ hives: 2, beds: 4 }, { hues: 3 }),
    task({ garden: 5, seats: 2 }, { perfume: 2, hives: 1 }),
  ),
  parcel(
    ['Остров лепестков', 'Petal island'],
    ['G..~..x', '...~...', '...~..G', '...~...', '...~#..', 'xS.~...'],
    [8, 10],
    task({ shore: 4, seats: 2 }, { view: 2 }),
    task({ hives: 2, bridges: 2 }, { garden: 5 }),
  ),
  parcel(
    ['Прохладный берег', 'Cool waters'],
    ['.~..G.', '.~....', '.~..#.', '..~...', '..~...', 'S.~..x'],
    [4, 5],
    task({ view: 2, trees: 3 }, { shade: 2 }),
    task({ lakes: 2, shore: 4 }, { cool: 5 }),
  ),
  parcel(
    ['Чайный дворик', 'Tea courtyard'],
    ['x..G.x', '..#...', '......', '......', '...#..', 'S....G'],
    [7, 4],
    task({ tea: 1, picnic: 3 }, { pair: 1 }),
    task({ tea: 2, perfume: 2 }, { lamps: 2, lit: 5 }),
  ),
  parcel(
    ['Поющий фонтан', 'Singing fountain'],
    ['..G...', '......', '.....#', '#.....', '......', '...S..'],
    [9, 7],
    task({ plaza: 1, seats: 3 }, { pair: 1, view: 2 }),
    task({ ring: 1, beds: 4 }, { hues: 3, tea: 1 }),
  ),
  parcel(
    ['Два рукава', 'Twin streams'],
    ['..~.G~.', '..~..~.', '..~..~G', 'S.~..~.', '..~..~.', '..~..~.', '.G~..~x'],
    [8, 5],
    task({ bridges: 2, view: 3, tea: 1 }, { shade: 2 }),
    task({ bridges: 3, shore: 6 }, { hives: 2, junction: 2 }),
  ),
  parcel(
    ['Кленовый свод', 'Maple canopy'],
    ['x...G.x', '..#....', '.......', '....#..', '...#...', 'S.....G'],
    [3, 4],
    task({ avenue: 1, trees: 5 }, { colours: 3, shade: 2 }),
    task({ grove: 5, seats: 3 }, { shade: 3 }),
  ),
  parcel(
    ['Грушевый рынок', 'Pear market'],
    ['..G...', '......', '.#..#.', 'S....G', '......', '..#...', 'x....x'],
    [7, 10],
    task({ tea: 2, orchard: 3 }, { picnic: 3 }),
    task({ hives: 3, grove: 4 }, { garden: 5 }),
  ),
  parcel(
    ['Свет на воде', 'Water lights'],
    ['G.....x', '..#...G', '~~~~~~~', '.......', '.#...#.', '...S...'],
    [6, 8],
    task({ lit: 7, bridges: 2 }, { beacons: 2, view: 2 }),
    task({ view: 3, lakes: 1 }, { lit: 8, pair: 1 }),
  ),
  parcel(
    ['Площадь встреч', 'Meeting square'],
    ['...G...', '.#...#.', '.......', 'S.....G', '.......', '.#...#.', '...G...'],
    [9, 7],
    task({ ring: 1, pair: 2 }, { junction: 3, trees: 4 }),
    task({ plaza: 2, tea: 1 }, { picnic: 3, lit: 8 }),
  ),
  parcel(
    ['Снежные фонарики', 'Snow lanterns'],
    ['x..G..', '......', '..##..', '......', '..#..G', 'S....x'],
    [6, 3],
    task({ lit: 9, lamps: 4 }, { winter: 3, seats: 2 }),
    task({ warm: 3, avenue: 1 }, { lit: 9 }),
  ),
  parcel(
    ['Тихая заводь', 'Quiet cove'],
    ['.G.~..x', '...~...', '..~~..G', '..~....', '..~..#.', '..~....', 'xS~...x'],
    [8, 4],
    task({ bridges: 2, view: 3 }, { beacons: 2, warm: 2 }),
    task({ shore: 6, grove: 4 }, { hives: 2, lit: 6 }),
  ),
  parcel(
    ['Зимняя почта', 'Winter post'],
    ['..G..G.', '...#...', '.#.....', '...#..G', '....#..', '.#.....', '..S...x'],
    [7, 6],
    task({ tea: 3, junction: 2, lit: 9 }, { picnic: 3, warm: 2 }),
    task({ plaza: 1, avenue: 2, trees: 4 }, { winter: 4, pair: 1 }),
  ),
  parcel(
    ['Северное сияние', 'Northern lights'],
    ['G..~..G', '...~...', '...~...', '...~...', '...~...', '...~...', '.S.~.G.'],
    [6, 9],
    task({ bridges: 2, lit: 12, tea: 2 }, { warm: 3, beacons: 2 }),
    task({ ring: 1, bridges: 2, view: 3 }, { winter: 3, lit: 9 }),
  ),
].map((p, i) => ({
  ...p,
  briefs: p.briefs.map((b, j) => ({ ...b, budget: parkRules.budgets[i][j] })),
}))
export type Parcel = (typeof parks)[number]
export const seasonOf = (i: number) => Math.floor(i / parkRules.seasonSize)
export const unlockedTool = (index: number, kind: number) =>
  Number.isInteger(kind) && index >= parkRules.unlocks[kind]
