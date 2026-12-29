import { describe, expect, it, vi } from 'vitest'
import {
  installInternalLinkInterception,
  resolveRoutePathFromHref,
  shouldInterceptClick,
} from '../../../src/client/navigation/intercept-internal-links'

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
