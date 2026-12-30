<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PageBackground } from '../../shared/page-data.js'
import {
  backdropObjectPosition,
  computeBackdropObjectPosition,
} from '../media/backdrop.js'
import { whenImageDecoded } from '../media/decode-image.js'
import { computeVeilOpacity } from '../media/veil.js'

interface OverlayLayer {
  id: number
  generation: number
  background: PageBackground
  /** Layout mode captured when this overlay entered (and updated for the current route only). */
  albumBackdrop: boolean
  state: 'entering' | 'active' | 'leaving'
  /** True once the outer layer fade has finished (or transitions are off). */
  entered: boolean
  loaded: boolean
  failed: boolean
  posterReady: boolean
  mediaShown: boolean
  mediaFadePending: boolean
  decodePending: boolean
  /** Computed CSS object-position for the flush viewport box. */
  position?: string
}

interface VideoPlaybackState {
  intendedPlaying: boolean
  requestId: number
  playPending: boolean
  lastPassiveRetryAt: number
  retryTimer?: ReturnType<typeof setTimeout>
}

interface NetworkInformationLike {
  saveData?: boolean
  effectiveType?: string
  downlink?: number
  rtt?: number
  addEventListener?: (type: 'change', listener: () => void) => void
  removeEventListener?: (type: 'change', listener: () => void) => void
}

const props = withDefaults(
  defineProps<{
  background: PageBackground
  globalBackground: PageBackground
  scrollVeil: boolean
  /** Explicitly registered album hero element; undefined falls back to DOM lookup. */
  heroElement?: HTMLElement | null
  /** Whether the active overlay uses the album hero virtual box instead of the viewport. */
  albumBackdrop?: boolean
  }>(),
  {
    albumBackdrop: true,
  },
)

const reducedMotion = ref(false)
const scrollTop = ref(0)
const viewportHeight = ref(0)
const globalLoaded = ref(false)
const globalPending = ref(false)
const documentLoaded = ref(
  typeof document !== 'undefined' && document.readyState === 'complete',
)
const constrainedConnection = ref(false)
const timers: Array<ReturnType<typeof setTimeout>> = []
const warnedSrc = new Set<string>()
let mediaQuery: MediaQueryList | undefined
const rootElement = ref<HTMLElement | null>(null)
const USER_GESTURE_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const
const PASSIVE_PAUSE_RETRY_COOLDOWN_MS = 1000
const PASSIVE_PAUSE_RETRY_DELAY_MS = 50
const OVERLAY_ACTIVATE_DELAY_MS = 30
const OVERLAY_ENTER_SETTLE_MS = 760
const OVERLAY_MEDIA_FADE_MS = 320
const OVERLAY_MEDIA_FADE_FALLBACK_MS = OVERLAY_MEDIA_FADE_MS + 40
const playbackStates = new WeakMap<HTMLVideoElement, VideoPlaybackState>()
let networkInformation: NetworkInformationLike | undefined
let layoutFrame: number | undefined
let layoutScheduled = false
let heroObserver: ResizeObserver | undefined
let rootObserver: ResizeObserver | undefined
let observedHero: HTMLElement | null = null

function copyBackground(background: PageBackground): PageBackground {
  return {
    ...background,
    ...(background.backdropCenter === undefined
      ? {}
      : {
          backdropCenter: [
            ...background.backdropCenter,
          ] as PageBackground['backdropCenter'],
        }),
  }
}

function overlayMediaStyle(
  background: PageBackground,
  layer?: OverlayLayer,
): { objectPosition: string } {
  if (layer?.position !== undefined) {
    return { objectPosition: layer.position }
  }
  return { objectPosition: backdropObjectPosition(background.backdropCenter) }
}

function syncObservedHero(hero: HTMLElement | null): void {
  if (observedHero === hero) return
  if (observedHero !== null) heroObserver?.unobserve(observedHero)
  observedHero = hero
  if (hero !== null) heroObserver?.observe(hero)
}

