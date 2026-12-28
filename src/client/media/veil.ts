export const VEIL_LIGHT = 0.2
export const VEIL_DEEP = 0.86

export interface VeilDepthInput {
  isHome: boolean
  scrollTop: number
  viewportHeight: number
}

/**
 * Depth of the fixed background veil:
 * - home: deepens linearly from light to deep across the first viewport, then stays fixed;
 * - every other page: constant deep from the start.
 */
export function computeVeilOpacity(input: VeilDepthInput): number {
  if (!input.isHome) return VEIL_DEEP
  if (!Number.isFinite(input.viewportHeight) || input.viewportHeight <= 0) {
    return VEIL_LIGHT
  }
  if (input.scrollTop <= 0) return VEIL_LIGHT
  const progress = Math.min(1, input.scrollTop / input.viewportHeight)
  if (progress >= 1) return VEIL_DEEP
  return VEIL_LIGHT + (VEIL_DEEP - VEIL_LIGHT) * progress
}
