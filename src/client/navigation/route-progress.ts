import { reactive } from 'vue'
import {
  isNavigationFailure,
  NavigationFailureType,
  type NavigationFailure,
  type RouteLocationRaw,
  type Router,
  type RouterHistory,
} from 'vue-router'

export type RouteProgressPhase = 'idle' | 'loading' | 'success' | 'error'

export interface RouteProgressState {
  phase: RouteProgressPhase
  navigationId: number
}

export interface InstallRouteProgressOptions {
  historyMode?: 'web' | 'memory'
}

export const routeProgress = reactive<RouteProgressState>({
  phase: 'idle',
  navigationId: 0,
})

const ROUTE_PROGRESS_SUCCESS_MS = 260
const ROUTE_PROGRESS_ERROR_MS = 680

/**
 * Temporary marker copied into `to.meta` by Vue Router while it resolves a
 * navigation. It lets us tell apart two concurrent navigations to the same
 * URL, which Vue Router does not expose through its public navigation API.
 */
const NAVIGATION_TAG = Symbol('synctrol.navigationTag')

type TagKind =
  | 'request'
  | 'recovery'
  | 'history'
  | 'history-replay'

interface NavigationTag {
  kind: TagKind
  id: number
  auto?: boolean
}

interface NavigationRequest {
  recoveryPromise?: Promise<unknown>
  taggedTerminal?: boolean
}

interface NavigationIntent {
  id: number
  entryTarget: string
  entrySemantic?: string
  rawTarget: RouteLocationRaw
  mode: 'push' | 'replace' | 'history'
  userSequence: number
  display: boolean
  pending: boolean
  source: 'request' | 'history' | 'internal'
  originFullPath?: string
  allowUntagged: boolean
  memoryTargetPosition?: number
  request?: NavigationRequest
  currentTag?: NavigationTag
}

interface RouteTagApplication {
  restore: () => void
  tagged: WeakSet<object>
}

interface DeferredSilentGo {
  delta: number
  consumed: boolean
  tags: Set<NavigationTag>
}

interface RecentSilentMove {
  requestedDelta: number
  actualDelta: number
  active: boolean
}

interface PendingUntaggedTerminal {
  terminal: unknown
  fullPath?: string
  semantic?: string
  claimed: boolean
}

interface PersistentTagRestore {
  meta: Record<PropertyKey, unknown>
  descriptor?: PropertyDescriptor
}

type NavigateFn = (
  to: RouteLocationRaw,
) => Promise<NavigationFailure | void | undefined>

type HistoryGoFn = (
  delta: number,
  triggerListeners?: boolean,
) => void

let nextNavigationId = 0
let nextTagId = 0
let latestUserSequence = 0
let pendingHistoryDelta = 0
let activeNavigationId = 0
let activeIntent: NavigationIntent | null = null
let resetTimer: ReturnType<typeof setTimeout> | undefined

let installedRouter: Router | undefined
let taggedRouter = false
let historyMode: 'web' | 'memory' = 'memory'
let activePopTag: NavigationTag | undefined
let patchedHistory: RouterHistory | undefined
let patchedHistoryGo: RouterHistory['go'] | undefined
let originalHistoryGo: RouterHistory['go'] | undefined
let patchedHistoryPush: RouterHistory['push'] | undefined
let originalHistoryPush: RouterHistory['push'] | undefined
let patchedHistoryReplace: RouterHistory['replace'] | undefined
let originalHistoryReplace: RouterHistory['replace'] | undefined
let memoryEntries: string[] = []
let memoryPosition = 0
let memoryBaselinePosition = 0
let pendingSilentGo: DeferredSilentGo | undefined
let recentSilentMoves: RecentSilentMove[] = []
let pendingUntaggedTerminals: PendingUntaggedTerminal[] = []
let inFlightHistoryTags = new Map<NavigationTag, number>()
let lateInstallation = false
let currentAutoTag: NavigationTag | undefined
let persistentTagRestores: PersistentTagRestore[] = []

let nativePush: NavigateFn | undefined
let nativeReplace: NavigateFn | undefined
let nativeHistoryReplace: ((to: string) => void) | undefined
let nativeHistoryGo: HistoryGoFn | undefined

let taggedLocations = new WeakMap<object, NavigationTag>()
let untaggedSourceTags = new WeakMap<object, NavigationTag>()
let requestByTag = new WeakMap<NavigationTag, NavigationRequest>()
let legacyTokens = new WeakMap<object, number>()

function clearResetTimer(): void {
  if (resetTimer === undefined) return
  clearTimeout(resetTimer)
  resetTimer = undefined
}

function redirectChain(location: unknown): object[] {
  const chain: object[] = []
  const seen = new Set<object>()
  let current = location
  while (
    current !== null &&
    typeof current === 'object' &&
    !seen.has(current)
  ) {
    seen.add(current)
    chain.push(current)
    current = (current as { redirectedFrom?: unknown }).redirectedFrom
  }
  return chain
}

function isNavigationTag(value: unknown): value is NavigationTag {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { id?: unknown }).id === 'number' &&
    typeof (value as { kind?: unknown }).kind === 'string'
  )
}

function legacyTokenFor(location: unknown): number | undefined {
  for (const item of redirectChain(location)) {
    const token = legacyTokens.get(item)
    if (token !== undefined) return token
  }
  return undefined
}

function rememberLegacyToken(location: unknown, token: number): void {
  for (const item of redirectChain(location)) {
    legacyTokens.set(item, token)
  }
}

function querySemanticKey(
  query: Record<string, unknown> | undefined,
): string {
  if (query === undefined || query === null) return '[]'
  return JSON.stringify(
    Object.keys(query)
      .sort()
      .map((key) => [key, query[key]]),
  )
}

function semanticKey(to: {
  path?: unknown
  query?: Record<string, unknown>
  hash?: unknown
}): string | undefined {
  if (typeof to.path !== 'string') return undefined
  return JSON.stringify([
    to.path,
    querySemanticKey(to.query),
    typeof to.hash === 'string' ? to.hash : '',
  ])
}

