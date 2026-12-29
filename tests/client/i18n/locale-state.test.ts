import { describe, expect, it } from 'vitest'
import {
  persistLocalePreference,
  pickInitialLocale,
  readBrowserLanguages,
  readSavedLocale,
} from '../../../src/client/i18n/locale-state'
import { LOCALE_STORAGE_KEY } from '../../../src/shared/locale-storage'
import { makeHomeData, makeTheme } from '../helpers/context'

function memoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('locale state', () => {
  const theme = makeTheme()

  it('prefers a valid saved locale over browser languages and mainLocale', () => {
    expect(pickInitialLocale(theme, 'en', ['zh-CN'])).toBe('en')
    expect(pickInitialLocale(theme, 'zh', ['en-US'])).toBe('zh')
  })

  it('ignores unknown saved locales and matches browser preferences', () => {
    expect(pickInitialLocale(theme, 'fr', ['fr-FR', 'en-US'])).toBe('en')
    expect(pickInitialLocale(theme, null, ['en-GB'])).toBe('en')
    expect(pickInitialLocale(theme, null, ['fr-FR'])).toBe('zh')
    expect(pickInitialLocale(theme, null, [])).toBe('zh')
  })

  it('persists and reads the saved locale preference', () => {
    const storage = memoryStorage()
    expect(readSavedLocale(storage)).toBeNull()
    persistLocalePreference(storage, 'en')
    expect(readSavedLocale(storage)).toBe('en')
    expect(memoryStorage({ [LOCALE_STORAGE_KEY]: 'zh' }).getItem(LOCALE_STORAGE_KEY)).toBe('zh')
  })

  it('reads browser languages as an array', () => {
    expect(Array.isArray(readBrowserLanguages())).toBe(true)
  })
})
