import { balance } from '../shop'
import { tr } from '../i18n'

export const config = balance.bloom
export const { campaign, rules, studio, garden, people, balance: economy } = config
export const { species, colors, varieties } = garden
export const shades = [...colors, 'legend']
export const flower = (id: string) => id.split('.')[0]
export const hue = (id: string) => id.split('.')[1]
export const kind = (id: string) => species.indexOf(flower(id))
export const base = (i: number) => species[i] + '.' + garden.base[i]
export const catalog = new Map(varieties.map((v) => [v.id, v]))
export const cap = (completed: number) => Math.min(completed + 1, campaign.length)
export const chapter = (completed: number) => campaign[cap(completed) - 1].chapter
export const opens = (id: string) =>
  Math.max(
    garden.unlockAtLevel[kind(id)],
    ((catalog.get(id)?.chapter ?? Infinity) - 1) * rules.chapterSize + 1,
  )
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
export const natural = (n: number, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(n) && n >= 0 && n <= max
export const unique = <T>(a: T[]) => new Set(a).size === a.length
export function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message)
}
export const tier = (points: number) => economy.reputation.filter((x) => points >= x).length
const flowerEn = [
  'Daisy',
  'Tulip',
  'Lavender',
  'Water lily',
  'Iris',
  'Forget-me-not',
  'Peony',
  'Chrysanthemum',
  'Camellia',
]
const colorEn = [
  'White',
  'Red',
  'Yellow',
  'Violet',
  'Pink',
  'Orange',
  'Lilac',
  'Blue',
  'Sky blue',
  'Peach',
  'Raspberry',
  'Coral',
  'Legendary',
]
export const speciesName = (i: number) => tr(garden.namesRu[i], flowerEn[i])
export function colorName(id: string) {
  const i = shades.indexOf(hue(id))
  const adj = garden.paletteRu[i] ?? 'Легендарный'
  const feminine = adj.replace(/ий$/, 'яя').replace(/[ыо]й$/, 'ая')
  return tr([1, 4, 6].includes(kind(id)) ? adj : feminine, colorEn[i])
}
export const varietyName = (id: string) => colorName(id) + ' ' + speciesName(kind(id)).toLowerCase()
export const shiftsText = (n: number) =>
  n +
  ' ' +
  tr(
    n % 10 === 1 && n % 100 !== 11
      ? 'смена'
      : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)
        ? 'смены'
        : 'смен',
    n === 1 ? 'shift' : 'shifts',
  )

export const shapes = ['classic', 'cloud', 'waterfall', 'crown'] as const
export type Shape = (typeof shapes)[number]
export const shapeName = (shape: Shape) => {
  const i = shapes.indexOf(shape)
  return tr(['Классика', 'Облако', 'Водопад', 'Корона'][i], ['Classic', 'Cloud', 'Waterfall', 'Crown'][i])
}
export type Paper = keyof typeof studio.paper
export type Ribbon = keyof typeof studio.ribbon
export type Charm = keyof typeof studio.charm
export type Material = 'paper' | 'ribbon' | 'charm'
export const sections: Material[] = ['paper', 'ribbon', 'charm']
export const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[]
export const materialIds = <K extends Material>(group: K) => keys(studio[group])
export function supplies<K extends Material>(group: K, level: number, rank = 1) {
  const gate: Record<string, number> = studio.rewardRank
  return materialIds(group).filter(
    (id) => (studio[group] as Record<string, number>)[id] <= level && (gate[group + '.' + id] ?? 1) <= rank,
  )
}
export const materialName = (group: Material, id: string | null) => {
  if (!id) return tr('Без украшения', 'None')
  const labels = {
    paper: [
      [
        'Кремовая',
        'Розовая',
        'Голубая',
        'Сиреневая',
        'Мятная',
        'Жемчужная',
        'Бордовая',
        'Персиковая',
        'Светло-золотая',
        'Фирменная',
      ],
      ['Cream', 'Pink', 'Sky', 'Lilac', 'Mint', 'Pearl', 'Burgundy', 'Peach', 'Light gold', 'Signature'],
    ],
    ribbon: [
      ['Красная', 'Розовая', 'Золотая', 'Голубая', 'Зелёная', 'Фиолетовая', 'Белая', 'Серебряная'],
      ['Red', 'Pink', 'Gold', 'Blue', 'Green', 'Violet', 'White', 'Silver'],
    ],
    charm: [
      ['Лист', 'Сердечко', 'Жемчуг', 'Бабочка', 'Звезда', 'Эмблема'],
      ['Leaf', 'Heart', 'Pearl', 'Butterfly', 'Star', 'Emblem'],
    ],
  }
  const i = Object.keys(studio[group]).indexOf(id)
  return tr(labels[group][0][i], labels[group][1][i])
}

// A single winning combination per bed or bouquet. More specific groups take precedence.
export const harmonyKeys = ['rainbow', 'family', ...colors, ...garden.specialHarmony]
export function harmony(ids: string[]) {
  if (ids.length !== rules.maxTypes || !unique(ids)) return { key: '', points: 0 }
  const hues = ids.map(hue)
  const kinds = new Set(ids.map(kind)).size
  const special = garden.specialHarmony.find(
    (group) => group.split(' ').sort().join() === [...hues].sort().join(),
  )
  const [single, palette, rare] = rules.harmonyPoints
  if (special) return { key: special, points: rare }
  if (kinds === ids.length && new Set(hues).size === 1) return { key: hues[0], points: palette }
  if (unique(hues) && (kinds === 1 || kinds === ids.length))
    return { key: kinds === 1 ? 'family' : 'rainbow', points: single }
  return { key: '', points: 0 }
}
