import { computed, h, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import LanguageSwitcher from '../../../src/client/components/LanguageSwitcher.vue'
import MobileHeader from '../../../src/client/components/MobileHeader.vue'
import NavDrawer from '../../../src/client/components/NavDrawer.vue'
import SiteNav from '../../../src/client/components/SiteNav.vue'
import SideRail from '../../../src/client/components/SideRail.vue'
import LocaleContent from '../../../src/client/components/LocaleContent.vue'
import SocialLinks from '../../../src/client/components/SocialLinks.vue'
import { compileMarkdownToRenderUnits } from '../../../src/compiler/content/markdown-to-render-units'
import {
  makeContext,
  makeHomeData,
  makeTheme,
  provideContext,
} from '../helpers/context'

describe('shell navigation and language tag', () => {
  it('renders rail structure without number hints or legacy controls', () => {
    const wrapper = mount(SideRail, provideContext(makeContext()))
    expect(wrapper.find('.syn-rail').exists()).toBe(true)
    expect(wrapper.find('.syn-rail__brand .syn-brand-mark').exists()).toBe(true)
    expect(wrapper.find('.syn-language-switcher').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('音效')
    expect(wrapper.text()).not.toContain('背景乐')
    expect(wrapper.text()).not.toContain('主题')
    expect(wrapper.find('.syn-nav-footer .syn-divider').exists()).toBe(true)
    const socialIcon = wrapper.find('.syn-socials__icon')
    expect(socialIcon.element.tagName).toBe('SPAN')
    expect(socialIcon.attributes('style') ?? '').toContain('github.svg')
  })


  it('does not add base twice to resolved social icons', () => {
    const context = makeContext({
      base: { value: '/docs/' } as never,
    })
    const theme = makeTheme({
      socialLinks: {
        items: [
          {
            label: 'GitHub',
            icon: '/docs/assets/global/github.hash.svg',
            url: 'https://github.com/synctrol',
          },
        ],
      },
    })
    const wrapper = mount(SocialLinks, provideContext({ ...context, theme }))
    expect(wrapper.find('.syn-socials__icon').attributes('style')).toContain(
      '/docs/assets/global/github.hash.svg',
    )
    expect(wrapper.find('.syn-socials__icon').attributes('style')).not.toContain(
      '/docs/docs/',
    )
  })

  it('uses the same nav style for external links and appends an arrow', () => {
    const wrapper = mount(SiteNav, provideContext(makeContext()))
    const links = wrapper.findAll('a')
    expect(links).toHaveLength(4)
    const external = links.find((link) => link.attributes('href') === 'https://cdcat.net/')!
    expect(external.classes()).not.toContain('nav-external')
    expect(external.classes()).toContain('is-external')
    expect(external.text()).toBe('CDCat ↗')
    expect(external.attributes('target')).toBe('_blank')
    expect(links[0]!.classes()).toContain('is-active')
    expect(links[0]!.attributes('aria-current')).toBe('page')
    expect(wrapper.text()).not.toMatch(/\d/)
  })

  it('uses the configured horizontal mobile logo in the mobile bar and drawer', () => {
    const context = makeContext()
    const header = mount(MobileHeader, provideContext(context))
    const headerNode = header.find('.syn-mobile-header').element
    expect(headerNode.firstElementChild?.classList.contains('syn-mobile-header__menu')).toBe(true)
    expect(headerNode.lastElementChild?.classList.contains('syn-mobile-header__brand')).toBe(true)
    const headerLogo = header.find('.syn-brand-mark--mobile')
    expect(headerLogo.exists()).toBe(true)
    expect(headerLogo.attributes('style') ?? '').toContain('mobile-logo.hash.png')

    context.setDrawerOpen(true)
    const drawer = mount(NavDrawer, provideContext(context))
    const drawerHead = drawer.find('.syn-drawer__head').element
    expect(drawerHead.firstElementChild?.classList.contains('syn-drawer__close')).toBe(true)
    expect(drawerHead.lastElementChild?.classList.contains('syn-drawer__brand')).toBe(true)
    const drawerLogo = drawer.find('.syn-drawer__head .syn-brand-mark--mobile')
    expect(drawerLogo.exists()).toBe(true)
    expect(drawer.find('.syn-drawer__head').exists()).toBe(true)
  })

  it('renders configured footer Markdown and falls back to the main locale', async () => {
    const theme = makeTheme()
    const baseData = makeHomeData(theme)
    const data = {
      ...baseData,
      footer: {
        zh: compileMarkdownToRenderUnits(
          '中文页脚\n\n<SocialLinks />\n\n<Divider />\n\n<LanguageSwitcher />',
        ),
        en: compileMarkdownToRenderUnits(
          'English footer\n\n<SocialLinks />\n\n<Divider />\n\n<LanguageSwitcher />',
        ),
      },
    }
    const context = makeContext({ theme, data: computed(() => data) })
    const wrapper = mount(SideRail, provideContext(context))
    expect(wrapper.find('.syn-nav-footer__content').exists()).toBe(true)
    expect(wrapper.get('.syn-nav-footer__content').text()).toContain('中文页脚')
    expect(wrapper.findAll('.syn-nav-footer .syn-divider')).toHaveLength(1)
    expect(wrapper.find('.syn-nav-footer .syn-socials').exists()).toBe(true)
    expect(wrapper.find('.syn-nav-footer .syn-language-switcher').exists()).toBe(true)

    context.locale.value = 'en'
    await nextTick()
    expect(wrapper.get('.syn-nav-footer__content').text()).toContain(
      'English footer',
    )
    expect(wrapper.get('.syn-language-switcher').text()).toContain('English')
  })

  it('renders the configured footer in the mobile drawer too', async () => {
    const theme = makeTheme()
    const data = {
      ...makeHomeData(theme),
      footer: {
        zh: compileMarkdownToRenderUnits('仅中文页脚\n\n<LanguageSwitcher />'),
      },
    }
    const context = makeContext({ theme, data: computed(() => data) })
    context.setDrawerOpen(true)
    const wrapper = mount(NavDrawer, provideContext(context))
    expect(wrapper.get('.syn-drawer__bottom .syn-nav-footer').text()).toContain(
      '仅中文页脚',
    )
    expect(
      wrapper.find('.syn-drawer__bottom .syn-language-switcher').exists(),
    ).toBe(true)
    context.locale.value = 'en'
    await nextTick()
    expect(
      wrapper.get('.syn-drawer__bottom .syn-nav-footer').text(),
    ).toContain('仅中文页脚')
  })

  it('cycles configured locales when the language tag is clicked', async () => {
    const context = makeContext()
    const wrapper = mount(LanguageSwitcher, provideContext(context))
    expect(wrapper.text()).toContain('中文')
    await wrapper.trigger('click')
    expect(context.locale.value).toBe('en')
    expect(wrapper.text()).toContain('English')
    await wrapper.trigger('click')
    expect(context.locale.value).toBe('zh')
  })
})

describe('LocaleContent', () => {
  it('renders markdown units and interactive components', () => {
    const units = compileMarkdownToRenderUnits(`
# Heading

Paragraph with **bold** and [link](/about/).

- one
- two

<Button href="/releases/">Browse</Button>

<OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
`)
    const wrapper = mount(
      { render: () => h(LocaleContent, { units }) },
      provideContext(makeContext()),
    )
    expect(wrapper.find('h1').text()).toBe('Heading')
    expect(wrapper.find('strong').text()).toBe('bold')
    expect(wrapper.find('a[href="/about/"]').exists()).toBe(true)
    expect(wrapper.findAll('li')).toHaveLength(2)
    expect(wrapper.find('.syn-button').attributes('href')).toBe('/releases/')
    expect(wrapper.find('.syn-button__arrow').exists()).toBe(true)
    expect(wrapper.find('.syn-online-player__activate').exists()).toBe(true)
  })

  it('updates rendered content when the variant changes', async () => {
    const context = makeContext()
    const theme = makeTheme()
    const wrapper = mount(
      { render: () => h(LocaleContent, { units: context.variant.value?.body ?? [] }) },
      provideContext(context),
    )
    expect(wrapper.text()).toContain('关于正文')
    context.locale.value = 'en'
    await nextTick()
    expect(wrapper.find('.syn-content').exists()).toBe(true)
  })
})
