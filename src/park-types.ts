// X runs to the right, Z runs down the screen, rows are indexed from the rear.
export const cellSize = 1.5
export const parkPitch = 1.0
export const parkX = (i: number, w: number) => ((i % w) - (w - 1) / 2) * cellSize
export const parkZ = (i: number, w: number, h: number) => (Math.floor(i / w) - (h - 1) / 2) * cellSize

// Orientation 0 faces the viewer (+Z). 1 faces left, 2 up, 3 right.
// A bridge with even rotation runs along Z, odd along X.
export type Feature = { kind: number; turn: number; style: number }
export type ParkFrame = {
  index: number // 0..15
  season: number // 0 spring, 1 summer, 2 autumn, 3 winter
  w: number
  h: number
  // . lawn, ~ river, # rock, x outside, S entrance, G destination gates
  terrain: string[]
  cells: Feature[] // row-major, length w*h, empty kind=0
  connected: boolean[] // includes reachable entrance, paths, bridges and gates
  changed: number // last edited index for animation or -1
  showcase: boolean // walk / photo, hide editor cues
}
