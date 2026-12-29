import type { BackdropCenter } from './types.js'

export const DEFAULT_BACKDROP_CENTER: BackdropCenter = [0.5, 0.5]

export function copyBackdropCenter(center: BackdropCenter): BackdropCenter {
  return [center[0], center[1]]
}
