// The retired v2–8 puzzle records are read only during migration. The numeric
// tables in legacy-early-data.json are fixed by the 0.11.0 rules (0a8265c).
// They are kept separate from tunable 1.0 prices, goals and campaign data.
export function check(value: unknown): asserts value {
  if (!value) throw Error('Invalid early profile')
}
export const integer = (n: number, limit: number, start = 0) =>
  Number.isSafeInteger(n) && n >= start && n < limit
export const size = (v: unknown, n: number) => Array.isArray(v) && v.length === n
export const bool = (v: unknown) => typeof v === 'boolean'
export const digit = (c: string) => parseInt(c, 36)
export const numbers = (s: string) => Array.from(s, digit)
export const unique = (values: number[]) => new Set(values).size === values.length

export type Section = { active: boolean; index: number }
// Visit records in the same order as the old journal. A victory cannot be
// counted towards unlocking itself or the first slot of an inaccessible area.
export function chapters<T extends { best: unknown }>(
  page: Section,
  entries: (T | null)[],
  count: number,
  group: { size: number; choices: number; min?: number },
  replay: (row: T, i: number) => void,
  story = false,
) {
  check(size(entries, count) && entries[0] && integer(page.index, count) && entries[page.index])
  let completed = 0
  for (let n = 0; n < count; n += group.size) {
    let wins = 0
    for (let i = n; i < n + group.size; i++) {
      const row = entries[i]
      if (row === null) continue
      check(
        row &&
          (story
            ? n / group.size < completed + group.choices && (i === n || entries[i - 1]?.best)
            : n / group.size <= completed && i - n < wins + group.choices),
      )
      replay(row, i)
      if (row.best !== null) wins++
    }
    if (wins >= (group.min ?? group.size)) completed++
  }
  return completed
}
