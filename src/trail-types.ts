export interface TrailLevel {
  size: number
  /** Row-major cells. Each entry is one of S H # . d t l 1 2 3 ^ > v < P */
  cells: string
  /** Shortest path, including S and H and both ends of each portal used. */
  solution: number[]
}
