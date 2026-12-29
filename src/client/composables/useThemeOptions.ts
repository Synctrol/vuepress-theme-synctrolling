import { inject } from 'vue'
import type { ClientSynctrolThemeOptions } from '../../shared/client-options.js'
import { SYNCTROL_THEME_OPTIONS_KEY } from './keys.js'

declare const __SYNCTROL_THEME_OPTIONS__: ClientSynctrolThemeOptions

export function getStaticThemeOptions():
  | ClientSynctrolThemeOptions
  | undefined {
  return typeof __SYNCTROL_THEME_OPTIONS__ === 'undefined'
    ? undefined
    : __SYNCTROL_THEME_OPTIONS__
}

export function useThemeOptions(): ClientSynctrolThemeOptions {
  return (
    inject(SYNCTROL_THEME_OPTIONS_KEY, null) ??
    getStaticThemeOptions() ??
    (() => {
      throw new Error('Synctrol theme options are unavailable')
    })()
  )
}
