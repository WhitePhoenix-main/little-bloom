// Programmes 0 parade, 1 regatta, 2 ball. All indices start at zero.
export type FestivalTask = {
  program: number
  round: number // 0..8
  grower: number // 0 Busya, 1 Lea (rabbit)
  courier: number // 0 Bear, 1 Raccoon
  targets: number[] // allowed nursery ids
  known: number[] // varieties known in the greenhouse when task started
  blooms: number // 1..6
  terraces: number // completed regions, 1..6
  islands: number // 1..4
  shops: number // stories 1..6
}
export type Shipment = FestivalTask & { flower: number; gardenGold: boolean }
export type Exhibit = {
  flower: number // 0..23, nursery.ts
  decor: number // 0 ribbons, 1 lamps, 2 wreaths
  port: number // 0 road, 1 river
  grower: number
  courier: number
  gardenGold: boolean
  voyageGold: boolean
}
export type FestivalFrame = {
  program: number
  cells: (Exhibit | null)[] // nine slots, back row first
  selected: number // -1 if none
  grower: number
  courier: number
  accent: number // finish chosen by player: 0 coral, 1 mint, 2 lilac
  signature: number // 0 a show for the neighbours, 1 a show for travellers
  finale: boolean
  stars: number // 0..3
  order: number[] // 9 cells in performance order
  props?: number[] // one workshop decision per act
}
