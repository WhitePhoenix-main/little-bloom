// Both records hold a complete profile. A failed write cannot orphan the other shop.
export const slots = ['little-bloom:save:a', 'little-bloom:save:b'] as const
export const fileLimit = 256 * 1024
// Upgrade only when the profile uses features an older game cannot read.
const latestVersion = 15
type Store = Pick<Storage, 'getItem' | 'setItem'>
type RecordPair = [string | null, string | null]
type Status = 'ok' | 'recovered' | 'corrupt' | 'newer' | 'unavailable' | 'conflict' | 'temporary'

// Detect accidental damage and partial copies. This is not an authentication scheme.
function checksum(text: string) {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return (hash >>> 0).toString(16)
}
export function encode(snapshot: unknown, revision = 1, savedAt = Date.now()) {
  type ShiftFields = {
    preparing?: true
    forestTier?: number
    trays?: { packed: number[] }[]
    pendingTray?: unknown
    tickets?: unknown[]
    day?: number
    served?: number
  }
  type GardenFields = { harvests?: number; basketLevel?: number }
  const data = snapshot as {
    awards?: string[]
    welcomeSun?: number
    forest?: GardenFields
    shifts?: { forest?: ShiftFields; lake?: ShiftFields }
    lake?: {
      game?: GardenFields
      extra?: { manifest?: number[]; levels?: { basket?: number }; discarded?: number }
    }
    campaign?: { outlets?: ({ game?: GardenFields; shift?: ShiftFields } | null)[] }
    festival?: unknown
    park?: unknown
    craft?: unknown
    mail?: unknown
    stream?: unknown
    nursery?: unknown
  } | null
  const garden =
    data?.forest?.harvests ||
    data?.lake?.game?.harvests ||
    data?.campaign?.outlets?.some((o) => o?.game?.harvests)
  const planned =
    data?.shifts?.forest?.preparing ||
    data?.shifts?.forest?.forestTier !== undefined ||
    data?.shifts?.lake?.preparing ||
    data?.lake?.extra?.manifest ||
    data?.campaign?.outlets?.some((o) => o?.shift?.preparing)
  const expanded =
    data?.forest?.basketLevel ||
    (data?.lake?.extra?.levels?.basket ?? 0) > 1 ||
    data?.campaign?.outlets?.some((o) => o?.game?.basketLevel)
  // Four live orders, the new first-day total and independent trays all need v14.
  const usesTrays = (s?: ShiftFields) =>
    s?.trays &&
    (s.day ||
      s.served ||
      s.tickets?.length ||
      s.pendingTray ||
      s.trays.length === 2 ||
      s.trays.some((t) => t.packed.some(Boolean)))
  const independent =
    data?.lake?.extra?.discarded ||
    usesTrays(data?.shifts?.forest) ||
    usesTrays(data?.shifts?.lake) ||
    data?.campaign?.outlets?.some((o) => usesTrays(o?.shift))
  const previous = data?.awards?.length
    ? 13
    : expanded
      ? 12
      : planned
        ? 11
        : garden
          ? 10
          : data?.campaign
            ? 9
            : data?.festival
              ? 8
              : data?.park
                ? 7
                : data?.craft
                  ? 6
                  : data?.mail
                    ? 5
                    : data?.stream
                      ? 4
                      : data?.nursery
                        ? 3
                        : 2
  const version = data?.welcomeSun !== undefined ? latestVersion : independent ? 14 : previous
  const body = { version, revision, savedAt, snapshot }
  return JSON.stringify({ ...body, checksum: checksum(JSON.stringify(body)) })
}
class FutureVersion extends Error {}
// The file picker limits UTF-8 bytes. Ordinary profiles fit even at the
// maximum three bytes per UTF-16 code unit, avoiding an extra allocation.
function oversized(text: string) {
  return (
    text.length > fileLimit ||
    (text.length * 3 > fileLimit && new TextEncoder().encode(text).byteLength > fileLimit)
  )
}
export function decode<T>(text: string, restore: (data: unknown) => T) {
  if (oversized(text)) throw Error('Oversized save')
  const { version: v, revision, savedAt, snapshot, checksum: sum } = JSON.parse(text)
  if (Number.isSafeInteger(v) && v > latestVersion) throw new FutureVersion()
  if (
    !Number.isSafeInteger(v) ||
    v < 1 ||
    (v >= 15) !== (snapshot?.welcomeSun !== undefined) ||
    (v >= 10 && !snapshot?.forest) ||
    (v < 10 && (v === 9) !== !!snapshot?.campaign) ||
    (v < 9 &&
      ((v >= 3 && !snapshot?.nursery) ||
        (v >= 4 && !snapshot?.stream) ||
        (v >= 5 && !snapshot?.mail) ||
        (v >= 6 && !snapshot?.craft) ||
        (v === 8 && !snapshot?.festival) ||
        (v < 8 && snapshot?.festival) ||
        (v >= 7 && !snapshot?.park) ||
        (v < 7 && snapshot?.park) ||
        (v < 6 && snapshot?.craft) ||
        (v < 5 && snapshot?.mail))) ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    !Number.isSafeInteger(savedAt) ||
    savedAt <= 0 ||
    savedAt > 8640000000000000
  )
    throw Error('Invalid header')
  if (sum !== checksum(JSON.stringify({ version: v, revision, savedAt, snapshot })))
    throw Error('Checksum mismatch')
  return { value: restore(snapshot), revision, savedAt }
}

