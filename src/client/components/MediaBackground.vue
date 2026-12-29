<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PageBackground } from '../../shared/page-data.js'
import {
  backdropObjectPosition,
  computeBackdropObjectPosition,
} from '../media/backdrop.js'
import { computeVeilOpacity } from '../media/veil.js'

interface OverlayLayer {
  id: number
  generation: number
  background: PageBackground
  state: 'entering' | 'active' | 'leaving'
  loaded: boolean
  failed: boolean
  /** Computed CSS object-position for the flush viewport box. */
  position?: string
}

const props = defineProps<{
  background: PageBackground
  globalBackground: PageBackground
  scrollVeil: boolean
}>()

const reducedMotion = ref(false)
const scrollTop = ref(0)
const viewportHeight = ref(0)
const globalLoaded = ref(false)
const globalPending = ref(false)
const timers: Array<ReturnType<typeof setTimeout>> = []
const warnedSrc = new Set<string>()
let mediaQuery: MediaQueryList | undefined
const globalVideo = ref<HTMLVideoElement | null>(null)
const rootElement = ref<HTMLElement | null>(null)
let pauseGate: { layerId: number; generation: number; elapsed: boolean } | null =
  null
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

function observeAlbumHero(hero: HTMLElement): void {
  if (observedHero === hero) return
  if (observedHero !== null) heroObserver?.unobserve(observedHero)
  observedHero = hero
  heroObserver?.observe(hero)
}

