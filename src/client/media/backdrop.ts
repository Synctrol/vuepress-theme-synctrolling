import { DEFAULT_BACKDROP_CENTER } from '../../shared/backdrop.js'
import type { BackdropCenter } from '../../shared/types.js'

export function resolveBackdropCenter(
  center: BackdropCenter | undefined,
): BackdropCenter {
  if (center === undefined) return [...DEFAULT_BACKDROP_CENTER]
  const [x, y] = center
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return [...DEFAULT_BACKDROP_CENTER]
  }
  return [
    Math.min(1, Math.max(0, x)),
    Math.min(1, Math.max(0, y)),
  ]
}

/**
 * Map the normalized focal point directly to CSS object-position.
 * The backdrop box fills the viewport edge to edge with object-fit: cover, so
 * this only pans the crop; it never scales the image.
 */
export function backdropObjectPosition(
  center: BackdropCenter | undefined,
): string {
  const [x, y] = resolveBackdropCenter(center)
  return `${x * 100}% ${y * 100}%`
}
