import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { installPageScrollBehavior } from '../../../src/client/navigation/page-transition'
import {
  installRouteProgress,
  resetRouteProgress,
  routeProgress,
} from '../../../src/client/navigation/route-progress'

type RouteLike = {
  path: string
  fullPath: string
  matched: unknown[]
}

function route(path: string, matched = true): RouteLike {
  return {
    path,
    fullPath: path,
    matched: matched ? [{}] : [],
  }
}

function setupRouter() {
  let beforeEach: ((to: RouteLike, from: RouteLike) => void) | undefined
  let afterEach:
    | ((
        to: RouteLike,
        from: RouteLike,
        failure: unknown,
      ) => void)
    | undefined
  let onError:
    | ((error: Error, to: RouteLike | undefined) => void)
    | undefined
  const router = {
    beforeEach: vi.fn((handler) => {
      beforeEach = handler
    }),
    afterEach: vi.fn((handler) => {
      afterEach = handler
    }),
    onError: vi.fn((handler) => {
      onError = handler
    }),
  }
  installRouteProgress(router as never)
  return {
    before(to: RouteLike, from: RouteLike) {
      beforeEach?.(to, from)
    },
    after(
      to: RouteLike,
      from: RouteLike,
      failure?: unknown,
    ) {
      afterEach?.(to, from, failure)
    },
    error(to: RouteLike | undefined) {
      onError?.(new Error('chunk load failed'), to)
    },
  }
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

async function waitForCondition(
  predicate: () => boolean,
  iterations = 500,
): Promise<void> {
  for (let index = 0; index < iterations; index += 1) {
    if (predicate()) return
    await Promise.resolve()
  }
  throw new Error('condition was not reached')
}

afterEach(() => {
  resetRouteProgress()
  vi.useRealTimers()
})

describe('route progress indicator', () => {
  it('ignores initial and same-page navigations, then fades out after success', () => {
    vi.useFakeTimers()
    const nav = setupRouter()
    const home = route('/')
    const news = route('/news/')

    nav.before(home, route('/', false))
    expect(routeProgress.phase).toBe('idle')
    nav.before(route('/'), route('/'))
    expect(routeProgress.phase).toBe('idle')

    nav.before(news, home)
    expect(routeProgress.phase).toBe('loading')
    expect(routeProgress.navigationId).toBe(2)

    nav.after(news, home)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('keeps showing only the latest navigation and ignores old completions or errors', () => {
    vi.useFakeTimers()
    const nav = setupRouter()
    const home = route('/')
    const news = route('/news/')
    const about = route('/about/')

    nav.before(news, home)
    const firstId = routeProgress.navigationId
    nav.before(about, home)
    const secondId = routeProgress.navigationId
    expect(secondId).toBeGreaterThan(firstId)
    expect(routeProgress.phase).toBe('loading')

    nav.after(news, home)
    expect(routeProgress.phase).toBe('loading')
    expect(routeProgress.navigationId).toBe(secondId)

    nav.error(news)
    expect(routeProgress.phase).toBe('loading')

    nav.after(about, home)
    expect(routeProgress.phase).toBe('success')
    expect(routeProgress.navigationId).toBe(secondId)
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('shows failure, clears its timer, and restarts loading on a newer navigation', () => {
    vi.useFakeTimers()
    const nav = setupRouter()
    const home = route('/')
    const news = route('/news/')
    const about = route('/about/')

    nav.before(news, home)
    nav.error(news)
    expect(routeProgress.phase).toBe('error')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('error')
    vi.advanceTimersByTime(500)
    expect(routeProgress.phase).toBe('idle')

    nav.before(news, home)
    nav.after(news, home, { type: 'aborted' })
    expect(routeProgress.phase).toBe('error')

    nav.before(about, home)
    expect(routeProgress.phase).toBe('loading')
    const latestId = routeProgress.navigationId
    vi.advanceTimersByTime(800)
    expect(routeProgress.phase).toBe('loading')
    expect(routeProgress.navigationId).toBe(latestId)

    nav.after(about, home)
    expect(routeProgress.phase).toBe('success')
    nav.before(news, home)
    expect(routeProgress.phase).toBe('loading')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('loading')
  })

  it('keeps only the latest real navigation when an older page loader finishes later', async () => {
    vi.useFakeTimers()
    let resolveNews!: () => void
    let markNewsStarted!: () => void
    const newsStarted = new Promise<void>((resolve) => {
      markNewsStarted = resolve
    })
    const newsLoader = new Promise<void>((resolve) => {
      resolveNews = resolve
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/news/') {
        markNewsStarted()
        await newsLoader
      }
    })
    installRouteProgress(router)

    await router.push('/')
    expect(routeProgress.phase).toBe('idle')

    const first = router.push('/news/')
    await newsStarted
    expect(routeProgress.phase).toBe('loading')
    const firstId = routeProgress.navigationId

    const second = router.push('/about/')
    await second
    expect(routeProgress.navigationId).toBeGreaterThan(firstId)
    expect(router.currentRoute.value.path).toBe('/about/')
    expect(routeProgress.phase).toBe('success')

    resolveNews()
    await first
    expect(router.currentRoute.value.path).toBe('/about/')
    expect(routeProgress.phase).toBe('success')

    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('reports a real router page loader failure and clears the error state', async () => {
    vi.useFakeTimers()
    let rejectBroken!: (error: Error) => void
    let markBrokenStarted!: () => void
    const brokenStarted = new Promise<void>((resolve) => {
      markBrokenStarted = resolve
    })
    const brokenLoader = new Promise<void>((_resolve, reject) => {
      rejectBroken = reject
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/broken/') {
        markBrokenStarted()
        await brokenLoader
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const broken = router.push('/broken/')
    await brokenStarted
    expect(routeProgress.phase).toBe('loading')
    rejectBroken(new Error('chunk failed'))
    await expect(broken).rejects.toThrow('chunk failed')
    expect(router.currentRoute.value.path).toBe('/')
    expect(routeProgress.phase).toBe('error')
    vi.advanceTimersByTime(700)
    expect(routeProgress.phase).toBe('idle')
  })

  it.each(['/#x', '/?x=1'])(
    'cancels an in-flight loader when same-path navigation to %s supersedes it',
    async (target) => {
      vi.useFakeTimers()
      let resolveSlow!: () => void
      let markStarted!: () => void
      const started = new Promise<void>((resolve) => {
        markStarted = resolve
      })
      const slow = new Promise<void>((resolve) => {
        resolveSlow = resolve
      })
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/:pathMatch(.*)*',
            component: { template: '<div />' },
          },
        ],
      })
      router.beforeResolve(async (to) => {
        if (to.path === '/slow') {
          markStarted()
          await slow
        }
      })
      installRouteProgress(router)
      await router.push('/')

      const slowPush = router.push('/slow')
      await started
      expect(routeProgress.phase).toBe('loading')

      await router.push(target)
      expect(router.currentRoute.value.fullPath).toBe(target)
      expect(routeProgress.phase).toBe('idle')

      resolveSlow()
      await slowPush
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('clears an in-flight loader when the current path is clicked again', async () => {
    vi.useFakeTimers()
    let resolveSlow!: () => void
    let markStarted!: () => void
    const started = new Promise<void>((resolve) => {
      markStarted = resolve
    })
    const slow = new Promise<void>((resolve) => {
      resolveSlow = resolve
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        markStarted()
        await slow
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const slowPush = router.push('/slow')
    await started
    expect(routeProgress.phase).toBe('loading')

    await router.push('/')
    expect(routeProgress.phase).toBe('idle')

    resolveSlow()
    await slowPush
    expect(routeProgress.phase).toBe('idle')
  })

  it('finishes loading when a guard redirects back to the current path or another route', async () => {
    vi.useFakeTimers()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve((to) => {
      if (to.path === '/redirect') return '/'
      if (to.path === '/redirect-hash') return '/#x'
      if (to.path === '/redirect-other') return '/other'
    })
    installRouteProgress(router)
    await router.push('/')

    await router.push('/redirect')
    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')

    await router.push('/redirect-hash')
    expect(router.currentRoute.value.fullPath).toBe('/#x')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')

    await router.push('/redirect-other')
    expect(router.currentRoute.value.path).toBe('/other')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('shows failure when a guard aborts the active navigation', async () => {
    vi.useFakeTimers()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve((to) => {
      if (to.path === '/blocked/') return false
    })
    installRouteProgress(router)
    await router.push('/')

    await router.push('/blocked/')
    expect(router.currentRoute.value.path).toBe('/')
    expect(routeProgress.phase).toBe('error')
    vi.advanceTimersByTime(700)
    expect(routeProgress.phase).toBe('idle')
  })

  it('ignores a delayed redirect and loader rejection from an older navigation', async () => {
    vi.useFakeTimers()
    let resolveSlow!: () => void
    let rejectOld!: (error: Error) => void
    let markSlowStarted!: () => void
    let markOldStarted!: () => void
    const slowStarted = new Promise<void>((resolve) => {
      markSlowStarted = resolve
    })
    const oldStarted = new Promise<void>((resolve) => {
      markOldStarted = resolve
    })
    const slowGate = new Promise<void>((resolve) => {
      resolveSlow = resolve
    })
    const oldGate = new Promise<void>((_resolve, reject) => {
      rejectOld = reject
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        markSlowStarted()
        await slowGate
        return '/old-redirect'
      }
      if (to.path === '/old-fail') {
        markOldStarted()
        await oldGate
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const slowPush = router.push('/slow')
    await slowStarted
    await router.push('/latest')
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(routeProgress.phase).toBe('success')

    resolveSlow()
    await slowPush
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(routeProgress.phase).toBe('success')

    const oldFail = router.push('/old-fail')
    await oldStarted
    await router.push('/newer')
    expect(routeProgress.phase).toBe('success')
    rejectOld(new Error('old chunk failed'))
    await expect(oldFail).rejects.toThrow('old chunk failed')
    expect(router.currentRoute.value.path).toBe('/newer')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it.each(['/stale', '/', '/#x'])(
    'keeps the latest pending navigation when an older guard redirects to %s',
    async (staleTarget) => {
      vi.useFakeTimers()
      let resolveSlow!: () => void
      let resolveLatest!: () => void
      let markSlowStarted!: () => void
      let markLatestStarted!: () => void
      const slowStarted = new Promise<void>((resolve) => {
        markSlowStarted = resolve
      })
      const latestStarted = new Promise<void>((resolve) => {
        markLatestStarted = resolve
      })
      const slowGate = new Promise<void>((resolve) => {
        resolveSlow = resolve
      })
      const latestGate = new Promise<void>((resolve) => {
        resolveLatest = resolve
      })
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/:pathMatch(.*)*',
            component: { template: '<div />' },
          },
        ],
      })
      router.beforeResolve(async (to) => {
        if (to.path === '/slow') {
          markSlowStarted()
          await slowGate
          return staleTarget
        }
        if (to.path === '/latest') {
          markLatestStarted()
          await latestGate
        }
      })
      installRouteProgress(router)
      await router.push('/')

      const first = router.push('/slow')
      await slowStarted
      const latest = router.push('/latest')
      await latestStarted

      resolveSlow()
      await first
      expect(routeProgress.phase).toBe('loading')

      resolveLatest()
      const result = await latest
      expect(result).toBeUndefined()
      expect(router.currentRoute.value.path).toBe('/latest')
      expect(routeProgress.phase).toBe('success')
      vi.advanceTimersByTime(300)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('ignores delayed redirects from same-page hash and query navigations', async () => {
    vi.useFakeTimers()
    for (const original of ['/#slow', '/?slow=1']) {
      let resolveGuard!: () => void
      let markStarted!: () => void
      const started = new Promise<void>((resolve) => {
        markStarted = resolve
      })
      const gate = new Promise<void>((resolve) => {
        resolveGuard = resolve
      })
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/:pathMatch(.*)*',
            component: { template: '<div />' },
          },
        ],
      })
      router.beforeResolve(async (to) => {
        if (to.fullPath === original) {
          markStarted()
          await gate
          return '/stale'
        }
      })
      installRouteProgress(router)
      await router.push('/')

      const old = router.push(original)
      await started
      await router.push('/latest')
      expect(router.currentRoute.value.path).toBe('/latest')

      resolveGuard()
      await old
      expect(router.currentRoute.value.path).toBe('/latest')
      expect(routeProgress.phase).toBe('success')
      vi.advanceTimersByTime(300)
      expect(routeProgress.phase).toBe('idle')
      resetRouteProgress()
    }
  })

  it('keeps the latest page when a delayed redirect follows a route-record redirect', async () => {
    vi.useFakeTimers()
    let resolveMid!: () => void
    let markMidStarted!: () => void
    const midStarted = new Promise<void>((resolve) => {
      markMidStarted = resolve
    })
    const midGate = new Promise<void>((resolve) => {
      resolveMid = resolve
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/record', redirect: '/mid' },
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/mid') {
        markMidStarted()
        await midGate
        return '/stale'
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const old = router.push('/record')
    await midStarted
    await router.push('/latest')
    expect(routeProgress.phase).toBe('success')

    resolveMid()
    await old
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('lets the latest pending navigation finish after an older navigation rejects', async () => {
    vi.useFakeTimers()
    let rejectOld!: (error: Error) => void
    let resolveLatest!: () => void
    let markOldStarted!: () => void
    let markLatestStarted!: () => void
    const oldStarted = new Promise<void>((resolve) => {
      markOldStarted = resolve
    })
    const latestStarted = new Promise<void>((resolve) => {
      markLatestStarted = resolve
    })
    const oldGate = new Promise<void>((_resolve, reject) => {
      rejectOld = reject
    })
    const latestGate = new Promise<void>((resolve) => {
      resolveLatest = resolve
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/old-fail') {
        markOldStarted()
        await oldGate
      }
      if (to.path === '/latest') {
        markLatestStarted()
        await latestGate
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const old = router.push('/old-fail').catch((error: Error) => error)
    await oldStarted
    const latest = router.push('/latest')
    await latestStarted

    rejectOld(new Error('old chunk failed'))
    await expect(old).resolves.toBeInstanceOf(Error)
    expect(routeProgress.phase).toBe('loading')

    resolveLatest()
    const result = await latest
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('cancels progress when history navigates to a same-path hash while loading', async () => {
    vi.useFakeTimers()
    let resolveSlow!: () => void
    let markStarted!: () => void
    const started = new Promise<void>((resolve) => {
      markStarted = resolve
    })
    const slow = new Promise<void>((resolve) => {
      resolveSlow = resolve
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        markStarted()
        await slow
      }
    })
    installRouteProgress(router)
    await router.push('/#one')
    await router.push('/')

    const slowPush = router.push('/slow')
    await started
    expect(routeProgress.phase).toBe('loading')

    await new Promise<void>((resolve) => {
      const remove = router.afterEach((to) => {
        if (to.fullPath === '/#one') {
          remove()
          resolve()
        }
      })
      router.back()
    })
    expect(router.currentRoute.value.fullPath).toBe('/#one')
    expect(routeProgress.phase).toBe('idle')

    resolveSlow()
    await slowPush
    expect(routeProgress.phase).toBe('idle')
  })

  it.each(['/stale', '/', '/#x'])(
    'recovers the latest navigation when both gates resolve in the same turn with redirect %s',
    async (staleTarget) => {
      vi.useFakeTimers()
      const slowStarted = deferred()
      const latestStarted = deferred()
      const slowGate = deferred()
      const latestGate = deferred()
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/:pathMatch(.*)*',
            component: { template: '<div />' },
          },
        ],
      })
      router.beforeResolve(async (to) => {
        if (to.path === '/slow') {
          slowStarted.resolve()
          await slowGate.promise
          return staleTarget
        }
        if (to.path === '/latest') {
          latestStarted.resolve()
          await latestGate.promise
        }
      })
      installRouteProgress(router)
      await router.push('/')

      const first = router.push('/slow')
      await slowStarted.promise
      const latest = router.push('/latest')
      await latestStarted.promise

      slowGate.resolve()
      latestGate.resolve()
      await first
      const result = await latest
      expect(result).toBeUndefined()
      expect(router.currentRoute.value.path).toBe('/latest')
      expect(routeProgress.phase).toBe('success')
      vi.advanceTimersByTime(300)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('keeps the caller context for same-URL push followed by replace after recovery', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const latestStarted = deferred()
    const slowGate = deferred()
    const latestGate = deferred()
    const history = createMemoryHistory()
    const pushSpy = vi.spyOn(history, 'push')
    const replaceSpy = vi.spyOn(history, 'replace')
    const router = createRouter({
      history,
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowStarted.resolve()
        await slowGate.promise
        return '/stale'
      }
      if (to.path === '/latest') {
        latestStarted.resolve()
        await latestGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    pushSpy.mockClear()
    replaceSpy.mockClear()

    const old = router.push('/slow')
    await slowStarted.promise
    const firstLatest = router.push('/latest')
    const actualLatest = router.replace('/latest')
    await latestStarted.promise

    slowGate.resolve()
    await old
    latestGate.resolve()
    const result = await actualLatest
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(replaceSpy).toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
    const firstResult = await firstLatest
    expect(firstResult?.type).toBe(8)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('preserves state and replace options when recovering push({ replace: true })', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const latestStarted = deferred()
    const slowGate = deferred()
    const latestGate = deferred()
    const history = createMemoryHistory()
    const pushSpy = vi.spyOn(history, 'push')
    const replaceSpy = vi.spyOn(history, 'replace')
    const router = createRouter({
      history,
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowStarted.resolve()
        await slowGate.promise
        return '/stale'
      }
      if (to.path === '/latest') {
        latestStarted.resolve()
        await latestGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    pushSpy.mockClear()
    replaceSpy.mockClear()

    const old = router.push('/slow')
    await slowStarted.promise
    const latest = router.push({
      path: '/latest',
      replace: true,
      state: { foo: 12 },
    })
    await latestStarted.promise
    slowGate.resolve()
    await old
    latestGate.resolve()

    const result = await latest
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(router.options.history.state.foo).toBe(12)
    expect(replaceSpy).toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('keeps the same navigation id through two consecutive recovery attempts', async () => {
    vi.useFakeTimers()
    const firstStarted = deferred()
    const secondStarted = deferred()
    const latestStarted = deferred()
    const recovery1Started = deferred()
    const firstGate = deferred()
    const secondGate = deferred()
    const latestGate = deferred()
    const recovery1Gate = deferred()
    let latestCalls = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow-a') {
        firstStarted.resolve()
        await firstGate.promise
        return '/stale-a'
      }
      if (to.path === '/slow-b') {
        secondStarted.resolve()
        await secondGate.promise
        return '/stale-b'
      }
      if (to.path === '/latest') {
        latestCalls += 1
        if (latestCalls === 1) {
          latestStarted.resolve()
          await latestGate.promise
        } else if (latestCalls === 2) {
          recovery1Started.resolve()
          await recovery1Gate.promise
        }
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const oldA = router.push('/slow-a')
    await firstStarted.promise
    const oldB = router.push('/slow-b')
    await secondStarted.promise
    const latest = router.push('/latest')
    await latestStarted.promise
    const initialId = routeProgress.navigationId

    firstGate.resolve()
    await oldA
    latestGate.resolve()
    await recovery1Started.promise
    expect(routeProgress.navigationId).toBe(initialId)

    secondGate.resolve()
    await oldB
    recovery1Gate.resolve()
    const result = await latest
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(routeProgress.navigationId).toBe(initialId)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it.each(['abort', 'reject'] as const)(
    'restores history location when a recovered history navigation fails with %s',
    async (mode) => {
      vi.useFakeTimers()
      const oldStarted = deferred()
      const oldGate = deferred()
      const backStarted = deferred()
      const backGate = deferred()
      let waitLatest = false
      let latestCalls = 0
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/:pathMatch(.*)*',
            component: { template: '<div />' },
          },
        ],
      })
      router.beforeResolve(async (to) => {
        if (to.path === '/old-slow') {
          oldStarted.resolve()
          await oldGate.promise
          return '/stale'
        }
        if (to.path === '/latest' && waitLatest) {
          latestCalls += 1
          if (latestCalls === 1) {
            backStarted.resolve()
            await backGate.promise
          } else if (mode === 'abort') {
            return false
          } else {
            throw new Error('recovery failed')
          }
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/latest')
      await router.push('/about')
      waitLatest = true

      const old = router.push('/old-slow')
      await oldStarted.promise
      router.back()
      await backStarted.promise

      oldGate.resolve()
      await old
      backGate.resolve()
      await waitForCondition(() => routeProgress.phase === 'error')
      expect(router.currentRoute.value.path).toBe('/about')
      expect(router.options.history.location).toBe('/about')
      expect(routeProgress.phase).toBe('error')
      vi.advanceTimersByTime(700)
      expect(routeProgress.phase).toBe('idle')

      waitLatest = false
      router.back()
      await waitForCondition(
        () => router.currentRoute.value.path === '/latest',
      )
      expect(router.options.history.location).toBe('/latest')
    },
  )

  it('lets a new user navigation take over while a recovery is still pending', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const latestStarted = deferred()
    const recoveryStarted = deferred()
    const slowGate = deferred()
    const latestGate = deferred()
    const recoveryGate = deferred()
    const thirdStarted = deferred()
    const thirdGate = deferred()
    let latestCalls = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowStarted.resolve()
        await slowGate.promise
        return '/stale'
      }
      if (to.path === '/latest') {
        latestCalls += 1
        if (latestCalls === 1) {
          latestStarted.resolve()
          await latestGate.promise
        } else {
          recoveryStarted.resolve()
          await recoveryGate.promise
        }
      }
      if (to.path === '/third') {
        thirdStarted.resolve()
        await thirdGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const old = router.push('/slow')
    await slowStarted.promise
    const latest = router.push('/latest')
    await latestStarted.promise
    slowGate.resolve()
    await old
    latestGate.resolve()
    await recoveryStarted.promise
    const recoveredId = routeProgress.navigationId

    const third = router.push('/third')
    await thirdStarted.promise
    expect(routeProgress.navigationId).toBeGreaterThan(recoveredId)
    thirdGate.resolve()
    recoveryGate.resolve()
    await third
    await latest
    expect(router.currentRoute.value.path).toBe('/third')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('rejects the original latest promise when a second recovery also fails', async () => {
    vi.useFakeTimers()
    const firstStarted = deferred()
    const secondStarted = deferred()
    const latestStarted = deferred()
    const recoveryStarted = deferred()
    const firstGate = deferred()
    const secondGate = deferred()
    const latestGate = deferred()
    const recoveryGate = deferred()
    let latestCalls = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow-a') {
        firstStarted.resolve()
        await firstGate.promise
        return '/stale-a'
      }
      if (to.path === '/slow-b') {
        secondStarted.resolve()
        await secondGate.promise
        return '/stale-b'
      }
      if (to.path === '/latest') {
        latestCalls += 1
        if (latestCalls === 1) {
          latestStarted.resolve()
          await latestGate.promise
        } else if (latestCalls === 2) {
          recoveryStarted.resolve()
          await recoveryGate.promise
        } else {
          throw new Error('final recovery failed')
        }
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const oldA = router.push('/slow-a')
    await firstStarted.promise
    const oldB = router.push('/slow-b')
    await secondStarted.promise
    const latest = router.push('/latest').catch((error: Error) => error)
    await latestStarted.promise

    firstGate.resolve()
    await oldA
    latestGate.resolve()
    await recoveryStarted.promise
    secondGate.resolve()
    await oldB
    recoveryGate.resolve()
    const result = await latest
    expect(result).toBeInstanceOf(Error)
    expect((result as Error).message).toContain('final recovery failed')
    expect(router.currentRoute.value.path).toBe('/')
    expect(routeProgress.phase).toBe('error')
    vi.advanceTimersByTime(700)
    expect(routeProgress.phase).toBe('idle')
  })

  it('recovers a history navigation to the target page', async () => {
    vi.useFakeTimers()
    const oldStarted = deferred()
    const oldGate = deferred()
    const backStarted = deferred()
    const backGate = deferred()
    let waitLatest = false
    let latestCalls = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/old-slow') {
        oldStarted.resolve()
        await oldGate.promise
        return '/stale'
      }
      if (to.path === '/latest' && waitLatest) {
        latestCalls += 1
        if (latestCalls === 1) {
          backStarted.resolve()
          await backGate.promise
        }
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/latest')
    await router.push('/about')
    waitLatest = true

    const old = router.push('/old-slow')
    await oldStarted.promise
    router.back()
    await backStarted.promise
    oldGate.resolve()
    await old
    backGate.resolve()
    for (let index = 0; index < 500; index += 1) {
      if (routeProgress.phase === 'success') break
      await Promise.resolve()
    }
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(router.options.history.location).toBe('/latest')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('keeps the latest wrapper target when an older redirect arrives before its beforeEach', async () => {
    vi.useFakeTimers()
    const oldStarted = deferred()
    const oldGate = deferred()
    let oldRuns = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        oldRuns += 1
        oldStarted.resolve()
        await oldGate.promise
        return '/stale'
      }
    })
    installPageScrollBehavior(router)
    installRouteProgress(router)
    await router.push('/')

    const old = router.push('/slow')
    await oldStarted.promise
    oldGate.resolve()
    for (let index = 0; index < 9; index += 1) {
      await Promise.resolve()
    }
    const latest = router.push('/latest')
    expect(await latest).toBeUndefined()
    await old
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(routeProgress.phase).toBe('success')
    expect(oldRuns).toBe(1)
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('does not recover a pending push that was superseded by browser back', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const slowGate = deferred()
    let slowRuns = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowRuns += 1
        slowStarted.resolve()
        await slowGate.promise
      }
    })
    installPageScrollBehavior(router)
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/current')

    const slow = router.push('/slow')
    await slowStarted.promise
    slowGate.resolve()
    for (let index = 0; index < 4; index += 1) {
      await Promise.resolve()
    }
    router.back()
    const result = await slow
    expect(result?.type).toBe(8)
    await waitForCondition(
      () => router.currentRoute.value.path === '/prior',
    )
    expect(router.options.history.location).toBe('/prior')
    expect(slowRuns).toBe(1)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('preserves guard redirect replace and state options during recovery', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const slowGate = deferred()
    const latestStarted = deferred()
    const latestGate = deferred()
    let latestCalls = 0
    const history = createMemoryHistory()
    const pushSpy = vi.spyOn(history, 'push')
    const replaceSpy = vi.spyOn(history, 'replace')
    const router = createRouter({
      history,
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowStarted.resolve()
        await slowGate.promise
        return '/stale'
      }
      if (to.path === '/jump') {
        return {
          path: '/latest',
          replace: true,
          state: { bar: 23 },
        }
      }
      if (to.path === '/latest') {
        latestCalls += 1
        if (latestCalls === 1) {
          latestStarted.resolve()
          await latestGate.promise
        }
      }
    })
    installRouteProgress(router)
    await router.push('/')
    pushSpy.mockClear()
    replaceSpy.mockClear()

    const old = router.push('/slow')
    await slowStarted.promise
    const latest = router.push({
      path: '/jump',
      state: { foo: 12 },
    })
    await latestStarted.promise
    slowGate.resolve()
    await old
    latestGate.resolve()
    expect(await latest).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/latest')
    expect(router.options.history.state.foo).toBe(12)
    expect(router.options.history.state.bar).toBe(23)
    expect(replaceSpy).toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('preserves encoded query URLs and navigation id through recovery', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const slowGate = deferred()
    const latestStarted = deferred()
    const latestGate = deferred()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowStarted.resolve()
        await slowGate.promise
        return '/stale'
      }
      if (to.path === '/latest') {
        latestStarted.resolve()
        await latestGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const old = router.push('/slow')
    await slowStarted.promise
    const target = '/latest?q=a%20b'
    const latest = router.push(target)
    const latestId = routeProgress.navigationId
    await latestStarted.promise
    slowGate.resolve()
    await old
    latestGate.resolve()
    expect(await latest).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe(target)
    expect(routeProgress.navigationId).toBe(latestId)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('shows failure when an earlier guard aborts a provisional navigation', async () => {
    vi.useFakeTimers()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeEach((to) => {
      if (to.path === '/blocked-before/') return false
    })
    installRouteProgress(router)
    await router.push('/')

    const failure = await router.push('/blocked-before/')
    expect(failure?.type).toBe(4)
    expect(router.currentRoute.value.path).toBe('/')
    expect(routeProgress.phase).toBe('error')
    vi.advanceTimersByTime(700)
    expect(routeProgress.phase).toBe('idle')
  })

  it('keeps the current page when an earlier navigation is canceled by a duplicate click', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const slowGate = deferred()
    let slowRuns = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowRuns += 1
        slowStarted.resolve()
        await slowGate.promise
      }
    })
    installPageScrollBehavior(router)
    installRouteProgress(router)
    await router.push('/current')

    const first = router.push('/slow')
    await slowStarted.promise
    const latestResult = await router.push('/current')
    expect(latestResult?.type).toBe(16)

    slowGate.resolve()
    const firstResult = await first
    expect(firstResult?.type).toBe(8)
    await waitForCondition(() => routeProgress.phase === 'idle')
    expect(router.currentRoute.value.path).toBe('/current')
    expect(router.options.history.location).toBe('/current')
    expect(slowRuns).toBe(1)
  })

  it('does not revive a canceled route-record redirect after a duplicate click', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const slowGate = deferred()
    let slowRuns = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/record', redirect: '/slow' },
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowRuns += 1
        slowStarted.resolve()
        await slowGate.promise
      }
    })
    installPageScrollBehavior(router)
    installRouteProgress(router)
    await router.push('/current')

    const first = router.push('/record')
    await slowStarted.promise
    await router.push('/current')

    slowGate.resolve()
    await first
    await waitForCondition(() => routeProgress.phase === 'idle')
    expect(router.currentRoute.value.path).toBe('/current')
    expect(slowRuns).toBe(1)
  })

  it('does not fall back to an old pre-progress guard that finishes after the latest page', async () => {
    vi.useFakeTimers()
    const oldStarted = deferred()
    const oldGate = deferred()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeEach(async (to) => {
      if (to.path === '/slow') {
        oldStarted.resolve()
        await oldGate.promise
        return
      }
      if (to.path === '/old-redirect') {
        oldStarted.resolve()
        await oldGate.promise
        return '/stale'
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const old = router.push('/slow')
    await oldStarted.promise
    await router.push('/latest')
    expect(router.currentRoute.value.path).toBe('/latest')
    oldGate.resolve()
    await old
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(router.currentRoute.value.path).toBe('/latest')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')

    const redirectStarted = deferred()
    const redirectGate = deferred()
    const secondRouter = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    secondRouter.beforeEach(async (to) => {
      if (to.path === '/old-redirect') {
        redirectStarted.resolve()
        await redirectGate.promise
        return '/stale'
      }
    })
    resetRouteProgress()
    installRouteProgress(secondRouter)
    await secondRouter.push('/')
    const oldRedirect = secondRouter.push('/old-redirect')
    await redirectStarted.promise
    await secondRouter.push('/latest')
    redirectGate.resolve()
    await oldRedirect
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(secondRouter.currentRoute.value.path).toBe('/latest')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it.each(['abort', 'reject'] as const)(
    'settles errors when a recovery fails in an earlier guard (%s)',
    async (mode) => {
      vi.useFakeTimers()
      const slowStarted = deferred()
      const slowGate = deferred()
      const latestStarted = deferred()
      const latestGate = deferred()
      let priorCalls = 0
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/:pathMatch(.*)*',
            component: { template: '<div />' },
          },
        ],
      })
      router.beforeEach((to) => {
        if (to.path === '/prior') {
          priorCalls += 1
          if (priorCalls === 2) {
            if (mode === 'abort') return false
            throw new Error('early recovery failure')
          }
        }
      })
      router.beforeResolve(async (to) => {
        if (to.path === '/slow') {
          slowStarted.resolve()
          await slowGate.promise
          return '/stale'
        }
        if (to.path === '/prior') {
          latestStarted.resolve()
          await latestGate.promise
        }
      })
      installRouteProgress(router)
      await router.push('/')

      const old = router.push('/slow')
      await slowStarted.promise
      const latest = router.push('/prior').catch((error: Error) => error)
      await latestStarted.promise
      slowGate.resolve()
      await old
      latestGate.resolve()
      const result = await latest
      if (mode === 'abort') {
        expect((result as { type?: number }).type).toBe(4)
      } else {
        expect(result).toBeInstanceOf(Error)
      }
      expect(router.currentRoute.value.path).toBe('/')
      expect(routeProgress.phase).toBe('error')
      vi.advanceTimersByTime(700)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('settles and rolls back an ordinary history navigation that fails before the progress guard', async () => {
    vi.useFakeTimers()
    let block = false
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeEach((to) => {
      if (block && to.path === '/prior') {
        throw new Error('early history failure')
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    block = true

    router.back()
    await waitForCondition(() => routeProgress.phase === 'error')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')
    vi.advanceTimersByTime(700)
    expect(routeProgress.phase).toBe('idle')
  })

  it.each(['abort', 'reject'] as const)(
    'restores history after a history recovery fails in an earlier guard (%s)',
    async (mode) => {
      vi.useFakeTimers()
      const oldStarted = deferred()
      const oldGate = deferred()
      const backStarted = deferred()
      const backGate = deferred()
      let testing = false
      let priorCalls = 0
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/:pathMatch(.*)*',
            component: { template: '<div />' },
          },
        ],
      })
      router.beforeEach((to) => {
        if (testing && to.path === '/prior') {
          priorCalls += 1
          if (priorCalls === 2) {
            if (mode === 'abort') return false
            throw new Error('early history recovery failure')
          }
        }
      })
      router.beforeResolve(async (to) => {
        if (to.path === '/old-slow') {
          oldStarted.resolve()
          await oldGate.promise
          return '/stale'
        }
        if (to.path === '/prior' && testing) {
          if (priorCalls === 1) {
            backStarted.resolve()
            await backGate.promise
          }
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/current')
      await router.push('/end')
      testing = true

      const old = router.push('/old-slow')
      await oldStarted.promise
      router.go(-2)
      await backStarted.promise
      oldGate.resolve()
      await old
      backGate.resolve()
      await waitForCondition(() => routeProgress.phase === 'error')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(router.options.history.location).toBe('/end')
      vi.advanceTimersByTime(700)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('tracks cumulative history movement when two backs overlap before commit', async () => {
    vi.useFakeTimers()
    const oldStarted = deferred()
    const oldGate = deferred()
    const currentStarted = deferred()
    const currentGate = deferred()
    const priorStarted = deferred()
    const priorGate = deferred()
    let testing = false
    let priorFailCalls = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeEach((to) => {
      if (testing && to.path === '/prior') {
        const lastCall = priorFailCalls + 1
        priorFailCalls = lastCall
        if (lastCall >= 2) return false
      }
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/old-slow') {
        oldStarted.resolve()
        await oldGate.promise
        return '/stale'
      }
      if (!testing) return
      if (to.path === '/current') {
        currentStarted.resolve()
        await currentGate.promise
      }
      if (to.path === '/prior' && priorFailCalls === 1) {
        priorStarted.resolve()
        await priorGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/current')
    await router.push('/end')
    testing = true

    const old = router.push('/old-slow')
    await oldStarted.promise
    router.back()
    await currentStarted.promise
    router.back()
    await priorStarted.promise

    oldGate.resolve()
    await old
    priorGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'error')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')
    vi.advanceTimersByTime(700)
    expect(routeProgress.phase).toBe('idle')
  })

  it('preserves forward entries and state after a successful history recovery', async () => {
    vi.useFakeTimers()
    const oldStarted = deferred()
    const oldGate = deferred()
    const backStarted = deferred()
    const backGate = deferred()
    let testing = false
    let priorCalls = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/old-slow') {
        oldStarted.resolve()
        await oldGate.promise
        return '/stale'
      }
      if (testing && to.path === '/prior') {
        priorCalls += 1
        if (priorCalls === 1) {
          backStarted.resolve()
          await backGate.promise
        }
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push({ path: '/prior', state: { tag: 'prior' } })
    await router.push('/current')
    await router.push('/end')
    testing = true

    const old = router.push('/old-slow')
    await oldStarted.promise
    router.go(-2)
    await backStarted.promise
    oldGate.resolve()
    await old
    backGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(router.options.history.location).toBe('/prior')
    expect(router.options.history.state.tag).toBe('prior')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')

    router.forward()
    await waitForCondition(
      () => router.currentRoute.value.path === '/current',
    )
    expect(router.options.history.location).toBe('/current')
  })

  it('keeps encoded replace targets and navigation id through recovery', async () => {
    vi.useFakeTimers()
    const slowStarted = deferred()
    const slowGate = deferred()
    const latestStarted = deferred()
    const latestGate = deferred()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    router.beforeResolve(async (to) => {
      if (to.path === '/slow') {
        slowStarted.resolve()
        await slowGate.promise
        return '/stale'
      }
      if (to.path === '/latest') {
        latestStarted.resolve()
        await latestGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')

    const old = router.push('/slow')
    await slowStarted.promise
    const latest = router.replace('/latest?q=a%20b#%41')
    const latestId = routeProgress.navigationId
    await latestStarted.promise
    slowGate.resolve()
    await old
    latestGate.resolve()
    expect(await latest).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/latest?q=a+b#A')
    expect(routeProgress.navigationId).toBe(latestId)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('returns a rejected promise for synchronous route resolution errors', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          component: { template: '<div />' },
        },
      ],
    })
    installRouteProgress(router)
    await expect(router.push({ name: 'missing-route' })).rejects.toThrow()
    await expect(router.replace({ name: 'missing-route' })).rejects.toThrow()
  })
})