export class Journal {
  private records: RecordPair = [null, null]
  private index = -1
  private revision = 0
  private readable = false
  savedAt = 0
  status: Status = 'ok'
  constructor(private store: Store | null) {}
  private get protectedRecord() {
    return this.status === 'newer' || this.status === 'conflict' || this.status === 'corrupt'
  }
  private lostAccess() {
    // A transient read or write failure cannot lift an existing write lock.
    if (!this.protectedRecord) this.status = 'unavailable'
  }
  // The player explicitly chose a file without autosave. Keep the original
  // slots detached for this page even if quota or storage access recovers.
  useTemporaryProfile() {
    if (this.protectedRecord) return false
    this.store = null
    this.readable = false
    this.savedAt = 0
    this.status = 'temporary'
    return true
  }
  private read(): RecordPair {
    if (!this.store) throw Error('Storage unavailable')
    return [this.store.getItem(slots[0]), this.store.getItem(slots[1])]
  }
  load<T>(restore: (data: unknown) => T): T | null {
    if (this.status === 'temporary') return null
    try {
      this.records = this.read()
      this.readable = true
    } catch {
      this.lostAccess()
      return null
    }
    let best: T | null = null
    let invalid = false
    this.records.forEach((text, i) => {
      if (text === null) return
      try {
        const entry = decode(text, restore)
        if (entry.revision > this.revision) {
          this.index = i
          this.savedAt = entry.savedAt
          this.revision = entry.revision
          best = entry.value
        }
      } catch (error) {
        if (error instanceof FutureVersion) this.status = 'newer'
        invalid = true
      }
    })
    if (this.status !== 'newer' && invalid) this.status = best ? 'recovered' : 'corrupt'
    return best
  }

  // Check for a newer record before writing, including on pagehide and when
  // a suspended page comes back from the browser's back/forward cache.
  changed() {
    if (!this.readable) return false
    try {
      if (this.read().some((text, i) => text !== this.records[i])) this.status = 'conflict'
    } catch {
      this.lostAccess()
    }
    return this.status === 'conflict'
  }
  save(snapshot: unknown, replaceCorrupt = false) {
    if (
      !this.readable ||
      !this.store ||
      (this.protectedRecord && !(this.status === 'corrupt' && replaceCorrupt))
    )
      return false
    const index = this.index === 0 ? 1 : 0
    const now = Date.now()
    const text = encode(snapshot, this.revision + 1, now)
    try {
      if (this.read().some((value, i) => value !== this.records[i])) {
        this.status = 'conflict'
        return false
      }
      // Both slots must remain readable even when autosave keeps retrying.
      if (oversized(text)) {
        this.lostAccess()
        return false
      }
      this.store.setItem(slots[index], text)
      this.records[index] = text
      if (this.store.getItem(slots[index]) !== text) {
        this.status = 'conflict'
        return false
      }
    } catch {
      this.lostAccess()
      return false
    }
    this.index = index
    this.revision++
    this.savedAt = now
    this.status = 'ok'
    return true
  }
}