function layoutAlbumBackdrops(): void {
  layoutFrame = undefined
  layoutScheduled = false
  if (typeof window === 'undefined') return
  const root = rootElement.value
  if (root === null) return
  const layers = overlayLayers.value
  const needsAlbumHero = layers.some(
    (layer) => layer.state !== 'leaving' && layer.albumBackdrop,
  )
  const hero = needsAlbumHero
    ? props.heroElement === undefined
      ? root.ownerDocument.querySelector<HTMLElement>('.syn-album-hero')
      : props.heroElement
    : null
  syncObservedHero(hero)
  if (needsAlbumHero && hero === null) {
    // Keep the last valid placement for layers that are currently visible or
    // leaving; newly entering album layers stay without data-layout-ready
    // until the new page registers its hero element.
    return
  }

  const rootRect = root.getBoundingClientRect()
  const viewportWidth = rootRect.width || window.innerWidth
  const viewportHeight = rootRect.height || window.innerHeight
  if (viewportWidth <= 0 || viewportHeight <= 0) return
  const heroRect = hero !== null ? hero.getBoundingClientRect() : null
  if (
    needsAlbumHero &&
    (heroRect === null || heroRect.width <= 0 || heroRect.height <= 0)
  ) {
    return
  }
  const heroDocumentCenterY =
    heroRect === null
      ? 0
      : heroRect.top + (window.scrollY || 0) + heroRect.height / 2

  for (const layer of layers) {
    if (layer.state === 'leaving') continue
    if (layer.albumBackdrop && (hero === null || heroRect === null)) continue
    const element = root.querySelector<HTMLElement>(
      `.syn-bg-overlay[data-layer-id="${layer.id}"]`,
    )
    if (element === null) continue
    const media = element.querySelector<HTMLImageElement | HTMLVideoElement>(
      '.syn-bg-media',
    )
    if (media === null) continue
    const mediaWidth =
      media.tagName === 'IMG'
        ? (media as HTMLImageElement).naturalWidth
        : (media as HTMLVideoElement).videoWidth
    const mediaHeight =
      media.tagName === 'IMG'
        ? (media as HTMLImageElement).naturalHeight
        : (media as HTMLVideoElement).videoHeight
    const mediaRect = media.getBoundingClientRect()
    const boxWidth = mediaRect.width || viewportWidth
    const boxHeight = mediaRect.height || viewportHeight
    const heroCenterX =
      layer.albumBackdrop && heroRect !== null
        ? heroRect.left + heroRect.width / 2 - mediaRect.left
        : boxWidth / 2
    const heroCenterY =
      layer.albumBackdrop && heroRect !== null
        ? heroDocumentCenterY - mediaRect.top
        : boxHeight / 2
    const position = computeBackdropObjectPosition({
      viewportWidth: boxWidth,
      viewportHeight: boxHeight,
      heroCenterX,
      heroCenterY,
      mediaWidth,
      mediaHeight,
      center: layer.background.backdropCenter,
    })
    if (position === undefined) continue
    layer.position = `${position.xPercent}% ${position.yPercent}%`
    element.dataset.layoutReady = 'true'
    checkOverlayMediaReady(layer)
  }
}

function scheduleAlbumBackdropLayout(): void {
  if (typeof window === 'undefined' || layoutScheduled) return
  if (typeof window.requestAnimationFrame !== 'function') {
    layoutAlbumBackdrops()
    return
  }
  layoutScheduled = true
  layoutFrame = window.requestAnimationFrame(() => {
    layoutFrame = undefined
    layoutScheduled = false
    layoutAlbumBackdrops()
  })
}

const hasOverlay = computed(
  () =>
    props.background.src !== props.globalBackground.src ||
    props.background.kind !== props.globalBackground.kind,
)

let nextOverlayId = 0
let generation = 0
// Once an overlay has finished entering (or was present on initial load), it
// owns the stage and global playback stays paused until the route returns to
// the global background. Entering from global keeps global playing until the
// overlay fade completes.
let overlayOwnsStage = hasOverlay.value
const overlayLayers = ref<OverlayLayer[]>(
  hasOverlay.value
    ? [
        {
          id: nextOverlayId++,
          generation,
          background: copyBackground(props.background),
          albumBackdrop: props.albumBackdrop !== false,
          state: 'active',
          entered: true,
          loaded: false,
          failed: false,
          posterReady: false,
          mediaShown: false,
          mediaFadePending: false,
          decodePending: false,
        },
      ]
    : [],
)

function schedule(callback: () => void, delay: number): void {
  timers.push(setTimeout(callback, delay))
}

function clearTimers(): void {
  for (const timer of timers) clearTimeout(timer)
  timers.length = 0
}

// ---------------------------------------------------------------------------
// Playback policy: global video is paused only while an independent overlay
// actually owns the visible background (and until document load / while the
// connection is constrained); reduced-motion, visibility changes, user
// gestures and media ready events never override that ownership.
// ---------------------------------------------------------------------------

function playbackStateFor(video: HTMLVideoElement): VideoPlaybackState {
  let state = playbackStates.get(video)
  if (state === undefined) {
    state = {
      intendedPlaying: false,
      requestId: 0,
      playPending: false,
      lastPassiveRetryAt: Number.NEGATIVE_INFINITY,
    }
    playbackStates.set(video, state)
  }
  return state
}

