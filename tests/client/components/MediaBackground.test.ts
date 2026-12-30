import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import MediaBackground from '../../../src/client/components/MediaBackground.vue'

function dispatchTransitionEnd(element: Element, propertyName: string): void {
  const event = new Event('transitionend', { bubbles: true })
  Object.defineProperty(event, 'propertyName', { value: propertyName })
  element.dispatchEvent(event)
}

function mockMediaPlayback() {
  const pausedStates = new WeakMap<HTMLMediaElement, boolean>()
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockImplementation(function (this: HTMLMediaElement) {
      pausedStates.set(this, false)
      return Promise.resolve()
    })
  const pause = vi
    .spyOn(HTMLMediaElement.prototype, 'pause')
    .mockImplementation(function (this: HTMLMediaElement) {
      pausedStates.set(this, true)
    })
  const paused = vi
    .spyOn(HTMLMediaElement.prototype, 'paused', 'get')
    .mockImplementation(function (this: HTMLMediaElement) {
      return pausedStates.get(this) ?? true
    })
  return {
    play,
    pause,
    setPaused(element: HTMLMediaElement, value: boolean): void {
      pausedStates.set(element, value)
    },
    restore(): void {
      play.mockRestore()
      pause.mockRestore()
      paused.mockRestore()
    },
  }
}