function hasUntaggedSourceTag(
  location: unknown,
  tag: NavigationTag,
): boolean {
  const chain = redirectChain(location)
  if (chain.length <= 1) return false
  for (let index = 1; index < chain.length; index += 1) {
    if (untaggedSourceTags.get(chain[index]!) === tag) return true
  }
  return false
}

function hasTagInLocation(
  location: unknown,
  tag: NavigationTag,
): boolean {
  for (const item of redirectChain(location)) {
    const meta = (
      item as {
        meta?: Record<PropertyKey, unknown>
      }
    ).meta
    if (meta !== undefined && meta !== null && meta[NAVIGATION_TAG] === tag) {
      return true
    }
  }
  return false
}

function directLocationMatchesIntent(
  location: unknown,
  intent: NavigationIntent,
): boolean {
  if (location === null || typeof location !== 'object') return false
  const record = location as {
    fullPath?: unknown
    path?: unknown
    query?: Record<string, unknown>
    hash?: unknown
  }
  if (
    typeof record.fullPath === 'string' &&
    record.fullPath === intent.entryTarget
  ) {
    return true
  }
  return (
    intent.entrySemantic !== undefined &&
    semanticKey(record) === intent.entrySemantic
  )
}

function registeredExecutionTagForLocation(
  location: unknown,
): NavigationTag | undefined {
  for (const item of redirectChain(location)) {
    const tag = untaggedSourceTags.get(item)
    if (tag !== undefined) return tag
  }
  return undefined
}

function untaggedLocationMatchesIntent(
  location: unknown,
  intent: NavigationIntent,
): boolean {
  if (intent.currentTag === undefined) return false
  if (
    location !== null &&
    typeof location === 'object' &&
    (location as { redirectedFrom?: unknown }).redirectedFrom !== undefined
  ) {
    return hasUntaggedSourceTag(location, intent.currentTag)
  }
  if (location !== null && typeof location === 'object') {
    const registered = untaggedSourceTags.get(location)
    if (registered !== undefined) return registered === intent.currentTag
  }
  return directLocationMatchesIntent(location, intent)
}

function takeNavigationTag(location: unknown): NavigationTag | undefined {
  const chain = redirectChain(location)
  if (chain.length === 0) return undefined

  let tag: NavigationTag | undefined
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const cached = taggedLocations.get(chain[index]!)
    if (cached !== undefined) {
      tag = cached
      break
    }
  }
  if (tag === undefined) {
    for (let index = chain.length - 1; index >= 0; index -= 1) {
      const item = chain[index]!
      const meta = (
        item as {
          meta?: Record<PropertyKey, unknown>
        }
      ).meta
      if (meta === undefined || meta === null) continue
      const candidate = meta[NAVIGATION_TAG]
      if (isNavigationTag(candidate)) {
        tag = candidate
        break
      }
    }
  }

  for (const item of chain) {
    const meta = (
      item as {
        meta?: Record<PropertyKey, unknown>
      }
    ).meta
    if (
      meta !== undefined &&
      meta !== null &&
      Object.prototype.hasOwnProperty.call(meta, NAVIGATION_TAG)
    ) {
      try {
        delete meta[NAVIGATION_TAG]
      } catch {
        try {
          const cleanMeta = { ...meta }
          delete cleanMeta[NAVIGATION_TAG]
          ;(
            item as {
              meta?: Record<PropertyKey, unknown>
            }
          ).meta = cleanMeta
        } catch {
          // Route location metadata and the meta property are both frozen.
        }
      }
    }
    if (tag !== undefined) taggedLocations.set(item, tag)
  }
  return tag
}

function cloneMetaWithTag(
  meta: Record<PropertyKey, unknown>,
  tag: NavigationTag,
): Record<PropertyKey, unknown> {
  const copy: Record<PropertyKey, unknown> = {}
  for (const key of Reflect.ownKeys(meta)) {
    if (key === NAVIGATION_TAG) continue
    const descriptor = Object.getOwnPropertyDescriptor(meta, key)
    if (descriptor === undefined || !descriptor.enumerable) continue
    if ('value' in descriptor) {
      copy[key] = descriptor.value
      continue
    }
    const getter = descriptor.get
    const setter = descriptor.set
    const accessor: PropertyDescriptor = {
      enumerable: true,
      configurable: true,
    }
    if (getter !== undefined) {
      accessor.get = function () {
        return getter.call(meta)
      }
    }
    if (setter !== undefined) {
      accessor.set = function (value: unknown) {
        setter.call(meta, value)
      }
    }
    Object.defineProperty(copy, key, accessor)
  }
  copy[NAVIGATION_TAG] = tag
  return copy
}

function ensureCurrentAutoTag(): NavigationTag {
  if (currentAutoTag === undefined) {
    const tag = createTag('history')
    tag.auto = true
    currentAutoTag = tag
    queueMicrotask(() => {
      if (currentAutoTag === tag) currentAutoTag = undefined
    })
    return tag
  }
  return currentAutoTag
}

function installPersistentRouteTagGetters(router: Router): void {
  let records: ReturnType<Router['getRoutes']>
  try {
    records = router.getRoutes()
  } catch {
    return
  }
  const installed = new Set<Record<PropertyKey, unknown>>()
  for (const rawRecord of records) {
    const meta = (
      rawRecord as unknown as {
        meta?: Record<PropertyKey, unknown>
      }
    ).meta
    if (
      meta === null ||
      meta === undefined ||
      typeof meta !== 'object' ||
      installed.has(meta) ||
      !Object.isExtensible(meta)
    ) {
      continue
    }
    const previous = Object.getOwnPropertyDescriptor(meta, NAVIGATION_TAG)
    try {
      Object.defineProperty(meta, NAVIGATION_TAG, {
        enumerable: true,
        configurable: true,
        get: ensureCurrentAutoTag,
      })
      persistentTagRestores.push({ meta, descriptor: previous })
      installed.add(meta)
    } catch {
      // Frozen or non-configurable meta cannot carry a persistent tag.
    }
  }
}

