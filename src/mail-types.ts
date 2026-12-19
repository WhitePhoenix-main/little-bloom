export const ports: [number, number][] = [
  [0, 4.6],
  [-3.35, 2.25],
  [-3.35, -2.25],
  [0, -4.6],
  [3.35, -2.25],
  [3.35, 2.25],
  [0, 0],
]
export type BoatFrame = { at: number; crew: number; load: number[]; delivered: number[]; won: boolean }
export type Leg = { to: number; take: number }
export type Parcel = { from: number; to: number; kind: number; via: boolean }
export type Lane = { a: number; b: number; rule: number; cost: number }
export type Voyage = {
  lanes: Lane[]
  tides: number[]
  cargo: Parcel[]
  capacity: number
  crews: number[]
  limit: number
  budget: number
  crew: number
  solution: Leg[]
}
export type Sailing = { at: number; turn: number; cost: number; damage: number; status: number[] }
