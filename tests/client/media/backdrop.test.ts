import { describe, expect, it } from 'vitest'
import {
  backdropObjectPosition,
  computeBackdropObjectPosition,
  resolveBackdropCenter,
} from '../../../src/client/media/backdrop'

describe('album backdrop focal point', () => {
  it('defaults to the center focal point', () => {
    expect(resolveBackdropCenter(undefined)).toEqual([0.5, 0.5])
    expect(backdropObjectPosition(undefined)).toBe('50% 50%')
    expect(backdropObjectPosition([0.1, 0.3])).toBe('10% 30%')
  })

  it('pans a wider image to put its focal point on the hero center without scaling', () => {
    const position = computeBackdropObjectPosition({
      viewportWidth: 1440,
      viewportHeight: 900,
      heroCenterX: 600,
      heroCenterY: 450,
      mediaWidth: 2000,
      mediaHeight: 1000,
    })!
    // object-fit: cover renders at 1800x900, leaving 360px horizontal overflow.
    expect(position.xPercent).toBeCloseTo(83.3333333, 4)
    expect(position.yPercent).toBeCloseTo(50)
  })

  it('centres a square backdrop on the virtual desktop box (viewport + left rail width)', () => {
    const position = computeBackdropObjectPosition({
      viewportWidth: 1680,
      viewportHeight: 900,
      heroCenterX: 840,
      heroCenterY: 450,
      mediaWidth: 2000,
      mediaHeight: 2000,
    })!
    expect(position.xPercent).toBeCloseTo(50)
    expect(position.yPercent).toBeCloseTo(50)
  })

  it('clamps to the image edge when a focal point cannot reach the hero center without zooming', () => {
    const position = computeBackdropObjectPosition({
      viewportWidth: 1440,
      viewportHeight: 900,
      heroCenterX: 600,
      heroCenterY: 450,
      mediaWidth: 1000,
      mediaHeight: 1000,
      center: [0.3, 0.6],
    })!
    // Square image covers at 1440x1440: no horizontal slack, vertical pan 76.67%.
    expect(position.xPercent).toBeCloseTo(50)
    expect(position.yPercent).toBeCloseTo(76.6666667, 4)
  })

  it('clamps vertical pan at the top edge and rejects invalid dimensions', () => {
    const position = computeBackdropObjectPosition({
      viewportWidth: 1440,
      viewportHeight: 900,
      heroCenterX: 600,
      heroCenterY: 450,
      mediaWidth: 1000,
      mediaHeight: 1000,
      center: [0.1, 0.3],
    })!
    expect(position.xPercent).toBeCloseTo(50)
    expect(position.yPercent).toBeCloseTo(0)

    expect(
      computeBackdropObjectPosition({
        viewportWidth: 0,
        viewportHeight: 900,
        heroCenterX: 600,
        heroCenterY: 450,
        mediaWidth: 1000,
        mediaHeight: 1000,
      }),
    ).toBeUndefined()
    expect(resolveBackdropCenter([Number.NaN, 0.2])).toEqual([0.5, 0.5])
    expect(resolveBackdropCenter([0, 1])).toEqual([0, 1])
  })
})
