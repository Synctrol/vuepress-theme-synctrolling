import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import Member from '../../../src/client/components/Member.vue'
import Social from '../../../src/client/components/Social.vue'

describe('Member', () => {
  it('renders a horizontal card with avatar, name, and bio', () => {
    const wrapper = mount(Member, {
      props: {
        name: 'Alice Chen',
        avatar: '/assets/content/page/about/alice.12345678.webp',
      },
      slots: {
        default: () => [h('p', null, '编曲 / 制作。')],
      },
    })

    expect(wrapper.classes()).toContain('syn-member')
    const img = wrapper.get('.syn-member__avatar img')
    expect(img.attributes('src')).toBe(
      '/assets/content/page/about/alice.12345678.webp',
    )
    expect(img.attributes('alt')).toBe('Alice Chen')
    expect(img.attributes('width')).toBe('112')
    expect(img.attributes('height')).toBe('112')
    expect(wrapper.get('.syn-member__name').text()).toBe('Alice Chen')
    expect(wrapper.get('.syn-member__bio').text()).toContain('编曲 / 制作。')
    expect(wrapper.find('.syn-member__socials').exists()).toBe(false)
  })

  it('collects nested Social children into the socials row', () => {
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            Member,
            {
              name: 'Alice Chen',
              avatar: '/assets/content/page/about/alice.12345678.webp',
            },
            {
              default: () => [
                h('p', null, '编曲 / 制作。'),
                h(Social, {
                  icon: '/assets/content/page/about/github.12345678.svg',
                  href: 'https://github.com/alice',
                  label: 'GitHub',
                }),
                h(Social, {
                  icon: '/assets/icons/bilibili.svg',
                  href: 'https://www.bilibili.com/',
                  label: 'Bilibili',
                }),
              ],
            },
          )
      },
    })

    const wrapper = mount(Host)
    const socials = wrapper.get('.syn-member__socials')
    const links = socials.findAll('a.syn-social')
    expect(links).toHaveLength(2)
    expect(links[0]!.attributes('href')).toBe('https://github.com/alice')
    expect(links[0]!.attributes('aria-label')).toBe('GitHub')
    expect(links[1]!.attributes('href')).toBe('https://www.bilibili.com/')
    expect(wrapper.get('.syn-member__bio').text()).toContain('编曲 / 制作。')
    expect(wrapper.findAll('a.syn-social')).toHaveLength(2)
  })

  it('unwraps Social nodes nested in markdown paragraph wrappers', () => {
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            Member,
            {
              name: 'Alice Chen',
              avatar: '/assets/content/page/about/alice.12345678.webp',
            },
            {
              default: () => [
                h('p', null, '编曲 / 制作。'),
                h('p', null, [
                  h(Social, {
                    icon: '/assets/icons/github.svg',
                    href: 'https://github.com/alice',
                    label: 'GitHub',
                  }),
                ]),
              ],
            },
          )
      },
    })

    const wrapper = mount(Host)
    expect(wrapper.findAll('.syn-member__socials a.syn-social')).toHaveLength(1)
    expect(wrapper.get('.syn-member__bio').text()).toContain('编曲 / 制作。')
    expect(wrapper.find('.syn-member__bio a.syn-social').exists()).toBe(false)
  })

  it('keeps inline Social links mixed with bio text inside the bio', () => {
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            Member,
            {
              name: 'Alice Chen',
              avatar: '/assets/content/page/about/alice.12345678.webp',
            },
            {
              default: () => [
                h('p', null, [
                  '关注 ',
                  h(Social, {
                    icon: '/assets/icons/github.svg',
                    href: 'https://github.com/alice',
                    label: 'GitHub',
                  }),
                ]),
              ],
            },
          )
      },
    })

    const wrapper = mount(Host)
    expect(wrapper.find('.syn-member__socials').exists()).toBe(false)
    expect(wrapper.get('.syn-member__bio a.syn-social').attributes('href')).toBe(
      'https://github.com/alice',
    )
  })
})
