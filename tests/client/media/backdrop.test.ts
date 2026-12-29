import { describe, expect, it } from 'vitest'
import {
  backdropObjectPosition,
  resolveBackdropCenter,
} from '../../../src/client/media/backdrop'

describe('album backdrop focal point', () => {
  it('defaults to the center focal point', () => {
    expect(resolveBackdropCenter(undefined)).toEqual([0.5, 0.5])
    expect(backdropObjectPosition(undefined)).toBe('50% 50%')
  })

  it('maps normalized coordinates directly to object-position without scaling', () => {
    expect(backdropObjectPosition([0.1, 0.3])).toBe('10% 30%')
    expect(backdropObjectPosition([0, 1])).toBe('0% 100%')
  })

  it('keeps edge coordinates valid', () => {
    expect(resolveBackdropCenter([0, 1])).toEqual([0, 1])
    expect(resolveBackdropCenter([Number.NaN, 0.2])).toEqual([0.5, 0.5])
  })
})