function restorePersistentRouteTagGetters(): void {
  for (let index = persistentTagRestores.length - 1; index >= 0; index -= 1) {
    const { meta, descriptor } = persistentTagRestores[index]!
    try {
      if (descriptor === undefined) delete meta[NAVIGATION_TAG]
      else Object.defineProperty(meta, NAVIGATION_TAG, descriptor)
    } catch {
      // Ignore restore failures on locked metadata.
    }
  }
  persistentTagRestores = []
  currentAutoTag = undefined
}

function applyRouteTag(tag: NavigationTag): RouteTagApplication {
  const tagged = new WeakSet<object>()
  if (installedRouter === undefined) {
    return { restore: () => {}, tagged }
  }
  let records: ReturnType<Router['getRoutes']>
  try {
    records = installedRouter.getRoutes()
  } catch {
    return { restore: () => {}, tagged }
  }

  const restores: Array<() => void> = []
  for (const rawRecord of records) {
    try {
      const record = rawRecord as unknown as {
        meta: Record<PropertyKey, unknown>
      }
      const originalMeta = record.meta
      if (originalMeta === null || typeof originalMeta !== 'object') continue

      // Prefer adding the temporary Symbol directly to the original meta
      // object. This preserves accessor receivers, private fields, hidden
      // properties, and route meta object identity.
      let definedDirectly = false
      try {
        const previousDescriptor = Object.getOwnPropertyDescriptor(
          originalMeta,
          NAVIGATION_TAG,
        )
        Object.defineProperty(originalMeta, NAVIGATION_TAG, {
          value: tag,
          enumerable: true,
          configurable: true,
          writable: true,
        })
        definedDirectly = true
        tagged.add(record)
        restores.push(() => {
          try {
            if (previousDescriptor === undefined) {
              delete originalMeta[NAVIGATION_TAG]
            } else {
              Object.defineProperty(
                originalMeta,
                NAVIGATION_TAG,
                previousDescriptor,
              )
            }
          } catch {
            // Ignore restore failures on non-configurable metadata.
          }
        })
      } catch {
        definedDirectly = false
      }
      if (definedDirectly) continue

      let replaced = false
      try {
        const nextMeta = cloneMetaWithTag(originalMeta, tag)
        record.meta = nextMeta
        replaced = record.meta === nextMeta
      } catch {
        replaced = false
      }
      if (replaced) {
        tagged.add(record)
        restores.push(() => {
          try {
            record.meta = originalMeta
          } catch {
            // Ignore restore failures on non-writable record meta.
          }
        })
      }
    } catch {
      // Skip records whose meta property itself throws.
    }
  }

  let restored = false
  return {
    tagged,
    restore: () => {
      if (restored) return
      restored = true
      for (let index = restores.length - 1; index >= 0; index -= 1) {
        try {
          restores[index]!()
        } catch {
          // Continue restoring the remaining records.
        }
      }
    },
  }
}

function withRouteTag<T>(tag: NavigationTag, fn: () => T): T {
  const { restore } = applyRouteTag(tag)
  try {
    return fn()
  } finally {
    restore()
  }
}

function withHistoryPopTag<T>(tag: NavigationTag, fn: () => T): T {
  const previous = activePopTag
  activePopTag = tag
  const { restore } = applyRouteTag(tag)
  try {
    return fn()
  } finally {
    restore()
    activePopTag = previous
  }
}

function createTag(kind: TagKind): NavigationTag {
  return { kind, id: ++nextTagId }
}

function isSupersededByNewerUserIntent(intent: NavigationIntent): boolean {
  return latestUserSequence > intent.userSequence
}

function matchesInternalRollbackDelta(
  eventDelta: number | undefined,
  delta: number,
): boolean {
  if (eventDelta === undefined) return false
  return (
    (eventDelta !== 0 && delta === -eventDelta) ||
    (eventDelta === 0 && delta === -1)
  )
}

function rememberSilentMove(
  requestedDelta: number,
  actualDelta: number,
): void {
  const record: RecentSilentMove = {
    requestedDelta,
    actualDelta,
    active: true,
  }
  recentSilentMoves.push(record)
  // Keep the record through deferred microtask terminals; clear it on the
  // next task so a later independent navigation can never claim it.
  setTimeout(() => {
    record.active = false
    const index = recentSilentMoves.indexOf(record)
    if (index !== -1) recentSilentMoves.splice(index, 1)
  }, 0)
}

function consumeRecentSilentMove(
  expectedDelta: number,
): number | undefined {
  for (let index = recentSilentMoves.length - 1; index >= 0; index -= 1) {
    const record = recentSilentMoves[index]!
    if (!record.active || record.requestedDelta !== expectedDelta) continue
    record.active = false
    recentSilentMoves.splice(index, 1)
    return record.actualDelta
  }
  return undefined
}

function claimRequestTerminal(
  value: unknown,
  expectedFullPath?: string,
  expectedSemantic?: string,
): void {
  for (const pending of pendingUntaggedTerminals) {
    if (pending.claimed) continue
    if (!Object.is(pending.terminal, value)) continue
    const matchesTarget =
      (expectedFullPath !== undefined &&
        pending.fullPath === expectedFullPath) ||
      (expectedSemantic !== undefined &&
        pending.semantic === expectedSemantic)
    if (!matchesTarget) continue
    pending.claimed = true
    return
  }
}

function rollbackPendingHistory(intent: NavigationIntent): void {
  if (taggedRouter && historyMode === 'memory') {
    pendingHistoryDelta = 0
    const delta = memoryBaselinePosition - memoryPosition
    if (delta !== 0 && nativeHistoryGo !== undefined) {
      try {
        nativeHistoryGo(delta, false)
      } catch {
        // Ignore history implementation errors during memory rollback.
      }
    }
    return
  }
  const delta = pendingHistoryDelta
  pendingHistoryDelta = 0
  if (delta !== 0 && nativeHistoryGo !== undefined) {
    try {
      nativeHistoryGo(-delta, false)
      return
    } catch {
      // Fall through to replacing the current location.
    }
  }
  if (
    nativeHistoryReplace === undefined ||
    intent.originFullPath === undefined
  ) {
    return
  }
  const currentLocation = installedRouter?.options?.history?.location
  if (currentLocation === intent.originFullPath) return
  try {
    nativeHistoryReplace(intent.originFullPath)
  } catch {
    // Ignore history implementation errors during fallback rollback.
  }
}

