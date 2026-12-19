import { balance } from './shop'

export type Language = 'ru' | 'en'
let current: Language = 'ru'

export function setLanguage(value: Language) {
  current = value
}
export function language() {
  return current
}
export function tr(ru: string, en: string) {
  return current === 'en' ? en : ru
}

// Keep names keyed by the same IDs as the simulation and save files.
// Only the display text changes when switching languages.
const flowers = ['Daisies', 'Tulips', 'Lavender']
const gifts = ['Pinwheel', 'Birdhouse', 'Hot Air Balloon']
const orders = [
  ['Tea with Bunny', 'Set the table for tea under the old apple tree.'],
  ['First Colors', 'Raccoon wants to paint tulips on a postcard.'],
  ['Forest Mail', 'Tuck a flower into each letter.'],
  ['Jam Day', 'Little Bear has invited friends over for breakfast.'],
  ['Sleepy Glade', 'Fill the pillows with fragrant sprigs.'],
  ['Busya’s Ribbon', 'Weave all three flowers into a wreath.'],
  ['Bridge Lights', 'Decorate the lanterns over the river with petals.'],
  ['Honey Picnic', 'The bumblebees are meeting in the lavender field.'],
  ['Garden Theater', 'The bunnies need flowers for opening night.'],
  ['Firefly Ball', 'The flower garlands will light up at dusk.'],
  ['Flower Boats', 'Float three colorful boats down the stream.'],
  ['Forest Fair', 'The nearby shops need flowers for the fair.'],
  ['Meadow Clouds', 'Make daisy chains for the kite tails.'],
  ['Scarlet Sails', 'Dress up the mail boat with red tulips.'],
  ['Lake Festival', 'The last ferry will take the bouquets across the lake.'],
]
const voyages = ['Willow Bank', 'Old Mill', 'Gull Island', 'Beacon Light', 'Summer Regatta']
const recipes = balance.lake.voyages.flatMap((v) => v.recipes)
const bouquets = [
  'Good Morning',
  'Blush',
  'Sleepy Willow',
  'Little Windmill',
  'Whitecaps',
  'Moonlit Pond',
  'Cloud',
  'Coral',
  'Gull Wings',
  'Sailor’s Knot',
  'Last Light',
  'Starlit Path',
  'Spray',
  'Fair Wind',
  'Parade of Sails',
]

export function flowerName(i: number) {
  return tr(balance.beds[i].name, flowers[i])
}
export function giftName(i: number) {
  return tr(balance.gifts[i].name, gifts[i])
}
export function orderName(id: number) {
  return tr(balance.orders[id].name, orders[id][0])
}
export function orderNote(id: number) {
  return tr(balance.orders[id].note, orders[id][1])
}
export function voyageName(i: number) {
  return tr(balance.lake.voyages[i].name, voyages[i])
}
export function bouquetName(id: number) {
  return tr(recipes[id].name, bouquets[id])
}
