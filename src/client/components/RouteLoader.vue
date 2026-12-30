<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import {
  clearRouteClickOrigin,
  takeRouteClickOrigin,
  type RouteClickOrigin,
} from '../navigation/route-click-origin.js'
import {
  routeProgress,
  type RouteProgressPhase,
} from '../navigation/route-progress.js'

type LoaderPhase = Exclude<RouteProgressPhase, 'idle'>

interface LoaderRing {
  key: number
  id: number
  phase: LoaderPhase
  origin?: RouteClickOrigin
  x: number
  y: number
  leaving: boolean
}

const RING_SIZE = 30
const RING_GAP_REM = 1.5
const FADE_OUT_MS = 220
const FALLBACK_REM_PX = 16

const context = useSynctrol()
const phase = computed(() => routeProgress.phase)
const statusText = computed(() => {
  if (phase.value === 'loading') {
    return context.messages.value.navigationLoading
  }
  if (phase.value === 'error') {
    return context.messages.value.navigationFailed
  }
  return ''
})

const rings = ref<LoaderRing[]>([])
const removalTimers = new Set<ReturnType<typeof setTimeout>>()
let nextRingKey = 1

function rootRemPx(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return FALLBACK_REM_PX
  }
  const value = Number.parseFloat(
    window.getComputedStyle(document.documentElement).fontSize,
  )
  return Number.isFinite(value) && value > 0 ? value : FALLBACK_REM_PX
}

function clampRingAxis(
  center: number,
  viewport: number,
  margin: number,
): number {
  const ideal = center - RING_SIZE / 2
  const min = margin
  const max = viewport - margin - RING_SIZE
  if (max >= min) {
    return Math.min(Math.max(ideal, min), max)
  }
  // The viewport is too small to keep both 1rem margins; keep the ring inside.
  const insideMax = Math.max(0, viewport - RING_SIZE)
  return Math.min(Math.max(ideal, 0), insideMax)
}

function positionFor(origin?: RouteClickOrigin): { x: number; y: number } {
  const width = typeof window === 'undefined' ? 0 : window.innerWidth
  const height = typeof window === 'undefined' ? 0 : window.innerHeight
  const rem = rootRemPx()
  const margin = rem
  if (origin === undefined) {
    return {
      x: clampRingAxis(margin + RING_SIZE / 2, width, margin),
      y: clampRingAxis(margin + RING_SIZE / 2, height, margin),
    }
  }

  const gap = rem * RING_GAP_REM
  const maxX = Math.max(margin, width - margin - RING_SIZE)
  const maxY = Math.max(margin, height - margin - RING_SIZE)
  const fits = (x: number, y: number) =>
    x >= margin && x <= maxX && y >= margin && y <= maxY
  const candidates = [
    { x: origin.x - gap - RING_SIZE, y: origin.y - gap - RING_SIZE },
    { x: origin.x - gap - RING_SIZE, y: origin.y + gap },
    { x: origin.x + gap, y: origin.y - gap - RING_SIZE },
    { x: origin.x + gap, y: origin.y + gap },
  ]
  for (const candidate of candidates) {
    if (fits(candidate.x, candidate.y)) return candidate
  }
  return {
    x: clampRingAxis(origin.x, width, margin),
    y: clampRingAxis(origin.y, height, margin),
  }
}

function copyOrigin(
  origin: RouteClickOrigin | undefined,
): RouteClickOrigin | undefined {
  return origin === undefined ? undefined : { x: origin.x, y: origin.y }
}

function markLeaving(ring: LoaderRing): void {
  if (ring.leaving) return
  ring.leaving = true
  const timer = setTimeout(() => {
    removalTimers.delete(timer)
    rings.value = rings.value.filter((candidate) => candidate.key !== ring.key)
  }, FADE_OUT_MS)
  removalTimers.add(timer)
}

function addRing(
  id: number,
  nextPhase: LoaderPhase,
  origin?: RouteClickOrigin,
): void {
  const point = copyOrigin(origin)
  const position = positionFor(point)
  rings.value.push({
    key: nextRingKey++,
    id,
    phase: nextPhase,
    ...(point === undefined ? {} : { origin: point }),
    x: position.x,
    y: position.y,
    leaving: false,
  })
}

function reconcileRings(): void {
  const id = routeProgress.navigationId
  const nextPhase = routeProgress.phase

  if (nextPhase === 'loading') {
    const activeLoading = rings.value.find(
      (ring) =>
        !ring.leaving && ring.id === id && ring.phase === 'loading',
    )
    if (activeLoading !== undefined) return
    for (const ring of rings.value) {
      if (!ring.leaving) markLeaving(ring)
    }
    addRing(id, 'loading', takeRouteClickOrigin())
    return
  }

  if (nextPhase === 'success' || nextPhase === 'error') {
    clearRouteClickOrigin()
    const active = rings.value.find((ring) => !ring.leaving && ring.id === id)
    if (active !== undefined) {
      active.phase = nextPhase
      return
    }
    addRing(id, nextPhase)
    return
  }

  clearRouteClickOrigin()
  const activeRings = rings.value.filter((ring) => !ring.leaving)
  for (const ring of activeRings) {
    if (ring.id === id) {
      rings.value = rings.value.filter((candidate) => candidate.key !== ring.key)
    } else {
      markLeaving(ring)
    }
  }
}

function updatePositions(): void {
  for (const ring of rings.value) {
    const position = positionFor(ring.origin)
    ring.x = position.x
    ring.y = position.y
  }
}

watch(
  () => [routeProgress.navigationId, routeProgress.phase] as const,
  () => reconcileRings(),
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('resize', updatePositions, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updatePositions)
  for (const timer of removalTimers) clearTimeout(timer)
  removalTimers.clear()
  rings.value = []
})
</script>

<template>
  <div
    class="syn-visually-hidden"
    role="status"
    aria-live="polite"
    aria-atomic="true"
  >{{ statusText }}</div>
  <div
    v-for="ring in rings"
    :key="ring.key"
    class="syn-route-loader"
    :class="[`is-${ring.phase}`, { 'is-leaving': ring.leaving }]"
    :style="{ left: `${ring.x}px`, top: `${ring.y}px` }"
    aria-hidden="true"
  >
    <svg
      class="syn-route-loader__ring"
      viewBox="0 0 30 30"
      aria-hidden="true"
    >
      <circle class="syn-route-loader__track" cx="15" cy="15" r="12" />
      <circle
        class="syn-route-loader__arc"
        cx="15"
        cy="15"
        r="12"
        pathLength="100"
      />
    </svg>
  </div>
</template>
