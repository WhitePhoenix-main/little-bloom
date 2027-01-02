import { encodeBloom, oversized } from '../journal'
import type { Bloom } from './profile'
import { importProfile, legacyLimit } from './storage'

export type Backup = {
  full: string
  tooLarge: boolean
  current?: string
}

// Called only on an explicit export. Small saves need one encoding, without
// a second pass over either the profile or its original campaign.
export function prepareBackup(profile: Bloom): Backup {
  const full = encodeBloom(profile)
  const backup: Backup = { full, tooLarge: oversized(full) }
  const archive = profile.legacy
  if (!archive || !['classic', 'campaign5'].includes(archive.source) || !Object.hasOwn(archive, 'original'))
    return backup
  if (!backup.tooLarge) {
    if (full.length * 3 <= legacyLimit) return backup
    if (new TextEncoder().encode(JSON.stringify(archive)).length <= legacyLimit) return backup
  }

  // Keep the original file available even if a different problem prevents
  // a valid current-game copy. Never remove anything from the live profile.
  const current = encodeBloom({ ...profile, legacy: undefined })
  try {
    importProfile(current)
    backup.current = current
  } catch {
    // An unloadable copy must never be offered as a playable backup.
  }
  return backup
}
