import { DEFAULT_BACKDROP_CENTER } from '../../shared/backdrop.js'
import type { BackdropCenter } from '../../shared/types.js'

export interface BackdropObjectPositionInput {
  viewportWidth: number
  viewportHeight: number
  heroCenterX: number
  heroCenterY: number
  mediaWidth: number
  mediaHeight: number
  center?: BackdropCenter
}

export interface BackdropObjectPosition {
  xPercent: number
  yPercent: number
}

export function resolveBackdropCenter(
  center: BackdropCenter | undefined,
): BackdropCenter {
  if (center === undefined) return [...DEFAULT_BACKDROP_CENTER]
  const [x, y] = center
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return [...DEFAULT_BACKDROP_CENTER]
  }
  return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]
}

/** Simple fallback object-position used before media dimensions are known. */
export function backdropObjectPosition(
  center: BackdropCenter | undefined,
): string {
  const [x, y] = resolveBackdropCenter(center)
  return `${x * 100}% ${y * 100}%`
}

function axisObjectPosition(
  viewport: number,
  heroCenter: number,
  content: number,
  focal: number,
): number {
  const slack = viewport - content
  if (slack >= -1e-6) return 50
  const desiredOffset = heroCenter - focal * content
  const percent = desiredOffset / slack
  return Math.min(100, Math.max(0, percent * 100))
}

/**
 * The media element is flush with the viewport and object-fit: cover supplies
 * the only scaling. This returns the object-position that moves the focal
 * point toward the album hero center within the available overflow, so the
 * image is never scaled up just to align the focal point.
 */
export function computeBackdropObjectPosition(
  input: BackdropObjectPositionInput,
): BackdropObjectPosition | undefined {
  const {
    viewportWidth,
    viewportHeight,
    heroCenterX,
    heroCenterY,
    mediaWidth,
    mediaHeight,
    center,
  } = input
  if (
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    !Number.isFinite(heroCenterX) ||
    !Number.isFinite(heroCenterY) ||
    !Number.isFinite(mediaWidth) ||
    !Number.isFinite(mediaHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    mediaWidth <= 0 ||
    mediaHeight <= 0
  ) {
    return undefined
  }
  const scale = Math.max(
    viewportWidth / mediaWidth,
    viewportHeight / mediaHeight,
  )
  const contentWidth = mediaWidth * scale
  const contentHeight = mediaHeight * scale
  const [fx, fy] = resolveBackdropCenter(center)
  return {
    xPercent: axisObjectPosition(viewportWidth, heroCenterX, contentWidth, fx),
    yPercent: axisObjectPosition(viewportHeight, heroCenterY, contentHeight, fy),
  }
}
