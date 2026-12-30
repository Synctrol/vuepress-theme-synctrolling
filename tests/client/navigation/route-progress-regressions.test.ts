import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createMemoryHistory,
  createRouter,
  isNavigationFailure,
  NavigationFailureType,
} from 'vue-router'
import { installPageScrollBehavior } from '../../../src/client/navigation/page-transition'
import {
  installRouteProgress,
  resetRouteProgress,
  routeProgress,
} from '../../../src/client/navigation/route-progress'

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

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/record',
        redirect: '/slow',
      },
      {
        path: '/:pathMatch(.*)*',
        component: { template: '<div />' },
      },
    ],
  })
}

afterEach(() => {
  resetRouteProgress()
  vi.useRealTimers()
})

describe('route progress navigation identity regressions', () => {
  it('keeps the latest promise and page when the same URL is pushed twice', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    installPageScrollBehavior(router)
    installRouteProgress(router)
    await router.push('/current')

    const first = router.push('/slow')
    await Promise.resolve()
    const latest = router.push('/slow')
    const [firstResult, latestResult] = await Promise.all([
      first,
      latest,
    ])

    expect(
      isNavigationFailure(
        firstResult,
        NavigationFailureType.cancelled,
      ),
    ).toBe(true)
    expect(latestResult).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/slow')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it.each([
    ['push', 'push', '/slow', '/slow'],
    ['push', 'replace', '/slow', '/slow'],
    ['push', 'push', '/record', '/slow'],
    ['push', 'push', '/slow?q=a%20b', '/slow?q=a+b'],
    ['push', 'push', '/slow?b=2&a=1', '/slow?a=1&b=2'],
    ['replace', 'push', '/record', '/slow'],
  ] as const)(
    'does not let an old %s navigation claim the latest %s navigation',
    async (firstMethod, secondMethod, firstTarget, secondTarget) => {
      vi.useFakeTimers()
      const router = createTestRouter()
      const firstStarted = deferred()
      const firstGate = deferred()
      let firstCalls = 0
      router.beforeEach(async (to) => {
        if (to.path === '/slow') {
          firstCalls += 1
          if (firstCalls === 1) {
            firstStarted.resolve()
            await firstGate.promise
          }
        }
      })
      installRouteProgress(router)
      await router.push('/current')

      const first =
        firstMethod === 'push'
          ? router.push(firstTarget)
          : router.replace(firstTarget)
      await firstStarted.promise
      const latest =
        secondMethod === 'push'
          ? router.push(secondTarget)
          : router.replace(secondTarget)
      expect(await latest).toBeUndefined()
      expect(router.currentRoute.value.path).toBe('/slow')
      expect(routeProgress.phase).toBe('success')
      const latestId = routeProgress.navigationId

      firstGate.resolve()
      await first
      expect(router.currentRoute.value.path).toBe('/slow')
      expect(routeProgress.navigationId).toBe(latestId)
      expect(routeProgress.phase).toBe('success')
      vi.advanceTimersByTime(300)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('rejects a delayed redirect from an old same-target navigation', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    let oldCalls = 0
    router.beforeEach(async (to) => {
      if (to.path === '/slow') {
        oldCalls += 1
        if (oldCalls === 1) {
          oldStarted.resolve()
          await oldGate.promise
          return '/stale'
        }
      }
    })
    installRouteProgress(router)
    await router.push('/current')

    const old = router.push('/slow')
    await oldStarted.promise
    const latest = router.push('/slow')
    expect(await latest).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/slow')
    const latestId = routeProgress.navigationId

    oldGate.resolve()
    await old
    await Promise.resolve()
    await Promise.resolve()
    expect(router.currentRoute.value.path).toBe('/slow')
    expect(router.options.history.location).toBe('/slow')
    expect(routeProgress.navigationId).toBe(latestId)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it.each(['abort', 'reject'] as const)(
    'ignores an old same-target push failure while a history navigation is latest (%s)',
    async (mode) => {
      vi.useFakeTimers()
      const router = createTestRouter()
      const oldStarted = deferred()
      const oldGate = deferred()
      const historyStarted = deferred()
      const historyGate = deferred()
      let testing = false
      let guardCalls = 0
      router.beforeEach(async (to) => {
        if (testing && to.path === '/prior') {
          guardCalls += 1
          if (guardCalls === 1) {
            oldStarted.resolve()
            await oldGate.promise
            if (mode === 'abort') return false
            throw new Error('old pre-guard failed')
          }
        }
      })
      router.beforeResolve(async (to) => {
        if (testing && to.path === '/prior' && guardCalls === 2) {
          historyStarted.resolve()
          await historyGate.promise
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/current')
      await router.push('/end')
      testing = true

      const old = router.push('/prior').catch((error: Error) => error)
      await oldStarted.promise
      router.go(-2)
      await historyStarted.promise
      const historyId = routeProgress.navigationId
      expect(routeProgress.phase).toBe('loading')

      oldGate.resolve()
      const oldResult = await old
      if (mode === 'abort') {
        expect((oldResult as { type?: number }).type).toBe(4)
      } else {
        expect(oldResult).toBeInstanceOf(Error)
      }
      await Promise.resolve()
      await Promise.resolve()
      expect(routeProgress.navigationId).toBe(historyId)
      expect(routeProgress.phase).toBe('loading')

      historyGate.resolve()
      await waitForCondition(() => routeProgress.phase === 'success')
      expect(router.currentRoute.value.path).toBe('/prior')
      expect(router.options.history.location).toBe('/prior')
      expect(routeProgress.navigationId).toBe(historyId)
      vi.advanceTimersByTime(300)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it.each(['abort', 'reject'] as const)(
    'rolls back cumulative overlapping history backs when the latest fails (%s)',
    async (mode) => {
      vi.useFakeTimers()
      const router = createTestRouter()
      const currentStarted = deferred()
      const currentGate = deferred()
      const priorStarted = deferred()
      const priorGate = deferred()
      let testing = false
      router.beforeResolve(async (to) => {
        if (!testing) return
        if (to.path === '/current') {
          currentStarted.resolve()
          await currentGate.promise
        }
        if (to.path === '/prior') {
          priorStarted.resolve()
          await priorGate.promise
          if (mode === 'abort') return false
          throw new Error('prior failed')
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/current')
      await router.push('/end')
      testing = true

      router.back()
      await currentStarted.promise
      router.back()
      await priorStarted.promise

      currentGate.resolve()
      priorGate.resolve()
      await waitForCondition(() => routeProgress.phase === 'error')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(router.options.history.location).toBe('/end')
      vi.advanceTimersByTime(700)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it.each(['abort', 'reject'] as const)(
    'does not roll back the latest page after an older history guard finishes late (%s)',
    async (mode) => {
      vi.useFakeTimers()
      const router = createTestRouter()
      const currentStarted = deferred()
      const currentGate = deferred()
      let testing = false
      router.beforeResolve(async (to) => {
        if (testing && to.path === '/current') {
          currentStarted.resolve()
          await currentGate.promise
          if (mode === 'abort') return false
          throw new Error('late history failure')
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/current')
      await router.push('/end')
      testing = true

      router.back()
      await currentStarted.promise
      router.back()
      await waitForCondition(
        () => router.currentRoute.value.path === '/prior',
      )
      expect(routeProgress.phase).toBe('success')

      currentGate.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      expect(router.currentRoute.value.path).toBe('/prior')
      expect(router.options.history.location).toBe('/prior')
      expect(routeProgress.phase).toBe('success')
      vi.advanceTimersByTime(300)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('rolls back net back-then-forward movement on failure', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    const targetStarted = deferred()
    const targetGate = deferred()
    let testing = false
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/b') {
        targetStarted.resolve()
        await targetGate.promise
        return false
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/a')
    await router.push('/b')
    await router.push('/c')
    testing = true

    router.go(-2)
    router.go(1)
    await targetStarted.promise
    targetGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'error')
    expect(router.currentRoute.value.path).toBe('/c')
    expect(router.options.history.location).toBe('/c')
    vi.advanceTimersByTime(700)
    expect(routeProgress.phase).toBe('idle')
  })

  it('restores a displaced history cursor when a same-page click duplicates the current page', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    const backStarted = deferred()
    const backGate = deferred()
    let testing = false
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior') {
        backStarted.resolve()
        await backGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    testing = true

    router.back()
    await backStarted.promise
    const duplicate = await router.push('/end')
    expect(duplicate?.type).toBe(16)
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')
    expect(routeProgress.phase).toBe('idle')

    backGate.resolve()
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')
    expect(routeProgress.phase).toBe('idle')
  })

  it('keeps encoded route-record redirect navigations intact', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    installRouteProgress(router)
    await router.push('/current')

    const result = await router.replace('/record?q=a%20b#%41')
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/slow?q=a+b#A')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('keeps encoded guard redirect navigations intact', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    router.beforeEach((to) => {
      if (to.path === '/guard') {
        return { path: '/slow', query: to.query, hash: to.hash }
      }
    })
    installRouteProgress(router)
    await router.push('/current')

    const result = await router.replace('/guard?q=a%20b#%41')
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/slow?q=a+b#A')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('keeps public silent history moves synchronous in memory', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    const navigationId = routeProgress.navigationId
    const phase = routeProgress.phase

    router.options.history.go(-1, false)
    expect(router.options.history.location).toBe('/prior')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(routeProgress.navigationId).toBe(navigationId)
    expect(routeProgress.phase).toBe(phase)
  })

  it('handles pushes to unmatched routes without a catch-all record', async () => {
    vi.useFakeTimers()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/end', component: { template: '<div />' } },
      ],
    })
    installRouteProgress(router)
    await router.push('/')
    const result = await router.push('/unmatched')
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/unmatched')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('works when an earlier guard freezes the resolved route meta', async () => {
    vi.useFakeTimers()
    const router = createTestRouter()
    router.beforeEach((to) => {
      Object.freeze(to.meta)
    })
    installRouteProgress(router)
    await router.push('/')
    const result = await router.push('/frozen')
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/frozen')
    expect(
      Object.getOwnPropertySymbols(router.currentRoute.value.meta),
    ).toHaveLength(0)
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  it('falls back when normalized route meta cannot be tagged', async () => {
    vi.useFakeTimers()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:catchAll(.*)',
          meta: Object.freeze({ fixed: true }),
          component: { template: '<div />' },
        },
      ],
    })
    for (const record of router.getRoutes()) {
      Object.defineProperty(record, 'meta', { writable: false })
    }
    installRouteProgress(router)
    await router.push('/')
    const result = await router.push('/fallback')
    expect(result).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/fallback')
    expect(routeProgress.phase).toBe('success')
    vi.advanceTimersByTime(300)
    expect(routeProgress.phase).toBe('idle')
  })

  function createUntaggableRouter() {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:catchAll(.*)',
          meta: Object.freeze({ fixed: true }),
          component: { template: '<div />' },
        },
      ],
    })
    for (const record of router.getRoutes()) {
      Object.defineProperty(record, 'meta', { writable: false })
    }
    return router
  }

  it('does not let an old redirect steal the latest untagged request', async () => {
    const router = createUntaggableRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    const latestStarted = deferred()
    const latestGate = deferred()
    let calls = 0
    router.beforeEach(async (to) => {
      if (to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStarted.resolve()
        await oldGate.promise
        return '/stale'
      }
      latestStarted.resolve()
      await latestGate.promise
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/end')

    const old = router.push('/prior')
    await oldStarted.promise
    const latest = router.push('/prior')
    await latestStarted.promise
    oldGate.resolve()
    await old
    await Promise.resolve()
    latestGate.resolve()
    const result = await latest
    await waitForCondition(() => routeProgress.phase === 'success')

    expect(result).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(router.options.history.location).toBe('/prior')
    expect(routeProgress.phase).toBe('success')
  })

  it.each(['abort', 'reject'] as const)(
    'ignores an old untagged request failure while a same-target history navigation is latest (%s)',
    async (mode) => {
      const router = createUntaggableRouter()
      const oldStarted = deferred()
      const oldGate = deferred()
      const historyStarted = deferred()
      const historyGate = deferred()
      let testing = false
      let guardCalls = 0
      router.beforeEach(async (to) => {
        if (testing && to.path === '/prior') {
          guardCalls += 1
          if (guardCalls === 1) {
            oldStarted.resolve()
            await oldGate.promise
            if (mode === 'abort') return false
            throw new Error('old untagged push failed')
          }
        }
      })
      router.beforeResolve(async (to) => {
        if (testing && to.path === '/prior' && guardCalls === 2) {
          historyStarted.resolve()
          await historyGate.promise
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/current')
      await router.push('/end')
      testing = true

      const old = router.push('/prior').catch((error: Error) => error)
      await oldStarted.promise
      router.go(-2)
      await historyStarted.promise
      const historyId = routeProgress.navigationId
      expect(routeProgress.phase).toBe('loading')

      oldGate.resolve()
      const oldResult = await old
      if (mode === 'abort') {
        expect((oldResult as { type?: number }).type).toBe(4)
      } else {
        expect(oldResult).toBeInstanceOf(Error)
      }
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(routeProgress.navigationId).toBe(historyId)
      expect(routeProgress.phase).toBe('loading')

      historyGate.resolve()
      await waitForCondition(() => routeProgress.phase === 'success')
      expect(router.currentRoute.value.path).toBe('/prior')
      expect(router.options.history.location).toBe('/prior')
      expect(routeProgress.navigationId).toBe(historyId)
    },
  )

  it('handles concurrent same-target unmatched route pushes', async () => {
    const firstStarted = deferred()
    const firstGate = deferred()
    let firstCalls = 0
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/end', component: { template: '<div />' } },
      ],
    })
    router.beforeEach(async (to) => {
      if (to.path === '/missing') {
        firstCalls += 1
        if (firstCalls === 1) {
          firstStarted.resolve()
          await firstGate.promise
        }
      }
    })
    installRouteProgress(router)
    await router.push('/')
    const first = router.push('/missing')
    await firstStarted.promise
    const latest = router.push('/missing')
    expect(await latest).toBeUndefined()
    const latestId = routeProgress.navigationId
    expect(router.currentRoute.value.path).toBe('/missing')
    expect(router.options.history.location).toBe('/missing')

    firstGate.resolve()
    await first
    expect(router.currentRoute.value.path).toBe('/missing')
    expect(router.options.history.location).toBe('/missing')
    expect(routeProgress.navigationId).toBe(latestId)
    expect(routeProgress.phase).toBe('success')
  })

  it('keeps synchronous memory history semantics for pending silent moves', async () => {
    const router = createTestRouter()
    const priorStarted = deferred()
    const priorGate = deferred()
    let testing = false
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior') {
        priorStarted.resolve()
        await priorGate.promise
        return false
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    testing = true

    router.back()
    await priorStarted.promise
    expect(router.options.history.location).toBe('/prior')

    router.options.history.go(1, false)
    expect(router.options.history.location).toBe('/end')

    priorGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'error')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')
  })

  it.each(['abort', 'reject'] as const)(
    'rolls back once when a history guard redirect fails (%s)',
    async (mode) => {
      vi.useFakeTimers()
      const router = createTestRouter()
      let testing = false
      router.beforeEach((to) => {
        if (!testing) return
        if (to.path === '/prior') return '/redirected'
        if (to.path === '/redirected') {
          if (mode === 'abort') return false
          throw new Error('redirect target failed')
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/end')
      testing = true

      router.back()
      await waitForCondition(() => routeProgress.phase === 'error')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(router.options.history.location).toBe('/end')
      vi.advanceTimersByTime(700)
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it('blocks an old untaggable push redirect while a same-target history navigation is latest', async () => {
    const router = createUntaggableRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    const historyStarted = deferred()
    const historyGate = deferred()
    let testing = false
    let guardCalls = 0
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      guardCalls += 1
      if (guardCalls === 1) {
        oldStarted.resolve()
        await oldGate.promise
        return '/stale'
      }
    })
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior' && guardCalls === 2) {
        historyStarted.resolve()
        await historyGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/current')
    await router.push('/end')
    testing = true

    const old = router.push('/prior')
    await oldStarted.promise
    router.go(-2)
    await historyStarted.promise
    const historyId = routeProgress.navigationId
    oldGate.resolve()
    await old
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(routeProgress.navigationId).toBe(historyId)
    expect(routeProgress.phase).toBe('loading')

    historyGate.resolve()
    await new Promise((resolve) => setTimeout(resolve, 10))
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(router.options.history.location).toBe('/prior')
    expect(routeProgress.navigationId).toBe(historyId)
  })

  it('rolls back to the committed page without skipping forward entries when untagged history fails', async () => {
    const router = createUntaggableRouter()
    let testing = false
    router.beforeEach((to) => {
      if (testing && to.path === '/prior') return false
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    await router.push('/extra')
    router.back()
    await waitForCondition(
      () => router.currentRoute.value.path === '/end',
    )
    testing = true

    router.back()
    await new Promise((resolve) => setTimeout(resolve, 10))
    await waitForCondition(() => routeProgress.phase === 'error')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')

    router.forward()
    await waitForCondition(
      () => router.currentRoute.value.path === '/extra',
    )
    expect(router.currentRoute.value.path).toBe('/extra')
    expect(router.options.history.location).toBe('/extra')
  })

  it.each(['abort', 'reject'] as const)(
    'does not over-undo an old boundary-clamped history rollback (%s)',
    async (mode) => {
      const router = createTestRouter()
      const oldStarted = deferred()
      const oldGate = deferred()
      let testing = false
      router.beforeResolve(async (to) => {
        if (testing && to.path === '/prior') {
          oldStarted.resolve()
          await oldGate.promise
          if (mode === 'abort') return false
          throw new Error('old boundary failure')
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/end')
      testing = true

      router.back()
      await oldStarted.promise
      router.forward()
      await waitForCondition(
        () => router.currentRoute.value.path === '/end',
      )
      oldGate.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(router.currentRoute.value.path).toBe('/end')
      expect(router.options.history.location).toBe('/end')
      expect(routeProgress.phase).toBe('idle')
    },
  )

  it.each(['abort', 'reject'] as const)(
    'does not let an old history failure move a newer pushed page (%s)',
    async (mode) => {
      const router = createTestRouter()
      const oldStarted = deferred()
      const oldGate = deferred()
      let testing = false
      router.beforeResolve(async (to) => {
        if (testing && to.path === '/prior') {
          oldStarted.resolve()
          await oldGate.promise
          if (mode === 'abort') return false
          throw new Error('old pushed-page failure')
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/end')
      testing = true

      router.back()
      await oldStarted.promise
      expect(await router.push('/new')).toBeUndefined()
      oldGate.resolve()
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(router.currentRoute.value.path).toBe('/new')
      expect(router.options.history.location).toBe('/new')
      expect(routeProgress.phase).toBe('success')
    },
  )

  it('only compensates the actual distance after a partially clamped history move', async () => {
    const router = createTestRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    let testing = false
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior') {
        oldStarted.resolve()
        await oldGate.promise
        return false
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/mid')
    await router.push('/end')
    testing = true

    router.go(-2)
    await oldStarted.promise
    router.forward()
    await waitForCondition(
      () => router.currentRoute.value.path === '/mid',
    )
    oldGate.resolve()
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(router.currentRoute.value.path).toBe('/mid')
    expect(router.options.history.location).toBe('/mid')
    expect(routeProgress.phase).toBe('success')
  })

  it('preserves forward entries and state after a pending silent move aborts', async () => {
    const router = createTestRouter()
    const backStarted = deferred()
    const backGate = deferred()
    let testing = false
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior') {
        backStarted.resolve()
        await backGate.promise
        return false
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push({ path: '/end', state: { label: 'end' } })
    await router.push('/extra')
    await router.push('/last')
    router.go(-2)
    await waitForCondition(
      () => router.currentRoute.value.path === '/end',
    )
    testing = true

    router.back()
    await backStarted.promise
    expect(router.options.history.location).toBe('/prior')
    router.options.history.go(1, false)
    expect(router.options.history.location).toBe('/end')
    backGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'error')
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')
    expect(router.options.history.state.label).toBe('end')

    router.forward()
    await waitForCondition(
      () => router.currentRoute.value.path === '/extra',
    )
    expect(router.currentRoute.value.path).toBe('/extra')
    expect(router.options.history.location).toBe('/extra')
  })

  it('allows a reused Error object on a later untagged history navigation', async () => {
    const router = createUntaggableRouter()
    const sharedError = new Error('cached failure')
    let testing = false
    router.beforeEach((to) => {
      if (to.path === '/first') throw sharedError
      if (testing && to.path === '/prior') throw sharedError
    })
    installRouteProgress(router)
    await router.push('/')
    const firstResult = await router
      .push('/first')
      .catch((error: unknown) => error)
    expect(firstResult).toBe(sharedError)
    expect(routeProgress.phase).toBe('error')

    await router.push('/prior')
    await router.push('/end')
    testing = true
    router.back()
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(routeProgress.phase).toBe('error')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(router.options.history.location).toBe('/end')
  })

  it('ignores a non-object rejection from an old untagged push while history is latest', async () => {
    const router = createUntaggableRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    const historyStarted = deferred()
    const historyGate = deferred()
    let testing = false
    let guardCalls = 0
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      guardCalls += 1
      if (guardCalls === 1) {
        oldStarted.resolve()
        await oldGate.promise
        throw 'old failure'
      }
    })
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior' && guardCalls === 2) {
        historyStarted.resolve()
        await historyGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/current')
    await router.push('/end')
    testing = true

    const old = router.push('/prior').catch((error: unknown) => error)
    await oldStarted.promise
    router.go(-2)
    await historyStarted.promise
    const historyId = routeProgress.navigationId
    oldGate.resolve()
    expect(await old).toBe('old failure')
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(routeProgress.navigationId).toBe(historyId)
    expect(routeProgress.phase).toBe('loading')

    historyGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(router.options.history.location).toBe('/prior')
  })

  it('does not let an old untaggable redirect to the same latest target commit its state', async () => {
    const router = createUntaggableRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    const latestStarted = deferred()
    const latestGate = deferred()
    let testing = false
    let calls = 0
    router.beforeResolve(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStarted.resolve()
        await oldGate.promise
        return { path: '/prior', state: { old: true } }
      }
      if (calls === 2) {
        latestStarted.resolve()
        await latestGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push({ path: '/prior', state: { old: false } })
    await router.push('/end')
    testing = true

    const old = router.push('/prior')
    await oldStarted.promise
    router.back()
    await latestStarted.promise
    const latestId = routeProgress.navigationId
    oldGate.resolve()
    await old
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(routeProgress.navigationId).toBe(latestId)
    expect(routeProgress.phase).toBe('loading')

    latestGate.resolve()
    await new Promise((resolve) => setTimeout(resolve, 10))
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(router.options.history.location).toBe('/prior')
    expect(router.options.history.state.old).toBe(false)
    expect(routeProgress.navigationId).toBe(latestId)
  })

  it.each([
    ['error', 'latest-first'],
    ['error', 'old-first'],
    ['string', 'latest-first'],
    ['string', 'old-first'],
  ] as const)(
    'settles competing untagged failures with the same %s value (%s)',
    async (kind, order) => {
      const router = createUntaggableRouter()
      const shared = kind === 'error' ? new Error('shared failure') : 'bad'
      const oldStarted = deferred()
      const oldGate = deferred()
      const latestStarted = deferred()
      const latestGate = deferred()
      let testing = false
      let calls = 0
      router.beforeEach(async (to) => {
        if (!testing || to.path !== '/prior') return
        calls += 1
        if (calls === 1) {
          oldStarted.resolve()
          await oldGate.promise
          throw shared
        }
        if (calls === 2) {
          latestStarted.resolve()
          await latestGate.promise
          throw shared
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/current')
      await router.push('/end')
      testing = true

      const old = router.push('/prior').catch((error: unknown) => error)
      await oldStarted.promise
      router.go(-2)
      await latestStarted.promise
      if (order === 'latest-first') {
        latestGate.resolve()
        await new Promise((resolve) => setTimeout(resolve, 5))
        oldGate.resolve()
        expect(await old).toBe(shared)
      } else {
        oldGate.resolve()
        expect(await old).toBe(shared)
        latestGate.resolve()
      }
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(routeProgress.phase).toBe('error')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(router.options.history.location).toBe('/end')
    },
  )

  it('keeps the original history target through a recovery after a pending silent move', async () => {
    const router = createTestRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    const backStarted = deferred()
    const backGate = deferred()
    let testing = false
    let priorCalls = 0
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
    await router.push('/prior')
    await router.push('/mid')
    await router.push('/end')
    testing = true

    const old = router.push('/old-slow')
    await oldStarted.promise
    router.go(-2)
    await backStarted.promise
    router.options.history.go(1, false)
    expect(router.options.history.location).toBe('/mid')
    oldGate.resolve()
    await old
    backGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(router.options.history.location).toBe('/prior')

    router.forward()
    await waitForCondition(
      () => router.currentRoute.value.path === '/mid',
    )
    expect(router.options.history.location).toBe('/mid')
  })

  it.each(['abort', 'reject'] as const)(
    'ignores an older same-URL untagged history failure after it passed progress (%s)',
    async (mode) => {
      const router = createUntaggableRouter()
      const oldStarted = deferred()
      const oldGate = deferred()
      const latestStarted = deferred()
      const latestGate = deferred()
      let testing = false
      let calls = 0
      router.beforeResolve(async (to) => {
        if (!testing || to.path !== '/prior') return
        calls += 1
        if (calls === 1) {
          oldStarted.resolve()
          await oldGate.promise
          if (mode === 'abort') return false
          throw new Error('old same-url history failed')
        }
        if (calls === 2) {
          latestStarted.resolve()
          await latestGate.promise
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/mid')
      await router.push('/prior')
      await router.push('/end')
      testing = true

      router.back()
      await oldStarted.promise
      router.go(-2)
      await latestStarted.promise
      const latestId = routeProgress.navigationId
      oldGate.resolve()
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(routeProgress.navigationId).toBe(latestId)
      expect(routeProgress.phase).toBe('loading')

      latestGate.resolve()
      await waitForCondition(() => routeProgress.phase === 'success')
      expect(router.currentRoute.value.path).toBe('/prior')
      expect(router.options.history.location).toBe('/prior')
      expect(routeProgress.navigationId).toBe(latestId)

      router.forward()
      await waitForCondition(
        () => router.currentRoute.value.path === '/mid',
      )
      expect(router.options.history.location).toBe('/mid')
    },
  )

  it.each([
    ['error', 'latest-first'],
    ['error', 'old-first'],
    ['string', 'latest-first'],
  ] as const)(
    'does not let a redirected old failure claim the latest history failure (%s, %s)',
    async (kind, order) => {
      const router = createUntaggableRouter()
      const shared = kind === 'error' ? new Error('redirected shared') : 'bad'
      const oldStarted = deferred()
      const oldGate = deferred()
      const latestStarted = deferred()
      const latestGate = deferred()
      let testing = false
      let stage: 'old' | 'latest' | 'done' = 'old'
      router.beforeResolve(async (to) => {
        if (!testing) return
        if (stage === 'old' && to.path === '/prior') {
          return '/other'
        }
        if (stage === 'old' && to.path === '/other') {
          oldStarted.resolve()
          await oldGate.promise
          throw shared
        }
        if (stage === 'latest' && to.path === '/prior') {
          latestStarted.resolve()
          await latestGate.promise
          throw shared
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/end')
      testing = true

      const old = router.replace('/prior').catch((error: unknown) => error)
      await oldStarted.promise
      stage = 'latest'
      router.back()
      await latestStarted.promise
      if (order === 'latest-first') {
        latestGate.resolve()
        await new Promise((resolve) => setTimeout(resolve, 5))
        oldGate.resolve()
        expect(await old).toBe(shared)
      } else {
        oldGate.resolve()
        expect(await old).toBe(shared)
        latestGate.resolve()
      }
      stage = 'done'
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(routeProgress.phase).toBe('error')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(router.options.history.location).toBe('/end')
    },
  )

  it('does not let an encoded replace failure claim a canonical history failure', async () => {
    const router = createUntaggableRouter()
    const oldStarted = deferred()
    const oldGate = deferred()
    const latestStarted = deferred()
    const latestGate = deferred()
    let testing = false
    let calls = 0
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStarted.resolve()
        await oldGate.promise
        throw new Error('encoded old failure')
      }
    })
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior' && calls === 2) {
        latestStarted.resolve()
        await latestGate.promise
      }
    })
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior?q=a+b')
    await router.push('/end')
    testing = true

    const old = router
      .replace('/prior?q=a%20b')
      .catch((error: Error) => error)
    await oldStarted.promise
    router.back()
    await latestStarted.promise
    const latestId = routeProgress.navigationId
    oldGate.resolve()
    expect(await old).toBeInstanceOf(Error)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(routeProgress.navigationId).toBe(latestId)
    expect(routeProgress.phase).toBe('loading')

    latestGate.resolve()
    await waitForCondition(() => routeProgress.phase === 'success')
    expect(router.currentRoute.value.fullPath).toBe('/prior?q=a+b')
    expect(router.options.history.location).toBe('/prior?q=a+b')
  })

  it('keeps the real Memory History cursor unchanged when installed late', async () => {
    const shared = { x: 1 }
    const router = createTestRouter()
    await router.push('/')
    await router.push('/a')
    await router.push({ path: '/x', force: true, state: shared })
    await router.push({ path: '/x', force: true, state: shared })
    await router.push('/end')
    router.go(-3)
    await waitForCondition(
      () => router.currentRoute.value.path === '/a',
    )
    const locationBefore = router.options.history.location
    const stateBefore = router.options.history.state
    installRouteProgress(router)
    expect(router.options.history.location).toBe(locationBefore)
    expect(router.options.history.state).toBe(stateBefore)
    router.options.history.go(-1, false)
    expect(router.options.history.location).toBe('/')
  })

  it('ignores throwing metadata getters on unrelated routes and restores earlier records', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { name: 'home', path: '/home', components: {} },
        { name: 'safe', path: '/safe', components: {} },
        {
          name: 'bad',
          path: '/bad',
          components: {},
          meta: {},
        },
        {
          name: 'vuepress-route',
          path: '/:catchAll(.*)',
          components: {},
        },
      ],
    })
    const badRecord = router.getRoutes().find((record) => record.name === 'bad')!
    Object.defineProperty(badRecord, 'meta', {
      configurable: true,
      get() {
        throw new Error('record getter')
      },
    })
    const originalMetas = router
      .getRoutes()
      .filter((record) => record.name !== 'bad')
      .map((record) => record.meta)
    installRouteProgress(router)
    await router.push('/home')
    expect(await router.push('/safe')).toBeUndefined()
    expect(router.currentRoute.value.path).toBe('/safe')
    const restoredMetas = router
      .getRoutes()
      .filter((record) => record.name !== 'bad')
      .map((record) => record.meta)
    expect(restoredMetas).toEqual(originalMetas)
    expect(
      originalMetas.every(
        (meta) => Object.getOwnPropertySymbols(meta).length === 0,
      ),
    ).toBe(true)
  })

  it('preserves metadata getter receivers on hidden properties and private fields', async () => {
    const hiddenMeta: Record<PropertyKey, unknown> & { value?: number } = {
      get value() {
        return (this as { hidden?: number }).hidden
      },
    }
    Object.defineProperty(hiddenMeta, 'hidden', {
      value: 42,
      enumerable: false,
      configurable: true,
    })
    class PrivateMeta {
      #value = 43
      constructor() {
        Object.defineProperty(this, 'value', {
          enumerable: true,
          configurable: true,
          get(this: PrivateMeta) {
            return this.#value
          },
        })
      }
    }
    const privateMeta = Object.freeze(new PrivateMeta())
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/hidden', meta: hiddenMeta, component: { template: '<div />' } },
        { path: '/private', meta: privateMeta, component: { template: '<div />' } },
      ],
    })
    installRouteProgress(router)
    await router.push('/hidden')
    expect(router.currentRoute.value.meta.value).toBe(42)
    await router.push('/private')
    expect(router.currentRoute.value.meta.value).toBe(43)
    expect(router.getRoutes()[0]!.meta).toBe(hiddenMeta)
    expect(router.getRoutes()[1]!.meta).toBe(privateMeta)
  })

  it('supports redirects after the progress guard without marker injection and degrades early ones', async () => {
    const supported = createUntaggableRouter()
    installRouteProgress(supported)
    supported.beforeResolve((to) => {
      if (to.path === '/start') return '/landing'
    })
    await supported.push('/')
    expect(await supported.push('/start')).toBeUndefined()
    expect(supported.currentRoute.value.path).toBe('/landing')
    expect(supported.options.history.location).toBe('/landing')
    expect(routeProgress.phase).toBe('success')

    resetRouteProgress()
    const degraded = createUntaggableRouter()
    degraded.beforeEach((to) => {
      if (to.path === '/start') return '/landing'
    })
    installRouteProgress(degraded)
    await degraded.push('/')
    const result = await degraded.push('/start')
    expect(result?.type).toBe(4)
    expect(degraded.currentRoute.value.path).toBe('/')
    expect(degraded.options.history.location).toBe('/')
    expect(routeProgress.phase).toBe('error')
  })
})