function settleActiveNavigation(
  id: number,
  outcome: 'success' | 'duplicate' | 'error',
): void {
  if (id !== activeNavigationId) return
  const intent = activeIntent
  if (intent === null || intent.id !== id || !intent.pending) return
  intent.pending = false

  if (taggedRouter && historyMode === 'memory') {
    if (outcome === 'error') {
      rollbackPendingHistory(intent)
    } else if (outcome === 'duplicate') {
      pendingHistoryDelta = 0
      if (intent.source === 'history') {
        memoryBaselinePosition = memoryPosition
      } else if (memoryPosition !== memoryBaselinePosition) {
        rollbackPendingHistory(intent)
      }
    } else {
      pendingHistoryDelta = 0
      memoryBaselinePosition = memoryPosition
    }
  } else if (outcome === 'error') {
    rollbackPendingHistory(intent)
  } else if (outcome === 'duplicate') {
    if (intent.source === 'history') {
      pendingHistoryDelta = 0
    } else if (pendingHistoryDelta !== 0) {
      rollbackPendingHistory(intent)
    } else {
      pendingHistoryDelta = 0
    }
  } else {
    pendingHistoryDelta = 0
  }

  if (routeProgress.phase !== 'loading') return
  clearResetTimer()
  const phase = outcome === 'error' ? 'error' : 'success'
  routeProgress.phase = phase
  resetTimer = setTimeout(
    () => {
      resetTimer = undefined
      if (activeNavigationId === id && routeProgress.phase === phase) {
        routeProgress.phase = 'idle'
      }
    },
    phase === 'error'
      ? ROUTE_PROGRESS_ERROR_MS
      : ROUTE_PROGRESS_SUCCESS_MS,
  )
}

function createIntent(args: {
  entryTarget: string
  entrySemantic?: string
  rawTarget: RouteLocationRaw
  mode: NavigationIntent['mode']
  userSequence: number
  display: boolean
  source: NavigationIntent['source']
  originFullPath?: string
  allowUntagged?: boolean
  memoryTargetPosition?: number
  request?: NavigationRequest
  currentTag?: NavigationTag
}): NavigationIntent {
  clearResetTimer()
  nextNavigationId += 1
  activeNavigationId = nextNavigationId
  const intent: NavigationIntent = {
    id: activeNavigationId,
    entryTarget: args.entryTarget,
    rawTarget: args.rawTarget,
    mode: args.mode,
    userSequence: args.userSequence,
    display: args.display,
    pending: true,
    source: args.source,
    allowUntagged: args.allowUntagged === true,
    ...(args.entrySemantic === undefined
      ? {}
      : { entrySemantic: args.entrySemantic }),
    ...(args.originFullPath === undefined
      ? {}
      : { originFullPath: args.originFullPath }),
    ...(args.memoryTargetPosition === undefined
      ? {}
      : { memoryTargetPosition: args.memoryTargetPosition }),
    ...(args.request === undefined ? {} : { request: args.request }),
    ...(args.currentTag === undefined
      ? {}
      : { currentTag: args.currentTag }),
  }
  activeIntent = intent
  routeProgress.navigationId = activeNavigationId
  routeProgress.phase = args.display ? 'loading' : 'idle'
  return intent
}

function startRecovery(intent: NavigationIntent): void {
  if (activeIntent !== intent || !intent.pending) return

  const replayMemory =
    intent.mode === 'history' && historyMode === 'memory'
  const tag = createTag(replayMemory ? 'history-replay' : 'recovery')
  intent.currentTag = tag

  if (replayMemory) {
    if (nativeHistoryGo === undefined) {
      settleActiveNavigation(intent.id, 'error')
      return
    }
    const targetPosition =
      intent.memoryTargetPosition ?? memoryPosition
    const delta = targetPosition - memoryPosition
    try {
      withHistoryPopTag(tag, () => {
        nativeHistoryGo!(delta, true)
      })
    } catch {
      if (activeIntent === intent && intent.pending) {
        settleActiveNavigation(intent.id, 'error')
      }
    }
    return
  }

  let promise: Promise<NavigationFailure | void | undefined>
  try {
    const run = () => {
      if (intent.mode === 'push') {
        if (nativePush === undefined) throw new Error('push unavailable')
        return nativePush(intent.rawTarget)
      }
      if (nativeReplace === undefined) {
        throw new Error('replace unavailable')
      }
      return nativeReplace(intent.rawTarget)
    }
    promise = withRouteTag(tag, run)
  } catch (error) {
    if (intent.request !== undefined) {
      const rejected = Promise.reject(error)
      rejected.catch(() => {})
      intent.request.recoveryPromise = rejected
    }
    if (activeIntent === intent && intent.pending) {
      settleActiveNavigation(intent.id, 'error')
    }
    return
  }

  const recoveryPromise = Promise.resolve(promise)
  if (intent.request !== undefined) {
    intent.request.recoveryPromise = recoveryPromise
  }
  void recoveryPromise.catch(() => {})
}

function rawOption<T>(to: RouteLocationRaw, key: string): T | undefined {
  if (to === null || typeof to !== 'object' || Array.isArray(to)) {
    return undefined
  }
  return (to as Record<string, unknown>)[key] as T | undefined
}

function copyRawTarget(to: RouteLocationRaw): RouteLocationRaw {
  if (typeof to === 'string') return to
  return { ...to }
}

