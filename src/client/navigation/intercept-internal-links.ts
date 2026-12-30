import type { Router } from 'vue-router'
import { normalizeBase } from '../../shared/route-path.js'
import {
  clearRouteClickOrigin,
  rememberRouteClickOrigin,
  type RouteClickOrigin,
} from './route-click-origin.js'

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

function resolveAnchorRoutePath(
  anchor: Element,
  base: string,
): string | null {
  const declared = anchor.getAttribute('data-syn-route')
  if (declared !== null && declared.startsWith('/')) return declared
  const href = anchor.getAttribute('href')
  if (!href) return null
  return resolveRoutePathFromHref(href, base)
}

function resolveClickOrigin(
  event: MouseEvent,
  anchor: Element,
): RouteClickOrigin {
  if (event.clientX !== 0 || event.clientY !== 0) {
    return { x: event.clientX, y: event.clientY }
  }
  const rect = anchor.getBoundingClientRect()
  if (rect.width > 0 || rect.height > 0) {
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    }
  }
  return { x: 0, y: 0 }
}

export interface InternalLinkInterceptionOptions {
  isKnownRoute?: (routePath: string) => boolean
}

const PRESS_NAVIGATION_TTL_MS = 1500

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
  const findInternalAnchor = (
    target: EventTarget | null,
  ): { anchor: Element; routePath: string } | null => {
    const anchor = (target as Element | null)?.closest?.('a[href]')
    if (!anchor) return null
    const routePath = resolveAnchorRoutePath(anchor, base)
    if (routePath === null || !isKnownRoute(routePathname(routePath))) {
      return null
    }
    if (anchor.hasAttribute('download')) return null
    return { anchor, routePath }
  }
  const navigate = (routePath: string, origin: RouteClickOrigin) => {
    const remembered = rememberRouteClickOrigin(origin)
    const clearRemembered = () => {
      if (remembered !== undefined) clearRouteClickOrigin(remembered)
    }
    try {
      void Promise.resolve(router.push(routePath)).catch(clearRemembered)
    } catch {
      clearRemembered()
      // A synchronous router error leaves the current page in place.
    }
  }
  let pressedNavigation:
    | { anchor: Element; routePath: string }
    | undefined
  let pressTimer: ReturnType<typeof setTimeout> | undefined
  const clearPressedNavigation = () => {
    pressedNavigation = undefined
    if (pressTimer !== undefined) {
      clearTimeout(pressTimer)
      pressTimer = undefined
    }
  }
  const onPointerDown = (event: PointerEvent) => {
    // Touch presses can start a scroll gesture, so touch navigation still
    // waits for the confirmed click; mouse and pen presses start right away.
    const pointerType = (event as { pointerType?: string }).pointerType
    if (pointerType === 'touch') return
    const found = findInternalAnchor(event.target)
    if (found === null) return
    if (!shouldInterceptClick(event, found.anchor)) return
    event.preventDefault()
    clearPressedNavigation()
    pressedNavigation = found
    pressTimer = setTimeout(() => {
      pressTimer = undefined
      pressedNavigation = undefined
    }, PRESS_NAVIGATION_TTL_MS)
    navigate(found.routePath, resolveClickOrigin(event, found.anchor))
  }
  const onClick = (event: MouseEvent) => {
    const found = findInternalAnchor(event.target)
    if (found === null) return
    if (
      pressedNavigation !== undefined &&
      pressedNavigation.anchor === found.anchor &&
      pressedNavigation.routePath === found.routePath
    ) {
      clearPressedNavigation()
      if (shouldInterceptClick(event, found.anchor)) event.preventDefault()
      return
    }
    if (!shouldInterceptClick(event, found.anchor)) return
    event.preventDefault()
    navigate(found.routePath, resolveClickOrigin(event, found.anchor))
  }
  document.addEventListener('pointerdown', onPointerDown, { capture: true })
  document.addEventListener('click', onClick)
  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('click', onClick)
    clearPressedNavigation()
  }
}
