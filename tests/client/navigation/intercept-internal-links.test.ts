import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  installInternalLinkInterception,
  resolveRoutePathFromHref,
  shouldInterceptClick,
} from '../../../src/client/navigation/intercept-internal-links'
import {
  clearRouteClickOrigin,
  takeRouteClickOrigin,
} from '../../../src/client/navigation/route-click-origin'

afterEach(() => {
  clearRouteClickOrigin()
})

function clickAnchor(anchor: HTMLAnchorElement): MouseEvent {
  document.body.appendChild(anchor)
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    button: 0,
  })
  anchor.dispatchEvent(event)
  anchor.remove()
  return event
}

describe('internal link interception', () => {
  it('only resolves links under the configured base', () => {
    expect(resolveRoutePathFromHref('/docs/about/', '/docs/')).toBe('/about/')
    expect(resolveRoutePathFromHref('/about/', '/docs/')).toBeNull()
    expect(
      resolveRoutePathFromHref('/docs/releases/x/?a=1#top', '/docs/'),
    ).toBe('/releases/x/?a=1#top')
    expect(resolveRoutePathFromHref('/assets/a.pdf', '/')).toBe('/assets/a.pdf')
    expect(resolveRoutePathFromHref('https://example.com/a', '/')).toBeNull()
  })

  it('does not intercept downloads, assets, unknown routes or outside-base paths', () => {
    const router = { push: vi.fn() }
    const uninstall = installInternalLinkInterception(
      router as never,
      '/docs/',
      { isKnownRoute: (path) => path === '/news/' || path === '/about/' },
    )
    try {
      const asset = document.createElement('a')
      asset.href = '/docs/assets/content/home/example.hash.pdf'
      expect(clickAnchor(asset).defaultPrevented).toBe(false)

      const download = document.createElement('a')
      download.href = '/docs/news/'
      download.setAttribute('download', '')
      expect(clickAnchor(download).defaultPrevented).toBe(false)

      const outside = document.createElement('a')
      outside.href = '/other/news/'
      expect(clickAnchor(outside).defaultPrevented).toBe(false)

      const unknown = document.createElement('a')
      unknown.href = '/docs/unknown/'
      expect(clickAnchor(unknown).defaultPrevented).toBe(false)

      const route = document.createElement('a')
      route.href = '/docs/news/'
      const event = clickAnchor(route)
      expect(event.defaultPrevented).toBe(true)

      const declared = document.createElement('a')
      declared.href = '/docs/foo/'
      declared.setAttribute('data-syn-route', '/about/')
      expect(clickAnchor(declared).defaultPrevented).toBe(true)
      expect(router.push).toHaveBeenCalledWith('/news/')
      expect(router.push).toHaveBeenCalledWith('/about/')
    } finally {
      uninstall()
    }

    const afterUninstall = document.createElement('a')
    afterUninstall.href = '/docs/news/'
    expect(clickAnchor(afterUninstall).defaultPrevented).toBe(false)
  })

  it('starts mouse link navigation on press and ignores hover/focus', () => {
    const router = { push: vi.fn(() => Promise.resolve()) }
    const uninstall = installInternalLinkInterception(
      router as never,
      '/',
      {
        isKnownRoute: (path) => path === '/news/' || path === '/about/',
      },
    )
    const pointerEvent = (
      type: string,
      pointerType: string,
      button = 0,
    ) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button,
      })
      Object.defineProperty(event, 'pointerType', { value: pointerType })
      return event
    }
    try {
      const news = document.createElement('a')
      news.href = '/news/'
      document.body.append(news)

      news.dispatchEvent(new Event('pointerover', { bubbles: true }))
      news.dispatchEvent(new Event('focusin', { bubbles: true }))
      expect(router.push).not.toHaveBeenCalled()

      const press = pointerEvent('pointerdown', 'mouse')
      news.dispatchEvent(press)
      expect(press.defaultPrevented).toBe(true)
      expect(router.push).toHaveBeenCalledTimes(1)
      expect(router.push).toHaveBeenCalledWith('/news/')

      const click = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
      })
      news.dispatchEvent(click)
      expect(click.defaultPrevented).toBe(true)
      expect(router.push).toHaveBeenCalledTimes(1)

      const touch = document.createElement('a')
      touch.href = '/about/'
      document.body.append(touch)
      const touchPress = pointerEvent('pointerdown', 'touch')
      touch.dispatchEvent(touchPress)
      expect(touchPress.defaultPrevented).toBe(false)
      expect(router.push).toHaveBeenCalledTimes(1)
      const touchClick = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
      })
      touch.dispatchEvent(touchClick)
      expect(touchClick.defaultPrevented).toBe(true)
      expect(router.push).toHaveBeenCalledTimes(2)
      expect(router.push).toHaveBeenLastCalledWith('/about/')

      news.remove()
      touch.remove()
    } finally {
      uninstall()
    }
  })

  it('records press and click coordinates for the route loader', () => {
    const router = { push: vi.fn(() => Promise.resolve()) }
    const uninstall = installInternalLinkInterception(router as never, '/', {
      isKnownRoute: () => true,
    })
    try {
      const news = document.createElement('a')
      news.href = '/news/'
      document.body.append(news)
      const press = new MouseEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: 120,
        clientY: 80,
      })
      Object.defineProperty(press, 'pointerType', { value: 'mouse' })
      news.dispatchEvent(press)
      expect(takeRouteClickOrigin()).toEqual({ x: 120, y: 80 })

      const touch = document.createElement('a')
      touch.href = '/about/'
      document.body.append(touch)
      const touchPress = new MouseEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: 10,
        clientY: 20,
      })
      Object.defineProperty(touchPress, 'pointerType', { value: 'touch' })
      touch.dispatchEvent(touchPress)
      expect(takeRouteClickOrigin()).toBeUndefined()

      const touchClick = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: 300,
        clientY: 210,
      })
      touch.dispatchEvent(touchClick)
      expect(takeRouteClickOrigin()).toEqual({ x: 300, y: 210 })

      const keyboard = document.createElement('a')
      keyboard.href = '/news/'
      keyboard.getBoundingClientRect = () =>
        ({
          left: 40,
          top: 50,
          width: 100,
          height: 40,
          right: 140,
          bottom: 90,
          x: 40,
          y: 50,
          toJSON: () => ({}),
        }) as DOMRect
      document.body.append(keyboard)
      keyboard.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          button: 0,
          detail: 0,
        }),
      )
      expect(takeRouteClickOrigin()).toEqual({ x: 90, y: 70 })

      news.remove()
      touch.remove()
      keyboard.remove()
    } finally {
      uninstall()
    }
  })

  it('keeps a newer click origin when an older route push rejects', async () => {
    let rejectFirst: ((error: Error) => void) | undefined
    let calls = 0
    const router = {
      push: vi.fn(() => {
        calls += 1
        if (calls === 1) {
          return new Promise<void>((_resolve, reject) => {
            rejectFirst = reject
          })
        }
        return Promise.resolve()
      }),
    }
    const uninstall = installInternalLinkInterception(router as never, '/', {
      isKnownRoute: () => true,
    })
    try {
      const first = document.createElement('a')
      first.href = '/news/'
      const second = document.createElement('a')
      second.href = '/about/'
      document.body.append(first, second)
      for (const [anchor, x, y] of [
        [first, 100, 100],
        [second, 300, 200],
      ] as const) {
        const press = new MouseEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: x,
          clientY: y,
        })
        Object.defineProperty(press, 'pointerType', { value: 'mouse' })
        anchor.dispatchEvent(press)
      }
      rejectFirst?.(new Error('old push failed'))
      await Promise.resolve()
      await Promise.resolve()
      expect(takeRouteClickOrigin()).toEqual({ x: 300, y: 200 })
      first.remove()
      second.remove()
    } finally {
      uninstall()
    }
  })

  it('does not leave rejected route pushes unhandled', async () => {
    const router = {
      push: vi.fn().mockRejectedValue(new Error('chunk failed')),
    }
    const uninstall = installInternalLinkInterception(router as never, '/', {
      isKnownRoute: () => true,
    })
    try {
      const anchor = document.createElement('a')
      anchor.href = '/news/'
      expect(clickAnchor(anchor).defaultPrevented).toBe(true)
      await Promise.resolve()
      await Promise.resolve()
      expect(router.push).toHaveBeenCalledWith('/news/')
    } finally {
      uninstall()
    }
  })

  it('does not throw on synchronous router push errors', () => {
    const router = {
      push: vi.fn(() => {
        throw new Error('invalid route')
      }),
    }
    const uninstall = installInternalLinkInterception(router as never, '/', {
      isKnownRoute: () => true,
    })
    try {
      const anchor = document.createElement('a')
      anchor.href = '/news/'
      expect(() => clickAnchor(anchor)).not.toThrow()
      expect(router.push).toHaveBeenCalledWith('/news/')
    } finally {
      uninstall()
    }
  })

  it('respects modified clicks and blank targets', () => {
    const anchor = document.createElement('a')
    anchor.href = '/news/'
    expect(
      shouldInterceptClick(
        {
          defaultPrevented: false,
          button: 0,
          metaKey: true,
          ctrlKey: false,
          shiftKey: false,
          altKey: false,
        },
        anchor,
      ),
    ).toBe(false)
    anchor.setAttribute('target', '_blank')
    expect(
      shouldInterceptClick(
        {
          defaultPrevented: false,
          button: 0,
          metaKey: false,
          ctrlKey: false,
          shiftKey: false,
          altKey: false,
        },
        anchor,
      ),
    ).toBe(false)
  })
})
