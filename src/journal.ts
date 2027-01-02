// Both records hold a complete profile. A failed write cannot orphan the other shop.
export const slots = ['little-bloom:save:a', 'little-bloom:save:b'] as const
export const bloomSlots = ['little-bloom:17:a', 'little-bloom:17:b'] as const
export const bloomVersion = 17
export const fileLimit = 256 * 1024
// Upgrade only when the profile uses features an older game cannot read.
const latestVersion = 16
type Store = Pick<Storage, 'getItem' | 'setItem'>
type RecordPair = [string | null, string | null]
// Only the new game's read-only importer understands the retired v2–8
// puzzle sections. The two original games keep their own writers and limits.
type Format = boolean | 'archive'
type Status = 'ok' | 'recovered' | 'corrupt' | 'newer' | 'unavailable' | 'conflict' | 'temporary'

// Detect accidental damage and partial copies. This is not an authentication scheme.
function checksum(text: string) {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return (hash >>> 0).toString(16)
}
function classicVersion(snapshot: unknown) {
  type ShiftFields = {
    chapter?: unknown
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
  let version = data?.campaign ? 9 : 2
  if (data?.shifts?.forest?.chapter) version = latestVersion
  else if (data?.welcomeSun !== undefined) version = 15
  else if (independent) version = 14
  else if (data?.awards?.length) version = 13
  else if (expanded) version = 12
  else if (planned) version = 11
  else if (garden) version = 10
  return version
}
export function encode(snapshot: unknown, revision = 1, savedAt = Date.now()) {
  return record(classicVersion(snapshot), snapshot, revision, savedAt)
}
function record(version: number, snapshot: unknown, revision: number, savedAt: number) {
  const body = { version, revision, savedAt, snapshot }
  return JSON.stringify({ ...body, checksum: checksum(JSON.stringify(body)) })
}
export const encodeBloom = (snapshot: unknown, revision = 1, savedAt = Date.now()) =>
  record(bloomVersion, snapshot, revision, savedAt)
class FutureVersion extends Error {}
// The file picker limits UTF-8 bytes. Ordinary profiles fit even at the
// maximum three bytes per UTF-16 code unit, avoiding an extra allocation.
export function oversized(text: string) {
  return (
    text.length > fileLimit ||
    (text.length * 3 > fileLimit && new TextEncoder().encode(text).byteLength > fileLimit)
  )
}
function archivedSections(version: number, snapshot: Record<string, unknown> | null) {
  if (!snapshot || typeof snapshot !== 'object') return false
  const sections = ['trail', 'nursery', 'stream', 'mail', 'craft', 'park', 'festival']
  const last = sections.filter((key) => snapshot[key] != null).length + 1
  if (
    version === 2 &&
    (!Array.isArray(snapshot.goals) ||
      typeof snapshot.dewMode !== 'string' ||
      !Number.isFinite(snapshot.sunLeft) ||
      !Number.isSafeInteger(snapshot.claimed))
  )
    return false
  // A location without the previous one can never be reached. v2 also
  // covered the two shops alone. v9–15 could retain *all* older sections
  // after introducing shifts, while v16 always retired them.
  if (last === 1) return version < 3 || version > 8
  if (version < 2 || version >= 16 || (version <= 8 && version !== last)) return false
  if (!sections.slice(0, last - 1).every((key) => snapshot[key] != null)) return false
  if (!snapshot.shifts) return version <= 8
  return classicVersion(snapshot) === (version <= 8 ? 2 : version)
}
export function decode<T>(text: string, restore: (data: unknown) => T, format: Format = false) {
  const bloom = format === true
  const { version: v, revision, savedAt, snapshot, checksum: sum } = JSON.parse(text)
  if (
    (Number.isSafeInteger(v) && v > (bloom ? bloomVersion : latestVersion)) ||
    (bloom && Number.isSafeInteger(snapshot?.version) && snapshot.version > bloomVersion)
  )
    throw new FutureVersion()
  // A future-format slot is protected even if it exceeds today's file limit.
  // File imports check the limit before parsing. Local storage has its own cap.
  if (oversized(text)) throw Error('Oversized save')
  const usesWelcomeGift = v === 15
  if (
    !Number.isSafeInteger(v) ||
    (bloom
      ? v !== bloomVersion || snapshot?.version !== bloomVersion
      : v < 1 ||
        (format === 'archive' ? !archivedSections(v, snapshot) : v > 2 && v < 9) ||
        (v < 16 && usesWelcomeGift !== (snapshot?.welcomeSun !== undefined)) ||
        (v === 16) !== !!snapshot?.shifts?.forest?.chapter ||
        (v >= 10 && !snapshot?.forest) ||
        (v < 10 && (v === 9) !== !!snapshot?.campaign)) ||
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
  private validate?: (snapshot: unknown) => unknown
  private uncertain?: 'save' | 'repair'
  get unconfirmed() {
    return this.uncertain
  }
  savedAt = 0
  status: Status = 'ok'
  constructor(
    private store: Store | null,
    private readonly format: Format = false,
  ) {}
  private get bloom() {
    return this.format === true
  }
  private get keys() {
    return this.bloom ? bloomSlots : slots
  }
  private get protectedRecord() {
    return this.status === 'newer' || this.status === 'conflict' || this.status === 'corrupt'
  }
  private lostAccess() {
    // A transient read or write failure cannot lift an existing write lock.
    if (!this.protectedRecord) this.status = 'unavailable'
  }
  // Detach both slots for the lifetime of the page, including after a
  // failed repair that the player explicitly chose to continue in memory.
  useTemporaryProfile(afterFailedRepair = false) {
    if (this.protectedRecord && !(afterFailedRepair && this.status === 'corrupt')) return false
    if (this.changed()) return false
    this.store = null
    this.readable = false
    this.savedAt = 0
    this.status = 'temporary'
    return true
  }
  private read(): RecordPair {
    if (!this.store) throw Error('Storage unavailable')
    return [this.store.getItem(this.keys[0]), this.store.getItem(this.keys[1])]
  }
  load<T>(restore: (data: unknown) => T): T | null {
    if (this.status === 'temporary') return null
    if (this.bloom) this.validate = restore
    try {
      this.records = this.read()
      this.readable = true
    } catch {
      this.readable = false
      this.lostAccess()
      return null
    }
    this.index = -1
    this.revision = this.savedAt = 0
    if (!this.protectedRecord) this.status = 'ok'
    let best: T | null = null
    let invalid = false
    this.records.forEach((text, i) => {
      if (text === null) return
      try {
        const entry = decode(text, restore, this.format)
        if (
          entry.revision > this.revision ||
          (entry.revision === this.revision && entry.savedAt > this.savedAt)
        ) {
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
    if (!this.protectedRecord && invalid) this.status = best ? 'recovered' : 'corrupt'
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
    return this.write(snapshot, replaceCorrupt ? 'repair' : 'manual')
  }
  autosave(snapshot: unknown) {
    return this.write(snapshot, 'automatic')
  }
  private unverified() {
    // The replacement may already be durable. Never let the old tab's
    // pagehide overwrite it or turn this into an in-memory repair.
    this.uncertain = this.status === 'corrupt' ? 'repair' : 'save'
    this.status = 'conflict'
    return false
  }
  private write(snapshot: unknown, intent: 'manual' | 'automatic' | 'repair') {
    if (
      this.format === 'archive' ||
      !this.readable ||
      !this.store ||
      (this.protectedRecord && !(this.status === 'corrupt' && intent === 'repair'))
    )
      return false
    const index = this.index === 0 ? 1 : 0
    const now = Date.now()
    let verifying = false
    try {
      if (
        !Number.isSafeInteger(this.revision + 1) ||
        !Number.isSafeInteger(now) ||
        now <= 0 ||
        now > 8640000000000000
      ) {
        this.lostAccess()
        return false
      }
      const text = (this.bloom ? encodeBloom : encode)(snapshot, this.revision + 1, now)
      // Check the serialized copy before replacing either checkpoint. This
      // catches partial transactions and values JSON could not represent.
      if (oversized(text)) {
        this.lostAccess()
        return false
      }
      if (this.validate) decode(text, this.validate, true)
      // Prepare the comparison before the final storage check. A suspended
      // tab can receive blur, visibilitychange and pagehide for one action.
      const unchanged =
        this.bloom &&
        intent === 'automatic' &&
        this.status === 'ok' &&
        this.index >= 0 &&
        this.records[this.index] === encodeBloom(snapshot, this.revision, this.savedAt)
      if (this.read().some((value, i) => value !== this.records[i])) {
        this.status = 'conflict'
        return false
      }
      if (unchanged) return true
      this.store.setItem(this.keys[index], text)
      if (this.bloom) verifying = true
      else this.records[index] = text
      const actual = this.store.getItem(this.keys[index])
      if (actual !== text) {
        if (verifying && actual === this.records[index]) return this.unverified()
        this.status = 'conflict'
        return false
      }
      if (this.bloom) this.records[index] = text
    } catch {
      if (verifying) return this.unverified()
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
