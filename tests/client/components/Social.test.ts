import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import Social from '../../../src/client/components/Social.vue'

describe('Social', () => {
  it('renders an icon link with a mask-colored icon', () => {
    const wrapper = mount(Social, {
      props: {
        icon: '/assets/content/page/about/github.12345678.svg',
        href: 'https://github.com/synctrol',
        label: 'GitHub',
      },
    })
    const link = wrapper.get('a.syn-social')
    expect(link.attributes('href')).toBe('https://github.com/synctrol')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(link.attributes('aria-label')).toBe('GitHub')
    expect(link.attributes('title')).toBe('GitHub')
    expect(link.find('img').exists()).toBe(false)
    const icon = link.get('.syn-social__icon')
    expect(icon.attributes('aria-hidden')).toBe('true')
    expect(icon.attributes('style')).toContain(
      '--syn-social-icon: url("/assets/content/page/about/github.12345678.svg")',
    )
  })

  it('keeps internal links in the current tab and rejects unsafe urls', () => {
    const internal = mount(Social, {
      props: {
        icon: '/assets/icons/site.svg',
        href: '/about/',
        label: 'About',
      },
    })
    const link = internal.get('a.syn-social')
    expect(link.attributes('href')).toBe('/about/')
    expect(link.attributes('target')).toBeUndefined()
    expect(link.attributes('rel')).toBeUndefined()

    const unsafe = mount(Social, {
      props: {
        icon: '/assets/icons/site.svg',
        href: 'javascript:alert(1)',
        label: 'Bad',
      },
    })
    expect(unsafe.find('a.syn-social').exists()).toBe(false)
    expect(unsafe.get('span.syn-social').attributes('role')).toBe('img')
    expect(unsafe.get('span.syn-social').attributes('aria-label')).toBe('Bad')
  })
})
