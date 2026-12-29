import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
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
  it('forwards loading hints and fades in once loaded', async () => {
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
    expect(image.classes()).toContain('is-loaded')
    expect(image.classes()).not.toContain('is-pending')

    await image.trigger('error')
    expect(image.classes()).toContain('is-failed')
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
      const image = wrapper.find('img')
      expect(image.classes()).toContain('is-loaded')
      expect(image.classes()).not.toContain('is-pending')
      wrapper.unmount()
    } finally {
      restoreImageDescriptors()
    }
  })
})
