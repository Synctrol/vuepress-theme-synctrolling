export const PALETTE_KEYS = [
  'base',
  'surface',
  'accent',
  'highlight',
] as const

export type PaletteKey = (typeof PALETTE_KEYS)[number]

/** The four theme color slots. Every UI color derives from these. */
export interface Palette4 {
  base: string
  surface: string
  accent: string
  highlight: string
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value)
}

export function copyPalette(palette: Palette4): Palette4 {
  return {
    base: palette.base,
    surface: palette.surface,
    accent: palette.accent,
    highlight: palette.highlight,
  }
}

export function hexToRgbTriplet(hex: string): string {
  const normalized = hex.slice(1)
  const expanded =
    normalized.length === 3
      ? normalized
          .split('')
          .map((char) => `${char}${char}`)
          .join('')
      : normalized
  const red = Number.parseInt(expanded.slice(0, 2), 16)
  const green = Number.parseInt(expanded.slice(2, 4), 16)
  const blue = Number.parseInt(expanded.slice(4, 6), 16)
  return `${red},${green},${blue}`
}

export function paletteCssVariables(palette: Palette4): Record<string, string> {
  const baseRgb = hexToRgbTriplet(palette.base)
  const surfaceRgb = hexToRgbTriplet(palette.surface)
  const accentRgb = hexToRgbTriplet(palette.accent)
  const highlightRgb = hexToRgbTriplet(palette.highlight)
  return {
    '--palette-base': palette.base,
    '--palette-surface': palette.surface,
    '--palette-accent': palette.accent,
    '--palette-highlight': palette.highlight,
    '--base-rgb': baseRgb,
    '--surface-rgb': surfaceRgb,
    '--accent-rgb': accentRgb,
    '--highlight-rgb': highlightRgb,
    // Derived aliases are emitted explicitly so every palette swap also
    // updates navigation, borders and semantic colors in every browser.
    '--blue-950': `color-mix(in srgb, ${palette.base} 54%, #000)`,
    '--blue-900': palette.base,
    '--blue-800': palette.surface,
    '--blue-400': palette.accent,
    '--blue-100': palette.highlight,
    '--red': palette.accent,
    '--red-bright': palette.highlight,
    '--gold': palette.accent,
    '--ink': palette.base,
    '--line': `rgba(${highlightRgb}, 0.18)`,
    '--line-strong': `rgba(${highlightRgb}, 0.36)`,
    '--muted': `rgba(${highlightRgb}, 0.64)`,
    '--faint': `rgba(${highlightRgb}, 0.42)`,
    '--panel': `rgba(${baseRgb}, 0.76)`,
  }
}

export function paletteInlineCss(palette: Palette4): string {
  return Object.entries(paletteCssVariables(palette))
    .map(([key, value]) => `${key}:${value}`)
    .join(';')
}
