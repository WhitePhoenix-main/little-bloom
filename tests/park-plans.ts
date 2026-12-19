import designs from '../qa/stage10/designs.json'
import type { Feature } from '../src/park-types'

function decode(s: string): Feature[] {
  return Array.from(s, (ch) => {
    const n = ch.charCodeAt(0) - 65
    return { kind: Math.floor(n / 12), turn: Math.floor(n / 3) % 4, style: n % 3 }
  })
}
export const examples = designs.map((plot) => plot.map((variants) => variants.map(decode)))
export const plans = examples.map((plot) => plot.map((variants) => variants[0]))
