import { computed } from 'vue'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AlbumBrandSlot from '../../../src/client/components/AlbumBrandSlot.vue'
import type { SynctrolPageData } from '../../../src/shared/page-data'
import {
  makeContext,
  makeHomeData,
  makeTheme,
  provideContext,
} from '../helpers/context'

describe('AlbumBrandSlot', () => {
  it('exposes the configured light logo background to the brand slot', () => {
    const theme = makeTheme()
    const home = makeHomeData(theme)
    const logoView = {
      kind: 'release-detail' as const,
      date: '2026-12-26',
      displayTitle: 'Masterpiece',
      logo: '/assets/global/logo.hash.png',
      logoEffect: 'light' as const,
      showDraftBadge: false,
      draftLabel: '草稿',
    }
    const data: SynctrolPageData = {
      ...home,
      contentType: 'release',
      album: {
        date: '2026-12-26',
        palette: theme.palette,
        logo: '/assets/global/logo.hash.png',
        logoEffect: 'light',
      },
      locales: {
        zh: { ...home.locales.zh!, view: logoView },
        en: { ...home.locales.en!, view: logoView },
      },
    }
    const context = makeContext({
      theme,
      data: computed(() => data),
    })
    const wrapper = mount(AlbumBrandSlot, provideContext(context))

    expect(
      wrapper.find('.syn-album-brand').attributes('data-logo-effect'),
    ).toBe('light')
    expect(wrapper.find('.syn-album-brand-scrim').exists()).toBe(true)
    expect(wrapper.find('.syn-album-brand__logo').attributes('src')).toBe(
      '/assets/global/logo.hash.png',
    )
  })
})
