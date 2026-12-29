import { describe, expect, it } from 'vitest'
import { isAlbumBrandOverContent } from '../../../src/client/media/album-brand-scroll'

describe('isAlbumBrandOverContent', () => {
  it('triggers when the album hero scrolls behind the fixed brand slot', () => {
    expect(isAlbumBrandOverContent(152, 152)).toBe(true)
    expect(isAlbumBrandOverContent(160, 152)).toBe(true)
    expect(isAlbumBrandOverContent(240, 152)).toBe(false)
    expect(isAlbumBrandOverContent(0, 152)).toBe(true)
  })

  it('stays false for unavailable layout measurements', () => {
    expect(isAlbumBrandOverContent(Number.NaN, 152)).toBe(false)
    expect(isAlbumBrandOverContent(100, Number.NaN)).toBe(false)
  })
})
