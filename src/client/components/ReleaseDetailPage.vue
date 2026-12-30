<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import DraftBadge from './DraftBadge.vue'
import LocaleContent from './LocaleContent.vue'
import SynImage from './SynImage.vue'

const MIN_TITLE_REM = 1.5

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  return current?.kind === 'release-detail' ? current : undefined
})
const catalogNumber = computed(() => {
  const value = view.value?.book?.credit?.catalogNumber
  if (value === undefined) return undefined
  const values = Array.isArray(value) ? value : [value]
  const joined = values.join(' / ')
  return joined.length > 0 ? joined : undefined
})

const heroEl = ref<HTMLElement | null>(null)
const metaEl = ref<HTMLElement | null>(null)
const titleEl = ref<HTMLHeadingElement | null>(null)
let registeredHero: HTMLElement | null = null
let observer: ResizeObserver | undefined
let observedWidth = 0
let frame: number | undefined

function fitTitle(): void {
  const hero = heroEl.value
  const title = titleEl.value
  if (hero === null || title === null || typeof window === 'undefined') return

  const rootFontSize =
    Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const minSize = rootFontSize * MIN_TITLE_REM

  title.style.removeProperty('font-size')
  const computed = getComputedStyle(title)
  const maxSize = Number.parseFloat(computed.fontSize)
  if (!Number.isFinite(maxSize) || maxSize <= minSize) return

  const heroTop = hero.getBoundingClientRect().top + window.scrollY
  const targetHeight = window.innerHeight - heroTop
  if (!Number.isFinite(targetHeight) || targetHeight <= 0) return

  const fits = (size: number): boolean => {
    title.style.fontSize = `${size}px`
    return hero.getBoundingClientRect().height <= targetHeight + 0.5
  }

  if (fits(maxSize)) {
    title.style.removeProperty('font-size')
    return
  }

  if (!fits(minSize)) {
    title.style.fontSize = `${minSize}px`
    return
  }

  let low = minSize
  let high = maxSize
  for (let index = 0; index < 14; index += 1) {
    const mid = (low + high) / 2
    if (fits(mid)) low = mid
    else high = mid
  }
  title.style.fontSize = `${Math.floor(low * 100) / 100}px`
}

function scheduleFit(): void {
  if (typeof window === 'undefined') return
  if (frame !== undefined) window.cancelAnimationFrame(frame)
  frame = window.requestAnimationFrame(() => {
    frame = undefined
    fitTitle()
  })
}

function updateAlbumHero(element: HTMLElement | null): void {
  if (element === registeredHero) return
  if (
    registeredHero !== null &&
    context.albumHero.value === registeredHero
  ) {
    context.setAlbumHero(null)
  }
  registeredHero = element
  if (element !== null) context.setAlbumHero(element)
}

watch(heroEl, updateAlbumHero, { flush: 'post' })

onMounted(() => {
  updateAlbumHero(heroEl.value)
  scheduleFit()
  void document.fonts?.ready.then(() => scheduleFit())

  const meta = metaEl.value
  if (meta !== null && typeof ResizeObserver !== 'undefined') {
    observedWidth = meta.getBoundingClientRect().width
    observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0
      if (Math.abs(width - observedWidth) < 0.5) return
      observedWidth = width
      scheduleFit()
    })
    observer.observe(meta)
  }

  window.addEventListener('resize', scheduleFit)
})

onBeforeUnmount(() => {
  updateAlbumHero(null)
  if (frame !== undefined) window.cancelAnimationFrame(frame)
  observer?.disconnect()
  window.removeEventListener('resize', scheduleFit)
})

watch(
  () => view.value?.displayTitle,
  async () => {
    await nextTick()
    scheduleFit()
  },
)
</script>

<template>
  <article
    v-if="view"
    class="syn-release-detail syn-album-page"
    data-testid="release-detail-root"
  >
    <section ref="heroEl" class="syn-album-hero">
      <div class="syn-album-hero__center">
        <div v-if="view.artwork" class="syn-album-cover">
          <SynImage
            :src="view.artwork"
            :lqip="view.artworkLqip"
            :alt="view.displayTitle"
            loading="eager"
            fetchpriority="high"
          />
        </div>
      </div>
      <div ref="metaEl" class="syn-album-hero__meta">
        <div>
          <DraftBadge
            v-if="view.showDraftBadge"
            :label="view.draftLabel"
          />
          <h1 ref="titleEl">{{ view.displayTitle }}</h1>
          <p v-if="view.hint" class="syn-album-hero__hint">{{ view.hint }}</p>
        </div>
        <div class="syn-album-hero__meta-end">
          <p class="syn-album-hero__date">{{ view.date }}</p>
          <p
            v-if="catalogNumber"
            class="syn-album-hero__catalog-number"
            data-testid="release-catalog-number"
          >{{ catalogNumber }}</p>
        </div>
      </div>
    </section>

    <section class="syn-album-body">
      <LocaleContent :units="context.variant.value?.body ?? []" />
    </section>
  </article>
</template>
