<script setup lang="ts">
import { computed } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'
import SiteBrand from './SiteBrand.vue'

const context = useSynctrol()
const homeHref = computed(() =>
  joinPublicPath(normalizeBase(context.base.value), '/'),
)
</script>

<template>
  <header class="syn-mobile-header">
    <a
      class="syn-mobile-header__brand"
      :href="homeHref"
      :aria-label="context.messages.value.home"
    >
      <SiteBrand compact />
    </a>
    <button
      type="button"
      class="syn-mobile-header__menu"
      aria-controls="syn-nav-drawer"
      :aria-expanded="context.drawerOpen.value"
      :aria-label="context.messages.value.menu"
      @click="context.setDrawerOpen(true)"
    >
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        aria-hidden="true"
      >
        <path d="M3 7h18M3 12h18M3 17h18" />
      </svg>
    </button>
  </header>
</template>