async function awaitRecoveries(
  request: NavigationRequest,
  initial: unknown,
): Promise<unknown> {
  let result = initial
  while (request.recoveryPromise !== undefined) {
    const recovery = request.recoveryPromise
    try {
      result = await recovery
    } catch (error) {
      if (request.recoveryPromise === recovery) {
        request.recoveryPromise = undefined
        throw error
      }
      continue
    }
    if (request.recoveryPromise === recovery) {
      request.recoveryPromise = undefined
      return result
    }
  }
  return result
}

function processTaggedTerminal(
  tag: NavigationTag,
  failure: unknown,
  isError: boolean,
): void {
  const request = requestByTag.get(tag)
  if (request !== undefined && (isError || failure !== undefined)) {
    request.taggedTerminal = true
  }
  if (tag.kind === 'history' || tag.kind === 'history-replay') {
    const eventDelta = inFlightHistoryTags.get(tag)
    inFlightHistoryTags.delete(tag)

    const isRollbackTerminal =
      isError ||
      (failure !== undefined &&
        !isNavigationFailure(
          failure,
          NavigationFailureType.cancelled,
        ))
    if (isRollbackTerminal) {
      if (
        historyMode === 'web' &&
        pendingSilentGo !== undefined &&
        pendingSilentGo.tags.has(tag)
      ) {
        pendingSilentGo.consumed = true
        pendingSilentGo = undefined
      } else if (historyMode === 'memory' && eventDelta !== undefined) {
        const hasInternalMove =
          eventDelta !== 0 ||
          (!isError &&
            isNavigationFailure(
              failure,
              NavigationFailureType.aborted |
                NavigationFailureType.duplicated,
            ))
        if (hasInternalMove) {
          const expectedDelta = eventDelta !== 0 ? -eventDelta : -1
          const consumed = consumeRecentSilentMove(expectedDelta)
          if (consumed !== undefined) {
            const intent = activeIntent
            const isActiveTerminal =
              intent !== null &&
              intent.pending &&
              tag === intent.currentTag
            if (!isActiveTerminal && consumed !== 0) {
              try {
                nativeHistoryGo?.(-consumed, false)
              } catch {
                // Ignore history implementation errors during undo.
              }
            }
          }
        }
      }
    }
  }

  const intent = activeIntent
  if (
    intent === null ||
    !intent.pending ||
    tag !== intent.currentTag
  ) {
    return
  }
  if (isError) {
    settleActiveNavigation(intent.id, 'error')
    return
  }
  if (failure === undefined) {
    settleActiveNavigation(intent.id, 'success')
    return
  }
  if (
    isNavigationFailure(failure, NavigationFailureType.duplicated)
  ) {
    settleActiveNavigation(intent.id, 'duplicate')
    return
  }
  if (isNavigationFailure(failure, NavigationFailureType.cancelled)) {
    if (!isSupersededByNewerUserIntent(intent)) {
      startRecovery(intent)
    }
    return
  }
  settleActiveNavigation(intent.id, 'error')
}

function handleTerminal(
  location: unknown,
  failure: unknown,
  isError: boolean,
  error?: unknown,
): void {
  if (!taggedRouter) {
    const id = legacyTokenFor(location)
    if (id === undefined || id !== activeNavigationId) return
    if (isError) {
      settleActiveNavigation(id, 'error')
      return
    }
    if (failure === undefined) {
      settleActiveNavigation(id, 'success')
      return
    }
    if (
      isNavigationFailure(failure, NavigationFailureType.duplicated)
    ) {
      settleActiveNavigation(id, 'success')
      return
    }
    if (isNavigationFailure(failure, NavigationFailureType.cancelled)) {
      const intent = activeIntent
      if (
        intent !== null &&
        intent.id === id &&
        intent.pending &&
        !isSupersededByNewerUserIntent(intent)
      ) {
        startRecovery(intent)
      }
      return
    }
    settleActiveNavigation(id, 'error')
    return
  }

  let tag: NavigationTag | undefined =
    takeNavigationTag(location) ??
    registeredExecutionTagForLocation(location)
  const intent = activeIntent
  if (
    intent !== null &&
    intent.pending &&
    intent.allowUntagged &&
    intent.currentTag !== undefined &&
    location !== null &&
    typeof location === 'object' &&
    (location as { redirectedFrom?: unknown }).redirectedFrom !== undefined &&
    hasUntaggedSourceTag(location, intent.currentTag) &&
    (tag === undefined || tag.auto === true) &&
    tag !== intent.currentTag
  ) {
    tag = intent.currentTag
    for (const item of redirectChain(location)) {
      taggedLocations.set(item, tag)
    }
    untaggedSourceTags.set(location as object, tag)
  }
  if (tag !== undefined) {
    processTaggedTerminal(tag, failure, isError)
    return
  }

  if (
    intent === null ||
    !intent.pending ||
    !intent.allowUntagged ||
    intent.currentTag === undefined ||
    !untaggedLocationMatchesIntent(location, intent)
  ) {
    return
  }
  const fallbackTag = intent.currentTag
  if (fallbackTag.kind === 'request') {
    // Unmarked request navigations are settled by their wrapper promise.
    return
  }

  const hasFailure = isError || failure !== undefined
  if (!hasFailure) {
    processTaggedTerminal(fallbackTag, failure, isError)
    return
  }
  const terminalObject = isError ? error : failure
  const locationRecord = location as {
    fullPath?: unknown
    path?: unknown
    query?: Record<string, unknown>
    hash?: unknown
  } | null
  const locationSemantic =
    locationRecord === null
      ? undefined
      : semanticKey(locationRecord)
  const pending: PendingUntaggedTerminal = {
    terminal: terminalObject,
    ...(typeof locationRecord?.fullPath === 'string'
      ? { fullPath: locationRecord.fullPath }
      : {}),
    ...(locationSemantic === undefined
      ? {}
      : { semantic: locationSemantic }),
    claimed: false,
  }
  pendingUntaggedTerminals.push(pending)
  if (
    historyMode === 'web' &&
    pendingSilentGo !== undefined &&
    pendingSilentGo.tags.has(fallbackTag)
  ) {
    pendingSilentGo.consumed = true
    pendingSilentGo = undefined
  }
  setTimeout(() => {
    const index = pendingUntaggedTerminals.indexOf(pending)
    if (index !== -1) pendingUntaggedTerminals.splice(index, 1)
    if (pending.claimed) return
    if (
      activeIntent !== intent ||
      !intent.pending ||
      intent.currentTag !== fallbackTag
    ) {
      return
    }
    processTaggedTerminal(fallbackTag, failure, isError)
  }, 0)
}

