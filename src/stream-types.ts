export type Weather = 'sun' | 'cloud' | 'rain' | 'heat' | 'fog'
export type Plan = { pour: number[]; turns: number[] }
export type Terrace = {
  flowers: number[]
  needs: number[]
  weather: Weather[]
  base: number
  capacity: number
  start: number
  boards: number
  gates: number
  blocked: number[]
  solution: Plan[]
}
export type CascadeFrame = {
  flowers: number[]
  needs: number[]
  grown: number[]
  hits: number[]
  water: number[]
  exits: number[]
  won: boolean
}
