import type { Language } from '../i18n'

export const settingsKey = 'little-bloom:settings'
export type Choice = 'language' | 'music' | 'effects'
type Preferences = {
  language?: Language
  music?: boolean
  effects?: boolean
  // Used by the previous game on the same origin. Don't drop this setting
  // when the player opens 1.0 to try the new campaign.
  quality?: 'auto' | 'high' | 'eco'
}
type Store = Pick<Storage, 'getItem' | 'setItem'>

export function preferences(storage: () => Store = () => localStorage) {
  const values: Preferences = {}
  let seen: string | null | undefined
  function refresh() {
    try {
      const current = storage().getItem(settingsKey)
      // A failed write is still a valid selection for this document. Don't
      // undo it on focus unless the stored settings actually changed.
      if (current === seen) return false
      seen = current
      const record = JSON.parse(current ?? '{}')
      if (!record || typeof record !== 'object' || Array.isArray(record)) return false
      const { language, music, effects, quality } = record
      const before = [values.language, values.music, values.effects]
      values.language = language === 'en' || language === 'ru' ? language : undefined
      values.music = typeof music === 'boolean' ? music : undefined
      values.effects = typeof effects === 'boolean' ? effects : undefined
      values.quality = ['auto', 'high', 'eco'].includes(quality) ? quality : undefined
      return before[0] !== values.language || before[1] !== values.music || before[2] !== values.effects
    } catch {
      return false
    }
  }
  function change(name: Choice, currentLanguage: Language) {
    // A storage event can arrive just after the next click. Merge it before
    // changing one field so a language change can't turn sound back on.
    refresh()
    if (name === 'language') values.language = currentLanguage === 'ru' ? 'en' : 'ru'
    else values[name] = values[name] === false
    const text = JSON.stringify(values)
    try {
      storage().setItem(settingsKey, text)
      seen = text
    } catch {
      /* Restricted storage only affects future visits. */
    }
  }
  refresh()
  return { values, refresh, change }
}