function restoreHistoryPatch(): void {
  if (patchedHistory !== undefined) {
    if (
      patchedHistoryGo !== undefined &&
      patchedHistory.go === patchedHistoryGo &&
      originalHistoryGo !== undefined
    ) {
      patchedHistory.go = originalHistoryGo
    }
    if (
      patchedHistoryPush !== undefined &&
      patchedHistory.push === patchedHistoryPush &&
      originalHistoryPush !== undefined
    ) {
      patchedHistory.push = originalHistoryPush
    }
    if (
      patchedHistoryReplace !== undefined &&
      patchedHistory.replace === patchedHistoryReplace &&
      originalHistoryReplace !== undefined
    ) {
      patchedHistory.replace = originalHistoryReplace
    }
  }
  patchedHistory = undefined
  patchedHistoryGo = undefined
  originalHistoryGo = undefined
  patchedHistoryPush = undefined
  originalHistoryPush = undefined
  patchedHistoryReplace = undefined
  originalHistoryReplace = undefined
}

export function resetRouteProgress(): void {
  clearResetTimer()
  restoreHistoryPatch()
  restorePersistentRouteTagGetters()
  nextNavigationId = 0
  nextTagId = 0
  latestUserSequence = 0
  pendingHistoryDelta = 0
  activeNavigationId = 0
  activeIntent = null
  activePopTag = undefined
  memoryEntries = []
  memoryPosition = 0
  memoryBaselinePosition = 0
  pendingSilentGo = undefined
  recentSilentMoves = []
  pendingUntaggedTerminals = []
  inFlightHistoryTags = new Map<NavigationTag, number>()
  lateInstallation = false
  taggedRouter = false
  historyMode = 'memory'
  installedRouter = undefined
  nativePush = undefined
  nativeReplace = undefined
  nativeHistoryReplace = undefined
  nativeHistoryGo = undefined
  taggedLocations = new WeakMap<object, NavigationTag>()
  untaggedSourceTags = new WeakMap<object, NavigationTag>()
  requestByTag = new WeakMap<NavigationTag, NavigationRequest>()
  legacyTokens = new WeakMap<object, number>()
  routeProgress.phase = 'idle'
  routeProgress.navigationId = 0
}

