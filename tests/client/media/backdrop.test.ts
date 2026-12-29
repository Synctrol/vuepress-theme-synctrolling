import { describe, expect, it } from 'vitest'
import {
  computeHeroBackdropLayout,
  resolveBackdropCenter,
} from '../../../src/client/media/backdrop'

function coversViewport(
  layout: { left: number; top: number; width: number; height: number },
  viewportWidth: number,
  viewportHeight: number,
): boolean {
  return (
    layout.left <= 0 &&
    layout.top <= 0 &&
    layout.left + layout.width >= viewportWidth - 1e-6 &&
    layout.top + layout.height >= viewportHeight - 1e-6
  )
}

describe('album hero backdrop layout', () => {
  it('aligns the default center with the hero center and still covers the viewport', () => {
    const layout = computeHeroBackdropLayout({
      viewportWidth: 1440,
      viewportHeight: 900,
      heroCenterX: 600,
      heroCenterY: 450,
      mediaWidth: 2000,
      mediaHeight: 2000,
    })!

    expect(layout.left).toBeCloseTo(-240)
    expect(layout.top).toBeCloseTo(-390)
    expect(layout.width).toBeCloseTo(1680)
    expect(layout.height).toBeCloseTo(1680)
    expect(layout.left + 0.5 * layout.width).toBeCloseTo(600)
    expect(layout.top + 0.5 * layout.height).toBeCloseTo(450)
    expect(coversViewport(layout, 1440, 900)).toBe(true)
  })

  it('places a custom focal point on the hero center within cover overflow', () => {
    const layout = computeHeroBackdropLayout({
      viewportWidth: 1440,
      viewportHeight: 900,
      heroCenterX: 600,
      heroCenterY: 450,
      mediaWidth: 1000,
      mediaHeight: 1000,
      center: [0.4, 0.4],
    })!

    expect(layout.width).toBeCloseTo(1680)
    expect(layout.height).toBeCloseTo(1680)
    expect(layout.left + 0.4 * layout.width).toBeCloseTo(600)
    expect(layout.top + 0.4 * layout.height).toBeCloseTo(450)
    expect(coversViewport(layout, 1440, 900)).toBe(true)
  })

  it('does not add extra zoom when the focal point is near an edge', () => {
    const layout = computeHeroBackdropLayout({
      viewportWidth: 1440,
      viewportHeight: 900,
      heroCenterX: 600,
      heroCenterY: 450,
      mediaWidth: 1000,
      mediaHeight: 1000,
      center: [0.1, 0.3],
    })!

    // Same cover size as the default [0.5, 0.5] layout (1680x1680), not a 3x zoom.
    expect(layout.width).toBeCloseTo(1680)
    expect(layout.height).toBeCloseTo(1680)
    expect(layout.left).toBeCloseTo(0)
    expect(layout.top).toBeCloseTo(-54)
    expect(layout.left + 0.1 * layout.width).toBeGreaterThan(0)
    expect(layout.top + 0.3 * layout.height).toBeCloseTo(450)
    expect(coversViewport(layout, 1440, 900)).toBe(true)
  })

  it('supports the mobile hero offset below the top bar', () => {
    const layout = computeHeroBackdropLayout({
      viewportWidth: 390,
      viewportHeight: 844,
      heroCenterX: 195,
      heroCenterY: 486,
      mediaWidth: 1200,
      mediaHeight: 1200,
    })!

    expect(layout.left + 0.5 * layout.width).toBeCloseTo(195)
    expect(layout.top + 0.5 * layout.height).toBeCloseTo(486)
    expect(coversViewport(layout, 390, 844)).toBe(true)
  })

  it('clamps edge focal coordinates and rejects invalid sizes', () => {
    expect(resolveBackdropCenter(undefined)).toEqual([0.5, 0.5])
    const [fx, fy] = resolveBackdropCenter([0, 1])
    expect(fx).toBeGreaterThan(0)
    expect(fy).toBeLessThan(1)
    expect(
      computeHeroBackdropLayout({
        viewportWidth: 0,
        viewportHeight: 900,
        heroCenterX: 600,
        heroCenterY: 450,
        mediaWidth: 1000,
        mediaHeight: 1000,
      }),
    ).toBeUndefined()
    expect(
      computeHeroBackdropLayout({
        viewportWidth: 1440,
        viewportHeight: 900,
        heroCenterX: 600,
        heroCenterY: 450,
        mediaWidth: 0,
        mediaHeight: 1000,
      }),
    ).toBeUndefined()
  })
})
