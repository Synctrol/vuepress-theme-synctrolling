import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function findExecutable(candidates) {
  return candidates.find((candidate) => candidate && existsSync(candidate))
}

function findPlaywrightChrome(directory, depth = 0) {
  if (depth > 4 || !existsSync(directory)) return undefined
  let entries
  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch {
    return undefined
  }
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isFile()) {
      if (
        entry.name === 'chrome-headless-shell' ||
        entry.name === 'headless_shell' ||
        entry.name === 'chrome' ||
        entry.name === 'chromium'
      ) {
        return fullPath
      }
    } else if (entry.isDirectory()) {
      const found = findPlaywrightChrome(fullPath, depth + 1)
      if (found) return found
    }
  }
  return undefined
}

function findChrome() {
  const fromEnv = findExecutable([
    process.env.SYNCTROL_CHROME_PATH,
    process.env.CHROME_PATH,
  ])
  if (fromEnv) return fromEnv
  const direct = findExecutable([
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ])
  if (direct) return direct
  return (
    findPlaywrightChrome(
      path.join(os.homedir(), 'Library/Caches/ms-playwright'),
    ) ??
    findPlaywrightChrome(path.join(os.homedir(), '.cache/ms-playwright'))
  )
}

const chrome = findChrome()
if (!chrome) {
  console.log(
    'test-navigation-browser: skipped (set SYNCTROL_CHROME_PATH to a Chromium executable)',
  )
  process.exit(0)
}

let esbuild
try {
  esbuild = createRequire(path.join(root, 'package.json'))('esbuild')
} catch {
  console.log('test-navigation-browser: skipped (esbuild unavailable)')
  process.exit(0)
}

