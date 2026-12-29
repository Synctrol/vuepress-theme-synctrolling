<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'
import { isAlbumBrandOverContent } from '../media/album-brand-scroll.js'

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
let frame: number | undefined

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
    void nextTick(scheduleMeasure)
  },
)
</script>

<template>
  <template v-if="brand">
    <div
      class="syn-album-brand-scrim"
      :class="{ 'is-scrolled': scrolled }"
      aria-hidden="true"
    />
    <a
      ref="brandEl"
      class="syn-album-brand"
      :class="{ 'is-scrolled': scrolled }"
      :data-logo-effect="brand.logoEffect"
      :href="homeHref"
      :aria-label="brand.title"
    >
      <img
        v-if="brand.logo"
        class="syn-album-brand__logo"
        :src="brand.logo"
        :alt="brand.title"
      />
      <span v-else class="syn-album-brand__title">{{ brand.title }}</span>
    </a>
  </template>
</template>