function cancelPassiveRetry(state: VideoPlaybackState): void {
  if (state.retryTimer === undefined) return
  clearTimeout(state.retryTimer)
  state.retryTimer = undefined
}

function resetPassivePauseRetryBudgets(): void {
  const root = rootElement.value
  if (root === null) return
  for (const video of root.querySelectorAll<HTMLVideoElement>(
    'video.syn-bg-media',
  )) {
    const state = playbackStates.get(video)
    if (state !== undefined) {
      state.lastPassiveRetryAt = Number.NEGATIVE_INFINITY
    }
  }
}

function getNetworkInformation(): NetworkInformationLike | undefined {
  if (typeof navigator === 'undefined') return undefined
  return (navigator as Navigator & { connection?: NetworkInformationLike })
    .connection
}

function isConstrainedNetwork(
  connection: NetworkInformationLike | undefined,
): boolean {
  if (connection === undefined) return false
  if (connection.saveData === true) return true
  if (
    connection.effectiveType === 'slow-2g' ||
    connection.effectiveType === '2g' ||
    connection.effectiveType === '3g'
  ) {
    return true
  }
  if (
    typeof connection.downlink === 'number' &&
    Number.isFinite(connection.downlink) &&
    connection.downlink < 2
  ) {
    return true
  }
  if (
    typeof connection.rtt === 'number' &&
    Number.isFinite(connection.rtt) &&
    connection.rtt > 400
  ) {
    return true
  }
  return false
}

function canStartBackgroundMedia(): boolean {
  return documentLoaded.value && !constrainedConnection.value
}

function wantsGlobalPlayback(): boolean {
  if (props.globalBackground.kind !== 'video') return false
  return !hasOverlay.value || !overlayOwnsStage
}

function wantsOverlayPlayback(layer: OverlayLayer): boolean {
  return layer.background.kind === 'video' && !layer.failed
}

function isOverlayVisuallyReady(layer: OverlayLayer): boolean {
  return layer.posterReady || layer.mediaShown
}

function isCurrentTargetLayer(layer: OverlayLayer): boolean {
  if (!hasOverlay.value) return false
  if (layer.generation !== generation) return false
  return overlayLayers.value.some(
    (candidate) =>
      candidate.id === layer.id &&
      candidate.generation === layer.generation,
  )
}

function tryTakeOverStage(layer: OverlayLayer): void {
  if (overlayOwnsStage) return
  if (!isCurrentTargetLayer(layer)) return
  if (layer.state === 'leaving' || layer.failed) return
  if (!layer.entered || !isOverlayVisuallyReady(layer)) return
  overlayOwnsStage = true
  reconcilePlayback()
}

function markOverlayMediaShown(layer: OverlayLayer): void {
  if (
    layer.failed ||
    layer.mediaShown ||
    !layer.loaded ||
    layer.position === undefined
  ) {
    return
  }
  layer.mediaFadePending = false
  layer.mediaShown = true
  tryTakeOverStage(layer)
}

function checkOverlayMediaReady(layer: OverlayLayer): void {
  if (
    layer.failed ||
    layer.mediaShown ||
    !layer.loaded ||
    layer.position === undefined
  ) {
    return
  }
  if (reducedMotion.value) {
    markOverlayMediaShown(layer)
    return
  }
  if (layer.mediaFadePending) return
  layer.mediaFadePending = true
  const layerId = layer.id
  const layerGeneration = layer.generation
  schedule(() => {
    const current = overlayLayers.value.find(
      (candidate) =>
        candidate.id === layerId &&
        candidate.generation === layerGeneration,
    )
    if (current !== layer) return
    layer.mediaFadePending = false
    markOverlayMediaShown(layer)
  }, OVERLAY_MEDIA_FADE_FALLBACK_MS)
}

function onOverlayMediaTransitionEnd(layer: OverlayLayer, event: Event): void {
  if (event.target !== event.currentTarget) return
  if ((event as TransitionEvent).propertyName !== 'opacity') return
  markOverlayMediaShown(layer)
}

function allowedBackgroundVideos(root: HTMLElement): Set<HTMLVideoElement> {
  const allowed = new Set<HTMLVideoElement>()
  if (!canStartBackgroundMedia()) return allowed
  if (wantsGlobalPlayback()) {
    const globalVideo = root.querySelector<HTMLVideoElement>(
      '.syn-bg-global video.syn-bg-media',
    )
    if (globalVideo !== null) allowed.add(globalVideo)
  }
  for (const layer of overlayLayers.value) {
    if (!wantsOverlayPlayback(layer)) continue
    const element = root.querySelector<HTMLElement>(
      `.syn-bg-overlay[data-layer-id="${layer.id}"]`,
    )
    const video = element?.querySelector<HTMLVideoElement>(
      'video.syn-bg-media',
    )
    if (video !== null && video !== undefined) allowed.add(video)
  }
  return allowed
}

