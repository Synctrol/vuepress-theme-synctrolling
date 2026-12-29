import { ref } from 'vue'
import type { ClientSynctrolThemeOptions } from '../../shared/client-options.js'
import type { SynctrolPageData } from '../../shared/page-data.js'
import type { LocaleKey } from '../../shared/types.js'

/** Client-only active locale shared by the Layout and head resolvers. */
export const activeLocale = ref<LocaleKey | null>(null)

export function setActiveLocale(locale: LocaleKey): void {
  activeLocale.value = locale
}

export function resolveActiveLocale(
  theme: ClientSynctrolThemeOptions | undefined,
  data: SynctrolPageData | undefined,
): LocaleKey {
  const current = activeLocale.value
  if (current !== null) {
    if (theme === undefined || Object.hasOwn(theme.locales, current)) {
      return current
    }
  }
  return data?.mainLocale ?? theme?.mainLocale ?? 'zh'
}