describe('MediaBackground', () => {
  let readyStateSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    readyStateSpy = vi
      .spyOn(document, 'readyState', 'get')
      .mockReturnValue('complete')
  })

  afterEach(() => {
    readyStateSpy.mockRestore()
    delete (navigator as Navigator & { connection?: unknown }).connection
  })

  it('waits for document load before starting background video playback', async () => {
    readyStateSpy.mockReturnValue('interactive')
    const media = mockMediaPlayback()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(video.getAttribute('preload')).toBe('none')
      expect(video.hasAttribute('autoplay')).toBe(false)
      expect(media.play).not.toHaveBeenCalled()
      expect(video.paused).toBe(true)

      window.dispatchEvent(new Event('load'))
      await nextTick()
      expect(media.play.mock.instances).toContain(video)
      expect(video.paused).toBe(false)
      wrapper.unmount()
    } finally {
      media.restore()
    }
  })

  it('keeps background video on the LQIP poster while the connection is constrained', async () => {
    const media = mockMediaPlayback()
    const listeners = new Set<() => void>()
    const connection = {
      saveData: false,
      effectiveType: '3g',
      downlink: 0.5,
      rtt: 350,
      addEventListener: (_type: 'change', listener: () => void) => {
        listeners.add(listener)
      },
      removeEventListener: (_type: 'change', listener: () => void) => {
        listeners.delete(listener)
      },
    }
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: connection,
    })
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: {
            src: '/global.mp4',
            kind: 'video',
            lqip: 'data:image/webp;base64,AAAA',
          },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(video.getAttribute('preload')).toBe('none')
      expect(media.play).not.toHaveBeenCalled()
      expect(wrapper.find('.syn-bg-poster').exists()).toBe(true)

      connection.effectiveType = '4g'
      connection.downlink = 10
      connection.rtt = 50
      for (const listener of listeners) listener()
      await nextTick()
      expect(media.play.mock.instances).toContain(video)
      expect(video.paused).toBe(false)

      connection.saveData = true
      for (const listener of listeners) listener()
      await nextTick()
      expect(media.pause.mock.instances).toContain(video)
      wrapper.unmount()
      expect(listeners.size).toBe(0)
    } finally {
      media.restore()
    }
  })

  it('plays the album video on direct album entry without playing global in background', async () => {
    const media = mockMediaPlayback()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/backdrop.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: true,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      const overlayVideo = wrapper.find('.syn-bg-overlay video')
        .element as HTMLVideoElement
      expect(globalVideo.hasAttribute('autoplay')).toBe(false)
      expect(globalVideo.getAttribute('preload')).toBe('none')
      expect(overlayVideo.hasAttribute('autoplay')).toBe(false)
      expect(overlayVideo.getAttribute('preload')).toBe('none')
      expect(globalVideo.paused).toBe(true)
      expect(media.play.mock.instances).not.toContain(globalVideo)
      expect(media.play.mock.instances).toContain(overlayVideo)
      expect(overlayVideo.paused).toBe(false)

      media.play.mockClear()
      media.pause.mockClear()
      await wrapper.find('.syn-bg-overlay video').trigger('error')
      await nextTick()
      expect(wrapper.find('.syn-bg-overlay').exists()).toBe(false)
      expect(media.play.mock.instances).toContain(globalVideo)
      expect(globalVideo.paused).toBe(false)
      expect(media.pause.mock.instances).toContain(overlayVideo)
      wrapper.unmount()
    } finally {
      media.restore()
    }
  })

  it('keeps global playing during the incoming fade, then pauses and resumes on return', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(media.play.mock.instances).toContain(globalVideo)
      expect(globalVideo.paused).toBe(false)
      globalVideo.currentTime = 37.5

      media.play.mockClear()
      media.pause.mockClear()
      await wrapper.setProps({
        background: {
          src: '/album.mp4',
          kind: 'video',
          lqip: 'data:image/webp;base64,AAAA',
        },
      } as never)
      await nextTick()
      // The new backdrop video starts immediately while the still-visible
      // global video keeps playing through the transition.
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(1)
      const firstOverlayVideo = wrapper.find('.syn-bg-overlay video')
        .element as HTMLVideoElement
      expect(firstOverlayVideo.paused).toBe(false)
      await wrapper.find('.syn-bg-overlay .syn-bg-poster').trigger('load')
      expect(globalVideo.paused).toBe(false)
      expect(media.pause.mock.instances).not.toContain(globalVideo)
      await vi.advanceTimersByTimeAsync(700)
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      expect(firstOverlayVideo.paused).toBe(false)

      // Pause only once the independent backdrop has finished taking over.
      await vi.advanceTimersByTimeAsync(60)
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      expect(media.pause.mock.instances).toContain(globalVideo)
      expect(media.play.mock.instances).not.toContain(globalVideo)
      expect(firstOverlayVideo.paused).toBe(false)

      // Switching between independent backdrops keeps global paused.
      await wrapper.setProps({
        background: { src: '/album-2.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      const secondOverlayVideo = wrapper
        .findAll('.syn-bg-overlay video')
        .at(-1)!
        .element as HTMLVideoElement
      expect(secondOverlayVideo.paused).toBe(false)
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      expect(secondOverlayVideo.paused).toBe(false)

      media.play.mockClear()
      media.pause.mockClear()
      await wrapper.setProps({
        background: { src: '/global.mp4', kind: 'video' },
      } as never)
      await nextTick()
      expect(media.play.mock.instances).toContain(globalVideo)
      expect(globalVideo.paused).toBe(false)
      expect(globalVideo.currentTime).toBe(37.5)
      expect(wrapper.find('.syn-bg-global video').element).toBe(globalVideo)
      expect(secondOverlayVideo.paused).toBe(false)

      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(secondOverlayVideo.paused).toBe(true)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('keeps global playing when an incoming overlay fails during its transition', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(globalVideo.paused).toBe(false)
      media.pause.mockClear()
      await wrapper.setProps({
        background: { src: '/broken.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await wrapper.find('.syn-bg-overlay video').trigger('error')
      await nextTick()
      expect(wrapper.find('.syn-bg-overlay').exists()).toBe(false)
      expect(globalVideo.paused).toBe(false)
      expect(media.pause.mock.instances).not.toContain(globalVideo)
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('keeps global playing until a slow high-resolution backdrop is actually visible', async () => {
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
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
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
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(globalVideo.paused).toBe(false)

      await wrapper.setProps({
        background: { src: '/slow.webp', kind: 'image' },
      } as never)
      await nextTick()
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      // Outer fade is done, but there is no poster and no positioned media.
      expect(globalVideo.paused).toBe(false)

      const image = wrapper.find('.syn-bg-overlay img.syn-bg-media')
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
      image.dispatchEvent(new Event('load'))
      await nextTick()
      const layer = wrapper.find('.syn-bg-overlay').element as HTMLElement
      expect(layer.dataset.layoutReady).toBe('true')
      // High-resolution media is fading in and does not own the stage yet.
      expect(globalVideo.paused).toBe(false)
      await vi.advanceTimersByTimeAsync(200)
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      await vi.advanceTimersByTimeAsync(200)
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
      raf.mockRestore()
      hero.remove()
    }
  })

  it('ignores transitionend until video first frame is loaded and only accepts opacity', async () => {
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
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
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
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      await wrapper.setProps({
        background: { src: '/slow.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      const overlayVideo = wrapper.find('.syn-bg-overlay video')
        .element as HTMLVideoElement
      Object.defineProperty(overlayVideo, 'getBoundingClientRect', {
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
      Object.defineProperty(overlayVideo, 'videoWidth', {
        configurable: true,
        value: 1920,
      })
      Object.defineProperty(overlayVideo, 'videoHeight', {
        configurable: true,
        value: 1080,
      })
      overlayVideo.dispatchEvent(new Event('loadedmetadata'))
      await vi.advanceTimersByTimeAsync(20)
      await nextTick()
      const layer = wrapper.find('.syn-bg-overlay').element as HTMLElement
      expect(layer.dataset.layoutReady).toBe('true')
      // Metadata gives dimensions/layout but no playable frame yet.
      dispatchTransitionEnd(overlayVideo, 'opacity')
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      expect(media.pause.mock.instances).not.toContain(globalVideo)

      overlayVideo.dispatchEvent(new Event('loadeddata'))
      await nextTick()
      dispatchTransitionEnd(overlayVideo, 'transform')
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      dispatchTransitionEnd(overlayVideo, 'opacity')
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
      raf.mockRestore()
      hero.remove()
    }
  })

  it('resets poster readiness when the same backdrop source drops its LQIP', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      await wrapper.setProps({
        background: {
          src: '/album.mp4',
          kind: 'video',
          lqip: 'data:image/webp;base64,AAAA',
        },
      } as never)
      await nextTick()
      await wrapper.find('.syn-bg-overlay .syn-bg-poster').trigger('load')
      await wrapper.setProps({
        background: { src: '/album.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(wrapper.find('.syn-bg-overlay .syn-bg-poster').exists()).toBe(false)
      expect(globalVideo.paused).toBe(false)
      expect(media.pause.mock.instances).not.toContain(globalVideo)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('recovers a previous backdrop whose poster is ready before high-res media loads', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      await wrapper.setProps({
        background: {
          src: '/a.webp',
          kind: 'image',
          lqip: 'data:image/webp;base64,AAAA',
        },
      } as never)
      await nextTick()
      await wrapper.find('.syn-bg-overlay .syn-bg-poster').trigger('load')
      await vi.advanceTimersByTimeAsync(760)
      await nextTick()
      expect(globalVideo.paused).toBe(true)

      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      const bImage = wrapper
        .findAll('.syn-bg-overlay img.syn-bg-media')
        .find((image) => image.attributes('src') === '/b.webp')!
      bImage.element.dispatchEvent(new Event('error'))
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(1)
      expect(
        wrapper.find('.syn-bg-overlay img.syn-bg-media').attributes('src'),
      ).toBe('/a.webp')
      expect(globalVideo.paused).toBe(true)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('keeps global playing when recovering a previous overlay that has not taken over', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(globalVideo.paused).toBe(false)

      await wrapper.setProps({
        background: {
          src: '/a.webp',
          kind: 'image',
          lqip: 'data:image/webp;base64,AAAA',
        },
      } as never)
      await nextTick()
      const aImage = wrapper.find('.syn-bg-overlay img.syn-bg-media')
        .element as HTMLImageElement
      aImage.dispatchEvent(new Event('load'))
      await nextTick()
      await vi.advanceTimersByTimeAsync(100)
      await nextTick()
      // A is loaded, but it has neither a loaded poster nor layout yet.
      expect(globalVideo.paused).toBe(false)

      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      const bImage = wrapper
        .findAll('.syn-bg-overlay img.syn-bg-media')
        .find((image) => image.attributes('src') === '/b.webp')!
      bImage.element.dispatchEvent(new Event('error'))
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(1)
      expect(
        wrapper.find('.syn-bg-overlay img.syn-bg-media').attributes('src'),
      ).toBe('/a.webp')
      expect(globalVideo.paused).toBe(false)
      expect(media.pause.mock.instances).not.toContain(globalVideo)

      await wrapper.find('.syn-bg-overlay .syn-bg-poster').trigger('load')
      await vi.advanceTimersByTimeAsync(700)
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      await vi.advanceTimersByTimeAsync(60)
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('cancels old takeover timers when navigating global → A → global or A → B', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement

      await wrapper.setProps({
        background: {
          src: '/a.mp4',
          kind: 'video',
          lqip: 'data:image/webp;base64,AAAA',
        },
      } as never)
      await nextTick()
      await wrapper.find('.syn-bg-overlay .syn-bg-poster').trigger('load')
      await vi.advanceTimersByTimeAsync(100)
      await wrapper.setProps({
        background: { src: '/global.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      expect(wrapper.find('.syn-bg-overlay').exists()).toBe(false)

      await wrapper.setProps({
        background: {
          src: '/a.mp4',
          kind: 'video',
          lqip: 'data:image/webp;base64,AAAA',
        },
      } as never)
      await nextTick()
      await wrapper.find('.syn-bg-overlay .syn-bg-poster').trigger('load')
      await vi.advanceTimersByTimeAsync(100)
      await wrapper.setProps({
        background: {
          src: '/b.mp4',
          kind: 'video',
          lqip: 'data:image/webp;base64,BBBB',
        },
      } as never)
      await nextTick()
      const bPoster = wrapper
        .findAll('.syn-bg-overlay .syn-bg-poster')
        .at(-1)!
      await bPoster.trigger('load')
      await vi.advanceTimersByTimeAsync(660)
      await nextTick()
      expect(globalVideo.paused).toBe(false)
      await vi.advanceTimersByTimeAsync(120)
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('finishes takeover immediately when reduced-motion turns on during entry', async () => {
    const media = mockMediaPlayback()
    let changeHandler: ((event: MediaQueryListEvent) => void) | undefined
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      addEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => {
        changeHandler = listener
      },
      removeEventListener: () => {},
    } as never)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      await wrapper.setProps({
        background: {
          src: '/album.webp',
          kind: 'image',
          lqip: 'data:image/webp;base64,AAAA',
        },
      } as never)
      await nextTick()
      await wrapper.find('.syn-bg-overlay .syn-bg-poster').trigger('load')
      expect(globalVideo.paused).toBe(false)
      changeHandler?.({ matches: true } as MediaQueryListEvent)
      expect(globalVideo.paused).toBe(true)
      wrapper.unmount()
    } finally {
      matchMedia.mockRestore()
      media.restore()
    }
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
      await nextTick()
      staleImage.dispatchEvent(new Event('error'))
      await nextTick()
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      const layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(1)
      expect(layers[0]!.classes()).toContain('is-active')
      expect(layers[0]!.find('img').attributes('src')).toBe('/b.webp')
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

  it('renders LQIP posters for the global background and album backdrop', async () => {
    const lqip = 'data:image/webp;base64,AAAA'
    const wrapper = mount(MediaBackground, {
      props: {
        background: { src: '/backdrop.webp', kind: 'image', lqip },
        globalBackground: { src: '/global.webp', kind: 'image', lqip },
        scrollVeil: false,
      },
    })
    expect(
      wrapper.find('.syn-bg-global .syn-bg-poster').attributes('src'),
    ).toBe(lqip)
    expect(
      wrapper.find('.syn-bg-overlay .syn-bg-poster').attributes('src'),
    ).toBe(lqip)
    await wrapper.find('.syn-bg-global img.syn-bg-media').trigger('load')
    await flushPromises()
    expect(wrapper.find('.syn-bg-global').classes()).toContain('is-media-ready')
    await wrapper.find('.syn-bg-overlay img.syn-bg-media').trigger('load')
    await flushPromises()
    expect(wrapper.find('.syn-bg-overlay').classes()).toContain('is-media-ready')
    wrapper.unmount()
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
    await flushPromises()
    await nextTick()
    expect(layer.classes()).not.toContain('is-media-pending')
    expect(layer.classes()).toContain('is-media-ready')
    wrapper.unmount()
  })

  it('waits for backdrop image decode before fading in', async () => {
    const pending: Array<() => void> = []
    const decode = vi
      .spyOn(HTMLImageElement.prototype, 'decode')
      .mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            pending.push(resolve)
          }),
      )
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/backdrop.webp', kind: 'image' },
          globalBackground: { src: '/global.webp', kind: 'image' },
          scrollVeil: false,
        },
      })
      const overlay = wrapper.find('.syn-bg-overlay')
      const overlayImage = wrapper.find('.syn-bg-overlay img.syn-bg-media')
      await overlayImage.trigger('load')
      expect(decode).toHaveBeenCalledTimes(1)
      expect(overlay.classes()).not.toContain('is-media-ready')

      pending.shift()?.()
      await flushPromises()
      expect(overlay.classes()).toContain('is-media-ready')
      wrapper.unmount()
    } finally {
      decode.mockRestore()
    }
  })

  it('waits for global background decode before fading in', async () => {
    const pending: Array<() => void> = []
    const decode = vi
      .spyOn(HTMLImageElement.prototype, 'decode')
      .mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            pending.push(resolve)
          }),
      )
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.webp', kind: 'image' },
          globalBackground: { src: '/global.webp', kind: 'image' },
          scrollVeil: false,
        },
      })
      const globalLayer = wrapper.find('.syn-bg-global')
      await wrapper.find('.syn-bg-global img.syn-bg-media').trigger('load')
      expect(decode).toHaveBeenCalledTimes(1)
      expect(globalLayer.classes()).toContain('is-media-pending')
      expect(globalLayer.classes()).not.toContain('is-media-ready')

      pending.shift()?.()
      await flushPromises()
      expect(globalLayer.classes()).not.toContain('is-media-pending')
      expect(globalLayer.classes()).toContain('is-media-ready')
      wrapper.unmount()
    } finally {
      decode.mockRestore()
    }
  })

  it('does not override playback ownership on tab visibility changes', async () => {
    const media = mockMediaPlayback()
    const hiddenDescriptor = Object.getOwnPropertyDescriptor(document, 'hidden')
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/bg.mp4', kind: 'video' },
          globalBackground: { src: '/bg.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('video.syn-bg-media')
        .element as HTMLVideoElement
      expect(video.paused).toBe(false)
      media.play.mockClear()
      media.pause.mockClear()
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
      expect(media.pause).not.toHaveBeenCalled()
      expect(video.paused).toBe(false)

      // Simulate a browser-initiated pause; visibility recovery may retry it.
      media.setPaused(video, true)
      media.play.mockClear()
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: false,
      })
      document.dispatchEvent(new Event('visibilitychange'))
      expect(media.play).toHaveBeenCalled()
      expect(video.paused).toBe(false)
      expect(media.pause).not.toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      if (hiddenDescriptor) {
        Object.defineProperty(document, 'hidden', hiddenDescriptor)
      } else {
        delete (document as { hidden?: boolean }).hidden
      }
      media.restore()
    }
  })

  it('keeps playback ownership when prefers-reduced-motion is enabled', async () => {
    const media = mockMediaPlayback()
    let changeHandler: ((event: MediaQueryListEvent) => void) | undefined
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        changeHandler = listener
      },
      removeEventListener: () => {},
    } as never)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/bg.mp4', kind: 'video' },
          globalBackground: { src: '/bg.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('video.syn-bg-media')
        .element as HTMLVideoElement
      expect(video.hasAttribute('autoplay')).toBe(false)
      expect(video.paused).toBe(false)
      expect(media.play.mock.instances).toContain(video)
      expect(media.pause).not.toHaveBeenCalled()
      media.play.mockClear()
      changeHandler?.({ matches: true } as MediaQueryListEvent)
      expect(video.paused).toBe(false)
      expect(media.pause).not.toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      matchMedia.mockRestore()
      media.restore()
    }
  })

  it('pauses a leaving overlay video only after its leave transition finishes', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      await wrapper.setProps({
        background: { src: '/album.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await nextTick()
      const overlayVideo = wrapper.find('.syn-bg-overlay video')
        .element as HTMLVideoElement
      expect(overlayVideo.paused).toBe(false)
      media.pause.mockClear()
      await wrapper.setProps({
        background: { src: '/global.mp4', kind: 'video' },
      } as never)
      await nextTick()
      expect(overlayVideo.paused).toBe(false)
      expect(media.pause.mock.instances).not.toContain(overlayVideo)
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(overlayVideo.paused).toBe(true)
      expect(media.pause.mock.instances).toContain(overlayVideo)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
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
      await flushPromises()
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

  it('keeps global video paused across independent backdrop changes and events', async () => {
    const media = mockMediaPlayback()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(globalVideo.paused).toBe(true)
      expect(media.play.mock.instances).not.toContain(globalVideo)

      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      await nextTick()
      const b = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')!
      b.element.dispatchEvent(new Event('load'))
      await nextTick()
      document.dispatchEvent(new Event('pointerdown'))
      document.dispatchEvent(new Event('visibilitychange'))
      expect(globalVideo.paused).toBe(true)
      expect(media.play.mock.instances).not.toContain(globalVideo)
      wrapper.unmount()
    } finally {
      media.restore()
    }
  })

  it('recalculates backdrop layout when the registered hero mounts later', async () => {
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
          heroElement: null,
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
      image.dispatchEvent(new Event('load'))
      await nextTick()
      const layer = wrapper.find('.syn-bg-overlay').element as HTMLElement
      expect(layer.dataset.layoutReady).toBeUndefined()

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
      await wrapper.setProps({ heroElement: hero } as never)
      await nextTick()
      expect(layer.dataset.layoutReady).toBe('true')
      expect(image.style.objectPosition).toMatch(
        /^50% 71\.5384615384615[34]%$/,
      )

      await wrapper.setProps({ heroElement: null } as never)
      await nextTick()
      expect(layer.dataset.layoutReady).toBe('true')
      expect(image.style.objectPosition).toMatch(
        /^50% 71\.5384615384615[34]%$/,
      )
      wrapper.unmount()
    } finally {
      raf.mockRestore()
    }
  })

  it('retries playback after autoplay rejection and browser-initiated pause', async () => {
    const media = mockMediaPlayback()
    media.play.mockRejectedValueOnce(new Error('NotAllowedError'))
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: { src: '/bg.mp4', kind: 'video' },
          globalBackground: { src: '/bg.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('video.syn-bg-media')
        .element as HTMLVideoElement
      expect(media.play).toHaveBeenCalledTimes(1)
      await Promise.resolve()
      media.play.mockClear()
      media.pause.mockClear()
      document.dispatchEvent(new Event('pointerdown'))
      expect(media.play.mock.instances).toContain(video)
      expect(video.paused).toBe(false)
      expect(media.pause).not.toHaveBeenCalled()

      media.play.mockClear()
      media.setPaused(video, true)
      video.dispatchEvent(new Event('pause'))
      expect(media.play).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(60)
      expect(media.play.mock.instances).toContain(video)
      expect(video.paused).toBe(false)
      expect(media.pause).not.toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('limits repeated passive-pause retries until a new interaction', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: { src: '/bg.mp4', kind: 'video' },
          globalBackground: { src: '/bg.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('video.syn-bg-media')
        .element as HTMLVideoElement
      expect(video.paused).toBe(false)
      media.play.mockClear()
      media.pause.mockClear()
      media.setPaused(video, true)
      video.dispatchEvent(new Event('pause'))
      await vi.advanceTimersByTimeAsync(60)
      expect(media.play).toHaveBeenCalledTimes(1)
      expect(video.paused).toBe(false)
      media.play.mockClear()
      for (let index = 0; index < 4; index += 1) {
        media.setPaused(video, true)
        video.dispatchEvent(new Event('pause'))
        await vi.advanceTimersByTimeAsync(60)
      }
      expect(media.play).not.toHaveBeenCalled()
      expect(media.pause).not.toHaveBeenCalled()

      document.dispatchEvent(new Event('pointerdown'))
      expect(media.play.mock.instances).toContain(video)
      expect(video.paused).toBe(false)
      media.play.mockClear()
      media.setPaused(video, true)
      video.dispatchEvent(new Event('pause'))
      await vi.advanceTimersByTimeAsync(60)
      expect(media.play.mock.instances).toContain(video)
      expect(media.play).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('clears playPending after a delayed play promise resolves despite extra reconciles', async () => {
    const media = mockMediaPlayback()
    let resolvePlay!: () => void
    const deferred = new Promise<void>((resolve) => {
      resolvePlay = resolve
    })
    media.play.mockImplementationOnce(function (this: HTMLMediaElement) {
      media.setPaused(this, false)
      return deferred
    })
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/bg.mp4', kind: 'video' },
          globalBackground: { src: '/bg.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('video.syn-bg-media')
        .element as HTMLVideoElement
      expect(media.play).toHaveBeenCalledTimes(1)
      await wrapper.find('video.syn-bg-media').trigger('canplay')
      expect(media.play).toHaveBeenCalledTimes(1)
      resolvePlay()
      await Promise.resolve()
      await Promise.resolve()

      media.play.mockClear()
      media.setPaused(video, true)
      video.dispatchEvent(new Event('pause'))
      await vi.advanceTimersByTimeAsync(60)
      expect(media.play.mock.instances).toContain(video)
      expect(video.paused).toBe(false)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('clears playPending after a delayed play rejection and retries on user gesture', async () => {
    const media = mockMediaPlayback()
    let rejectPlay!: (error: Error) => void
    const deferred = new Promise<void>((_resolve, reject) => {
      rejectPlay = reject
    })
    media.play.mockImplementationOnce(function (this: HTMLMediaElement) {
      media.setPaused(this, true)
      return deferred
    })
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/bg.mp4', kind: 'video' },
          globalBackground: { src: '/bg.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const video = wrapper.find('video.syn-bg-media')
        .element as HTMLVideoElement
      expect(media.play).toHaveBeenCalledTimes(1)
      await wrapper.find('video.syn-bg-media').trigger('canplay')
      expect(media.play).toHaveBeenCalledTimes(1)
      rejectPlay(new Error('NotAllowedError'))
      await Promise.resolve()
      await Promise.resolve()

      media.play.mockClear()
      document.dispatchEvent(new Event('pointerdown'))
      expect(media.play.mock.instances).toContain(video)
      expect(video.paused).toBe(false)
      wrapper.unmount()
    } finally {
      media.restore()
    }
  })

  it('keeps at most one old overlay layer during rapid video backdrop navigation', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      for (let index = 0; index < 6; index += 1) {
        await wrapper.setProps({
          background: {
            src: `/album-${index}.mp4`,
            kind: 'video',
            lqip: 'data:image/webp;base64,AAAA',
          },
        } as never)
        await nextTick()
        await nextTick()
        expect(wrapper.findAll('.syn-bg-overlay').length).toBeLessThanOrEqual(2)
        expect(
          wrapper.findAll('video.syn-bg-media').length,
        ).toBeLessThanOrEqual(3)
        await vi.advanceTimersByTimeAsync(50)
      }
      const finalPoster = wrapper
        .findAll('.syn-bg-overlay .syn-bg-poster')
        .at(-1)!
      await finalPoster.trigger('load')
      await vi.advanceTimersByTimeAsync(800)
      await nextTick()
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(1)
      const videos = wrapper.findAll('video.syn-bg-media')
      expect(videos).toHaveLength(2)
      expect(
        wrapper.find('.syn-bg-overlay video').element as HTMLVideoElement,
      ).toHaveProperty('paused', false)
      expect(
        wrapper.find('.syn-bg-global video').element as HTMLVideoElement,
      ).toHaveProperty('paused', true)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      media.restore()
    }
  })

  it('keeps the last loaded overlay over an unready intermediate layer', async () => {
    const media = mockMediaPlayback()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const aImage = wrapper.find('.syn-bg-overlay img.syn-bg-media')
        .element as HTMLImageElement
      aImage.dispatchEvent(new Event('load'))
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      expect(globalVideo.paused).toBe(true)

      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      // B has not loaded. Navigate immediately to C.
      await wrapper.setProps({
        background: { src: '/c.webp', kind: 'image' },
      } as never)
      await nextTick()
      let layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(2)
      expect(
        layers.some((layer) =>
          layer.find('img[src="/a.webp"]').exists(),
        ),
      ).toBe(true)
      expect(
        layers.some((layer) =>
          layer.find('img[src="/b.webp"]').exists(),
        ),
      ).toBe(false)

      const cImage = wrapper
        .findAll('.syn-bg-overlay img.syn-bg-media')
        .find((image) => image.attributes('src') === '/c.webp')!
      cImage.element.dispatchEvent(new Event('error'))
      await nextTick()
      layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(1)
      const active = wrapper.findAll('.syn-bg-overlay.is-active img')
      expect(active).toHaveLength(1)
      expect(active[0]!.attributes('src')).toBe('/a.webp')
      expect(globalVideo.paused).toBe(true)
      expect(media.play.mock.instances).not.toContain(globalVideo)
      wrapper.unmount()
    } finally {
      media.restore()
    }
  })

  it('releases removed overlay video playback state and retry timers', async () => {
    const media = mockMediaPlayback()
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as never)
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      await wrapper.setProps({
        background: { src: '/a.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await nextTick()
      const video = wrapper.find('.syn-bg-overlay video')
        .element as HTMLVideoElement
      expect(video.paused).toBe(false)
      media.play.mockClear()
      media.setPaused(video, true)
      video.dispatchEvent(new Event('pause'))
      await wrapper.setProps({
        background: { src: '/b.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await nextTick()
      await vi.advanceTimersByTimeAsync(80)
      expect(media.play.mock.instances).not.toContain(video)
      expect(wrapper.findAll('.syn-bg-overlay')).toHaveLength(1)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      matchMedia.mockRestore()
      media.restore()
    }
  })

  it('attempts to play a newly inserted overlay video', async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/global.mp4', kind: 'video' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      play.mockClear()
      await wrapper.setProps({
        background: { src: '/album.mp4', kind: 'video' },
      } as never)
      await nextTick()
      await nextTick()
      const overlayVideo = wrapper.find('.syn-bg-overlay video').element
      expect(play.mock.instances).toContain(overlayVideo)
      wrapper.unmount()
    } finally {
      play.mockRestore()
    }
  })

  it('keeps a leaving overlay layout and poster state when the hero unregisters', async () => {
    const raf = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback: FrameRequestCallback) => {
        callback(0)
        return 1
      })
    try {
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
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: {
            src: '/a.webp',
            kind: 'image',
            backdropCenter: [0.3, 0.6],
            lqip: 'data:image/webp;base64,AAAA',
          },
          globalBackground: { src: '/global.webp', kind: 'image' },
          heroElement: hero,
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
      const image = wrapper.find('.syn-bg-overlay img.syn-bg-media')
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
      image.dispatchEvent(new Event('load'))
      await nextTick()
      const oldLayer = wrapper.find('.syn-bg-overlay').element as HTMLElement
      expect(oldLayer.dataset.layoutReady).toBe('true')

      await wrapper.setProps({
        background: {
          src: '/b.webp',
          kind: 'image',
          lqip: 'data:image/webp;base64,BBBB',
        },
        heroElement: null,
      } as never)
      await nextTick()
      const layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(2)
      const leaving = layers[0]!
      const entering = layers[1]!
      expect(leaving.classes()).toContain('is-leaving')
      expect(leaving.classes()).toContain('is-media-ready')
      expect((leaving.element as HTMLElement).dataset.layoutReady).toBe('true')
      expect((entering.element as HTMLElement).dataset.layoutReady).toBeUndefined()
      wrapper.unmount()
    } finally {
      raf.mockRestore()
    }
  })

  it('keeps the outgoing album layout mode while fading out and after failure recovery', async () => {
    const raf = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback: FrameRequestCallback) => {
        callback(0)
        return 1
      })
    const hero = document.createElement('section')
    hero.className = 'syn-album-hero'
    document.body.append(hero)
    try {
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
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: { src: '/album.webp', kind: 'image' },
          globalBackground: { src: '/global.webp', kind: 'image' },
          albumBackdrop: true,
          heroElement: hero,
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
      const albumImage = wrapper.find('.syn-bg-overlay img.syn-bg-media')
        .element as HTMLImageElement
      Object.defineProperty(albumImage, 'getBoundingClientRect', {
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
      Object.defineProperty(albumImage, 'naturalWidth', { value: 1000 })
      Object.defineProperty(albumImage, 'naturalHeight', { value: 1000 })
      albumImage.dispatchEvent(new Event('load'))
      await nextTick()
      await nextTick()
      let layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(1)
      expect(layers[0]!.classes()).not.toContain('is-viewport-backdrop')
      expect((layers[0]!.element as HTMLElement).dataset.layoutReady).toBe('true')

      await wrapper.setProps({
        background: { src: '/news.webp', kind: 'image' },
        albumBackdrop: false,
        heroElement: null,
      } as never)
      await nextTick()
      layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(2)
      expect(layers[0]!.classes()).toContain('is-leaving')
      expect(layers[0]!.classes()).not.toContain('is-viewport-backdrop')
      expect(layers[1]!.classes()).toContain('is-viewport-backdrop')
      const newsImage = layers[1]!.find('img.syn-bg-media')
        .element as HTMLImageElement
      Object.defineProperty(newsImage, 'getBoundingClientRect', {
        configurable: true,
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
      Object.defineProperty(newsImage, 'naturalWidth', { value: 1000 })
      Object.defineProperty(newsImage, 'naturalHeight', { value: 1000 })
      newsImage.dispatchEvent(new Event('load'))
      await nextTick()
      await nextTick()
      expect(
        ((wrapper.findAll('.syn-bg-overlay')[1]!.element as HTMLElement).dataset
          .layoutReady),
      ).toBe('true')

      newsImage.dispatchEvent(new Event('error'))
      await nextTick()
      layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(1)
      expect(layers[0]!.classes()).toContain('is-active')
      expect(layers[0]!.classes()).not.toContain('is-viewport-backdrop')
      expect((layers[0]!.element as HTMLElement).dataset.layoutReady).toBe(
        'true',
      )
      wrapper.unmount()
    } finally {
      raf.mockRestore()
      hero.remove()
    }
  })

  it('keeps the outgoing viewport layout mode while fading into an album', async () => {
    const raf = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback: FrameRequestCallback) => {
        callback(0)
        return 1
      })
    const hero = document.createElement('section')
    hero.className = 'syn-album-hero'
    document.body.append(hero)
    try {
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
      const wrapper = mount(MediaBackground, {
        attachTo: document.body,
        props: {
          background: { src: '/news.webp', kind: 'image' },
          globalBackground: { src: '/global.webp', kind: 'image' },
          albumBackdrop: false,
          heroElement: null,
          scrollVeil: false,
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
      const layers = wrapper.findAll('.syn-bg-overlay')
      expect(layers).toHaveLength(1)
      expect(layers[0]!.classes()).toContain('is-viewport-backdrop')
      const newsImage = layers[0]!.find('img.syn-bg-media')
        .element as HTMLImageElement
      Object.defineProperty(newsImage, 'getBoundingClientRect', {
        configurable: true,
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
      Object.defineProperty(newsImage, 'naturalWidth', { value: 1000 })
      Object.defineProperty(newsImage, 'naturalHeight', { value: 1000 })
      newsImage.dispatchEvent(new Event('load'))
      await nextTick()
      await nextTick()

      await wrapper.setProps({
        background: { src: '/album.webp', kind: 'image' },
        albumBackdrop: true,
        heroElement: hero,
      } as never)
      await nextTick()
      const nextLayers = wrapper.findAll('.syn-bg-overlay')
      expect(nextLayers).toHaveLength(2)
      expect(nextLayers[0]!.classes()).toContain('is-leaving')
      expect(nextLayers[0]!.classes()).toContain('is-viewport-backdrop')
      expect(nextLayers[1]!.classes()).not.toContain('is-viewport-backdrop')
      wrapper.unmount()
    } finally {
      raf.mockRestore()
      hero.remove()
    }
  })

  it('keeps global video paused when recovering to a previously loaded overlay', async () => {
    const media = mockMediaPlayback()
    vi.useFakeTimers()
    try {
      const wrapper = mount(MediaBackground, {
        props: {
          background: { src: '/a.webp', kind: 'image' },
          globalBackground: { src: '/global.mp4', kind: 'video' },
          scrollVeil: false,
        },
      })
      await nextTick()
      const globalVideo = wrapper.find('.syn-bg-global video')
        .element as HTMLVideoElement
      const a = wrapper.find('.syn-bg-overlay img').element
      a.dispatchEvent(new Event('load'))
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      expect(media.play.mock.instances).not.toContain(globalVideo)

      await wrapper.setProps({
        background: { src: '/b.webp', kind: 'image' },
      } as never)
      await nextTick()
      const b = wrapper
        .findAll('.syn-bg-overlay img')
        .find((image) => image.attributes('src') === '/b.webp')!
      b.element.dispatchEvent(new Event('error'))
      await nextTick()
      expect(globalVideo.paused).toBe(true)
      expect(media.play.mock.instances).not.toContain(globalVideo)
      const active = wrapper.findAll('.syn-bg-overlay.is-active img')
      expect(active).toHaveLength(1)
      expect(active[0]!.attributes('src')).toBe('/a.webp')
      wrapper.unmount()
    } finally {
      media.restore()
      vi.useRealTimers()
    }
  })

})
