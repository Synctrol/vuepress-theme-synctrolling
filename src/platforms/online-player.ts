import { fail } from '../compiler/diagnostics.js'
import { walkRenderUnits } from '../compiler/content/markdown-to-render-units.js'
import type { RenderUnit } from '../shared/render-unit.js'
import { mergeCspDirectives, type SynctrolCspJson } from './csp.js'

export const ONLINE_PLAYER_TYPES = [
  'netease',
  'spotify',
  'soundcloud',
  'youtube',
  'bilibili',
  'apple_music',
  'audio',
] as const

export type OnlinePlayerType = (typeof ONLINE_PLAYER_TYPES)[number]

export interface ResolvedOnlinePlayer {
  mode: 'iframe' | 'audio'
  type: OnlinePlayerType
  src: string
  cspOrigins: string[]
  title: string
  fallbackUrl: string
}

const TYPE_NAMES: Record<OnlinePlayerType, string> = {
  netease: 'NetEase Music',
  spotify: 'Spotify',
  soundcloud: 'SoundCloud',
  youtube: 'YouTube',
  bilibili: 'Bilibili',
  apple_music: 'Apple Music',
  audio: 'Audio',
}

const NETEASE_TYPE: Record<string, number> = {
  song: 2,
  album: 1,
  playlist: 0,
}

export function isOnlinePlayerType(value: unknown): value is OnlinePlayerType {
  return (
    typeof value === 'string' &&
    (ONLINE_PLAYER_TYPES as readonly string[]).includes(value)
  )
}

function parseHttpsUrl(raw: string, field: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`${field} must be an absolute URL`)
  }
  if (url.protocol !== 'https:') {
    throw new Error(`${field} must use https`)
  }
  return url
}

function resolveYoutube(link: string): { src: string; origins: string[] } {
  const url = parseHttpsUrl(link, 'link')
  let id: string | null = null
  if (url.hostname === 'youtu.be') {
    id = url.pathname.slice(1).split('/')[0] ?? null
  } else if (
    url.hostname === 'youtube.com' ||
    url.hostname === 'www.youtube.com' ||
    url.hostname === 'm.youtube.com'
  ) {
    if (url.pathname === '/watch') id = url.searchParams.get('v')
    else if (url.pathname.startsWith('/shorts/')) {
      id = url.pathname.split('/')[2] ?? null
    }
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) {
    throw new Error('link must be a YouTube video URL')
  }
  return {
    src: `https://www.youtube.com/embed/${id}`,
    origins: ['https://www.youtube.com'],
  }
}

function resolveBilibili(link: string): { src: string; origins: string[] } {
  const url = parseHttpsUrl(link, 'link')
  const match = /^\/video\/(BV[A-Za-z0-9]{10})/.exec(url.pathname)
  if (!match || !/(^|\.)bilibili\.com$/i.test(url.hostname)) {
    throw new Error('link must be a bilibili.com/video/BV… URL')
  }
  const bvid = match[1]!
  return {
    src: `https://player.bilibili.com/player.html?bvid=${bvid}&page=1&autoplay=0`,
    origins: ['https://player.bilibili.com'],
  }
}

function resolveSpotify(link: string): { src: string; origins: string[] } {
  const match =
    /^spotify:(album|track|playlist):([A-Za-z0-9]+)$/.exec(link) ??
    /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(album|track|playlist)\/([A-Za-z0-9]+)/.exec(
      link,
    )
  if (!match) {
    throw new Error('link must be an open.spotify.com album/track/playlist URL')
  }
  return {
    src: `https://open.spotify.com/embed/${match[1]}/${match[2]}`,
    origins: ['https://open.spotify.com'],
  }
}

function resolveSoundcloud(link: string): { src: string; origins: string[] } {
  const url = parseHttpsUrl(link, 'link')
  if (!/(^|\.)soundcloud\.com$/i.test(url.hostname)) {
    throw new Error('link must be a soundcloud.com URL')
  }
  return {
    src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(link)}&auto_play=false`,
    origins: ['https://w.soundcloud.com'],
  }
}

function resolveNetease(link: string): { src: string; origins: string[] } {
  const match =
    /^https:\/\/music\.163\.com\/(?:#\/)?(song|album|playlist)\?([^#]*)$/.exec(
      link,
    )
  if (!match) {
    throw new Error('link must be a music.163.com song/album/playlist URL')
  }
  const id = new URLSearchParams(match[2] ?? '').get('id')
  if (!id || !/^\d+$/.test(id)) {
    throw new Error('link must include a numeric id parameter')
  }
  return {
    src: `https://music.163.com/outchain/player?type=${NETEASE_TYPE[match[1]!]}&id=${id}&auto=0`,
    origins: ['https://music.163.com'],
  }
}

function resolveAppleMusic(link: string): { src: string; origins: string[] } {
  const url = parseHttpsUrl(link, 'link')
  if (url.hostname !== 'music.apple.com') {
    throw new Error('link must be a music.apple.com URL')
  }
  return {
    src: link.replace(
      /^https:\/\/music\.apple\.com\//,
      'https://embed.music.apple.com/',
    ),
    origins: ['https://embed.music.apple.com'],
  }
}

function resolveAudio(link: string): {
  src: string
  origins: string[]
  mode: 'audio'
} {
  if (link.startsWith('/') && !link.startsWith('//')) {
    return { src: link, origins: ["'self'"], mode: 'audio' }
  }
  const url = parseHttpsUrl(link, 'link')
  return { src: url.href, origins: [url.origin], mode: 'audio' }
}

export function resolveOnlinePlayer(
  type: string,
  link: string,
  label?: string,
): ResolvedOnlinePlayer {
  if (!isOnlinePlayerType(type)) {
    throw new Error(
      `unsupported OnlinePlayer type "${type}"; expected one of ${ONLINE_PLAYER_TYPES.join(', ')}`,
    )
  }
  if (typeof link !== 'string' || link.trim().length === 0) {
    throw new Error('OnlinePlayer requires a non-empty link')
  }

  const title = label?.trim() ? label : TYPE_NAMES[type]
  if (type === 'audio') {
    const resolved = resolveAudio(link)
    return {
      mode: 'audio',
      type,
      src: resolved.src,
      cspOrigins: resolved.origins,
      title,
      fallbackUrl: resolved.src,
    }
  }

  let resolved: { src: string; origins: string[] }
  switch (type) {
    case 'youtube':
      resolved = resolveYoutube(link)
      break
    case 'bilibili':
      resolved = resolveBilibili(link)
      break
    case 'spotify':
      resolved = resolveSpotify(link)
      break
    case 'soundcloud':
      resolved = resolveSoundcloud(link)
      break
    case 'netease':
      resolved = resolveNetease(link)
      break
    case 'apple_music':
      resolved = resolveAppleMusic(link)
      break
  }

  return {
    mode: 'iframe',
    type,
    src: resolved.src,
    cspOrigins: resolved.origins,
    title,
    fallbackUrl: link,
  }
}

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
      if (!isOnlinePlayerType(type)) {
        throw new Error(
          `unsupported OnlinePlayer type "${type}"; expected one of ${ONLINE_PLAYER_TYPES.join(', ')}`,
        )
      }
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
