<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'
import { isAlbumBrandOverContent } from '../media/album-brand-scroll.js'
import SiteBrand from './SiteBrand.vue'

const context = useSynctrol()
const brand = computed(() => {
  const view = context.variant.value?.view
  if (view?.kind !== 'release-detail') return undefined
  return {
    title: view.displayTitle,
    logo: view.logo,
    logoEffect: view.logoEffect ?? 'none',
  }
})
const homeHref = computed(() =>
  joinPublicPath(normalizeBase(context.base.value), '/'),
)

const brandEl = ref<HTMLElement | null>(null)
const scrolled = ref(false)
const previewingSite = ref(false)
let frame: number | undefined
let previewTimer: ReturnType<typeof setTimeout> | undefined
const SITE_PREVIEW_DELAY_MS = 480

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined') return false
  if (typeof window.matchMedia !== 'function') return true
  return window.matchMedia('(min-width: 901px)').matches
}

function cancelPreviewTimer(): void {
  if (previewTimer !== undefined) {
    clearTimeout(previewTimer)
    previewTimer = undefined
  }
}

function resetSitePreview(): void {
  cancelPreviewTimer()
  previewingSite.value = false
}

function onLogoPointerEnter(event: PointerEvent): void {
  if (event.pointerType === 'touch' || !isDesktopViewport()) return
  cancelPreviewTimer()
  previewingSite.value = false
  previewTimer = setTimeout(() => {
    previewTimer = undefined
    previewingSite.value = true
  }, SITE_PREVIEW_DELAY_MS)
}

function onLogoPointerLeave(): void {
  resetSitePreview()
}

function measure(): void {
  if (typeof document === 'undefined') return
  const hero = document.querySelector<HTMLElement>('.syn-album-hero')
  const brandNode = brandEl.value
  if (hero === null || brandNode === null) {
    scrolled.value = false
    return
  }
  scrolled.value = isAlbumBrandOverContent(
    hero.getBoundingClientRect().bottom,
    brandNode.getBoundingClientRect().bottom,
  )
}

function scheduleMeasure(): void {
  if (typeof window === 'undefined' || frame !== undefined) return
  if (typeof window.requestAnimationFrame !== 'function') {
    measure()
    return
  }
  frame = window.requestAnimationFrame(() => {
    frame = undefined
    measure()
  })
}

onMounted(() => {
  measure()
  window.addEventListener('scroll', scheduleMeasure, { passive: true })
  window.addEventListener('resize', scheduleMeasure, { passive: true })
})

onBeforeUnmount(() => {
  cancelPreviewTimer()
  if (frame !== undefined && typeof window !== 'undefined') {
    window.cancelAnimationFrame(frame)
  }
  if (typeof window === 'undefined') return
  window.removeEventListener('scroll', scheduleMeasure)
  window.removeEventListener('resize', scheduleMeasure)
})

watch(
  () => context.routePath.value,
  () => {
    resetSitePreview()
    void nextTick(scheduleMeasure)
  },
)
</script>

<template>
  <template v-if="brand">
    <div
      v-if="brand.logoEffect !== 'none'"
      class="syn-album-brand-scrim"
      :class="{ 'is-scrolled': scrolled }"
      aria-hidden="true"
    />
    <a
      ref="brandEl"
      class="syn-album-brand"
      :class="{ 'is-scrolled': scrolled, 'is-site-preview': previewingSite }"
      :data-logo-effect="brand.logoEffect"
      :href="homeHref"
      :aria-label="brand.title"
    >
      <img
        v-if="brand.logo"
        class="syn-album-brand__logo"
        :src="brand.logo"
        :alt="brand.title"
        @pointerenter="onLogoPointerEnter"
        @pointerleave="onLogoPointerLeave"
      />
      <span
        v-else
        class="syn-album-brand__title"
        @pointerenter="onLogoPointerEnter"
        @pointerleave="onLogoPointerLeave"
      >{{ brand.title }}</span>
    </a>
    <div
      class="syn-album-site-logo"
      :class="{ 'is-visible': previewingSite }"
      aria-hidden="true"
    >
      <SiteBrand />
    </div>
  </template>
</template>
