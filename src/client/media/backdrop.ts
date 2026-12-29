import { DEFAULT_BACKDROP_CENTER } from '../../shared/backdrop.js'
import type { BackdropCenter } from '../../shared/types.js'

/** Keep focal-point math finite even at the normalized range edges. */
const EDGE_EPSILON = 1e-6

export interface HeroBackdropLayoutInput {
  viewportWidth: number
  viewportHeight: number
  heroCenterX: number
  heroCenterY: number
  mediaWidth: number
  mediaHeight: number
  center?: BackdropCenter
}

export interface HeroBackdropLayout {
  left: number
  top: number
  width: number
  height: number
}

export function resolveBackdropCenter(
  center: BackdropCenter | undefined,
): BackdropCenter {
  if (center === undefined) return [...DEFAULT_BACKDROP_CENTER]
  const [x, y] = center
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return [...DEFAULT_BACKDROP_CENTER]
  }
  return [
    Math.min(1 - EDGE_EPSILON, Math.max(EDGE_EPSILON, x)),
    Math.min(1 - EDGE_EPSILON, Math.max(EDGE_EPSILON, y)),
  ]
}

/**
 * Place the media so its normalized focal point sits on the album hero center
 * while still covering the full viewport (including beneath the right rail).
 */
export function computeHeroBackdropLayout(
  input: HeroBackdropLayoutInput,
): HeroBackdropLayout | undefined {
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

  const [fx, fy] = resolveBackdropCenter(center)
  // Keep the same cover scale the default centred layout uses: the focal point
  // only pans the artwork inside the available overflow and stops at the image
  // edges, so moving the focal point never introduces extra zoom.
  const scale = Math.max(
    (2 * heroCenterX) / mediaWidth,
    (2 * (viewportWidth - heroCenterX)) / mediaWidth,
    (2 * heroCenterY) / mediaHeight,
    (2 * (viewportHeight - heroCenterY)) / mediaHeight,
  )
  if (!Number.isFinite(scale) || scale <= 0) return undefined

  const width = mediaWidth * scale
  const height = mediaHeight * scale
  const minLeft = viewportWidth - width
  const minTop = viewportHeight - height
  const left = Math.min(
    0,
    Math.max(minLeft, heroCenterX - fx * width),
  )
  const top = Math.min(0, Math.max(minTop, heroCenterY - fy * height))
  return { left, top, width, height }
}