function layoutAlbumBackdrops(): void {
  layoutFrame = undefined
  layoutScheduled = false
  if (typeof window === 'undefined') return
  const root = rootElement.value
  if (root === null) return
  const hero = root.ownerDocument.querySelector<HTMLElement>('.syn-album-hero')
  if (hero === null) return
  observeAlbumHero(hero)

  const rootRect = root.getBoundingClientRect()
  const viewportWidth = rootRect.width || window.innerWidth
  const viewportHeight = rootRect.height || window.innerHeight
  const heroRect = hero.getBoundingClientRect()
  if (
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    heroRect.width <= 0 ||
    heroRect.height <= 0
  ) {
    return
  }
  const heroDocumentCenterY =
    heroRect.top + (window.scrollY || 0) + heroRect.height / 2

  for (const layer of overlayLayers.value) {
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
      heroRect.left + heroRect.width / 2 - mediaRect.left
    const heroCenterY = heroDocumentCenterY - mediaRect.top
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
const overlayLayers = ref<OverlayLayer[]>(
  hasOverlay.value
    ? [
        {
          id: nextOverlayId++,
          generation,
          background: copyBackground(props.background),
          state: 'active',
          loaded: false,
          failed: false,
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

function removeLeavingOverlays(): void {
  overlayLayers.value = overlayLayers.value.filter(
    (layer) => layer.state !== 'leaving',
  )
}

function pauseGlobalVideo(): void {
  globalVideo.value?.pause()
}

function playGlobalVideo(): void {
  const video = globalVideo.value
  if (
    reducedMotion.value ||
    (typeof document !== 'undefined' && document.hidden) ||
    video === null ||
    !video.paused
  ) {
    return
  }
  void video.play().catch(() => {
    // Autoplay may be blocked until a user gesture; keep the video paused.
  })
}

function pauseAllVideos(): void {
  rootElement.value
    ?.querySelectorAll<HTMLVideoElement>('video.syn-bg-media')
    .forEach((video) => video.pause())
}

function activeOverlayVideo(): HTMLVideoElement | null {
  const root = rootElement.value
  if (root === null) return null
  const layers = [
    ...root.querySelectorAll<HTMLElement>('.syn-bg-overlay.is-active'),
  ]
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const video = layers[index]?.querySelector<HTMLVideoElement>(
      'video.syn-bg-media',
    )
    if (video) return video
  }
  return null
}

function resumeBackgroundVideos(): void {
  if (
    reducedMotion.value ||
    (typeof document !== 'undefined' && document.hidden)
  ) {
    return
  }
  const overlayVideo = hasOverlay.value ? activeOverlayVideo() : null
  if (overlayVideo !== null) {
    void overlayVideo.play().catch(() => {})
    return
  }
  playGlobalVideo()
}

function onVisibilityChange(): void {
  if (document.hidden) pauseAllVideos()
  else resumeBackgroundVideos()
}

function onGlobalReady(): void {
  globalLoaded.value = true
  globalPending.value = false
}

function syncHydratedGlobalMedia(): void {
  const root = rootElement.value
  if (root === null) return
  const media = root.querySelector<HTMLElement>('.syn-bg-global .syn-bg-media')
  if (media === null) return
  if (media.tagName === 'IMG') {
    const image = media as HTMLImageElement
    if (image.complete && image.naturalWidth > 0) onGlobalReady()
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
    const media = root.querySelector<HTMLElement>(
      `.syn-bg-overlay[data-layer-id="${layer.id}"] .syn-bg-media`,
    )
    if (media === null) continue
    if (media.tagName === 'IMG') {
      const image = media as HTMLImageElement
      if (!image.complete) continue
      if (image.naturalWidth > 0) onOverlayLoaded(layer)
      else onOverlayError(layer)
    } else if (media.tagName === 'VIDEO') {
      const video = media as HTMLVideoElement
      if (video.error !== null) onOverlayError(layer)
      else if (video.readyState >= 2) onOverlayLoaded(layer)
    }
  }
}

function onScroll(): void {
  scrollTop.value = window.scrollY
}

function onMediaQueryChange(event: MediaQueryListEvent): void {
  reducedMotion.value = event.matches
  if (event.matches) pauseAllVideos()
  else if (typeof document !== 'undefined' && !document.hidden) {
    resumeBackgroundVideos()
  }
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
  if (typeof ResizeObserver !== 'undefined') {
    heroObserver = new ResizeObserver(scheduleAlbumBackdropLayout)
    rootObserver = new ResizeObserver(scheduleAlbumBackdropLayout)
    if (rootElement.value !== null) rootObserver.observe(rootElement.value)
  }
  globalPending.value = true
  syncHydratedGlobalMedia()
  if (reducedMotion.value || document.hidden) pauseAllVideos()
  else if (hasOverlay.value) pauseGlobalVideo()
  syncHydratedOverlayMedia()
  scheduleAlbumBackdropLayout()
})

onBeforeUnmount(() => {
  clearTimers()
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
})

watch(
  () =>
    overlayLayers.value
      .map((layer) => `${layer.id}:${layer.background.src}`)
      .join('|'),
  () => scheduleAlbumBackdropLayout(),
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
      if (overlayLayers.value.length === 0) return
      generation += 1
      const requestGeneration = generation
      clearTimers()
      pauseGate = null
      if (reducedMotion.value) {
        overlayLayers.value = []
        playGlobalVideo()
        return
      }
      for (const layer of overlayLayers.value) layer.state = 'leaving'
      schedule(() => {
        if (generation !== requestGeneration) return
        removeLeavingOverlays()
      }, 760)
      playGlobalVideo()
      return
    }

    if (
      top !== undefined &&
      top.background.src === src &&
      top.background.kind === kind &&
      top.state !== 'leaving'
    ) {
      return
    }

    generation += 1
    const requestGeneration = generation
    clearTimers()
    pauseGate = null
    const next: OverlayLayer = {
      id: nextOverlayId++,
      generation: requestGeneration,
      background: copyBackground(props.background),
      state: reducedMotion.value ? 'active' : 'entering',
      loaded: false,
      failed: false,
    }
    if (reducedMotion.value) {
      overlayLayers.value = [next]
      pauseGlobalVideo()
      return
    }
    for (const layer of overlayLayers.value) layer.state = 'leaving'
    overlayLayers.value.push(next)
    const gate = {
      layerId: next.id,
      generation: requestGeneration,
      elapsed: false,
    }
    pauseGate = gate
    schedule(() => {
      if (generation !== requestGeneration) return
      const created = overlayLayers.value.find(
        (layer) => layer.id === next.id && layer.generation === requestGeneration,
      )
      if (created !== undefined) created.state = 'active'
    }, 30)
    schedule(() => {
      if (generation !== requestGeneration) return
      if (pauseGate !== gate || !hasOverlay.value) return
      gate.elapsed = true
      if (
        (props.background.src !== props.globalBackground.src ||
          props.background.kind !== props.globalBackground.kind) &&
        overlayLayers.value.some(
          (layer) =>
            layer.id === next.id &&
            layer.generation === requestGeneration &&
            layer.state === 'active' &&
            layer.loaded &&
            !layer.failed,
        )
      ) {
        pauseGlobalVideo()
        pauseGate = null
      }
    }, 760)
    schedule(() => {
      if (generation !== requestGeneration) return
      removeLeavingOverlays()
    }, 760)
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
  scheduleAlbumBackdropLayout()
  if (
    pauseGate !== null &&
    pauseGate.elapsed &&
    pauseGate.generation === generation &&
    pauseGate.layerId === layer.id &&
    isCurrentTargetLayer(layer)
  ) {
    pauseGlobalVideo()
    pauseGate = null
  }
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

function recoverFromCurrentOverlayFailure(failed: OverlayLayer): void {
  if (!hasOverlay.value) return
  const remaining = overlayLayers.value.filter(
    (layer) => layer.id !== failed.id,
  )
  const previous = [...remaining]
    .reverse()
    .find((layer) => layer.loaded && !layer.failed)
  clearTimers()
  pauseGate = null
  if (previous === undefined) {
    generation += 1
    overlayLayers.value = []
    playGlobalVideo()
    return
  }
  generation += 1
  previous.generation = generation
  previous.state = 'active'
  previous.failed = false
  overlayLayers.value = [previous]
  pauseGlobalVideo()
  const requestGeneration = generation
  schedule(() => {
    if (generation !== requestGeneration) return
    removeLeavingOverlays()
  }, 760)
}

function onOverlayError(layer: OverlayLayer): void {
  layer.failed = true
  layer.loaded = false
  warnOnce(layer.background.src)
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
        ref="globalVideo"
        class="syn-bg-media"
        :src="globalBackground.src"
        :autoplay="!reducedMotion"
        muted
        loop
        playsinline
        preload="metadata"
        @loadeddata="onGlobalReady"
        @canplay="onGlobalReady"
        @error="onGlobalError"
      />
      <img
        v-else
        class="syn-bg-media"
        :src="globalBackground.src"
        alt=""
        decoding="async"
        :fetchpriority="hasOverlay ? 'low' : 'high'"
        @load="onGlobalReady"
        @error="onGlobalError"
      />
    </div>

    <div
      v-for="layer in overlayLayers"
      :key="layer.id"
      :data-layer-id="layer.id"
      :data-layout-ready="layer.position !== undefined ? 'true' : undefined"
      class="syn-bg-layer syn-bg-overlay"
      :class="`is-${layer.state}`"
    >
      <video
        v-if="layer.background.kind === 'video'"
        class="syn-bg-media"
        :src="layer.background.src"
        :style="overlayMediaStyle(layer.background, layer)"
        :autoplay="!reducedMotion"
        muted
        loop
        playsinline
        preload="metadata"
        @error="onOverlayError(layer)"
        @loadedmetadata="scheduleAlbumBackdropLayout"
        @loadeddata="onOverlayLoaded(layer)"
        @canplay="onOverlayLoaded(layer)"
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
        @load="onOverlayLoaded(layer)"
      />
    </div>

    <div class="syn-bg-tint" />
    <div class="syn-bg-veil" :style="{ opacity: veilOpacity }" />
  </div>
</template>