const entry = `
import { createRouter, createWebHistory } from 'vue-router'
import { installPageScrollBehavior } from ${JSON.stringify(
  path.join(root, 'src/client/navigation/page-transition.ts'),
)}
import { installRouteProgress, routeProgress } from ${JSON.stringify(
  path.join(root, 'src/client/navigation/route-progress.ts'),
)}

const scenario = location.pathname.split('/').filter(Boolean)[0] || 'history'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const report = (value) => {
  document.getElementById('result').textContent = JSON.stringify(value)
}
const routes = [
  { name: 'vuepress-route', path: '/:catchAll(.*)', components: {} },
]
const run = async () => {
  if (scenario === 'history') {
    const router = createRouter({ history: createWebHistory(), routes })
    const errors = []
    router.afterEach((to, from, failure) => {
      if (failure) errors.push({ to: to.fullPath, type: failure.type })
    })
    installPageScrollBehavior(router)
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push({ path: '/prior', state: { foo: 12 } })
    await router.push('/end')
    window.history.back()
    await sleep(900)
    const back = {
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      state: history.state,
      errors: [...errors],
    }
    window.history.forward()
    await sleep(900)
    report({
      back,
      forward: {
        location: location.pathname,
        route: router.currentRoute.value.fullPath,
        phase: routeProgress.phase,
        errors: [...errors],
      },
    })
    return
  }

  if (scenario === 'pop-fail-abort' || scenario === 'pop-fail-reject') {
    let testing = false
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeEach((to) => {
      if (testing && to.path === '/prior') {
        if (scenario === 'pop-fail-abort') return false
        throw new Error('real pop reject')
      }
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    testing = true
    window.history.back()
    await sleep(1000)
    report({
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
    })
    return
  }

  if (scenario === 'recovery') {
    let testing = false
    let oldStartedResolve
    let oldGateResolve
    let backStartedResolve
    let backGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const backStarted = new Promise((resolve) => (backStartedResolve = resolve))
    const backGate = new Promise((resolve) => (backGateResolve = resolve))
    const router = createRouter({ history: createWebHistory(), routes })
    let priorCalls = 0
    router.beforeResolve(async (to) => {
      if (to.path === '/old-slow') {
        oldStartedResolve()
        await oldGate
        return '/stale'
      }
      if (testing && to.path === '/prior') {
        priorCalls += 1
        if (priorCalls === 1) {
          backStartedResolve()
          await backGate
        }
      }
    })
    const errors = []
    router.afterEach((to, from, failure) => {
      if (failure) errors.push({ to: to.fullPath, type: failure.type })
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push({ path: '/prior', state: { foo: 12 } })
    await router.push('/current')
    await router.push('/end')
    testing = true
    const old = router.push('/old-slow').catch((error) => ({ rejected: String(error) }))
    await oldStarted
    window.history.go(-2)
    await backStarted
    const navigationId = routeProgress.navigationId
    oldGateResolve()
    await old
    backGateResolve()
    await sleep(900)
    const afterRecovery = {
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      state: history.state,
      phase: routeProgress.phase,
      navigationId,
      currentNavigationId: routeProgress.navigationId,
      errors: [...errors],
    }
    window.history.forward()
    await sleep(900)
    report({
      afterRecovery,
      forward: {
        location: location.pathname,
        route: router.currentRoute.value.fullPath,
        phase: routeProgress.phase,
        errors: [...errors],
      },
    })
    return
  }

  if (scenario === 'cumulative-fail') {
    let testing = false
    let currentStartedResolve
    let currentGateResolve
    let priorStartedResolve
    let priorGateResolve
    const currentStarted = new Promise((resolve) => (currentStartedResolve = resolve))
    const currentGate = new Promise((resolve) => (currentGateResolve = resolve))
    const priorStarted = new Promise((resolve) => (priorStartedResolve = resolve))
    const priorGate = new Promise((resolve) => (priorGateResolve = resolve))
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeResolve(async (to) => {
      if (!testing) return
      if (to.path === '/current') {
        currentStartedResolve()
        await currentGate
      }
      if (to.path === '/prior') {
        priorStartedResolve()
        await priorGate
        return false
      }
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push('/prior')
    await router.push('/current')
    await router.push('/end')
    testing = true
    window.history.back()
    await currentStarted
    window.history.back()
    await priorStarted
    currentGateResolve()
    priorGateResolve()
    await sleep(1100)
    report({
      location: location.pathname,
      historyLocation: router.options.history.location,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
    })
    return
  }

  if (scenario === 'recovery-fail-abort' || scenario === 'recovery-fail-reject') {
    const mode = scenario.endsWith('abort') ? 'abort' : 'reject'
    let testing = false
    let latestCalls = 0
    let oldStartedResolve
    let oldGateResolve
    let backStartedResolve
    let backGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const backStarted = new Promise((resolve) => (backStartedResolve = resolve))
    const backGate = new Promise((resolve) => (backGateResolve = resolve))
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeResolve(async (to) => {
      if (to.path === '/old-slow') {
        oldStartedResolve()
        await oldGate
        return '/stale'
      }
      if (testing && to.path === '/latest') {
        latestCalls += 1
        if (latestCalls === 1) {
          backStartedResolve()
          await backGate
        } else if (mode === 'abort') {
          return false
        } else {
          throw new Error('recovery rejected')
        }
      }
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push('/latest')
    await router.push('/about')
    testing = true
    const old = router.push('/old-slow').catch((error) => ({ rejected: String(error) }))
    await oldStarted
    window.history.back()
    await backStarted
    oldGateResolve()
    await old
    backGateResolve()
    await sleep(900)
    report({
      location: location.pathname,
      historyLocation: router.options.history.location,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
    })
    return
  }

  if (scenario.startsWith('late-history-')) {
    const mode = scenario.slice('late-history-'.length)
    let testing = false
    let calls = 0
    let oldStartedResolve
    let oldGateResolve
    let latestStartedResolve
    let latestGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const latestStarted = new Promise((resolve) => (latestStartedResolve = resolve))
    const latestGate = new Promise((resolve) => (latestGateResolve = resolve))
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStartedResolve()
        await oldGate
        if (mode === 'redirect') return '/stale'
        if (mode === 'abort') return false
        throw new Error('old late history failure')
      }
      if (calls === 2) {
        latestStartedResolve()
        await latestGate
      }
    })
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    installRouteProgress(router, { historyMode: 'web' })
    testing = true
    window.history.back()
    await oldStarted
    const latest = router.push('/prior')
    await latestStarted
    const navigationId = routeProgress.navigationId
    oldGateResolve()
    await sleep(100)
    const during = {
      phase: routeProgress.phase,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    }
    latestGateResolve()
    const latestResult = await latest
    await sleep(900)
    report({
      during,
      latestType: latestResult && latestResult.type,
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    })
    return
  }

  if (scenario.startsWith('late-double-history-')) {
    const mode = scenario.slice('late-double-history-'.length)
    let testing = false
    let calls = 0
    let oldStartedResolve
    let oldGateResolve
    let latestStartedResolve
    let latestGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const latestStarted = new Promise((resolve) => (latestStartedResolve = resolve))
    const latestGate = new Promise((resolve) => (latestGateResolve = resolve))
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStartedResolve()
        await oldGate
        if (mode === 'redirect') return '/stale'
        if (mode === 'abort') return false
        throw new Error('old double history failed')
      }
      if (calls === 2) {
        latestStartedResolve()
        await latestGate
      }
    })
    await router.push('/')
    await router.push('/prior')
    const expectedPosition = history.state && history.state.position
    await router.push('/mid')
    await router.push('/prior')
    await router.push('/end')
    installRouteProgress(router, { historyMode: 'web' })
    testing = true
    window.history.back()
    await oldStarted
    router.go(-2)
    await latestStarted
    const navigationId = routeProgress.navigationId
    oldGateResolve()
    await sleep(100)
    const during = {
      phase: routeProgress.phase,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    }
    latestGateResolve()
    await sleep(900)
    report({
      during,
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      position: history.state && history.state.position,
      expectedPosition,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    })
    return
  }

  if (scenario === 'late-failure-forward') {
    let testing = false
    let expectedPosition
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeEach((to) => {
      if (testing && to.path === '/prior') return false
    })
    await router.push('/')
    await router.push('/prior')
    await router.push('/mid')
    await router.push('/prior')
    await router.push('/end')
    await router.push('/extra')
    installRouteProgress(router, { historyMode: 'web' })
    window.history.back()
    await sleep(900)
    expectedPosition = history.state && history.state.position
    testing = true
    window.history.back()
    await sleep(900)
    report({
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      position: history.state && history.state.position,
      expectedPosition,
    })
    return
  }

  if (scenario === 'reused-error') {
    const sharedError = new Error('cached failure')
    let testing = false
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeEach((to) => {
      if (to.path === '/first') throw sharedError
      if (testing && to.path === '/prior') throw sharedError
    })
    await router.push('/')
    await router.push('/first').catch(() => {})
    await router.push('/prior')
    await router.push('/end')
    installRouteProgress(router, { historyMode: 'web' })
    testing = true
    window.history.back()
    await sleep(900)
    report({
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
    })
    return
  }

  if (scenario === 'late-same-target-state') {
    let testing = false
    let calls = 0
    let oldStartedResolve
    let oldGateResolve
    let latestStartedResolve
    let latestGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const latestStarted = new Promise((resolve) => (latestStartedResolve = resolve))
    const latestGate = new Promise((resolve) => (latestGateResolve = resolve))
    const untaggableRoutes = [
      {
        name: 'vuepress-route',
        path: '/:catchAll(.*)',
        meta: Object.freeze({ fixed: true }),
        components: {},
      },
    ]
    const router = createRouter({
      history: createWebHistory(),
      routes: untaggableRoutes,
    })
    for (const record of router.getRoutes()) {
      Object.defineProperty(record, 'meta', { writable: false })
    }
    router.beforeResolve(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStartedResolve()
        await oldGate
        return { path: '/prior', state: { old: true } }
      }
      if (calls === 2) {
        latestStartedResolve()
        await latestGate
      }
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push({ path: '/prior', state: { old: false } })
    const expectedPosition = history.state && history.state.position
    await router.push('/end')
    testing = true
    const old = router.push('/prior')
    await oldStarted
    window.history.back()
    await latestStarted
    const navigationId = routeProgress.navigationId
    oldGateResolve()
    await old
    await sleep(100)
    const during = {
      phase: routeProgress.phase,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    }
    latestGateResolve()
    await sleep(900)
    report({
      during,
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      stateOld: history.state && history.state.old,
      position: history.state && history.state.position,
      expectedPosition,
    })
    return
  }

  if (scenario === 'same-failure-error' || scenario === 'same-failure-string') {
    const shared =
      scenario === 'same-failure-error'
        ? new Error('shared failure')
        : 'bad'
    let testing = false
    let calls = 0
    let oldStartedResolve
    let oldGateResolve
    let latestStartedResolve
    let latestGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const latestStarted = new Promise((resolve) => (latestStartedResolve = resolve))
    const latestGate = new Promise((resolve) => (latestGateResolve = resolve))
    const untaggableRoutes = [
      {
        name: 'vuepress-route',
        path: '/:catchAll(.*)',
        meta: Object.freeze({ fixed: true }),
        components: {},
      },
    ]
    const router = createRouter({
      history: createWebHistory(),
      routes: untaggableRoutes,
    })
    for (const record of router.getRoutes()) {
      Object.defineProperty(record, 'meta', { writable: false })
    }
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStartedResolve()
        await oldGate
        throw shared
      }
      if (calls === 2) {
        latestStartedResolve()
        await latestGate
        throw shared
      }
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push('/prior')
    await router.push('/current')
    await router.push('/end')
    const expectedPosition = history.state && history.state.position
    testing = true
    const old = router.push('/prior').catch((error) => error)
    await oldStarted
    window.history.go(-2)
    await latestStarted
    latestGateResolve()
    await sleep(10)
    oldGateResolve()
    await old
    await sleep(900)
    report({
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      position: history.state && history.state.position,
      expectedPosition,
    })
    return
  }

  if (scenario === 'mixed-meta-redirect') {
    const mixedRoutes = [
      {
        path: '/prior',
        name: 'prior',
        meta: Object.freeze({ fixed: true }),
        components: {},
      },
      {
        name: 'vuepress-route',
        path: '/:catchAll(.*)',
        components: {},
      },
    ]
    const router = createRouter({
      history: createWebHistory(),
      routes: mixedRoutes,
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
    installRouteProgress(router, { historyMode: 'web' })
    redirect = true
    window.history.back()
    await sleep(900)
    report({
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
    })
    return
  }

  if (
    scenario === 'untaggable-double-history-abort' ||
    scenario === 'untaggable-double-history-reject'
  ) {
    const mode = scenario.endsWith('abort') ? 'abort' : 'reject'
    let testing = false
    let calls = 0
    let oldStartedResolve
    let oldGateResolve
    let latestStartedResolve
    let latestGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const latestStarted = new Promise((resolve) => (latestStartedResolve = resolve))
    const latestGate = new Promise((resolve) => (latestGateResolve = resolve))
    const router = createRouter({
      history: createWebHistory(),
      routes: [
        {
          name: 'vuepress-route',
          path: '/:catchAll(.*)',
          meta: Object.freeze({ fixed: true }),
          components: {},
        },
      ],
    })
    for (const record of router.getRoutes()) {
      Object.defineProperty(record, 'meta', { writable: false })
    }
    await router.push('/')
    await router.push('/prior')
    const expectedPosition = history.state && history.state.position
    await router.push('/mid')
    await router.push('/prior')
    await router.push('/end')
    installRouteProgress(router, { historyMode: 'web' })
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStartedResolve()
        await oldGate
        if (mode === 'abort') return false
        throw new Error('old untaggable history failed')
      }
      if (calls === 2) {
        latestStartedResolve()
        await latestGate
      }
    })
    testing = true
    window.history.back()
    await oldStarted
    router.go(-2)
    await latestStarted
    const navigationId = routeProgress.navigationId
    oldGateResolve()
    await sleep(100)
    const during = {
      phase: routeProgress.phase,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    }
    latestGateResolve()
    await sleep(900)
    report({
      during,
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      position: history.state && history.state.position,
      expectedPosition,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    })
    return
  }

  if (
    scenario === 'redirected-shared-error' ||
    scenario === 'redirected-shared-string'
  ) {
    const shared =
      scenario === 'redirected-shared-error'
        ? new Error('shared redirected failure')
        : 'bad'
    let testing = false
    let stage = 'old'
    let oldStartedResolve
    let oldGateResolve
    let latestStartedResolve
    let latestGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const latestStarted = new Promise((resolve) => (latestStartedResolve = resolve))
    const latestGate = new Promise((resolve) => (latestGateResolve = resolve))
    const router = createRouter({
      history: createWebHistory(),
      routes: [
        {
          name: 'vuepress-route',
          path: '/:catchAll(.*)',
          meta: Object.freeze({ fixed: true }),
          components: {},
        },
      ],
    })
    for (const record of router.getRoutes()) {
      Object.defineProperty(record, 'meta', { writable: false })
    }
    router.beforeResolve(async (to) => {
      if (!testing) return
      if (stage === 'old' && to.path === '/prior') return '/other'
      if (stage === 'old' && to.path === '/other') {
        oldStartedResolve()
        await oldGate
        throw shared
      }
      if (stage === 'latest' && to.path === '/prior') {
        latestStartedResolve()
        await latestGate
        throw shared
      }
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    const expectedPosition = history.state && history.state.position
    testing = true
    const old = router.replace('/prior').catch((error) => error)
    await oldStarted
    stage = 'latest'
    window.history.back()
    await latestStarted
    latestGateResolve()
    await sleep(10)
    oldGateResolve()
    await old
    stage = 'done'
    await sleep(900)
    report({
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      position: history.state && history.state.position,
      expectedPosition,
    })
    return
  }

  if (scenario === 'encoded-replace-failure') {
    let testing = false
    let calls = 0
    let oldStartedResolve
    let oldGateResolve
    let latestStartedResolve
    let latestGateResolve
    const oldStarted = new Promise((resolve) => (oldStartedResolve = resolve))
    const oldGate = new Promise((resolve) => (oldGateResolve = resolve))
    const latestStarted = new Promise((resolve) => (latestStartedResolve = resolve))
    const latestGate = new Promise((resolve) => (latestGateResolve = resolve))
    const router = createRouter({
      history: createWebHistory(),
      routes: [
        {
          name: 'vuepress-route',
          path: '/:catchAll(.*)',
          meta: Object.freeze({ fixed: true }),
          components: {},
        },
      ],
    })
    for (const record of router.getRoutes()) {
      Object.defineProperty(record, 'meta', { writable: false })
    }
    router.beforeEach(async (to) => {
      if (!testing || to.path !== '/prior') return
      calls += 1
      if (calls === 1) {
        oldStartedResolve()
        await oldGate
        throw new Error('encoded old failure')
      }
    })
    router.beforeResolve(async (to) => {
      if (testing && to.path === '/prior' && calls === 2) {
        latestStartedResolve()
        await latestGate
      }
    })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push('/prior?q=a+b')
    const expectedPosition = history.state && history.state.position
    await router.push('/end')
    testing = true
    const old = router.replace('/prior?q=a%20b').catch((error) => error)
    await oldStarted
    window.history.back()
    await latestStarted
    const navigationId = routeProgress.navigationId
    oldGateResolve()
    await old
    await sleep(100)
    const during = {
      phase: routeProgress.phase,
      navigationId: routeProgress.navigationId,
      expectedNavigationId: navigationId,
    }
    latestGateResolve()
    await sleep(900)
    report({
      during,
      location: location.pathname + location.search,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
      position: history.state && history.state.position,
      expectedPosition,
    })
    return
  }

  if (scenario === 'late-install-fail') {
    let block = false
    const router = createRouter({ history: createWebHistory(), routes })
    router.beforeEach((to) => {
      if (block && to.path === '/prior') return false
    })
    await router.push('/')
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/prior')
    await router.push('/end')
    block = true
    window.history.back()
    await sleep(900)
    report({
      location: location.pathname,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
    })
    return
  }

  if (scenario === 'silent-go') {
    const router = createRouter({ history: createWebHistory(), routes })
    installRouteProgress(router, { historyMode: 'web' })
    await router.push('/')
    await router.push('/prior')
    await router.push('/end')
    await sleep(320)
    router.options.history.go(-1, false)
    await sleep(100)
    report({
      location: location.pathname,
      historyLocation: router.options.history.location,
      route: router.currentRoute.value.fullPath,
      phase: routeProgress.phase,
    })
    return
  }

  report({ error: 'unknown scenario ' + scenario })
}
run().catch((error) => report({ error: String(error && error.stack || error) }))
`

