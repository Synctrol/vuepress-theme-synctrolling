import { afterEach, describe, expect, it } from 'vitest'
import {
  createRouter,
  type RouterHistory,
} from 'vue-router'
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

async function waitForAsyncCondition(
  predicate: () => boolean,
  timeoutMs = 1000,
): Promise<void> {
  const startedAt = Date.now()
  while (!predicate()) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error('condition was not reached')
    }
    await new Promise((resolve) => setTimeout(resolve, 1))
  }
}

type SimEntry = { location: string; state: Record<string, unknown> }

function createSimulatedWebHistory(initial = '/'): RouterHistory & {
  debugEntries: () => SimEntry[]
  debugIndex: () => number
} {
  const entries: SimEntry[] = [
    { location: initial, state: { position: 0 } },
  ]
  let index = 0
  let currentLocation = initial
  let currentState = entries[0]!.state
  let pauseLocation: string | null = null
  let destroyed = false
  let listeners: Array<
    (
      to: string,
      from: string,
      info: { delta: number; type: 'pop'; direction: string },
    ) => void
  > = []

  const updateCurrent = () => {
    currentLocation = entries[index]!.location
    currentState = entries[index]!.state
  }

  const onPopstate = () => {
    if (destroyed) return
    const from = currentLocation
    const fromState = currentState
    updateCurrent()
    if (pauseLocation !== null && pauseLocation === from) {
      pauseLocation = null
      return
    }
    const to = currentLocation
    const toState = currentState
    const delta =
      Number(toState.position ?? index) -
      Number(fromState.position ?? index)
    const info = {
      delta,
      type: 'pop' as const,
      direction: delta < 0 ? 'back' : delta > 0 ? 'forward' : 'unknown',
    }
    for (const listener of [...listeners]) {
      listener(to, from, info)
    }
  }
  window.addEventListener('popstate', onPopstate, false)

  const history = {
    base: '',
    createHref: (location: string) => location,
    get location() {
      return currentLocation
    },
    get state() {
      return currentState
    },
    pauseListeners() {
      pauseLocation = currentLocation
    },
    listen(
      callback: (
        to: string,
        from: string,
        info: { delta: number; type: 'pop'; direction: string },
      ) => void,
    ) {
      listeners.push(callback)
      return () => {
        const indexOf = listeners.indexOf(callback)
        if (indexOf !== -1) listeners.splice(indexOf, 1)
      }
    },
    push(to: string, data?: Record<string, unknown>) {
      entries.splice(index + 1)
      entries.push({
        location: to,
        state: { ...(data ?? {}), position: index + 1 },
      })
      index += 1
      updateCurrent()
    },
    replace(to: string, data?: Record<string, unknown>) {
      entries[index] = {
        location: to,
        state: {
          ...entries[index]!.state,
          ...(data ?? {}),
          position: index,
        },
      }
      updateCurrent()
    },
    go(delta: number, triggerListeners = true) {
      if (!triggerListeners) {
        pauseLocation = currentLocation
      }
      const target = Math.max(
        0,
        Math.min(entries.length - 1, index + delta),
      )
      setTimeout(() => {
        if (destroyed) return
        if (target === index) {
          pauseLocation = null
          return
        }
        index = target
        window.dispatchEvent(new Event('popstate'))
      }, 0)
    },
    destroy() {
      destroyed = true
      listeners = []
      window.removeEventListener('popstate', onPopstate, false)
    },
    debugEntries: () => entries.map((entry) => ({ ...entry })),
    debugIndex: () => index,
  }
  return history as unknown as RouterHistory & {
    debugEntries: () => SimEntry[]
    debugIndex: () => number
  }
}