function isVideoPlaybackAllowed(video: HTMLVideoElement): boolean {
  const root = rootElement.value
  if (root === null) return false
  return allowedBackgroundVideos(root).has(video)
}

function pauseVideoElement(video: HTMLVideoElement): void {
  if (video.paused) return
  try {
    video.pause()
  } catch {
    // Ignore media implementation errors during cleanup.
  }
}

function syncVideoPlayback(video: HTMLVideoElement, shouldPlay: boolean): void {
  if (!shouldPlay) {
    const state = playbackStates.get(video)
    if (state === undefined) {
      // The video was already released (possibly still present until Vue
      // patches the DOM); pause it if needed without re-tracking it.
      pauseVideoElement(video)
      return
    }
    state.intendedPlaying = false
    state.requestId += 1
    cancelPassiveRetry(state)
    state.playPending = false
    pauseVideoElement(video)
    return
  }

  const state = playbackStateFor(video)
  if (state.intendedPlaying && (state.playPending || !video.paused)) return

  state.intendedPlaying = true
  state.requestId += 1
  const requestId = state.requestId
  if (video.error || !video.paused) {
    state.playPending = false
    return
  }
  state.playPending = true
  try {
    const played = video.play()
    if (played !== undefined && typeof played.then === 'function') {
      void Promise.resolve(played).then(
        () => {
          if (state.requestId !== requestId) {
            if (!state.intendedPlaying) pauseVideoElement(video)
            return
          }
          state.playPending = false
        },
        () => {
          if (state.requestId === requestId) state.playPending = false
          // Autoplay may be blocked until user interaction; do not treat this
          // as a passive pause loop. Gesture/ready/visibility events retry.
        },
      )
    } else {
      state.playPending = false
    }
  } catch {
    state.playPending = false
  }
}

function releaseVideo(video: HTMLVideoElement): void {
  const state = playbackStates.get(video)
  if (state !== undefined) {
    state.intendedPlaying = false
    state.requestId += 1
    cancelPassiveRetry(state)
    state.playPending = false
    pauseVideoElement(video)
    playbackStates.delete(video)
  }
}

function reconcilePlayback(): void {
  const root = rootElement.value
  if (root === null) return
  const allowed = allowedBackgroundVideos(root)
  for (const video of root.querySelectorAll<HTMLVideoElement>(
    'video.syn-bg-media',
  )) {
    syncVideoPlayback(video, allowed.has(video))
  }
}

function releaseOverlayLayerVideos(layers: readonly OverlayLayer[]): void {
  const root = rootElement.value
  if (root === null) return
  for (const layer of layers) {
    const video = root.querySelector<HTMLVideoElement>(
      `.syn-bg-overlay[data-layer-id="${layer.id}"] video.syn-bg-media`,
    )
    if (video !== null) releaseVideo(video)
  }
}

function overlayRetentionPriority(layer: OverlayLayer): number {
  if (layer.failed) return -1
  if (layer.loaded) {
    if (layer.state === 'active') return 5
    if (layer.state === 'entering') return 4
    return 3
  }
  if (layer.background.lqip !== undefined) {
    return layer.state === 'leaving' ? 1 : 2
  }
  return -1
}

function selectOverlayToKeep(layers: readonly OverlayLayer[]): OverlayLayer | undefined {
  let best: OverlayLayer | undefined
  let bestPriority = -1
  for (const layer of layers) {
    const priority = overlayRetentionPriority(layer)
    if (priority >= bestPriority && priority >= 0) {
      best = layer
      bestPriority = priority
    }
  }
  return best
}

function removeLeavingOverlays(): void {
  const leaving = overlayLayers.value.filter(
    (layer) => layer.state === 'leaving',
  )
  if (leaving.length > 0) releaseOverlayLayerVideos(leaving)
  overlayLayers.value = overlayLayers.value.filter(
    (layer) => layer.state !== 'leaving',
  )
  void nextTick(reconcilePlayback)
}

function onVideoPause(event: Event): void {
  const video = event.currentTarget as HTMLVideoElement | null
  if (video === null || video.ended) return
  const state = playbackStates.get(video)
  if (state === undefined || !state.intendedPlaying) return
  if (!isVideoPlaybackAllowed(video)) return
  const now = Date.now()
  if (now - state.lastPassiveRetryAt < PASSIVE_PAUSE_RETRY_COOLDOWN_MS) return
  state.lastPassiveRetryAt = now
  cancelPassiveRetry(state)
  const timer = setTimeout(() => {
    if (state.retryTimer === timer) state.retryTimer = undefined
    if (!state.intendedPlaying) return
    if (!isVideoPlaybackAllowed(video)) return
    syncVideoPlayback(video, true)
  }, PASSIVE_PAUSE_RETRY_DELAY_MS)
  state.retryTimer = timer
}