export function installRouteProgress(
  router: Router,
  options: InstallRouteProgressOptions = {},
): void {
  installedRouter = router
  const history = router.options?.history
  const hasWrappedRouter =
    typeof router.push === 'function' &&
    typeof router.replace === 'function'
  const currentRouteAtInstall = router.currentRoute?.value as
    | { matched?: unknown[] }
    | undefined
  lateInstallation =
    (currentRouteAtInstall?.matched?.length ?? 0) > 0
  taggedRouter =
    hasWrappedRouter &&
    history !== undefined &&
    typeof history.listen === 'function'

  if (taggedRouter) {
    if (options.historyMode !== undefined) {
      historyMode = options.historyMode
    } else {
      // Vue Router's Web/Hash histories expose `pauseListeners`, while its
      // memory history does not. Browser entrypoints pass the mode explicitly
      // as well, so SSR-less custom setups still get the right recovery path.
      historyMode =
        typeof (
          history as { pauseListeners?: unknown }
        ).pauseListeners === 'function'
          ? 'web'
          : 'memory'
    }
    if (historyMode === 'web' && lateInstallation) {
      // Only the late-install compatibility path needs a persistent meta
      // getter; early VuePress installs mark history callbacks synchronously
      // and keep route meta objects free of long-lived Symbol accessors.
      installPersistentRouteTagGetters(router)
    }
    if (typeof history!.replace === 'function') {
      const historyReplace = history!.replace.bind(history!)
      nativeHistoryReplace = (to) => {
        historyReplace(to)
      }
    }
    if (historyMode === 'memory') {
      const historyObject = history!
      if (
        typeof historyObject.push === 'function' &&
        typeof historyObject.replace === 'function'
      ) {
        const originalPushMethod = historyObject.push
        const originalReplaceMethod = historyObject.replace
        originalHistoryPush = originalPushMethod
        originalHistoryReplace = originalReplaceMethod
        const patchedPush = function (
          this: RouterHistory,
          to: string,
          data?: Parameters<RouterHistory['push']>[1],
        ): void {
          memoryEntries.splice(memoryPosition + 1)
          memoryEntries.push(to)
          memoryPosition = memoryEntries.length - 1
          originalPushMethod.call(historyObject, to, data)
        }
        const patchedReplace = function (
          this: RouterHistory,
          to: string,
          data?: Parameters<RouterHistory['replace']>[1],
        ): void {
          memoryEntries.splice(memoryPosition + 1)
          if (memoryEntries.length === 0) memoryEntries.push(to)
          else memoryEntries[memoryPosition] = to
          originalReplaceMethod.call(historyObject, to, data)
        }
        patchedHistoryPush = patchedPush as RouterHistory['push']
        patchedHistoryReplace = patchedReplace as RouterHistory['replace']
        historyObject.push = patchedHistoryPush
        historyObject.replace = patchedHistoryReplace
      }
    }
    if (typeof history!.go === 'function') {
      const historyObject = history!
      const original = historyObject.go
      originalHistoryGo = original
      const boundOriginal = original.bind(historyObject)
      if (historyMode === 'memory') {
        const currentLocation =
          typeof historyObject.location === 'string'
            ? historyObject.location
            : ''
        memoryEntries = [currentLocation]
        memoryPosition = 0
        memoryBaselinePosition = 0
      }
      const moveMemory = (delta: number): number => {
        if (memoryEntries.length === 0) return 0
        const target = Math.max(
          0,
          Math.min(memoryEntries.length - 1, memoryPosition + delta),
        )
        const actual = target - memoryPosition
        memoryPosition = target
        return actual
      }
      nativeHistoryGo = (delta, triggerListeners) => {
        if (historyMode === 'memory') moveMemory(delta)
        boundOriginal(delta, triggerListeners)
      }
      const patchedGo = function (
        this: RouterHistory,
        delta: number,
        triggerListeners = true,
      ): void {
        if (triggerListeners) {
          if (historyMode === 'web') {
            boundOriginal(delta, triggerListeners)
            return
          }
          const tag = createTag('history')
          withHistoryPopTag(tag, () => {
            moveMemory(delta)
            boundOriginal(delta, triggerListeners)
          })
          return
        }

        if (historyMode === 'memory') {
          // Memory history is synchronous: execute silent moves immediately
          // so public `history.go(delta, false)` keeps its native timing.
          // Record the real clamped displacement for terminal rollback
          // accounting.
          const actual = moveMemory(delta)
          rememberSilentMove(delta, actual)
          boundOriginal(delta, false)
          return
        }

        // Web History moves are asynchronous. Defer silent moves only when
        // the delta matches a tagged history execution in flight, so our
        // terminal handler can replace its partial rollback with one
        // cumulative rollback. Unrelated silent calls keep native behavior.
        const candidates = new Set<NavigationTag>()
        for (const [tag, eventDelta] of inFlightHistoryTags) {
          if (matchesInternalRollbackDelta(eventDelta, delta)) {
            candidates.add(tag)
          }
        }
        if (candidates.size === 0) {
          boundOriginal(delta, false)
          return
        }
        const record: DeferredSilentGo = {
          delta,
          consumed: false,
          tags: candidates,
        }
        pendingSilentGo = record
        queueMicrotask(() => {
          if (record.consumed) return
          if (pendingSilentGo === record) pendingSilentGo = undefined
          boundOriginal(record.delta, false)
        })
      }
      patchedHistory = historyObject
      patchedHistoryGo = patchedGo as RouterHistory['go']
      historyObject.go = patchedHistoryGo
    }
  }

  if (hasWrappedRouter) {
    const originalPush = router.push.bind(router) as NavigateFn
    const originalReplace = router.replace.bind(router) as NavigateFn
    nativePush = originalPush
    nativeReplace = originalReplace

    const trackRequest = (
      method: NavigateFn,
      replace: boolean,
      to: RouteLocationRaw,
    ) => {
      let resolved: ReturnType<Router['resolve']>
      try {
        resolved = router.resolve(to)
      } catch (error) {
        return Promise.reject(error)
      }
      const currentRoute = router.currentRoute?.value as
        | {
            fullPath?: string
            path?: string
            matched?: unknown[]
          }
        | undefined
      const rawTarget = copyRawTarget(to)
      const requestReplace =
        replace || rawOption<boolean>(to, 'replace') === true
      const activeRoute =
        currentRoute?.matched !== undefined &&
        currentRoute.matched.length > 0
      if (!activeRoute) {
        return method(to)
      }

      latestUserSequence += 1
      const userSequence = latestUserSequence
      const tag = createTag('request')
      const request: NavigationRequest = {}
      requestByTag.set(tag, request)

      const display = resolved.path !== (currentRoute?.path ?? '/')
      let intent: NavigationIntent | undefined
      let raw: Promise<NavigationFailure | void | undefined>
      let restore = () => {}
      try {
        let markerReachable = false
        if (taggedRouter) {
          const application = applyRouteTag(tag)
          restore = application.restore
          markerReachable =
            resolved.matched.length > 0 &&
            resolved.matched.some((record) =>
              application.tagged.has(record as object),
            )
        }
        intent = createIntent({
          entryTarget: resolved.fullPath,
          entrySemantic: semanticKey(resolved),
          rawTarget,
          mode: requestReplace ? 'replace' : 'push',
          userSequence,
          display,
          source: 'request',
          originFullPath: currentRoute?.fullPath,
          allowUntagged: taggedRouter && !markerReachable,
          request,
          currentTag: tag,
        })
        raw = method(to)
      } catch (error) {
        if (
          intent !== undefined &&
          intent === activeIntent &&
          intent.pending
        ) {
          settleActiveNavigation(intent.id, 'error')
        }
        return Promise.reject(error)
      } finally {
        restore()
      }
      const trackedIntent = intent

      return Promise.resolve(raw)
        .then(
          async (result) => {
            if (!request.taggedTerminal) {
              claimRequestTerminal(
                result,
                resolved.fullPath,
                semanticKey(resolved),
              )
            }
            if (
              trackedIntent === activeIntent &&
              trackedIntent.pending &&
              trackedIntent.currentTag === tag
            ) {
              if (
                result !== undefined &&
                isNavigationFailure(
                  result,
                  NavigationFailureType.duplicated,
                )
              ) {
                settleActiveNavigation(trackedIntent.id, 'duplicate')
              } else if (
                result !== undefined &&
                isNavigationFailure(
                  result,
                  NavigationFailureType.cancelled,
                )
              ) {
                if (
                  !isSupersededByNewerUserIntent(trackedIntent) &&
                  request.recoveryPromise === undefined
                ) {
                  startRecovery(trackedIntent)
                }
              } else if (
                result !== undefined &&
                isNavigationFailure(result)
              ) {
                settleActiveNavigation(trackedIntent.id, 'error')
              } else {
                settleActiveNavigation(trackedIntent.id, 'success')
              }
            }
            return awaitRecoveries(request, result)
          },
          async (error) => {
            if (!request.taggedTerminal) {
              claimRequestTerminal(
                error,
                resolved.fullPath,
                semanticKey(resolved),
              )
            }
            if (
              trackedIntent === activeIntent &&
              trackedIntent.pending &&
              trackedIntent.currentTag === tag &&
              !isSupersededByNewerUserIntent(trackedIntent)
            ) {
              settleActiveNavigation(trackedIntent.id, 'error')
            }
            if (request.recoveryPromise !== undefined) {
              return awaitRecoveries(request, undefined)
            }
            throw error
          },
        ) as Promise<NavigationFailure | void | undefined>
    }

    router.push = ((to: RouteLocationRaw) =>
      trackRequest(originalPush, false, to)) as Router['push']
    router.replace = ((to: RouteLocationRaw) =>
      trackRequest(originalReplace, true, to)) as Router['replace']
  }

  if (typeof history?.listen === 'function') {
    history.listen((to, _from, info) => {
      if ((router as { listening?: boolean }).listening === false) return
      const eventDelta =
        typeof info?.delta === 'number' ? info.delta : 0
      const popTag = activePopTag
      if (popTag?.kind === 'history-replay') {
        inFlightHistoryTags.set(popTag, eventDelta)
        return
      }
      const currentRoute = router.currentRoute?.value as
        | {
            fullPath?: string
            path?: string
            matched?: unknown[]
          }
        | undefined
      if (
        currentRoute?.matched === undefined ||
        currentRoute.matched.length === 0
      ) {
        return
      }
      let historyTag: NavigationTag
      let appliedRestore: (() => void) | undefined
      let adoptedAutoTag = false
      if (popTag?.kind === 'history') {
        historyTag = popTag
      } else if (lateInstallation && currentAutoTag !== undefined) {
        // In a late installation Vue Router's own history callback has
        // already resolved the target using the persistent route meta getter.
        // Adopt the tag that was copied into that execution.
        historyTag = currentAutoTag
        adoptedAutoTag = true
      } else {
        historyTag = createTag('history')
        if (taggedRouter) {
          // This listener runs before Vue Router's own history listener when
          // route progress is installed before the initial navigation. Mark
          // route records synchronously so that listener's resolve() copies
          // the tag; restore after its synchronous callback returns.
          const application = applyRouteTag(historyTag)
          appliedRestore = application.restore
          queueMicrotask(application.restore)
        }
      }
      let resolved: ReturnType<Router['resolve']>
      try {
        resolved = router.resolve(to)
      } catch {
        appliedRestore?.()
        return
      }
      const markerReachable = adoptedAutoTag
        ? hasTagInLocation(resolved, historyTag)
        : lateInstallation
          ? false
          : !taggedRouter || hasTagInLocation(resolved, historyTag)
      inFlightHistoryTags.set(historyTag, eventDelta)

      latestUserSequence += 1
      const userSequence = latestUserSequence
      pendingHistoryDelta += eventDelta
      createIntent({
        entryTarget: resolved.fullPath,
        entrySemantic: semanticKey(resolved),
        rawTarget: resolved.fullPath,
        mode: 'history',
        userSequence,
        display: resolved.path !== (currentRoute.path ?? '/'),
        source: 'history',
        originFullPath: currentRoute.fullPath,
        allowUntagged: !markerReachable,
        ...(taggedRouter && historyMode === 'memory'
          ? { memoryTargetPosition: memoryPosition }
          : {}),
        currentTag: historyTag,
      })
    })
  }

  router.beforeEach((to, from) => {
    if (from.matched.length === 0) return

    if (!taggedRouter) {
      latestUserSequence += 1
      createIntent({
        entryTarget: to.fullPath,
        rawTarget: to.fullPath,
        mode: 'history',
        userSequence: latestUserSequence,
        display: to.path !== from.path,
        source: 'internal',
      })
      rememberLegacyToken(to, activeNavigationId)
      return
    }

    let tag = takeNavigationTag(to)
    const intent = activeIntent
    if (
      intent !== null &&
      intent.pending &&
      intent.allowUntagged &&
      intent.currentTag !== undefined &&
      to.redirectedFrom !== undefined &&
      hasUntaggedSourceTag(to, intent.currentTag) &&
      (tag === undefined || tag.auto === true) &&
      tag !== intent.currentTag
    ) {
      // A redirect from an already accepted untagged source may land on an
      // injectable target and carry a fresh auto tag. The source execution
      // identity wins for the whole redirect chain.
      tag = intent.currentTag
      for (const item of redirectChain(to)) taggedLocations.set(item, tag)
      untaggedSourceTags.set(to, tag)
    }
    if (tag === undefined) {
      // Only intents whose marker could not be injected may accept an
      // untagged execution: unmatched routes, non-writable route meta, or a
      // late installation. Redirect targets must come from a previously
      // accepted source of the same intent; plain direct targets match
      // their entry address.
      if (
        intent === null ||
        !intent.pending ||
        !intent.allowUntagged ||
        intent.currentTag === undefined ||
        !untaggedLocationMatchesIntent(to, intent)
      ) {
        return false
      }
      tag = intent.currentTag
      untaggedSourceTags.set(to, tag)
    }
    if (intent === null) return false
    if (tag !== intent.currentTag) {
      // A stale direct navigation will be cancelled by Vue Router's own
      // pending-location check after the beforeEach queue. Letting it reach
      // that check preserves the native `cancelled` failure type. A stale
      // guard redirect, however, has already become the pending location, so
      // it has to be rejected here.
      if (to.redirectedFrom !== undefined) return false
      return
    }
    if (!intent.pending) return false

    if (!intent.display && from.matched.length > 0 && to.path !== from.path) {
      intent.display = true
      clearResetTimer()
      routeProgress.navigationId = intent.id
      routeProgress.phase = 'loading'
    } else if (intent.display && routeProgress.phase !== 'loading') {
      clearResetTimer()
      routeProgress.navigationId = intent.id
      routeProgress.phase = 'loading'
    }
    return true
  })

  router.afterEach((to, _from, failure) => {
    handleTerminal(to, failure, false)
  })

  router.onError((error, to) => {
    handleTerminal(to, undefined, true, error)
  })
}