function createTestRouter(history: RouterHistory) {
  return createRouter({
    history,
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

let cleanupHistory: (() => void) | undefined

afterEach(() => {
  cleanupHistory?.()
  cleanupHistory = undefined
  resetRouteProgress()
})

describe('route progress with Web History', () => {
  it('handles a normal browser back navigation', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createTestRouter(history)
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    router.back()
    await waitForAsyncCondition(
      () => router.currentRoute.value.path === '/prior',
    )
    expect(history.location).toBe('/prior')
    expect(routeProgress.phase).toBe('success')
  })

  it('handles popstate failures when installed after the initial navigation', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createTestRouter(history)
    let block = false
    router.beforeEach((to) => {
      if (block && to.path === '/prior') return false
    })
    await router.push('/')
    installRouteProgress(router)
    await router.push('/prior')
    await router.push('/end')
    block = true

    router.back()
    await waitForAsyncCondition(
      () => routeProgress.phase === 'error',
    )
    await waitForAsyncCondition(() => history.location === '/end')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(history.location).toBe('/end')
    expect(history.debugIndex()).toBe(2)
  })

  it.each(['redirect', 'abort', 'reject'] as const)(
    'keeps a late-installed same-target history navigation latest after an old history failure (%s)',
    async (mode) => {
      const history = createSimulatedWebHistory()
      cleanupHistory = () => history.destroy()
      const router = createTestRouter(history)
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
          if (mode === 'redirect') return '/stale'
          if (mode === 'abort') return false
          throw new Error('old history failure')
        }
        if (calls === 2) {
          latestStarted.resolve()
          await latestGate.promise
        }
      })
      await router.push('/')
      await router.push('/prior')
      await router.push('/mid')
      await router.push('/prior')
      await router.push('/end')
      installRouteProgress(router)
      testing = true

      router.back()
      await oldStarted.promise
      router.go(-2)
      await latestStarted.promise
      const latestId = routeProgress.navigationId
      oldGate.resolve()
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(routeProgress.navigationId).toBe(latestId)
      expect(routeProgress.phase).toBe('loading')

      latestGate.resolve()
      await waitForAsyncCondition(
        () => routeProgress.phase === 'success',
      )
      expect(router.currentRoute.value.path).toBe('/prior')
      expect(history.location).toBe('/prior')
      expect(history.debugIndex()).toBe(1)
      expect(routeProgress.navigationId).toBe(latestId)
    },
  )

  it.each(['redirect', 'abort', 'reject'] as const)(
    'keeps a late-installed same-target push latest after an old history failure (%s)',
    async (mode) => {
      const history = createSimulatedWebHistory()
      cleanupHistory = () => history.destroy()
      const router = createTestRouter(history)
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
          if (mode === 'redirect') return '/stale'
          if (mode === 'abort') return false
          throw new Error('old late history failure')
        }
        if (calls === 2) {
          latestStarted.resolve()
          await latestGate.promise
        }
      })
      await router.push('/')
      await router.push('/prior')
      await router.push('/end')
      installRouteProgress(router)
      testing = true

      router.back()
      await oldStarted.promise
      const latest = router.push('/prior')
      await latestStarted.promise
      const latestId = routeProgress.navigationId
      oldGate.resolve()
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(routeProgress.navigationId).toBe(latestId)
      expect(routeProgress.phase).toBe('loading')

      latestGate.resolve()
      expect(await latest).toBeUndefined()
      await waitForAsyncCondition(
        () => routeProgress.phase === 'success',
      )
      expect(router.currentRoute.value.path).toBe('/prior')
      expect(history.location).toBe('/prior')
      expect(routeProgress.navigationId).toBe(latestId)
    },
  )

  it('rolls back once when a late-installed untaggable history failure has forward entries', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createRouter({
      history,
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
    let testing = false
    router.beforeEach((to) => {
      if (testing && to.path === '/prior') return false
    })
    await router.push('/')
    await router.push('/prior')
    await router.push('/middle')
    await router.push('/prior')
    await router.push('/end')
    await router.push('/extra')
    installRouteProgress(router)
    router.back()
    await waitForAsyncCondition(
      () => router.currentRoute.value.path === '/end',
    )
    testing = true

    router.back()
    await waitForAsyncCondition(
      () => routeProgress.phase === 'error',
    )
    await waitForAsyncCondition(() => history.location === '/end')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(history.location).toBe('/end')
    expect(history.debugIndex()).toBe(4)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(history.location).toBe('/end')

    history.go(1)
    await waitForAsyncCondition(
      () => router.currentRoute.value.path === '/extra',
    )
    expect(history.location).toBe('/extra')
  })

  it('keeps an untagged source identity through mixed-meta redirects', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createRouter({
      history,
      routes: [
        {
          path: '/prior',
          meta: Object.freeze({ fixed: true }),
          component: { template: '<div />' },
        },
        {
          path: '/:catchAll(.*)',
          component: { template: '<div />' },
        },
      ],
    })
    for (const record of router.getRoutes()) {
      if (record.path === '/prior') {
        Object.defineProperty(record, 'meta', { writable: false })
      }
    }
    let redirect = false
    router.beforeResolve((to) => {
      if (!redirect) return
      if (to.path === '/prior') return '/other'
      if (to.path === '/other') return '/final'
    })
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    installRouteProgress(router)
    redirect = true

    router.back()
    await waitForAsyncCondition(
      () => routeProgress.phase === 'success',
    )
    expect(router.currentRoute.value.path).toBe('/final')
    expect(history.location).toBe('/final')
  })

  it.each(['abort', 'reject'] as const)(
    'settles a mixed-meta redirect whose target fails before progress (%s)',
    async (mode) => {
      const history = createSimulatedWebHistory()
      cleanupHistory = () => history.destroy()
      const router = createRouter({
        history,
        routes: [
          {
            path: '/prior',
            meta: Object.freeze({ fixed: true }),
            component: { template: '<div />' },
          },
          {
            path: '/:catchAll(.*)',
            component: { template: '<div />' },
          },
        ],
      })
      for (const record of router.getRoutes()) {
        if (record.path === '/prior') {
          Object.defineProperty(record, 'meta', { writable: false })
        }
      }
      router.beforeEach((to) => {
        if (to.path === '/other') {
          if (mode === 'abort') return false
          throw new Error('early target failure')
        }
      })
      await router.push('/')
      await router.push('/prior')
      await router.push('/end')
      installRouteProgress(router)
      let redirect = false
      router.beforeResolve((to) => {
        if (redirect && to.path === '/prior') return '/other'
      })
      redirect = true

      router.back()
      await waitForAsyncCondition(
        () => routeProgress.phase === 'error',
      )
      await waitForAsyncCondition(() => history.location === '/end')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(history.location).toBe('/end')
      expect(routeProgress.phase).toBe('error')
    },
  )

  it('only installs the persistent meta getter for late installation', () => {
    const earlyHistory = createSimulatedWebHistory()
    cleanupHistory = () => earlyHistory.destroy()
    const earlyRouter = createTestRouter(earlyHistory)
    installRouteProgress(earlyRouter)
    expect(
      Object.getOwnPropertySymbols(earlyRouter.getRoutes()[0]!.meta),
    ).toHaveLength(0)

    resetRouteProgress()
    cleanupHistory?.()
    cleanupHistory = undefined
    const lateHistory = createSimulatedWebHistory()
    cleanupHistory = () => lateHistory.destroy()
    const lateRouter = createTestRouter(lateHistory)
    return lateRouter.push('/').then(() => {
      installRouteProgress(lateRouter)
      expect(
        Object.getOwnPropertySymbols(
          lateRouter.getRoutes()[0]!.meta,
        ).length,
      ).toBeGreaterThan(0)
    })
  })

  it('keeps public silent history moves working', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createTestRouter(history)
    installRouteProgress(router)
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    const navigationId = routeProgress.navigationId
    const phase = routeProgress.phase

    history.go(-1, false)
    await waitForAsyncCondition(() => history.location === '/prior')
    expect(router.currentRoute.value.path).toBe('/end')
    expect(routeProgress.navigationId).toBe(navigationId)
    expect(routeProgress.phase).toBe(phase)
    expect(history.debugIndex()).toBe(1)
  })

  it('keeps encoded route-record and guard redirects intact on Web History', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createTestRouter(history)
    router.beforeEach((to) => {
      if (to.path === '/guard') {
        return { path: '/slow', query: to.query, hash: to.hash }
      }
    })
    installRouteProgress(router)
    await router.push('/current')

    expect(await router.replace('/record?q=a%20b#%41')).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/slow?q=a+b#A')
    expect(history.location).toBe('/slow?q=a+b#A')
    expect(routeProgress.phase).toBe('success')

    expect(await router.replace('/guard?q=c%20d#%42')).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe('/slow?q=c+d#B')
    expect(history.location).toBe('/slow?q=c+d#B')
    expect(routeProgress.phase).toBe('success')
  })

  it.each(['abort', 'reject'] as const)(
    'settles a Web History failure before the progress guard (%s)',
    async (mode) => {
      const history = createSimulatedWebHistory()
      cleanupHistory = () => history.destroy()
      const router = createTestRouter(history)
      let block = false
      router.beforeEach((to) => {
        if (block && to.path === '/prior') {
          if (mode === 'abort') return false
          throw new Error('early web history failure')
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/prior')
      await router.push('/end')
      block = true

      router.back()
      await waitForAsyncCondition(
        () => routeProgress.phase === 'error',
      )
      await waitForAsyncCondition(() => history.location === '/end')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(history.location).toBe('/end')
      expect(history.debugIndex()).toBe(2)
    },
  )

  it('recovers through replace and preserves navigation id, forward entries and state', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createTestRouter(history)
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
    await router.push({ path: '/prior', state: { tag: 'prior' } })
    await router.push('/current')
    await router.push('/end')
    testing = true

    const old = router.push('/old-slow')
    await oldStarted.promise
    router.go(-2)
    await backStarted.promise
    const navigationId = routeProgress.navigationId
    oldGate.resolve()
    await old
    backGate.resolve()
    await waitForAsyncCondition(
      () => routeProgress.phase === 'success',
    )
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(history.location).toBe('/prior')
    expect(history.state.tag).toBe('prior')
    expect(routeProgress.navigationId).toBe(navigationId)
    expect(history.debugEntries().map((entry) => entry.location)).toEqual([
      '/',
      '/prior',
      '/current',
      '/end',
    ])
    expect(history.debugIndex()).toBe(1)

    history.go(1)
    await waitForAsyncCondition(
      () => router.currentRoute.value.path === '/current',
    )
    expect(history.location).toBe('/current')
    expect(history.debugIndex()).toBe(2)
  })

  it.each(['abort', 'reject'] as const)(
    'restores the origin when a recovered history navigation fails (%s)',
    async (mode) => {
      const history = createSimulatedWebHistory()
      cleanupHistory = () => history.destroy()
      const router = createTestRouter(history)
      const oldStarted = deferred()
      const oldGate = deferred()
      const backStarted = deferred()
      const backGate = deferred()
      let testing = false
      let latestCalls = 0
      router.beforeResolve(async (to) => {
        if (to.path === '/old-slow') {
          oldStarted.resolve()
          await oldGate.promise
          return '/stale'
        }
        if (testing && to.path === '/latest') {
          latestCalls += 1
          if (latestCalls === 1) {
            backStarted.resolve()
            await backGate.promise
          } else if (mode === 'abort') {
            return false
          } else {
            throw new Error('web recovery failed')
          }
        }
      })
      installRouteProgress(router)
      await router.push('/')
      await router.push('/latest')
      await router.push('/about')
      testing = true

      const old = router.push('/old-slow')
      await oldStarted.promise
      router.back()
      await backStarted.promise
      oldGate.resolve()
      await old
      backGate.resolve()
      await waitForAsyncCondition(
        () => routeProgress.phase === 'error',
      )
      await waitForAsyncCondition(() => history.location === '/about')
      expect(router.currentRoute.value.path).toBe('/about')
      expect(history.location).toBe('/about')
      expect(history.debugIndex()).toBe(2)
    },
  )

  it.each(['abort', 'reject'] as const)(
    'restores cumulative overlapping browser backs on failure (%s)',
    async (mode) => {
      const history = createSimulatedWebHistory()
      cleanupHistory = () => history.destroy()
      const router = createTestRouter(history)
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
          throw new Error('prior web failure')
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
      await waitForAsyncCondition(
        () => routeProgress.phase === 'error',
      )
      await waitForAsyncCondition(() => history.location === '/end')
      expect(router.currentRoute.value.path).toBe('/end')
      expect(history.location).toBe('/end')
      expect(history.debugIndex()).toBe(3)
    },
  )

  it('does not roll back a new page when an old history guard aborts late', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createTestRouter(history)
    const currentStarted = deferred()
    const currentGate = deferred()
    let testing = false
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/current') {
        currentStarted.resolve()
        await currentGate.promise
        return false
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
    await waitForAsyncCondition(
      () => router.currentRoute.value.path === '/prior',
    )
    expect(history.location).toBe('/prior')
    expect(routeProgress.phase).toBe('success')

    currentGate.resolve()
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(history.location).toBe('/prior')
    expect(history.debugIndex()).toBe(1)
    expect(routeProgress.phase).toBe('success')
  })

  it('ignores an old same-target push failure while Web history is loading', async () => {
    const history = createSimulatedWebHistory()
    cleanupHistory = () => history.destroy()
    const router = createTestRouter(history)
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
          return false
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

    const old = router.push('/prior')
    await oldStarted.promise
    router.go(-2)
    await historyStarted.promise
    const navigationId = routeProgress.navigationId
    expect(routeProgress.phase).toBe('loading')

    oldGate.resolve()
    await old
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(routeProgress.navigationId).toBe(navigationId)
    expect(routeProgress.phase).toBe('loading')

    historyGate.resolve()
    await waitForAsyncCondition(
      () => routeProgress.phase === 'success',
    )
    expect(router.currentRoute.value.path).toBe('/prior')
    expect(history.location).toBe('/prior')
    expect(routeProgress.navigationId).toBe(navigationId)
  })
})
