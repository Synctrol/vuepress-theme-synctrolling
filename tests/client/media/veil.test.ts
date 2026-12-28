import { describe, expect, it } from 'vitest'
import {
  computeVeilOpacity,
  VEIL_DEEP,
  VEIL_LIGHT,
} from '../../../src/client/media/veil'

describe('computeVeilOpacity', () => {
  it('deepens only while scrolling through the home hero, then stays fixed', () => {
    expect(
      computeVeilOpacity({ isHome: true, scrollTop: 0, viewportHeight: 800 }),
    ).toBe(VEIL_LIGHT)
    expect(
      computeVeilOpacity({ isHome: true, scrollTop: 400, viewportHeight: 800 }),
    ).toBeCloseTo((VEIL_LIGHT + VEIL_DEEP) / 2)
    expect(
      computeVeilOpacity({ isHome: true, scrollTop: 800, viewportHeight: 800 }),
    ).toBe(VEIL_DEEP)
    expect(
      computeVeilOpacity({ isHome: true, scrollTop: 2400, viewportHeight: 800 }),
    ).toBe(VEIL_DEEP)
  })

  it('keeps a constant deep veil on every other page', () => {
    for (const scrollTop of [0, 200, 1000]) {
      expect(
        computeVeilOpacity({ isHome: false, scrollTop, viewportHeight: 800 }),
      ).toBe(VEIL_DEEP)
    }
  })

  it('handles invalid negative scroll and zero viewport safely', () => {
    expect(
      computeVeilOpacity({ isHome: true, scrollTop: -50, viewportHeight: 800 }),
    ).toBe(VEIL_LIGHT)
    expect(
      computeVeilOpacity({ isHome: true, scrollTop: 100, viewportHeight: 0 }),
    ).toBe(VEIL_LIGHT)
  })
})
