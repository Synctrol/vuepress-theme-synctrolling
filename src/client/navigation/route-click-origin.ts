export interface RouteClickOrigin {
  x: number
  y: number
}

let pendingOrigin: RouteClickOrigin | undefined

export function rememberRouteClickOrigin(
  origin: RouteClickOrigin,
): RouteClickOrigin | undefined {
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) {
    return undefined
  }
  const remembered = { x: origin.x, y: origin.y }
  pendingOrigin = remembered
  return remembered
}

export function takeRouteClickOrigin(): RouteClickOrigin | undefined {
  const origin = pendingOrigin
  pendingOrigin = undefined
  return origin
}

export function clearRouteClickOrigin(origin?: RouteClickOrigin): void {
  if (origin === undefined || pendingOrigin === origin) {
    pendingOrigin = undefined
  }
}
