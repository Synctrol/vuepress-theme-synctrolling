<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PageBackground } from '../../shared/page-data.js'
import { computeVeilOpacity } from '../media/veil.js'

interface BackgroundLayer {
  id: number
  key: string
  background: PageBackground
  state: 'entering' | 'active' | 'leaving'
}

const props = defineProps<{
  background: PageBackground
  scrollVeil: boolean
  pageKey: string
}>()

const reducedMotion = ref(false)
const scrollTop = ref(0)
const viewportHeight = ref(0)
const layers = ref<BackgroundLayer[]>([
  {
    id: 0,
    key: props.pageKey,
    background: { ...props.background },
    state: 'active',
  },
])
let nextLayerId = 1
const timers: Array<ReturnType<typeof setTimeout>> = []
const warnedSrc = new Set<string>()
let mediaQuery: MediaQueryList | undefined

function schedule(callback: () => void, delay: number): void {
  timers.push(setTimeout(callback, delay))
}

function clearTimers(): void {
  for (const timer of timers) clearTimeout(timer)
  timers.length = 0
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
})

onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', updateViewport)
  mediaQuery?.removeEventListener('change', onMediaQueryChange)
})

function removeLeavingLayers(): void {
  layers.value = layers.value.filter((layer) => layer.state !== 'leaving')
}

watch(
  () => [props.background.src, props.pageKey] as const,
  ([src, key]) => {
    const top = layers.value[layers.value.length - 1]
    if (top !== undefined && top.background.src === src && top.key === key) {
      return
    }
    clearTimers()
    const nextLayer: BackgroundLayer = {
      id: nextLayerId++,
      key,
      background: { ...props.background },
      state: reducedMotion.value ? 'active' : 'entering',
    }
    if (reducedMotion.value) {
      layers.value = [nextLayer]
      return
    }
    for (const layer of layers.value) layer.state = 'leaving'
    layers.value.push(nextLayer)
    schedule(() => {
      const created = layers.value.find((layer) => layer.id === nextLayer.id)
      if (created !== undefined) created.state = 'active'
    }, 30)
    schedule(removeLeavingLayers, 760)
  },
)

function onLayerError(failed: BackgroundLayer): void {
  if (!warnedSrc.has(failed.background.src)) {
    warnedSrc.add(failed.background.src)
    console.warn(
      `[vuepress-theme-synctrolling] background media failed to load: ${failed.background.src}`,
    )
  }
  const rest = layers.value.filter((layer) => layer.id !== failed.id)
  if (rest.length === 0) {
    layers.value = rest
    return
  }
  const previous = rest[rest.length - 1]!
  previous.state = 'active'
  layers.value = rest
  clearTimers()
  schedule(removeLeavingLayers, 760)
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
    <div
      v-for="layer in layers"
      :key="layer.id"
      class="syn-bg-layer"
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
        @error="onLayerError(layer)"
      />
      <img
        v-else
        class="syn-bg-media"
        :src="layer.background.src"
        alt=""
        @error="onLayerError(layer)"
      />
    </div>
    <div class="syn-bg-tint" />
    <div class="syn-bg-veil" :style="{ opacity: veilOpacity }" />
  </div>
</template>