const built = await esbuild.build({
  stdin: {
    contents: entry,
    resolveDir: root,
    loader: 'ts',
    sourcefile: 'navigation-browser-entry.ts',
  },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  write: false,
  logLevel: 'silent',
})
const bundle = built.outputFiles[0].text

const server = http.createServer((request, response) => {
  if (request.url === '/bundle.js') {
    response.writeHead(200, { 'content-type': 'text/javascript' })
    response.end(bundle)
    return
  }
  response.writeHead(200, { 'content-type': 'text/html' })
  response.end(
    '<!doctype html><html><body><pre id="result">pending</pre><script src="/bundle.js"></script></body></html>',
  )
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()

function runScenario(scenario) {
  return new Promise((resolve, reject) => {
    const child = spawn(chrome, [
      '--headless',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--virtual-time-budget=4000',
      '--dump-dom',
      `http://127.0.0.1:${port}/${scenario}/`,
    ])
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', () => {
      const match = stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)
      if (!match) {
        reject(new Error(`no result for ${scenario}: ${stderr.slice(0, 500)}`))
        return
      }
      const text = match[1]
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
      try {
        resolve(JSON.parse(text))
      } catch (error) {
        reject(new Error(`invalid result for ${scenario}: ${text}`))
      }
    })
  })
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

