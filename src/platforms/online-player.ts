import { fail } from '../compiler/diagnostics.js'
import { walkRenderUnits } from '../compiler/content/markdown-to-render-units.js'
import type { RenderUnit } from '../shared/render-unit.js'
import {
  resolveOnlinePlayer,
  type OnlinePlayerType,
} from '../shared/online-player.js'
import { mergeCspDirectives, type SynctrolCspJson } from './csp.js'

export {
  ONLINE_PLAYER_TYPES,
  isOnlinePlayerType,
  resolveOnlinePlayer,
  type OnlinePlayerType,
  type ResolvedOnlinePlayer,
} from '../shared/online-player.js'

export interface OnlinePlayerUsage {
  type: OnlinePlayerType
  link: string
  label?: string
}

/**
 * Scan compiled markdown render units for OnlinePlayer components, validating
 * their props and returning deduplicated usages for CSP generation.
 */
export function scanOnlinePlayers(
  units: readonly RenderUnit[],
  path?: string,
): OnlinePlayerUsage[] {
  const usages: OnlinePlayerUsage[] = []
  const seen = new Set<string>()

  walkRenderUnits(units, (name, props) => {
    if (name !== 'OnlinePlayer') return
    const type = typeof props.type === 'string' ? props.type : ''
    const link = typeof props.link === 'string' ? props.link : ''
    const label = typeof props.label === 'string' ? props.label : undefined
    try {
      resolveOnlinePlayer(type, link, label)
    } catch (error) {
      fail({
        severity: 'error',
        code: 'INVALID_ONLINE_PLAYER',
        message:
          error instanceof Error ? error.message : String(error),
        ...(path === undefined ? {} : { path }),
      })
    }
    const key = `${type}\u0000${link}`
    if (seen.has(key)) return
    seen.add(key)
    usages.push({
      type: type as OnlinePlayerType,
      link,
      ...(label === undefined ? {} : { label }),
    })
  })

  return usages
}

export function collectCspFromOnlinePlayers(
  usages: readonly OnlinePlayerUsage[],
): SynctrolCspJson {
  return mergeCspDirectives(
    usages.map((usage) => {
      const resolved = resolveOnlinePlayer(usage.type, usage.link, usage.label)
      if (resolved.mode === 'audio') {
        return {
          'media-src': resolved.cspOrigins,
          'frame-src': [],
          'connect-src': [],
        }
      }
      return {
        'frame-src': resolved.cspOrigins,
        'media-src': [],
        'connect-src': [],
      }
    }),
  )
}
