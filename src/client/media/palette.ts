import { paletteCssVariables } from '../../shared/palette.js'
import type { Palette4 } from '../../shared/palette.js'

export function applyPaletteVars(element: HTMLElement, palette: Palette4): void {
  for (const [key, value] of Object.entries(paletteCssVariables(palette))) {
    element.style.setProperty(key, value)
  }
}
