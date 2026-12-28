<script setup lang="ts">
import { computed } from 'vue'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import { useSynctrol } from '../composables/useSynctrol.js'

const props = withDefaults(
  defineProps<{
    href?: string
    arrow?: boolean
  }>(),
  { arrow: true },
)

const context = useSynctrol()

const resolved = computed(() => {
  if (props.href === undefined) return undefined
  const href = props.href
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) {
    return { href, external: /^https?:/i.test(href) }
  }
  if (href.startsWith('/')) {
    return {
      href: joinPublicPath(normalizeBase(context.base.value), href),
      external: false,
    }
  }
  return { href, external: false }
})
</script>

<template>
  <a
    v-if="resolved"
    :href="resolved.href"
    class="syn-button"
    :target="resolved.external ? '_blank' : undefined"
    :rel="resolved.external ? 'noopener noreferrer' : undefined"
  >
    <span><slot /></span>
    <svg
      v-if="arrow"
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
  <button v-else type="button" class="syn-button">
    <span><slot /></span>
    <svg
      v-if="arrow"
      class="syn-button__arrow"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
      aria-hidden="true"
    >
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  </button>
</template>
