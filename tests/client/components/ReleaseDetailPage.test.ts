import { computed } from 'vue'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ReleaseDetailPage from '../../../src/client/components/ReleaseDetailPage.vue'
import type { BookCredit } from '../../../src/shared/types.js'
import type {
  ReleaseDetailView,
  SynctrolPageData,
} from '../../../src/shared/page-data.js'
import {
  makeContext,
  makeHomeData,
  makeTheme,
  provideContext,
} from '../helpers/context'

function makeReleaseContext(credit?: BookCredit) {
  const theme = makeTheme()
  const base = makeHomeData(theme)
  const view: ReleaseDetailView = {
    kind: 'release-detail',
    date: '2026-06-19',
    displayTitle: 'Gemini Fables',
    artwork: '/assets/cover.webp',
    showDraftBadge: false,
    draftLabel: '草稿',
    book: {
      type: 'album',
      title: 'Gemini Fables',
      ...(credit === undefined ? {} : { credit }),
      discs: [],
    },
  }
  const data: SynctrolPageData = {
    ...base,
    identity: 'release:gemini-fables',
    routePath: '/releases/gemini-fables/',
    contentType: 'release',
    locales: {
      zh: { ...base.locales.zh!, view },
      en: { ...base.locales.en!, view },
    },
  }
  return makeContext({ data: computed(() => data) })
}

describe('ReleaseDetailPage', () => {
  it('renders the catalog number beside the release date', () => {
    const context = makeReleaseContext({ catalogNumber: 'RSV-EP7' })
    const wrapper = mount(ReleaseDetailPage, provideContext(context))

    const metaEnd = wrapper.find('.syn-album-hero__meta-end')
    expect(metaEnd.exists()).toBe(true)
    expect(metaEnd.find('.syn-album-hero__date').text()).toBe('2026-06-19')
    expect(metaEnd.find('.syn-album-hero__catalog-number').text()).toBe(
      'RSV-EP7',
    )
  })

  it('joins multiple catalog numbers', () => {
    const context = makeReleaseContext({ catalogNumber: ['KSLA-0012', 'KSLA-0014'] })
    const wrapper = mount(ReleaseDetailPage, provideContext(context))

    expect(wrapper.find('.syn-album-hero__catalog-number').text()).toBe(
      'KSLA-0012 / KSLA-0014',
    )
  })

  it('registers its hero element for background layout and clears it on unmount', () => {
    const context = makeReleaseContext()
    const wrapper = mount(ReleaseDetailPage, provideContext(context))
    const hero = wrapper.find('.syn-album-hero').element
    expect(context.albumHero.value).toBe(hero)
    wrapper.unmount()
    expect(context.albumHero.value).toBeNull()
  })

  it('omits the catalog number when the release has none', () => {
    const context = makeReleaseContext({ illustrator: 'Test Artist' })
    const wrapper = mount(ReleaseDetailPage, provideContext(context))

    expect(wrapper.find('.syn-album-hero__date').text()).toBe('2026-06-19')
    expect(wrapper.find('.syn-album-hero__catalog-number').exists()).toBe(false)
  })
})