try {
  const history = await runScenario('history')
  assert(
    history.back.location === '/prior' &&
      history.back.route === '/prior' &&
      history.back.phase === 'idle' &&
      history.back.state.foo === 12 &&
      history.back.errors.length === 0,
    `normal back failed: ${JSON.stringify(history.back)}`,
  )
  assert(
    history.forward.location === '/end' &&
      history.forward.route === '/end' &&
      history.forward.phase === 'idle' &&
      history.forward.errors.length === 0,
    `normal forward failed: ${JSON.stringify(history.forward)}`,
  )

  for (const mode of ['abort', 'reject']) {
    const result = await runScenario(`pop-fail-${mode}`)
    assert(
      result.location === '/end' &&
        result.route === '/end' &&
        result.phase === 'idle',
      `pop ${mode} failed: ${JSON.stringify(result)}`,
    )
  }

  const recovery = await runScenario('recovery')
  assert(
    recovery.afterRecovery.location === '/prior' &&
      recovery.afterRecovery.route === '/prior' &&
      recovery.afterRecovery.phase === 'idle' &&
      recovery.afterRecovery.state.foo === 12 &&
      recovery.afterRecovery.navigationId ===
        recovery.afterRecovery.currentNavigationId &&
      recovery.forward.location === '/current' &&
      recovery.forward.route === '/current' &&
      recovery.forward.phase === 'idle',
    `recovery failed: ${JSON.stringify(recovery)}`,
  )

  const cumulative = await runScenario('cumulative-fail')
  assert(
    cumulative.location === '/end' &&
      cumulative.historyLocation === '/end' &&
      cumulative.route === '/end' &&
      cumulative.phase === 'idle',
    `cumulative failure failed: ${JSON.stringify(cumulative)}`,
  )

  for (const mode of ['abort', 'reject']) {
    const recoveryFailure = await runScenario(`recovery-fail-${mode}`)
    assert(
      recoveryFailure.location === '/about' &&
        recoveryFailure.historyLocation === '/about' &&
        recoveryFailure.route === '/about' &&
        recoveryFailure.phase === 'idle',
      `recovery ${mode} failed: ${JSON.stringify(recoveryFailure)}`,
    )
  }

  const lateFailure = await runScenario('late-install-fail')
  assert(
    lateFailure.location === '/end' &&
      lateFailure.route === '/end' &&
      lateFailure.phase === 'idle',
    `late-install failure failed: ${JSON.stringify(lateFailure)}`,
  )

  for (const mode of ['redirect', 'abort', 'reject']) {
    const lateHistory = await runScenario(`late-history-${mode}`)
    assert(
      lateHistory.during.phase === 'loading' &&
        lateHistory.during.navigationId ===
          lateHistory.during.expectedNavigationId &&
        lateHistory.latestType === undefined &&
        lateHistory.location === '/prior' &&
        lateHistory.route === '/prior' &&
        lateHistory.phase === 'idle' &&
        lateHistory.navigationId === lateHistory.expectedNavigationId,
      `late history ${mode} failed: ${JSON.stringify(lateHistory)}`,
    )
  }

  for (const mode of ['redirect', 'abort', 'reject']) {
    const lateDouble = await runScenario(`late-double-history-${mode}`)
    assert(
      lateDouble.during.phase === 'loading' &&
        lateDouble.during.navigationId ===
          lateDouble.during.expectedNavigationId &&
        lateDouble.location === '/prior' &&
        lateDouble.route === '/prior' &&
        lateDouble.phase === 'idle' &&
        lateDouble.position === lateDouble.expectedPosition &&
        lateDouble.navigationId === lateDouble.expectedNavigationId,
      `late double history ${mode} failed: ${JSON.stringify(lateDouble)}`,
    )
  }

  const lateFailureForward = await runScenario('late-failure-forward')
  assert(
    lateFailureForward.location === '/end' &&
      lateFailureForward.route === '/end' &&
      lateFailureForward.phase === 'idle' &&
      lateFailureForward.position === lateFailureForward.expectedPosition,
    `late failure forward failed: ${JSON.stringify(lateFailureForward)}`,
  )

  const reusedError = await runScenario('reused-error')
  assert(
    reusedError.location === '/end' &&
      reusedError.route === '/end' &&
      reusedError.phase === 'idle',
    `reused error failed: ${JSON.stringify(reusedError)}`,
  )

  const sameTargetState = await runScenario('late-same-target-state')
  assert(
    sameTargetState.during.phase === 'loading' &&
      sameTargetState.during.navigationId ===
        sameTargetState.during.expectedNavigationId &&
      sameTargetState.location === '/prior' &&
      sameTargetState.route === '/prior' &&
      sameTargetState.phase === 'idle' &&
      sameTargetState.stateOld === false &&
      sameTargetState.position === sameTargetState.expectedPosition,
    `same-target state failed: ${JSON.stringify(sameTargetState)}`,
  )

  for (const kind of ['error', 'string']) {
    const failure = await runScenario(`same-failure-${kind}`)
    assert(
      failure.location === '/end' &&
        failure.route === '/end' &&
        failure.phase === 'idle' &&
        failure.position === failure.expectedPosition,
      `same ${kind} failure failed: ${JSON.stringify(failure)}`,
    )
  }

  const mixedRedirect = await runScenario('mixed-meta-redirect')
  assert(
    mixedRedirect.location === '/final' &&
      mixedRedirect.route === '/final' &&
      mixedRedirect.phase === 'idle',
    `mixed meta redirect failed: ${JSON.stringify(mixedRedirect)}`,
  )

  for (const mode of ['abort', 'reject']) {
    const untaggableDouble = await runScenario(
      `untaggable-double-history-${mode}`,
    )
    assert(
      untaggableDouble.during.phase === 'loading' &&
        untaggableDouble.during.navigationId ===
          untaggableDouble.during.expectedNavigationId &&
        untaggableDouble.location === '/prior' &&
        untaggableDouble.route === '/prior' &&
        untaggableDouble.phase === 'idle' &&
        untaggableDouble.position === untaggableDouble.expectedPosition &&
        untaggableDouble.navigationId ===
          untaggableDouble.expectedNavigationId,
      `untaggable double history ${mode} failed: ${JSON.stringify(untaggableDouble)}`,
    )
  }

  for (const kind of ['error', 'string']) {
    const redirected = await runScenario(`redirected-shared-${kind}`)
    assert(
      redirected.location === '/end' &&
        redirected.route === '/end' &&
        redirected.phase === 'idle' &&
        redirected.position === redirected.expectedPosition,
      `redirected shared ${kind} failed: ${JSON.stringify(redirected)}`,
    )
  }

  const encoded = await runScenario('encoded-replace-failure')
  assert(
    encoded.during.phase === 'loading' &&
      encoded.during.navigationId === encoded.during.expectedNavigationId &&
      encoded.location === '/prior?q=a+b' &&
      encoded.route === '/prior?q=a+b' &&
      encoded.phase === 'idle' &&
      encoded.position === encoded.expectedPosition,
    `encoded replace failure failed: ${JSON.stringify(encoded)}`,
  )

  const silent = await runScenario('silent-go')
  assert(
    silent.location === '/prior' &&
      silent.historyLocation === '/prior' &&
      silent.route === '/end' &&
      silent.phase === 'idle',
    `silent go failed: ${JSON.stringify(silent)}`,
  )
  console.log('test-navigation-browser: ok')
} finally {
  server.close()
}
