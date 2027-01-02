import type { Game } from './sim'
import { Lake } from './lake'
import { Outlet, localName } from './campaign'
import { balance } from './shop'
import { tr } from './i18n'

// Stable slot numbers are the existing purchase indices. The forest and pier
// unlock worktop tools with their own upgrades, including in older profiles.
const forest = [
  { name: ['Лесная брошь', 'Forest brooch'], action: 'leaf' },
  { name: ['Лапка-сборщик', 'Picking paw'], action: 'bunch' },
  { name: ['Крючок Буси', 'Busya’s hook'], action: 'knot' },
  { name: ['Лесная сеялка', 'Forest seeder'], action: 'sprigs' },
]
const pier = [
  { name: ['Корзина', 'Basket'], action: 'mix' },
  { name: ['Пресс причала', 'Pier press'], action: 'press' },
  { name: ['Морская подвеска', 'Seashell charm'], action: 'shell' },
]
export const branches = ['basket', 'wrap', 'retail'] as const
export const forestKeys = [1, 'speed', 'hire', 'auto'] as const
export const charms = {
  leaf: ['Листок', 'Leaf'],
  acorn: ['Жёлудь', 'Acorn'],
  mushroom: ['Грибок', 'Mushroom'],
  shell: ['Ракушка', 'Shell'],
  fish: ['Рыбка', 'Fish'],
  anchor: ['Якорь', 'Anchor'],
  bee: ['Пчёлка', 'Bee'],
  butterfly: ['Бабочка', 'Butterfly'],
  ladybug: ['Жучок', 'Ladybug'],
  crystal: ['Кристалл', 'Jewel'],
  cactus: ['Кактус', 'Cactus'],
  sun: ['Солнце', 'Sun'],
  drop: ['Капля', 'Drop'],
  lotus: ['Лотос', 'Lotus'],
  frog: ['Лягушка', 'Frog'],
  letter: ['Открытка', 'Card'],
  feather: ['Перо', 'Feather'],
  postage: ['Марка', 'Stamp'],
  seal: ['Печать', 'Seal'],
  button: ['Пуговка', 'Button'],
  thread: ['Катушка', 'Spool'],
  clover: ['Клевер', 'Clover'],
  kite: ['Змей', 'Kite'],
  maple: ['Клён', 'Maple'],
  star: ['Звезда', 'Star'],
  balloon: ['Шарик', 'Balloon'],
  moon: ['Месяц', 'Moon'],
}
export type Charm = keyof typeof charms
// A number selects a machine. Pins are picked by design, never by the machine's slot.
export type ToolPick = number | Charm
export type BouquetTrim = { charm?: Charm; sprigs?: boolean }
const operations = {
  bunch: ['Пучок', 'Bunch'],
  mix: ['Микс', 'Mix'],
  bloom: ['Рост', 'Grow'],
  press: ['Пресс', 'Press'],
  knot: ['Бант', 'Bow'],
  sprigs: ['Зелень', 'Leaves'],
}
export const toolLabels = { ...operations, ...charms }
export type ToolAction = keyof typeof toolLabels
export type Tool = { name: string[]; action: ToolAction }
// The historical decoration table is validated as soon as the module is
// imported, even on a browser still showing the compatibility message.
export const isCharm = (action: string): action is Charm =>
  typeof action === 'string' && Object.prototype.hasOwnProperty.call(charms, action)

const sets = new Map<string, readonly Charm[]>()
for (const [action, pins] of Object.entries(balance.counter.charmSets)) {
  if (
    !pins.every(isCharm) ||
    !isCharm(action) ||
    !pins.includes(action) ||
    new Set(pins).size !== pins.length
  )
    throw Error('Invalid decoration set: ' + action)
  sets.set(action, pins)
}
export const charmSet = (action: string) => sets.get(action)
export const maxCharms = Math.max(...Array.from(sets.values(), (choices) => choices.length))

export function toolList(game: Game) {
  return game instanceof Outlet ? game.spec.equipment : game instanceof Lake ? pier : forest
}
export function shopCharms(index: number) {
  const tools = index === 0 ? forest : index === 1 ? pier : balance.campaign.shops[index - 2].equipment
  const tool = tools.find((tool) => charmSet(tool.action))!
  return { tool, choices: charmSet(tool.action)! }
}
export function purchased(game: Game, i: number) {
  if (game instanceof Outlet) return !!game.installed[i]
  if (game instanceof Lake) return game.levels[branches[i]] > 0
  return i === 0
    ? (game.forestPolicy?.pins() ?? game.beds[1].level > 0)
    : i === 1
      ? game.speed
      : i === 2
        ? game.hired
        : i === 3 && game.auto
}
export function ownedTool(game: Game, i: number): Tool | undefined {
  if (!Number.isInteger(i) || i < 0 || !purchased(game, i)) return
  const tool = toolList(game)[i]
  if (tool && Object.hasOwn(toolLabels, tool.action)) return tool as Tool
}
export const hasTools = (game: Game) => toolList(game).some((_, i) => purchased(game, i))

export function charmStation(game: Game) {
  for (const [slot, tool] of toolList(game).entries()) {
    const choices = charmSet(tool.action)
    if (choices && purchased(game, slot))
      return { slot, choices, first: choices.indexOf(tool.action as Charm) }
  }
}

export function selectedTool(game: Game, pick: ToolPick): ToolAction | undefined {
  if (typeof pick === 'number') {
    const tool = ownedTool(game, pick)
    if (tool && !isCharm(tool.action)) return tool.action
  } else if (charmStation(game)?.choices.includes(pick) && (game.forestPolicy?.material(pick) ?? true))
    return pick
}
export function shelfSize(game: Game) {
  return toolList(game).reduce(
    (sum, tool, i) => sum + (purchased(game, i) ? (charmSet(tool.action)?.length ?? 1) : 0),
    0,
  )
}

export function toolHint(action: string) {
  switch (action) {
    case 'bunch':
      return tr('Собирает один сорт из запаса', 'Adds a bunch of one kind from stock')
    case 'mix':
      return tr('Кладёт по одному цветку каждого нужного сорта', 'Adds one of each needed kind from stock')
    case 'bloom':
      return tr(
        'Выращивает посаженный цветок и кладёт его на поднос',
        'Grows a planted flower and moves it to the tray',
      )
    case 'press':
      return tr('Подбирает и складывает бумагу', 'Picks and folds the right paper')
    case 'knot':
      return tr('Сразу завязывает нужный бант на обёртке', 'Ties the right bow as soon as the paper is on')
    case 'sprigs':
      return tr('Добавляет зелень к цветам для мгновенной упаковки', 'Adds greenery for instant wrapping')
    default:
      return (
        localName(charms[action as Charm]) +
        tr(' на обёртку · +', ' on the wrapper · +') +
        balance.counter.charmCoins +
        tr(' за заказ', ' per order')
      )
  }
}
export function toolDescription(action: string) {
  const choices = charmSet(action)
  if (!choices) return toolHint(action)
  const names = choices.map((pin) => localName(charms[pin])).join(' · ')
  return (
    names +
    tr(' — открывает заказы с украшениями · +', ' — unlocks decorated orders · +') +
    balance.counter.charmCoins +
    tr(' за букет', ' per bouquet')
  )
}
export function toolOffer(game: Game, i: number) {
  const item = toolList(game)[i]
  return localName(item.name) + ' · ' + toolDescription(item.action)
}