function onUserGesture(): void {
  resetPassivePauseRetryBudgets()
  reconcilePlayback()
}

function onDocumentLoaded(): void {
  if (documentLoaded.value) return
  documentLoaded.value = true
  reconcilePlayback()
}

function onConnectionChange(): void {
  constrainedConnection.value = isConstrainedNetwork(networkInformation)
  resetPassivePauseRetryBudgets()
  reconcilePlayback()
}

function onVisibilityChange(): void {
  resetPassivePauseRetryBudgets()
  reconcilePlayback()
}

let globalDecodeRequest = 0
let globalDecodePending = false

function onGlobalReady(): void {
  globalLoaded.value = true
  globalPending.value = false
  resetPassivePauseRetryBudgets()
  reconcilePlayback()
}

function requestGlobalImageDecode(element: HTMLImageElement): void {
  if (globalDecodePending || globalLoaded.value) return
  globalDecodePending = true
  const request = ++globalDecodeRequest
  whenImageDecoded(
    element,
    () => {
      if (request !== globalDecodeRequest) return
      globalDecodePending = false
      onGlobalReady()
    },
    () => {
      if (request !== globalDecodeRequest) return
      globalDecodePending = false
      onGlobalError()
    },
  )
}

function onGlobalImageLoad(event: Event): void {
  const element = event.currentTarget
  if (!(element instanceof HTMLImageElement)) return
  requestGlobalImageDecode(element)
}

function syncHydratedGlobalMedia(): void {
  const root = rootElement.value
  if (root === null) return
  const media = root.querySelector<HTMLElement>('.syn-bg-global .syn-bg-media')
  if (media === null) return
  if (media.tagName === 'IMG') {
    const image = media as HTMLImageElement
    if (image.complete && image.naturalWidth > 0) {
      requestGlobalImageDecode(image)
    }
  } else if (media.tagName === 'VIDEO') {
    const video = media as HTMLVideoElement
    if (video.readyState >= 2) onGlobalReady()
  }
}

function updateViewport(): void {
  scrollTop.value = typeof window === 'undefined' ? 0 : window.scrollY
  viewportHeight.value =
    typeof window === 'undefined' ? 0 : window.innerHeight
}

function syncHydratedOverlayMedia(): void {
  const root = rootElement.value
  if (root === null) return
  for (const layer of [...overlayLayers.value]) {
    const element = root.querySelector<HTMLElement>(
      `.syn-bg-overlay[data-layer-id="${layer.id}"]`,
    )
    if (element === null) continue
    const poster = element.querySelector<HTMLImageElement>(
      'img.syn-bg-poster',
    )
    if (poster !== null && poster.complete) {
      if (poster.naturalWidth > 0) layer.posterReady = true
    }
    const media = element.querySelector<HTMLElement>('.syn-bg-media')
    if (media !== null) {
      if (media.tagName === 'IMG') {
        const image = media as HTMLImageElement
        if (image.complete) {
          if (image.naturalWidth > 0) requestOverlayImageDecode(layer, image)
          else onOverlayError(layer)
        }
      } else if (media.tagName === 'VIDEO') {
        const video = media as HTMLVideoElement
        if (video.error !== null) onOverlayError(layer)
        else if (video.readyState >= 2) onOverlayLoaded(layer)
      }
    }
    checkOverlayMediaReady(layer)
    tryTakeOverStage(layer)
  }
}

function onScroll(): void {
  scrollTop.value = window.scrollY
}

function onMediaQueryChange(event: MediaQueryListEvent): void {
  reducedMotion.value = event.matches
  if (event.matches) {
    // Transitions are disabled immediately; visible overlays can take over
    // now and leaving layers no longer need to consume resources.
    for (const layer of overlayLayers.value) {
      if (layer.failed || layer.state === 'leaving') continue
      layer.state = 'active'
      layer.entered = true
      checkOverlayMediaReady(layer)
      tryTakeOverStage(layer)
    }
    removeLeavingOverlays()
  }
  resetPassivePauseRetryBudgets()
  reconcilePlayback()
}

