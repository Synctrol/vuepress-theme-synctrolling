import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import SynImage from '../../../src/client/components/SynImage.vue'

const completeDescriptor = Object.getOwnPropertyDescriptor(
  HTMLImageElement.prototype,
  'complete',
)
const naturalWidthDescriptor = Object.getOwnPropertyDescriptor(
  HTMLImageElement.prototype,
  'naturalWidth',
)

function restoreImageDescriptors(): void {
  if (completeDescriptor) {
    Object.defineProperty(HTMLImageElement.prototype, 'complete', completeDescriptor)
  } else {
    delete (HTMLImageElement.prototype as { complete?: boolean }).complete
  }
  if (naturalWidthDescriptor) {
    Object.defineProperty(
      HTMLImageElement.prototype,
      'naturalWidth',
      naturalWidthDescriptor,
    )
  } else {
    delete (HTMLImageElement.prototype as { naturalWidth?: number }).naturalWidth
  }
}

describe('SynImage', () => {
  it('forwards native loading hints and fades in once loaded', async () => {
    const wrapper = mount(SynImage, {
      props: {
        src: '/cover.webp',
        alt: 'Cover',
        loading: 'lazy',
        fetchpriority: 'low',
        width: 112,
        height: 112,
      },
    })
    const image = wrapper.find('img')
    expect(image.attributes('src')).toBe('/cover.webp')
    expect(image.attributes('alt')).toBe('Cover')
    expect(image.attributes('loading')).toBe('lazy')
    expect(image.attributes('decoding')).toBe('async')
    expect(image.attributes('fetchpriority')).toBe('low')
    expect(image.attributes('width')).toBe('112')
    expect(image.attributes('height')).toBe('112')
    expect(image.classes()).toContain('syn-img')

    await image.trigger('load')
    await flushPromises()
    expect(image.classes()).toContain('is-loaded')
    expect(image.classes()).not.toContain('is-pending')

    await image.trigger('error')
    expect(image.classes()).toContain('is-failed')
  })

  it('renders an LQIP placeholder and fades the high-resolution image in', async () => {
    const wrapper = mount(SynImage, {
      props: {
        src: '/cover.webp',
        lqip: 'data:image/webp;base64,AAAA',
        alt: 'Cover',
      },
    })
    expect(wrapper.classes()).toContain('syn-image')
    const images = wrapper.findAll('img')
    expect(images).toHaveLength(2)
    expect(images[0].classes()).toContain('syn-image__lqip')
    expect(images[0].attributes('src')).toBe('data:image/webp;base64,AAAA')
    expect(images[0].attributes('aria-hidden')).toBe('true')
    expect(images[1].attributes('src')).toBe('/cover.webp')
    expect(images[1].attributes('alt')).toBe('Cover')
    expect(images[1].classes()).toContain('syn-img')

    await images[1].trigger('load')
    await flushPromises()
    expect(wrapper.classes()).toContain('is-loaded')
    expect(images[1].classes()).toContain('is-loaded')

    await images[1].trigger('error')
    expect(wrapper.classes()).toContain('is-failed')
    expect(images[0].exists()).toBe(true)
  })

  it('marks an already cached image as loaded on mount', async () => {
    Object.defineProperty(HTMLImageElement.prototype, 'complete', {
      configurable: true,
      get: () => true,
    })
    Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {
      configurable: true,
      get: () => 640,
    })
    try {
      const wrapper = mount(SynImage, {
        props: { src: '/cached.webp', alt: 'Cached' },
      })
      await wrapper.vm.$nextTick()
      await flushPromises()
      const image = wrapper.find('img')
      expect(image.classes()).toContain('is-loaded')
      expect(image.classes()).not.toContain('is-pending')
      wrapper.unmount()
    } finally {
      restoreImageDescriptors()
    }
  })


  it('waits for image decode before fading in cover thumbnails', async () => {
    let resolveDecode!: () => void
    const decode = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDecode = resolve
        }),
    )
    const wrapper = mount(SynImage, {
      props: {
        src: '/assets/cover.thumb.webp',
        alt: 'Cover thumbnail',
        loading: 'lazy',
      },
    })
    const image = wrapper.find('img')
    Object.defineProperty(image.element, 'decode', {
      configurable: true,
      value: decode,
    })
    await wrapper.vm.$nextTick()
    expect(image.classes()).toContain('is-pending')

    await image.trigger('load')
    expect(decode).toHaveBeenCalledTimes(1)
    expect(image.classes()).toContain('is-pending')
    expect(image.classes()).not.toContain('is-loaded')

    resolveDecode()
    await flushPromises()
    expect(image.classes()).toContain('is-loaded')
    expect(image.classes()).not.toContain('is-pending')
    wrapper.unmount()
  })

  it('keeps the image hidden when decode fails', async () => {
    const decode = vi.fn(() => Promise.reject(new Error('decode failed')))
    const wrapper = mount(SynImage, {
      props: {
        src: '/cover.webp',
        lqip: 'data:image/webp;base64,AAAA',
        alt: 'Cover',
      },
    })
    const images = wrapper.findAll('img')
    const main = images[1]!
    Object.defineProperty(main.element, 'decode', {
      configurable: true,
      value: decode,
    })

    await main.trigger('load')
    await flushPromises()
    expect(main.classes()).toContain('is-failed')
    expect(main.classes()).not.toContain('is-loaded')
    expect(wrapper.find('.syn-image__lqip').exists()).toBe(true)
    wrapper.unmount()
  })

  it('renders a real src and native lazy attributes during SSR', async () => {
    const app = createSSRApp({
      render: () =>
        h(SynImage, {
          src: '/lazy.webp',
          lqip: 'data:image/webp;base64,AAAA',
          alt: 'Lazy cover',
          loading: 'lazy',
          fetchpriority: 'low',
        }),
    })
    const html = await renderToString(app)
    expect(html).toContain('src="/lazy.webp"')
    expect(html).toMatch(/<img[^>]*src="\/lazy\.webp"[^>]*loading="lazy"/)
    expect(html).toMatch(/<img[^>]*fetchpriority="low"/)
    expect(html).toMatch(/<img[^>]*decoding="async"/)
  })
})
