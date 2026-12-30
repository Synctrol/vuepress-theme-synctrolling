import { describe, expect, it } from 'vitest'
import type { AlbumBook, GiftBook } from '../../src/shared/types'
import { CONTENT_TYPES, isMultilanguageMap } from '../../src/shared/types'

describe('shared types', () => {
  it('exposes the four content types', () => {
    expect(CONTENT_TYPES).toEqual(['home', 'release', 'news', 'page'])
  })

  it('detects multilanguage maps versus scalars', () => {
    expect(isMultilanguageMap('SYNCTROL')).toBe(false)
    expect(isMultilanguageMap({ zh: '第一张专辑', en: 'First Album' })).toBe(true)
    expect(isMultilanguageMap(Object.create(null))).toBe(true)
    expect(isMultilanguageMap({ zh: 42 })).toBe(false)
    expect(isMultilanguageMap({ zh: '中文', en: undefined })).toBe(false)
    expect(isMultilanguageMap(null)).toBe(false)
    expect(isMultilanguageMap(['第一张专辑'])).toBe(false)
    expect(isMultilanguageMap(new Date())).toBe(false)
  })

  it('keeps album and gift book content fields without platform YAML', () => {
    const album: AlbumBook = {
      type: 'album',
      title: 'Demo',
      album: {
        discs: [
          {
            title: 'Disc 1',
            tracks: [{ title: 'Track 1', artists: ['Artist'], duration: 180 }],
          },
        ],
      },
    }
    const gift: GiftBook = {
      type: 'gift',
      title: { zh: '周边', en: 'Gifts' },
      gift: {
        items: [
          {
            id: 'poster-1',
            title: { zh: '海报', en: 'Poster' },
            giftDetails: ['./assets/poster.webp'],
          },
        ],
      },
    }

    expect(album.album.discs?.[0]?.tracks[0]?.duration).toBe(180)
    expect(album.album).not.toHaveProperty('links')
    expect(album.album).not.toHaveProperty('covers')
    expect(gift.gift.items[0]?.giftDetails).toEqual(['./assets/poster.webp'])
    expect(gift.gift.items[0]).not.toHaveProperty('covers')
    expect(gift.gift.items[0]).not.toHaveProperty('links')
  })
})
