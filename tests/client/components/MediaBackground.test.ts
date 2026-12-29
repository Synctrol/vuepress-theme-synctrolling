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

  it('fades in the global background once its media is ready', async () => {
    const wrapper = mount(MediaBackground, {
      props: {
        background: { src: '/bg.webp', kind: 'image' },
        globalBackground: { src: '/bg.webp', kind: 'image' },
        scrollVeil: false,
      },
    })
    await nextTick()
    const layer = wrapper.find('.syn-bg-global')
    expect(layer.classes()).toContain('is-media-pending')
    await wrapper.find('.syn-bg-global img').trigger('load')
    await nextTick()
    expect(layer.classes()).not.toContain('is-media-pending')
    expect(layer.classes()).toContain('is-media-ready')
    wrapper.unmount()
  })

  it('pauses background video when the tab is hidden and resumes on return', async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    const hiddenDescriptor = Object.getOwnPropertyDescriptor(document, 'hidden')
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/bg.mp4', kind: 'video' },
          globalBackground: { src: '/bg.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      pause.mockClear()
      play.mockClear()
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
      expect(pause).toHaveBeenCalled()

      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: false,
      })
      document.dispatchEvent(new Event('visibilitychange'))
      expect(play).toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      if (hiddenDescriptor) {
        Object.defineProperty(document, 'hidden', hiddenDescriptor)
      } else {
        delete (document as { hidden?: boolean }).hidden
      }
      play.mockRestore()
      pause.mockRestore()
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

  it('positions the flush full-viewport overlay toward the hero center without resizing it', async () => {
    const hero = document.createElement('section')
    hero.className = 'syn-album-hero'
    Object.defineProperty(hero, 'getBoundingClientRect', {
      value: () => ({
        left: 0,
        top: 0,
        right: 1200,
        bottom: 900,
        width: 1200,
        height: 900,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    })
    document.body.appendChild(hero)
    const raf = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback: FrameRequestCallback) => {
        callback(0)
        return 1
      })
    try {
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: {
            src: '/backdrop.webp',
            kind: 'image',
            backdropCenter: [0.3, 0.6],
          },
          globalBackground: { src: '/global.webp', kind: 'image' },
          scrollVeil: true,
        },
      })
      const root = wrapper.find('.syn-media-background')
        .element as HTMLElement
      Object.defineProperty(root, 'getBoundingClientRect', {
        value: () => ({
          left: 0,
          top: 0,
          right: 1440,
          bottom: 900,
          width: 1440,
          height: 900,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }),
      })
      const layer = wrapper.find('.syn-bg-overlay').element as HTMLElement
      expect(layer.dataset.layoutReady).toBeUndefined()
      const image = wrapper.find('.syn-bg-overlay img')
        .element as HTMLImageElement
      Object.defineProperty(image, 'getBoundingClientRect', {
        configurable: true,
        value: () => ({
          left: -240,
          top: 0,
          right: 1440,
          bottom: 900,
          width: 1680,
          height: 900,
          x: -240,
          y: 0,
          toJSON: () => ({}),
        }),
      })
      Object.defineProperty(image, 'naturalWidth', { value: 1000 })
      Object.defineProperty(image, 'naturalHeight', { value: 1000 })
      await image.dispatchEvent(new Event('load'))
      await nextTick()

      expect(layer.dataset.layoutReady).toBe('true')
      expect(image.style.objectPosition).toMatch(
        /^50% 71\.5384615384615[34]%$/,
      )
      expect(image.style.width).toBe('')
      expect(image.style.height).toBe('')
      expect(image.style.left).toBe('')
      expect(image.style.top).toBe('')
      expect(image.style.transform).toBe('')
      const globalImage = wrapper.find('.syn-bg-global img')
        .element as HTMLImageElement
      expect(globalImage.style.left).toBe('')
      wrapper.unmount()
    } finally {
      raf.mockRestore()
      hero.remove()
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


  it('hydrates preloaded overlay images after mount so recovery can restore them', async () => {
    const complete = vi
      .spyOn(HTMLImageElement.prototype, 'complete', 'get')
      .mockReturnValue(true)
    const naturalWidth = vi
      .spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get')
      .mockReturnValue(120)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.webp', kind: 'image' },
          scrollVeil: false,
        },
      })
      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      const b = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')!
      b.element.dispatchEvent(new Event('error'))
      await nextTick()
      const active = wrapper.findAll('.syn-bg-overlay.is-active img')
      expect(active).toHaveLength(1)
      expect(active[0]!.attributes('src')).toBe('/a.webp')
      wrapper.unmount()
    } finally {
      complete.mockRestore()
      naturalWidth.mockRestore()
    }
  })

  it('hydrates failed overlay images after mount and falls back to the global video', async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const complete = vi
      .spyOn(HTMLImageElement.prototype, 'complete', 'get')
      .mockReturnValue(true)
    const naturalWidth = vi
      .spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get')
      .mockReturnValue(0)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/broken.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(0)
      expect(play).toHaveBeenCalled()
      expect(warn).toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      complete.mockRestore()
      naturalWidth.mockRestore()
      warn.mockRestore()
      play.mockRestore()
      pause.mockRestore()
    }
  })

  it('hydrates preloaded and failed overlay videos after mount', async () => {
    const readyState = vi
      .spyOn(HTMLMediaElement.prototype, 'readyState', 'get')
      .mockReturnValue(3)
    const error = vi
      .spyOn(HTMLMediaElement.prototype, 'error', 'get')
      .mockReturnValue(null)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await wrapper.setProps({
        background: { src: '/b.mp4', kind: 'video' },
      } as never)
      await nextTick()
      const b = wrapper
        .findAll('.syn-bg-overlay video')
        .find((video) => video.attributes('src') === '/b.mp4')!
      b.element.dispatchEvent(new Event('error'))
      await nextTick()
      const active = wrapper.findAll('.syn-bg-overlay.is-active video')
      expect(active).toHaveLength(1)
      expect(active[0]!.attributes('src')).toBe('/a.mp4')

      error.mockReturnValue(new Event('error') as never)
      const failedWrapper = mount(MediaBackground, {
        props: {
          background: { src: '/broken.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      expect(failedWrapper.findAll('.syn-bg-overlay')).toHaveLength(0)
      failedWrapper.unmount()
      wrapper.unmount()
    } finally {
      readyState.mockRestore()
      error.mockRestore()
    }
  })

  it('waits for a new overlay to load before pausing the global video', async () => {
    vi.useFakeTimers()
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      pause.mockClear()
      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(pause).not.toHaveBeenCalled()
      const b = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')!
      b.element.dispatchEvent(new Event('load'))
      await nextTick()
      expect(pause).toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      pause.mockRestore()
      play.mockRestore()
      vi.useRealTimers()
    }
  })

  it('pauses the global video when recovering to a previously loaded overlay', async () => {
    vi.useFakeTimers()
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      const a = wrapper.find('.syn-bg-overlay img').element
      a.dispatchEvent(new Event('load'))
      await nextTick()
      pause.mockClear()
      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      const b = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')!
      b.element.dispatchEvent(new Event('error'))
      await nextTick()
      expect(pause).toHaveBeenCalled()
      const active = wrapper.findAll('.syn-bg-overlay.is-active img')
      expect(active).toHaveLength(1)
      expect(active[0]!.attributes('src')).toBe('/a.webp')
      wrapper.unmount()
    } finally {
      pause.mockRestore()
      play.mockRestore()
      vi.useRealTimers()
    }
  })

})
