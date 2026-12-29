import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MediaBackground from '../../../src/client/components/MediaBackground.vue'

describe('MediaBackground', () => {
  it('resumes the global video when the only album overlay fails to load', async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})

    const wrapper = mount(MediaBackground, {
      props: {
        background: { src: '/backdrop.mp4', kind: 'video' },
        globalBackground: { src: '/global.mp4', kind: 'video' },
        scrollVeil: true,
      },
    })

    expect(pause).toHaveBeenCalled()
    await wrapper.find('.syn-bg-overlay video').trigger('error')
    expect(wrapper.find('.syn-bg-overlay').exists()).toBe(false)
    expect(play).toHaveBeenCalled()

    wrapper.unmount()
    play.mockRestore()
    pause.mockRestore()
  })

  it('ignores delayed error events from stale overlay generations', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.webp', kind: 'image' },
          scrollVeil: false,
        },
      })
      const staleImage = wrapper.find('.syn-bg-overlay img').element
      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(1)
      expect(wrapper.find('.syn-bg-overlay').classes()).toContain('is-active')

      await wrapper.setProps({
        background: { src: '/global.webp', kind: 'image' },
      } as never)
      await nextTick()
      const leaving = wrapper.find('.syn-bg-overlay')
      expect(leaving.exists()).toBe(true)
      expect(leaving.classes()).toContain('is-leaving')

      staleImage.dispatchEvent(new Event('error'))
      await nextTick()
      expect(wrapper.find('.syn-bg-overlay').classes()).toContain('is-leaving')

      await wrapper.setProps({
        background: { src: '/a.webp', kind: 'image' },
      } as never)
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay').length).toBeGreaterThan(1)
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(1)
      expect(wrapper.find('.syn-bg-overlay').classes()).toContain('is-active')
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })


  it('falls back to the global background after A and B both fail', async () => {
    vi.useFakeTimers()
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      wrapper.find('.syn-bg-overlay img').element.dispatchEvent(new Event('load'))
      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      const bImage = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')!
      bImage.element.dispatchEvent(new Event('load'))
      await wrapper.setProps({
        background: { src: '/a.webp', kind: 'image' },
      } as never)
      await nextTick()
      const newA = wrapper
        .findAll('.syn-bg-overlay img')
        .filter((image) => image.attributes('src') === '/a.webp')
        .at(-1)!
      newA.element.dispatchEvent(new Event('error'))
      await nextTick()
      expect(
        wrapper
          .findAll('.syn-bg-overlay')
          .some((layer) => layer.classes().includes('is-active')),
      ).toBe(true)
      const bCurrent = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')!
      bCurrent.element.dispatchEvent(new Event('error'))
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(0)
      expect(play).toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      play.mockRestore()
      pause.mockRestore()
      vi.useRealTimers()
    }
  })


  it('ignores delayed old album errors after returning to the home background', async () => {
    vi.useFakeTimers()
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/masterpiece.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      const masterpiece = wrapper.find('.syn-bg-overlay img').element
      await wrapper.setProps({
        background: { src: '/alato.webp', kind: 'image' },
      } as never)
      await nextTick()
      const alato = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/alato.webp')!
      alato.element.dispatchEvent(new Event('load'))
      await wrapper.setProps({
        background: { src: '/global.mp4', kind: 'video' },
      } as never)
      await nextTick()

      masterpiece.dispatchEvent(new Event('error'))
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay.is-active')).toHaveLength(0)
      await vi.advanceTimersByTimeAsync(920)
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(0)
      expect(play).toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      play.mockRestore()
      pause.mockRestore()
      vi.useRealTimers()
    }
  })

  it('keeps a loading new overlay when an older request fails late', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      const oldA = wrapper.find('.syn-bg-overlay img').element
      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      oldA.dispatchEvent(new Event('error'))
      await nextTick()
      const bImage = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')
      expect(bImage).toBeDefined()
      bImage!.element.dispatchEvent(new Event('load'))
      await nextTick()
      await vi.advanceTimersByTimeAsync(40)
      await nextTick()
      const activeB = wrapper
        .findAll('.syn-bg-overlay.is-active img')
        .find((image) => image.attributes('src') === '/b.webp')
      expect(activeB).toBeDefined()
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not clear a loaded new instance when an old same-URL instance errors', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      const oldA = wrapper.find('.syn-bg-overlay img').element
      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      await wrapper.setProps({
        background: { src: '/a.webp', kind: 'image' },
      } as never)
      await nextTick()
      const newA = wrapper
        .findAll('.syn-bg-overlay img')
        .filter((image) => image.attributes('src') === '/a.webp')
        .at(-1)!
      newA.element.dispatchEvent(new Event('load'))
      await nextTick()
      oldA.dispatchEvent(new Event('error'))
      await nextTick()
      await vi.advanceTimersByTimeAsync(80)
      await nextTick()
      const activeA = wrapper
        .findAll('.syn-bg-overlay.is-active img')
        .filter((image) => image.attributes('src') === '/a.webp')
      expect(activeA).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(
        wrapper
          .findAll('.syn-bg-overlay img')
          .filter((image) => image.attributes('src') === '/a.webp').length,
      ).toBe(1)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

})
