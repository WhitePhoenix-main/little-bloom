import { bloomVersion, decode, encodeBloom, fileLimit, Journal, oversized, slots } from '../journal'
import { shopCount } from '../campaign'
import { campaign, check, rules } from './catalog'
import { readClassic } from './legacy-early'
import { readPilot } from './pilot-reader'
import { unlockBase } from './garden'
import { fresh, restoreBloom, type Bloom } from './profile'
import { equipUnlocked } from './equipment'
import { syncFriends } from './friends'

type Local = Pick<Storage, 'getItem' | 'setItem'>
type Source = { source: 'classic' | 'campaign5'; original: unknown }
// A 117-variety profile with a full free-day queue occupies about 29 KB.
// Keep 64 KiB for play after migration. Existing v17 records retain their
// original 256 KiB limit, including their legacy data.
export const legacyLimit = fileLimit - 64 * 1024
export class LegacySizeError extends Error {}
function convert(source: Source, stars: number[], coins: number, sun: number, part = 0) {
  const p = fresh()
  p.legacy = source
  p.cleared = Math.min(stars.length, campaign.length)
  p.coins = coins
  p.sun = sun
  unlockBase(p)
  equipUnlocked(p)
  for (const l of campaign) {
    if (l.level > p.cleared + 1) break
    const shifts = l.level <= p.cleared ? l.shifts : l.shifts.slice(0, Math.min(part, l.shifts.length - 1))
    const count = stars[l.level - 1] ?? 0
    for (const [i, s] of shifts.entries()) {
      const single = l.shifts.length === 1
      const a = count === 3 || (count === 2 && (single || i < l.shifts.length - 1))
      p.marks[s.id] = { a, b: single && count === 3, paid: 0, seconds: 0 }
    }
  }
  p.attempts = p.wins = Object.keys(p.marks).length
  syncFriends(p)
  // Keep the entire old snapshot. If it leaves no room for v17's own
  // progress, show recovery before offering an unsaveable replacement.
  const converted = restoreBloom(p)
  if (
    new TextEncoder().encode(JSON.stringify(source)).byteLength > legacyLimit ||
    oversized(encodeBloom(converted))
  ) {
    throw new LegacySizeError('Oversized migrated profile')
  }
  return converted
}
export function migrate(raw: unknown) {
  // Validate with the original inventory, ticket and ledger rules before projecting.
  const { profile, sun } = readClassic(raw)
  const progress: number[] = []
  let coins = profile.collected
  for (let i = 0; i < shopCount; i++) {
    const game = profile.gameAt(i)
    if (!game) continue
    coins += game.coins
    const cleared = profile.cleared(i)
    const n = i === 0 && profile.lake ? rules.chapterSize : cleared
    let extra = Math.max(0, profile.stars(i) - cleared)
    for (let j = 0; j < n; j++) {
      const rank = i === 0 ? profile.shifts.forest.state.chapter?.best[j] : undefined
      const count = rank ?? 1 + Math.min(2, extra)
      progress.push(count)
      extra = Math.max(0, extra - count + 1)
    }
  }
  const run = profile.shifts.forest.state.run
  const partial =
    run?.key === 'forest-' + String(progress.length + 1).padStart(2, '0') ? run.rounds.length : 0
  return convert({ source: 'classic', original: raw }, progress, coins, sun, partial)
}
function convertPilot(data: ReturnType<typeof readPilot>) {
  return convert(
    { source: 'campaign5', original: data.profile },
    data.stars,
    data.coins,
    data.profile.sun,
    data.partial,
  )
}
function pilot(store: Local, journal: Journal) {
  const found: ReturnType<typeof readPilot>[] = []
  let invalid = false
  let future = false
  for (let i = 0; i < 2; i++) {
    const text = store.getItem('little-bloom:campaign5:' + i)
    if (text === null) continue
    try {
      const raw = JSON.parse(text)
      const v = raw?.profile?.version
      if (Number.isSafeInteger(v) && v > 1) future = true
      check(!oversized(text), 'Oversized pilot')
      found.push(readPilot(raw, i))
    } catch {
      invalid = true
    }
  }
  // A structurally valid legacy record may still contain balances that
  // cannot be represented after conversion. Try the other copy as well.
  let converted: Bloom | undefined
  for (const candidate of found.sort((a, b) => b.seq - a.seq)) {
    try {
      converted = convertPilot(candidate)
      break
    } catch {
      invalid = true
    }
  }
  if (future) journal.status = 'newer'
  else if (invalid) journal.status = converted ? 'recovered' : 'corrupt'
  return converted
}
export function importProfile(text: string) {
  check(!oversized(text), 'Oversized save')
  const raw = JSON.parse(text)
  if (raw?.profile?.version === 1 && raw.seq !== undefined) return convertPilot(readPilot(raw))
  return raw?.version === bloomVersion
    ? decode(text, restoreBloom, true).value
    : decode(text, migrate, 'archive').value
}
export function openBloom(store: Local | null): { journal: Journal; profile: Bloom; migrated: boolean } {
  const journal = new Journal(store, true)
  const saved = journal.load(restoreBloom)
  if (saved || journal.status !== 'ok' || !store)
    return { journal, profile: saved ?? fresh(), migrated: false }
  try {
    let candidate: Bloom | undefined
    if (slots.some((k) => store.getItem(k) !== null)) {
      const previous = new Journal(store, 'archive')
      candidate = previous.load(migrate) ?? undefined
      check(previous.status !== 'unavailable', 'Legacy storage unavailable')
      if (previous.status !== 'ok') journal.status = previous.status
    } else candidate = pilot(store, journal)
    if (candidate) return { journal, profile: candidate, migrated: true }
  } catch {
    // Both decoders report malformed records separately. A failed getItem
    // must not offer to replace a legacy profile that could not be read.
    const detached = new Journal(null, true)
    detached.status = 'unavailable'
    return { journal: detached, profile: fresh(), migrated: false }
  }
  return { journal, profile: fresh(), migrated: false }
}
