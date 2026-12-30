import type { Router, RouterScrollBehavior } from 'vue-router'

let pendingPageEnter:
  | { expectedPath: string; resolve: (entered: boolean) => void }
  | null = null
let lastEnteredPath: string | null = null

function normalizePath(path: string): string {
  let pathname = path.split(/[?#]/, 1)[0] ?? path
  try {
    pathname = decodeURI(pathname)
  } catch {
    // Keep the raw path when percent escapes are malformed.
  }
  if (pathname.length <= 1) return pathname || '/'
  return pathname.replace(/\/+$/, '') || '/'
}

export function resolveTransitionPath(
  routerPath: string | undefined,
  pagePath: string | undefined,
): string {
  return routerPath || pagePath || '/'
}

export function cancelPageEnterWait(): void {
  if (pendingPageEnter === null) return
  const { resolve } = pendingPageEnter
  pendingPageEnter = null
  resolve(false)
}

export function hasPendingPageEnter(): boolean {
  return pendingPageEnter !== null
}

/**
 * Wait until the next page's enter transition starts (the new page DOM is
 * already mounted at that point). A newer navigation cancels an older wait.
 */
export function waitForPageEnter(expectedPath?: string): Promise<boolean> {
  cancelPageEnterWait()
  const expected =
    expectedPath === undefined ? undefined : normalizePath(expectedPath)
  if (expected !== undefined && lastEnteredPath === expected) {
    lastEnteredPath = null
    return Promise.resolve(true)
  }
  return new Promise<boolean>((resolve) => {
    pendingPageEnter = { expectedPath: expected ?? '', resolve }
  })
}

export function notifyPageEntered(path?: string): void {
  const entered = path === undefined ? undefined : normalizePath(path)
  if (pendingPageEnter !== null) {
    if (
      entered === undefined ||
      pendingPageEnter.expectedPath === '' ||
      pendingPageEnter.expectedPath === entered
    ) {
      const { resolve } = pendingPageEnter
      pendingPageEnter = null
      resolve(true)
    }
    return
  }
  if (entered !== undefined) lastEnteredPath = entered
}

/**
 * Defer cross-page scroll restoration until the target page is mounted.
 * Same-page hash navigation still scrolls immediately once the page is
 * mounted, and supersedes any older pending cross-page scroll request.
 */
export function installPageScrollBehavior(router: Router): void {
  const original: RouterScrollBehavior | undefined =
    router.options.scrollBehavior
  const fallback: RouterScrollBehavior = (to, _from, savedPosition) => {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash }
    return { top: 0 }
  }
  const scrollBehavior = original ?? fallback
  router.beforeEach(() => {
    lastEnteredPath = null
  })
  router.options.scrollBehavior = async (to, from, savedPosition) => {
    const samePath = normalizePath(to.path) === normalizePath(from.path)
    if (samePath) {
      if (hasPendingPageEnter()) {
        const entered = await waitForPageEnter(to.path)
        if (!entered) return false
      }
      return await scrollBehavior(to, from, savedPosition)
    }
    if (from.matched.length > 0) {
      const entered = await waitForPageEnter(to.path)
      if (!entered) return false
    } else {
      cancelPageEnterWait()
    }
    return await scrollBehavior(to, from, savedPosition)
  }
}
