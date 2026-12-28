<script setup lang="ts">
import { computed } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'

const context = useSynctrol()
const homeHref = computed(() =>
  joinPublicPath(normalizeBase(context.base.value), '/'),
)
</script>

<template>
  <section class="syn-inner syn-notfound" data-testid="not-found">
    <p class="syn-notfound__code" aria-hidden="true">404</p>
    <h1 class="syn-notfound__title">{{ context.messages.value.notFoundTitle }}</h1>
    <p class="syn-notfound__description">
      {{ context.messages.value.notFoundDescription }}
    </p>
    <a class="syn-button" :href="homeHref">
      <span>{{ context.messages.value.notFoundBackHome }}</span>
      <svg
        class="syn-button__arrow"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        aria-hidden="true"
      >
        <path d="M3 8h10M9 4l4 4-4 4" />
      </svg>
    </a>
  </section>
</template>
