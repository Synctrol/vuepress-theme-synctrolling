import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import HomePage from '../../../src/client/components/home/HomePage.vue'
import {
  makeContext,
  makeTheme,
  provideContext,
} from '../helpers/context'

describe('HomePage', () => {
  it('renders four full-height modules with 7+1 releases, 4 news and one all-news link', () => {
    const context = makeContext()
    const wrapper = mount(HomePage, provideContext(context))

    expect(wrapper.find('[data-testid="home-hero"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="home-releases"]').classes()).toContain(
      'syn-chapter',
    )
    expect(wrapper.find('[data-testid="home-news"]').classes()).toContain(
      'syn-chapter',
    )
    expect(wrapper.find('[data-testid="home-about"]').classes()).toContain(
      'syn-chapter',
    )

    const tiles = wrapper.findAll('[data-testid="home-release-tile"]')
    expect(tiles).toHaveLength(8)
    expect(tiles[0]!.find('.syn-cover img').attributes('src')).toBe(
      '/assets/r1.thumb.webp',
    )
    expect(tiles[0]!.find('.syn-cover img').attributes('loading')).toBe('lazy')
    expect(tiles[7]!.classes()).toContain('is-all')
    expect(tiles[7]!.text()).toContain('全部作品')
    expect(tiles[7]!.attributes('href')).toBe('/releases/')
    expect(tiles[7]!.find('.syn-cover img').attributes('src')).toBe(
      '/assets/r8.thumb.webp',
    )

    expect(wrapper.findAll('[data-testid="home-news-row"]')).toHaveLength(4)
    expect(wrapper.findAll('.syn-home-news-foot .syn-sec-link')).toHaveLength(1)
    expect(wrapper.find('.syn-home-news-foot .syn-sec-link').text()).toBe(
      '全部新闻',
    )

    // Single-language latest label and no duplicate English label beside it.
    const latest = wrapper.find('[data-testid="latest-release"]')
    expect(latest.text()).toContain('最新作品')
    expect(latest.text()).not.toContain('Latest Release')
    expect(latest.find('.syn-latest-box__cover img').attributes('src')).toBe(
      '/assets/latest.thumb.webp',
    )
    expect(latest.find('.syn-latest-box__arrow').exists()).toBe(true)
    expect(latest.find('a').exists()).toBe(false)

    // Text Brand is an image-backed mask, not text content.
    const brand = wrapper.find('.syn-hero__text-brand')
    expect(brand.exists()).toBe(true)
    expect(brand.attributes('style') ?? '').toContain('text-brand')
    expect(brand.text()).toBe('')

    // About body renders compiled Markdown with a Button component.
    expect(wrapper.find('[data-testid="home-about"]').text()).toContain('关于正文')
    const button = wrapper.find('[data-testid="home-about"] .syn-button')
    expect(button.text()).toContain('查看作品')
    expect(button.attributes('href')).toBe('/releases/')
  })

  it('switches all visible content when the locale changes', async () => {
    const context = makeContext()
    const wrapper = mount(HomePage, provideContext(context))
    expect(wrapper.find('[data-testid="latest-release"]').text()).toContain(
      '最新作品',
    )
    context.locale.value = 'en'
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="latest-release"]').text()).toContain(
      'Latest Release',
    )
    expect(wrapper.find('.syn-home-news-foot .syn-sec-link').text()).toBe(
      'All News',
    )
    expect(wrapper.find('[data-testid="home-about"]').text()).toContain(
      'About body',
    )
    expect(wrapper.find('[data-testid="home-about"]').text()).toContain('About us')
  })

  it('hides the latest release card when disabled in theme options', () => {
    const theme = makeTheme({ showLatestRelease: false })
    const wrapper = mount(HomePage, provideContext(makeContext({ theme })))
    expect(wrapper.find('[data-testid="home-hero"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="latest-release"]').exists()).toBe(false)
  })

  it('hides empty news/releases modules and handles non-zh secondary titles', () => {
    const theme = makeTheme()
    const context = makeContext({ theme })
    const zh = context.data.value!.locales.zh!
    if (zh.view.kind !== 'home') throw new Error('expected home')
    zh.view.news = []
    zh.view.releases = []
    const wrapper = mount(HomePage, provideContext(context))
    expect(wrapper.find('[data-testid="home-releases"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="home-news"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="home-about"]').exists()).toBe(true)
  })
})
