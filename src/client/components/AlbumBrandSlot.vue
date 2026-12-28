<script setup lang="ts">
import { computed } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'

const context = useSynctrol()
const brand = computed(() => {
  const view = context.variant.value?.view
  if (view?.kind !== 'release-detail') return undefined
  return { title: view.displayTitle, logo: view.logo }
})
const homeHref = computed(() =>
  joinPublicPath(normalizeBase(context.base.value), '/'),
)
</script>

<template>
  <a
    v-if="brand"
    class="syn-album-brand"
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
