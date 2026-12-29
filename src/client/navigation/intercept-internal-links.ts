import type { Router } from 'vue-router'
import { normalizeBase } from '../../shared/route-path.js'

const INTERNAL_ORIGIN = 'http://internal.local'

export function resolveRoutePathFromHref(
  href: string,
  base: string,
): string | null {
  if (!href.startsWith('/') || href.startsWith('//')) return null

  let url: URL
  try {
    url = new URL(href, INTERNAL_ORIGIN)
  } catch {
    return null
  }
  if (url.origin !== INTERNAL_ORIGIN) return null

  let path = url.pathname + url.search + url.hash
  const normalizedBase = normalizeBase(base)
  if (normalizedBase !== '/') {
    if (!path.startsWith(normalizedBase)) return null
    path = `/${path.slice(normalizedBase.length)}`
  }
  return path
}

export function shouldInterceptClick(
  event: {
    defaultPrevented: boolean
    button: number
    metaKey: boolean
    ctrlKey: boolean
    shiftKey: boolean
    altKey: boolean
  },
  anchor: Element,
): boolean {
  if (event.defaultPrevented) return false
  if (event.button !== 0) return false
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false
  }
  const target = anchor.getAttribute('target')
  if (target && target.toLowerCase() === '_blank') return false
  if (anchor.hasAttribute('download')) return false
  return true
}

function routePathname(routePath: string): string {
  return routePath.split(/[?#]/, 1)[0] ?? ''
}

export interface InternalLinkInterceptionOptions {
  isKnownRoute?: (routePath: string) => boolean
}

export function installInternalLinkInterception(
  router: Router,
  base: string,
  options: InternalLinkInterceptionOptions = {},
): () => void {
  const isKnownRoute =
    options.isKnownRoute ??
    (() => {
      return false
    })
  const onClick = (event: MouseEvent) => {
    const anchor = (event.target as Element | null)?.closest?.('a[href]')
    if (!anchor) return
    if (!shouldInterceptClick(event, anchor)) return
    const href = anchor.getAttribute('href')
    if (!href) return
    const declared = anchor.getAttribute('data-syn-route')
    const routePath =
      declared !== null && declared.startsWith('/')
        ? declared
        : resolveRoutePathFromHref(href, base)
    if (routePath === null) return
    if (!isKnownRoute(routePathname(routePath))) return
    event.preventDefault()
    void router.push(routePath)
  }
  document.addEventListener('click', onClick)
  return () => document.removeEventListener('click', onClick)
}
