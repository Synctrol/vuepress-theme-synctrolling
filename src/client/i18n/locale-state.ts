import { matchBrowserLocale, toLocaleTable } from '../../shared/match-browser-locale.js'
import { LOCALE_STORAGE_KEY } from '../../shared/locale-storage.js'
import type { ClientSynctrolThemeOptions } from '../../shared/client-options.js'
import type { LocaleKey } from '../../shared/types.js'

export function pickInitialLocale(
  theme: ClientSynctrolThemeOptions,
  saved: string | null | undefined,
  browserLanguages: readonly string[],
): LocaleKey {
  if (saved && Object.hasOwn(theme.locales, saved)) return saved
  if (browserLanguages.length === 0) return theme.mainLocale
  return matchBrowserLocale(
    browserLanguages,
    toLocaleTable(theme.locales),
    theme.mainLocale,
  )
}

export function readSavedLocale(storage: Pick<Storage, 'getItem'>): string | null {
  try {
    return storage.getItem(LOCALE_STORAGE_KEY)
  } catch {
    return null
  }
}

export function persistLocalePreference(
  storage: Pick<Storage, 'setItem'>,
  locale: LocaleKey,
): void {
  try {
    storage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Storage may be disabled (private mode); locale switching still works.
  }
}

export function readBrowserLanguages(): string[] {
  if (typeof navigator === 'undefined') return []
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return [...navigator.languages]
  }
  return navigator.language ? [navigator.language] : []
}
