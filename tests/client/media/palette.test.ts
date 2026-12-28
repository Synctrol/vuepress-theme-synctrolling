import { describe, expect, it } from 'vitest'
import {
  hexToRgbTriplet,
  paletteCssVariables,
  paletteInlineCss,
} from '../../../src/shared/palette'
import { applyPaletteVars } from '../../../src/client/media/palette'

const palette = {
  base: '#001F42',
  surface: '#00345D',
  accent: '#79A1C0',
  highlight: '#D0DEE8',
}

describe('palette CSS variables', () => {
  it('converts hex colors to rgb triplets including short hex', () => {
    expect(hexToRgbTriplet('#001F42')).toBe('0,31,66')
    expect(hexToRgbTriplet('#abc')).toBe('170,187,204')
  })

  it('builds palette variables and inline CSS for SSR head injection', () => {
    expect(paletteCssVariables(palette)).toEqual({
      '--palette-base': '#001F42',
      '--palette-surface': '#00345D',
      '--palette-accent': '#79A1C0',
      '--palette-highlight': '#D0DEE8',
      '--base-rgb': '0,31,66',
      '--surface-rgb': '0,52,93',
      '--accent-rgb': '121,161,192',
      '--highlight-rgb': '208,222,232',
    })
    expect(paletteInlineCss(palette)).toContain('--palette-base:#001F42')
    expect(paletteInlineCss(palette)).toContain('--highlight-rgb:208,222,232')
  })

  it('applies palette variables to a DOM element', () => {
    const element = document.createElement('div')
    applyPaletteVars(element, palette)
    expect(element.style.getPropertyValue('--palette-base')).toBe('#001F42')
    expect(element.style.getPropertyValue('--base-rgb')).toBe('0,31,66')
  })
})
