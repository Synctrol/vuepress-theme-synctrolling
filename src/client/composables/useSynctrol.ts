import { inject } from 'vue'
import { SYNCTROL_CONTEXT_KEY, type SynctrolClientContext } from './keys.js'

export function useSynctrol(): SynctrolClientContext {
  const context = inject(SYNCTROL_CONTEXT_KEY, null)
  if (context === null) {
    throw new Error(
      'synctrol client context is unavailable outside the theme Layout',
    )
  }
  return context
}
