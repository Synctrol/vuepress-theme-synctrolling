import { computed } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AlbumBrandSlot from '../../../src/client/components/AlbumBrandSlot.vue'
import type { SynctrolPageData } from '../../../src/shared/page-data'
import {
  makeContext,
  makeHomeData,
  makeTheme,
  provideContext,
} from '../helpers/context'

function makeReleaseContext() {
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
  return makeContext({
    theme,
    data: computed(() => data),
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('AlbumBrandSlot', () => {
  it('exposes the configured light logo effect to the brand slot', () => {
    const wrapper = mount(
      AlbumBrandSlot,
      provideContext(makeReleaseContext()),
    )

    expect(
      wrapper.find('.syn-album-brand').attributes('data-logo-effect'),
    ).toBe('light')
    expect(wrapper.find('.syn-album-brand-scrim').exists()).toBe(true)
    expect(wrapper.find('.syn-album-brand__logo').attributes('src')).toBe(
      '/assets/global/logo.hash.png',
    )
  })

  it('switches to the site logo after hovering the album logo for 480ms on desktop', async () => {
    vi.useFakeTimers()
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === '(min-width: 901px)',
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    const wrapper = mount(
      AlbumBrandSlot,
      provideContext(makeReleaseContext()),
    )
    const logo = wrapper.find('.syn-album-brand__logo')

    await logo.trigger('pointerenter')
    await vi.advanceTimersByTimeAsync(479)
    expect(wrapper.find('.syn-album-brand').classes()).not.toContain(
      'is-site-preview',
    )
    expect(wrapper.find('.syn-album-site-logo').classes()).not.toContain(
      'is-visible',
    )

    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.find('.syn-album-brand').classes()).toContain(
      'is-site-preview',
    )
    expect(wrapper.find('.syn-album-site-logo').classes()).toContain(
      'is-visible',
    )

    await logo.trigger('pointerleave')
    expect(wrapper.find('.syn-album-brand').classes()).not.toContain(
      'is-site-preview',
    )
    expect(wrapper.find('.syn-album-site-logo').classes()).not.toContain(
      'is-visible',
    )
  })

  it('does not switch to the site logo on mobile widths', async () => {
    vi.useFakeTimers()
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    const wrapper = mount(
      AlbumBrandSlot,
      provideContext(makeReleaseContext()),
    )
    await wrapper.find('.syn-album-brand__logo').trigger('pointerenter')
    await vi.advanceTimersByTimeAsync(1500)
    expect(wrapper.find('.syn-album-brand').classes()).not.toContain(
      'is-site-preview',
    )
  })
})
