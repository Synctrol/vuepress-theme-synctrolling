import { describe, expect, it, vi } from 'vitest'
import {
  hasPendingPageEnter,
  installPageScrollBehavior,
  notifyPageEntered,
  resolveTransitionPath,
  waitForPageEnter,
} from '../../../src/client/navigation/page-transition'

describe('page transition scroll coordination', () => {
  it('resolves a pending scroll wait when the next page enters', async () => {
    const waiting = waitForPageEnter()
    notifyPageEntered()
    await expect(waiting).resolves.toBe(true)
  })

  it('cancels an older wait when a newer navigation supersedes it', async () => {
    const first = waitForPageEnter()
    const second = waitForPageEnter()
    await expect(first).resolves.toBe(false)
    notifyPageEntered()
    await expect(second).resolves.toBe(true)
  })

  it('uses the router route path for 404 pages instead of the 404.html page path', () => {
    expect(resolveTransitionPath('/missing-page/', '/404.html')).toBe(
      '/missing-page/',
    )
    expect(resolveTransitionPath('/about/', '/about/')).toBe('/about/')
    expect(resolveTransitionPath(undefined, '/404.html')).toBe('/404.html')
  })

  it('resolves 404 enter notifications with the actual router path', async () => {
    const waiting = waitForPageEnter('/missing-page/')
    notifyPageEntered('/missing-page/')
    await expect(waiting).resolves.toBe(true)
    const hashWaiting = waitForPageEnter('/missing-page/')
    notifyPageEntered('/missing-page/')
    await expect(hashWaiting).resolves.toBe(true)
  })

  it('consumes an enter notification that happened before the scroll wait', async () => {
    notifyPageEntered('/releases/')
    await expect(waitForPageEnter('/releases/')).resolves.toBe(true)
  })

  it('defers cross-page scroll behavior until the page enter event', async () => {
    const original = vi.fn(
      (_to: unknown, _from: unknown, _saved: unknown) => ({ top: 0 }),
    )
    const router = {
      options: { scrollBehavior: original },
      beforeEach: vi.fn(),
    }
    installPageScrollBehavior(router as never)
    const scrollBehavior = router.options.scrollBehavior
    expect(typeof scrollBehavior).toBe('function')

    const result = scrollBehavior(
      { path: '/releases/', hash: '' } as never,
      { path: '/', matched: [{}] } as never,
      null,
    )
    expect(original).not.toHaveBeenCalled()
    notifyPageEntered('/releases/')
    await expect(result).resolves.toEqual({ top: 0 })
    expect(original).toHaveBeenCalledTimes(1)
  })

  it('keeps same-page hash navigation immediate without waiting', async () => {
    const original = vi.fn(
      (_to: unknown, _from: unknown, _saved: unknown) => ({ el: '#section' }),
    )
    const router = {
      options: { scrollBehavior: original },
      beforeEach: vi.fn(),
    }
    installPageScrollBehavior(router as never)
    const result = await router.options.scrollBehavior(
      { path: '/about/', hash: '#section' } as never,
      { path: '/about/', matched: [{}] } as never,
      null,
    )
    expect(result).toEqual({ el: '#section' })
    expect(original).toHaveBeenCalledTimes(1)
  })

  it('lets a same-page hash navigation cancel a pending cross-page scroll', async () => {
    const original = vi.fn(
      (to: { hash?: string }, _from: unknown, _saved: unknown) =>
        to.hash ? { el: to.hash } : { top: 0 },
    )
    const router = {
      options: { scrollBehavior: original },
      beforeEach: vi.fn(),
    }
    installPageScrollBehavior(router as never)
    const crossPage = router.options.scrollBehavior(
      { path: '/b/', hash: '' } as never,
      { path: '/a/', matched: [{}] } as never,
      null,
    )
    expect(hasPendingPageEnter()).toBe(true)
    const samePageHash = router.options.scrollBehavior(
      { path: '/b/', hash: '#new' } as never,
      { path: '/b/', matched: [{}] } as never,
      null,
    )
    await expect(crossPage).resolves.toBe(false)
    notifyPageEntered('/b/')
    await expect(samePageHash).resolves.toEqual({ el: '#new' })
    expect(original).toHaveBeenCalledTimes(1)
  })
})
