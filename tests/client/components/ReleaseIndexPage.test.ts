import { computed } from 'vue'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ReleaseIndexPage from '../../../src/client/components/ReleaseIndexPage.vue'
import type { SynctrolPageData } from '../../../src/shared/page-data.js'
import {
  makeContext,
  makeHomeData,
  provideContext,
} from '../helpers/context'

describe('ReleaseIndexPage', () => {
  it('uses entry thumbnails for release tiles and falls back to artwork', () => {
    const theme = makeContext().theme
    const home = makeHomeData(theme)
    const homeZh = home.locales.zh!
    if (homeZh.view.kind !== 'home') throw new Error('expected home view')
    const tiles = homeZh.view.releases.slice(0, 7).map((tile, index) =>
      index === 0 ? { ...tile, artworkThumbnail: undefined } : tile,
    )
    const data: SynctrolPageData = {
      ...home,
      contentType: 'release-collection',
      routePath: '/releases/',
      locales: {
        ...home.locales,
        zh: {
          ...homeZh,
          view: {
            kind: 'release-index',
            collectionTitle: '作品',
            page: 1,
            pageCount: 1,
            tiles,
            empty: false,
            prevHref: null,
            nextHref: null,
          },
        },
      },
    }
    const wrapper = mount(
      ReleaseIndexPage,
      provideContext(makeContext({ data: computed(() => data) })),
    )
    const rendered = wrapper.findAll('[data-testid="release-index-tile"]')
    expect(rendered).toHaveLength(7)
    expect(rendered[0]!.find('.syn-cover img').attributes('src')).toBe(
      '/assets/r1.webp',
    )
    expect(rendered[1]!.find('.syn-cover img').attributes('src')).toBe(
      '/assets/r2.thumb.webp',
    )
    expect(rendered[1]!.find('.syn-cover img').attributes('loading')).toBe(
      'lazy',
    )
    expect(rendered[1]!.find('.syn-cover img').attributes('decoding')).toBe(
      'async',
    )
  })
})
