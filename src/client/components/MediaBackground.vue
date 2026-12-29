<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PageBackground } from '../../shared/page-data.js'
import { computeVeilOpacity } from '../media/veil.js'

interface OverlayLayer {
  id: number
  generation: number
  background: PageBackground
  state: 'entering' | 'active' | 'leaving'
}

const props = defineProps<{
  background: PageBackground
  globalBackground: PageBackground
  scrollVeil: boolean
}>()

const reducedMotion = ref(false)
const scrollTop = ref(0)
const viewportHeight = ref(0)
const timers: Array<ReturnType<typeof setTimeout>> = []
const warnedSrc = new Set<string>()
const failedMedia = new Set<string>()
const loadedMedia = new Set<string>()
let mediaQuery: MediaQueryList | undefined
const globalVideo = ref<HTMLVideoElement | null>(null)

function copyBackground(background: PageBackground): PageBackground {
  return { ...background }
}

function mediaKey(background: PageBackground): string {
  return `${background.kind}\u0000${background.src}`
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
  if (reducedMotion.value || video === null || !video.paused) return
  void video.play().catch(() => {
    // Autoplay may be blocked until a user gesture; keep the video paused.
  })
}

function updateViewport(): void {
  scrollTop.value = typeof window === 'undefined' ? 0 : window.scrollY
  viewportHeight.value =
    typeof window === 'undefined' ? 0 : window.innerHeight
}

function onScroll(): void {
  scrollTop.value = window.scrollY
}

function onMediaQueryChange(event: MediaQueryListEvent): void {
  reducedMotion.value = event.matches
}

onMounted(() => {
  updateViewport()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', updateViewport, { passive: true })
  mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion.value = mediaQuery.matches
  mediaQuery.addEventListener('change', onMediaQueryChange)
  if (hasOverlay.value) pauseGlobalVideo()
})

onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', updateViewport)
  mediaQuery?.removeEventListener('change', onMediaQueryChange)
})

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
    const next: OverlayLayer = {
      id: nextOverlayId++,
      generation: requestGeneration,
      background: copyBackground(props.background),
      state: reducedMotion.value ? 'active' : 'entering',
    }
    failedMedia.delete(mediaKey(next.background))
    if (reducedMotion.value) {
      overlayLayers.value = [next]
      pauseGlobalVideo()
      return
    }
    for (const layer of overlayLayers.value) layer.state = 'leaving'
    overlayLayers.value.push(next)
    schedule(() => {
      if (generation !== requestGeneration) return
      const created = overlayLayers.value.find(
        (layer) => layer.id === next.id && layer.generation === requestGeneration,
      )
      if (created !== undefined) created.state = 'active'
    }, 30)
    schedule(() => {
      if (generation !== requestGeneration) return
      if (
        (props.background.src !== props.globalBackground.src ||
          props.background.kind !== props.globalBackground.kind) &&
        overlayLayers.value.some(
          (layer) =>
            layer.id === next.id &&
            layer.generation === requestGeneration &&
            layer.state === 'active',
        )
      ) {
        pauseGlobalVideo()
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
}

function onOverlayLoaded(layer: OverlayLayer): void {
  const key = mediaKey(layer.background)
  failedMedia.delete(key)
  loadedMedia.add(key)
}

function recoverFromOverlayFailure(failedKey: string): void {
  overlayLayers.value = overlayLayers.value.filter(
    (layer) => mediaKey(layer.background) !== failedKey,
  )
  const remaining = overlayLayers.value
  const previous = [...remaining]
    .reverse()
    .find(
      (layer) =>
        !failedMedia.has(mediaKey(layer.background)) &&
        loadedMedia.has(mediaKey(layer.background)),
    )
  if (previous === undefined) {
    generation += 1
    clearTimers()
    overlayLayers.value = []
    playGlobalVideo()
    return
  }
  if (previous.state !== 'active' || previous.generation !== generation) {
    generation += 1
    previous.generation = generation
    previous.state = 'active'
    clearTimers()
    const requestGeneration = generation
    schedule(() => {
      if (generation !== requestGeneration) return
      removeLeavingOverlays()
    }, 760)
  }
}

function onOverlayError(failed: OverlayLayer): void {
  const failedKey = mediaKey(failed.background)
  failedMedia.add(failedKey)
  loadedMedia.delete(failedKey)
  const isCurrentLayer = overlayLayers.value.some(
    (layer) =>
      layer.id === failed.id && layer.generation === failed.generation,
  )
  if (!isCurrentLayer) {
    // Stale DOM error events still invalidate that media source, but never
    // revive an unrelated newer layer.
    if (
      overlayLayers.value.some(
        (layer) => mediaKey(layer.background) === failedKey,
      )
    ) {
      recoverFromOverlayFailure(failedKey)
    }
    return
  }
  warnOnce(failed.background.src)
  recoverFromOverlayFailure(failedKey)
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
  <div class="syn-media-background" aria-hidden="true">
    <div class="syn-bg-layer syn-bg-global is-active">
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
        @error="onGlobalError"
      />
      <img
        v-else
        class="syn-bg-media"
        :src="globalBackground.src"
        alt=""
        @error="onGlobalError"
      />
    </div>

    <div
      v-for="layer in overlayLayers"
      :key="layer.id"
      class="syn-bg-layer syn-bg-overlay"
      :class="`is-${layer.state}`"
    >
      <video
        v-if="layer.background.kind === 'video'"
        class="syn-bg-media"
        :src="layer.background.src"
        :autoplay="!reducedMotion"
        muted
        loop
        playsinline
        preload="metadata"
        @error="onOverlayError(layer)"
        @loadeddata="onOverlayLoaded(layer)"
        @canplay="onOverlayLoaded(layer)"
      />
      <img
        v-else
        class="syn-bg-media"
        :src="layer.background.src"
        alt=""
        @error="onOverlayError(layer)"
        @load="onOverlayLoaded(layer)"
      />
    </div>

    <div class="syn-bg-tint" />
    <div class="syn-bg-veil" :style="{ opacity: veilOpacity }" />
  </div>
</template>
