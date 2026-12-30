import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type { ClientSynctrolThemeOptions } from '../../shared/client-options.js'
import type {
  LocalizedPageVariant,
  SynctrolPageData,
} from '../../shared/page-data.js'
import type { LocaleKey, LocaleMessages } from '../../shared/types.js'

export interface SynctrolClientContext {
  theme: ClientSynctrolThemeOptions
  locale: Ref<LocaleKey>
  localeKeys: string[]
  setLocale(locale: LocaleKey): void
  messages: ComputedRef<LocaleMessages>
  lang: ComputedRef<string>
  data: ComputedRef<SynctrolPageData | undefined>
  variant: ComputedRef<LocalizedPageVariant | undefined>
  isNotFound: ComputedRef<boolean>
  base: ComputedRef<string>
  routePath: ComputedRef<string>
  albumHero: Ref<HTMLElement | null>
  setAlbumHero(element: HTMLElement | null): void
  drawerOpen: Ref<boolean>
  setDrawerOpen(open: boolean): void
  formatDate(date: string): string
}

export const SYNCTROL_THEME_OPTIONS_KEY: InjectionKey<ClientSynctrolThemeOptions> =
  Symbol('synctrol-theme-options')

export const SYNCTROL_CONTEXT_KEY: InjectionKey<SynctrolClientContext> =
  Symbol('synctrol-context')
