<script setup lang="ts">
import { computed } from 'vue'
import { isSafeLinkHref } from '../../shared/url-policy.js'

const props = withDefaults(
  defineProps<{
    href?: string
    arrow?: boolean
    routePath?: string
    download?: boolean
  }>(),
  { arrow: true },
)


const resolved = computed(() => {
  if (props.href === undefined || !isSafeLinkHref(props.href)) return undefined
  const href = props.href
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) {
    return { href, external: /^https?:/i.test(href) }
  }
  return { href, external: false }
})
</script>

<template>
  <a
    v-if="resolved"
    :href="resolved.href"
    class="syn-button"
    :data-syn-route="routePath"
    :download="download ? '' : undefined"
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