onMounted(() => {
  updateViewport()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', updateViewport, { passive: true })
  window.addEventListener('resize', scheduleAlbumBackdropLayout, {
    passive: true,
  })
  mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion.value = mediaQuery.matches
  mediaQuery.addEventListener('change', onMediaQueryChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  if (!documentLoaded.value) {
    window.addEventListener('load', onDocumentLoaded, { once: true })
    if (document.readyState === 'complete') onDocumentLoaded()
  }
  networkInformation = getNetworkInformation()
  constrainedConnection.value = isConstrainedNetwork(networkInformation)
  networkInformation?.addEventListener?.('change', onConnectionChange)
  for (const type of USER_GESTURE_EVENTS) {
    document.addEventListener(type, onUserGesture, {
      capture: true,
      passive: true,
    })
  }
  if (typeof ResizeObserver !== 'undefined') {
    heroObserver = new ResizeObserver(scheduleAlbumBackdropLayout)
    rootObserver = new ResizeObserver(scheduleAlbumBackdropLayout)
    if (rootElement.value !== null) rootObserver.observe(rootElement.value)
  }
  globalPending.value = true
  syncHydratedGlobalMedia()
  syncHydratedOverlayMedia()
  reconcilePlayback()
  scheduleAlbumBackdropLayout()
})

onBeforeUnmount(() => {
  clearTimers()
  const root = rootElement.value
  if (root !== null) {
    for (const video of root.querySelectorAll<HTMLVideoElement>(
      'video.syn-bg-media',
    )) {
      releaseVideo(video)
    }
  }
  globalDecodeRequest += 1
  globalDecodePending = false
  if (
    layoutFrame !== undefined &&
    typeof window !== 'undefined' &&
    typeof window.cancelAnimationFrame === 'function'
  ) {
    window.cancelAnimationFrame(layoutFrame)
  }
  layoutFrame = undefined
  heroObserver?.disconnect()
  rootObserver?.disconnect()
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', updateViewport)
  window.removeEventListener('resize', scheduleAlbumBackdropLayout)
  mediaQuery?.removeEventListener('change', onMediaQueryChange)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  if (typeof window !== 'undefined') {
    window.removeEventListener('load', onDocumentLoaded)
  }
  networkInformation?.removeEventListener?.('change', onConnectionChange)
  networkInformation = undefined
  for (const type of USER_GESTURE_EVENTS) {
    document.removeEventListener(type, onUserGesture, true)
  }
})

watch(
  () =>
    overlayLayers.value
      .map((layer) => `${layer.id}:${layer.background.src}`)
      .join('|'),
  () => {
    scheduleAlbumBackdropLayout()
    void nextTick(reconcilePlayback)
  },
)

watch(
  () => props.heroElement,
  () => scheduleAlbumBackdropLayout(),
)

watch(
  () => props.albumBackdrop,
  () => {
    const top = overlayLayers.value[overlayLayers.value.length - 1]
    if (
      top !== undefined &&
      top.state !== 'leaving' &&
      top.background.src === props.background.src &&
      top.background.kind === props.background.kind
    ) {
      top.albumBackdrop = props.albumBackdrop !== false
    }
    scheduleAlbumBackdropLayout()
  },
)

watch(
  () => {
    const center = props.background.backdropCenter
    return [
      props.background.src,
      props.background.kind,
      center?.[0],
      center?.[1],
    ] as const
  },
  () => scheduleAlbumBackdropLayout(),
)

watch(
  () =>
    [
      props.background.src,
      props.background.kind,
      props.globalBackground.src,
      props.globalBackground.kind,
    ] as const,
  ([src, kind, globalSrc, globalKind]) => {
    const overlayActive = src !== globalSrc || kind !== globalKind
    const top = overlayLayers.value[overlayLayers.value.length - 1]

    if (!overlayActive) {
      overlayOwnsStage = false
      if (overlayLayers.value.length === 0) {
        reconcilePlayback()
        return
      }
      generation += 1
      const requestGeneration = generation
      clearTimers()
      if (reducedMotion.value) {
        releaseOverlayLayerVideos(overlayLayers.value)
        overlayLayers.value = []
        reconcilePlayback()
        return
      }
      for (const layer of overlayLayers.value) layer.state = 'leaving'
      reconcilePlayback()
      schedule(() => {
        if (generation !== requestGeneration) return
        removeLeavingOverlays()
      }, OVERLAY_ENTER_SETTLE_MS)
      return
    }

    if (
      top !== undefined &&
      top.background.src === src &&
      top.background.kind === kind &&
      top.state !== 'leaving'
    ) {
      const nextBackground = copyBackground(props.background)
      if (top.background.lqip !== nextBackground.lqip) {
        top.posterReady = false
      }
      top.background = nextBackground
      top.albumBackdrop = props.albumBackdrop !== false
      reconcilePlayback()
      scheduleAlbumBackdropLayout()
      return
    }

    generation += 1
    const requestGeneration = generation
    clearTimers()
    const existing = overlayLayers.value
    const keepPrevious = selectOverlayToKeep(existing)
    const stale = existing.filter((layer) => layer !== keepPrevious)
    if (stale.length > 0) {
      releaseOverlayLayerVideos(stale)
      overlayLayers.value =
        keepPrevious === undefined ? [] : [keepPrevious]
    }
    const previous = overlayLayers.value
    const next: OverlayLayer = {
      id: nextOverlayId++,
      generation: requestGeneration,
      background: copyBackground(props.background),
      albumBackdrop: props.albumBackdrop !== false,
      state: reducedMotion.value ? 'active' : 'entering',
      entered: reducedMotion.value,
      loaded: false,
      failed: false,
      posterReady: false,
      mediaShown: false,
      mediaFadePending: false,
      decodePending: false,
    }
    if (reducedMotion.value) {
      releaseOverlayLayerVideos(previous)
      overlayLayers.value = [next]
      checkOverlayMediaReady(next)
      tryTakeOverStage(next)
      reconcilePlayback()
      void nextTick(reconcilePlayback)
      return
    }
    for (const layer of previous) layer.state = 'leaving'
    overlayLayers.value.push(next)
    reconcilePlayback()
    void nextTick(reconcilePlayback)
    schedule(() => {
      if (generation !== requestGeneration) return
      const created = overlayLayers.value.find(
        (layer) => layer.id === next.id && layer.generation === requestGeneration,
      )
      if (created !== undefined) created.state = 'active'
    }, OVERLAY_ACTIVATE_DELAY_MS)
    schedule(() => {
      if (generation !== requestGeneration) return
      const created = overlayLayers.value.find(
        (layer) => layer.id === next.id && layer.generation === requestGeneration,
      )
      if (created !== undefined && !created.failed) {
        created.entered = true
        checkOverlayMediaReady(created)
        tryTakeOverStage(created)
      }
      removeLeavingOverlays()
    }, OVERLAY_ENTER_SETTLE_MS)
  },
)

function warnOnce(src: string): void {
  if (warnedSrc.has(src)) return
  warnedSrc.add(src)
  console.warn(
    `[vuepress-theme-synctrolling] background media failed to load: ${src}`,
  )
}

function onGlobalError(): void {
  warnOnce(props.globalBackground.src)
  globalPending.value = false
  globalLoaded.value = false
}

function onOverlayLoaded(layer: OverlayLayer): void {
  layer.loaded = true
  layer.failed = false
  layer.decodePending = false
  resetPassivePauseRetryBudgets()
  reconcilePlayback()
  scheduleAlbumBackdropLayout()
  checkOverlayMediaReady(layer)
}

function isOverlayTracked(layer: OverlayLayer): boolean {
  return overlayLayers.value.some((candidate) => candidate.id === layer.id)
}

function requestOverlayImageDecode(
  layer: OverlayLayer,
  element: HTMLImageElement,
): void {
  if (layer.loaded || layer.failed || layer.decodePending) return
  layer.decodePending = true
  whenImageDecoded(
    element,
    () => {
      layer.decodePending = false
      if (!isOverlayTracked(layer)) return
      onOverlayLoaded(layer)
    },
    () => {
      layer.decodePending = false
      if (!isOverlayTracked(layer)) return
      onOverlayError(layer)
    },
  )
}

function onOverlayImageLoad(layer: OverlayLayer, event: Event): void {
  const element = event.currentTarget
  if (!(element instanceof HTMLImageElement)) return
  requestOverlayImageDecode(layer, element)
}

function onOverlayPosterReady(layer: OverlayLayer): void {
  layer.posterReady = true
  tryTakeOverStage(layer)
}

function onOverlayPosterError(layer: OverlayLayer): void {
  layer.posterReady = false
  tryTakeOverStage(layer)
}

function recoverFromCurrentOverlayFailure(failed: OverlayLayer): void {
  if (!hasOverlay.value) return
  const remaining = overlayLayers.value.filter(
    (layer) => layer.id !== failed.id,
  )
  const previous = [...remaining]
    .reverse()
    .find((layer) => !layer.failed && (layer.loaded || layer.posterReady))
  clearTimers()
  const dropped = overlayLayers.value.filter(
    (layer) => layer.id !== previous?.id,
  )
  if (dropped.length > 0) releaseOverlayLayerVideos(dropped)
  if (previous === undefined) {
    generation += 1
    overlayOwnsStage = false
    overlayLayers.value = []
    reconcilePlayback()
    void nextTick(reconcilePlayback)
    return
  }
  generation += 1
  previous.generation = generation
  previous.state = 'active'
  previous.failed = false
  previous.entered = reducedMotion.value
  previous.mediaFadePending = false
  overlayLayers.value = [previous]
  checkOverlayMediaReady(previous)
  tryTakeOverStage(previous)
  reconcilePlayback()
  void nextTick(reconcilePlayback)
  const requestGeneration = generation
  schedule(() => {
    if (generation !== requestGeneration) return
    const current = overlayLayers.value.find(
      (layer) => layer.id === previous.id && layer.generation === requestGeneration,
    )
    if (current === previous && !previous.entered && !previous.failed) {
      previous.entered = true
      checkOverlayMediaReady(previous)
      tryTakeOverStage(previous)
    }
    removeLeavingOverlays()
  }, OVERLAY_ENTER_SETTLE_MS)
}

function onOverlayError(layer: OverlayLayer): void {
  layer.failed = true
  layer.loaded = false
  layer.decodePending = false
  warnOnce(layer.background.src)
  const root = rootElement.value
  const failedVideo = root?.querySelector<HTMLVideoElement>(
    `.syn-bg-overlay[data-layer-id="${layer.id}"] video.syn-bg-media`,
  )
  if (failedVideo !== null && failedVideo !== undefined) {
    releaseVideo(failedVideo)
  }
  if (!isCurrentTargetLayer(layer)) return
  recoverFromCurrentOverlayFailure(layer)
}

const veilOpacity = computed(() =>
  computeVeilOpacity({
    isHome: props.scrollVeil,
    scrollTop: scrollTop.value,
    viewportHeight: viewportHeight.value,
  }),
)
</script>

<template>
  <div ref="rootElement" class="syn-media-background" aria-hidden="true">
    <div
      class="syn-bg-layer syn-bg-global is-active"
      :class="{
        'is-media-pending': globalPending,
        'is-media-ready': globalLoaded,
      }"
    >
      <video
        v-if="globalBackground.kind === 'video'"
        class="syn-bg-media"
        :src="globalBackground.src"
        muted
        loop
        playsinline
        preload="none"
        @loadeddata="onGlobalReady"
        @canplay="onGlobalReady"
        @pause="onVideoPause"
        @error="onGlobalError"
      />
      <img
        v-else
        class="syn-bg-media"
        :src="globalBackground.src"
        alt=""
        decoding="async"
        :fetchpriority="hasOverlay ? 'low' : 'high'"
        @load="onGlobalImageLoad"
        @error="onGlobalError"
      />
      <img
        v-if="globalBackground.lqip"
        class="syn-bg-poster"
        :src="globalBackground.lqip"
        alt=""
        aria-hidden="true"
        decoding="async"
      />
    </div>

    <div
      v-for="layer in overlayLayers"
      :key="layer.id"
      :data-layer-id="layer.id"
      :data-layout-ready="layer.position !== undefined ? 'true' : undefined"
      class="syn-bg-layer syn-bg-overlay"
      :class="[
        `is-${layer.state}`,
        {
          'is-media-ready': layer.loaded && !layer.failed,
          'is-viewport-backdrop': !layer.albumBackdrop,
        },
      ]"
    >
      <video
        v-if="layer.background.kind === 'video'"
        class="syn-bg-media"
        :src="layer.background.src"
        :style="overlayMediaStyle(layer.background, layer)"
        muted
        loop
        playsinline
        preload="none"
        @pause="onVideoPause"
        @error="onOverlayError(layer)"
        @loadedmetadata="scheduleAlbumBackdropLayout"
        @loadeddata="onOverlayLoaded(layer)"
        @canplay="onOverlayLoaded(layer)"
        @transitionend="onOverlayMediaTransitionEnd(layer, $event)"
      />
      <img
        v-else
        class="syn-bg-media"
        :src="layer.background.src"
        :style="overlayMediaStyle(layer.background, layer)"
        alt=""
        decoding="async"
        fetchpriority="high"
        @error="onOverlayError(layer)"
        @load="onOverlayImageLoad(layer, $event)"
        @transitionend="onOverlayMediaTransitionEnd(layer, $event)"
      />
      <img
        v-if="layer.background.lqip"
        class="syn-bg-poster"
        :src="layer.background.lqip"
        :style="overlayMediaStyle(layer.background, layer)"
        alt=""
        aria-hidden="true"
        decoding="async"
        @load="onOverlayPosterReady(layer)"
        @error="onOverlayPosterError(layer)"
      />
    </div>

    <div class="syn-bg-tint" />
    <div class="syn-bg-veil" :style="{ opacity: veilOpacity }" />
  </div>
</template>
