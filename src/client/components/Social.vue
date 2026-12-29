<script setup lang="ts">
import { computed } from 'vue'
import { isSafeLinkHref } from '../../shared/url-policy.js'

defineOptions({ name: 'Social' })

const props = defineProps<{
  icon: string
  href: string
  label: string
}>()

const resolved = computed(() => {
  if (!isSafeLinkHref(props.href)) return undefined
  const href = props.href
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) {
    return { href, external: /^https?:/i.test(href) }
  }
  return { href, external: false }
})

const iconStyle = computed(() => ({
  '--syn-social-icon': `url("${props.icon}")`,
}))
</script>

<template>
  <a
    v-if="resolved"
    class="syn-social"
    :href="resolved.href"
    :target="resolved.external ? '_blank' : undefined"
    :rel="resolved.external ? 'noopener noreferrer' : undefined"
    :aria-label="label"
    :title="label"
  >
    <span
      class="syn-social__icon"
      :style="iconStyle"
      aria-hidden="true"
    />
  </a>
  <span
    v-else
    class="syn-social"
    role="img"
    :aria-label="label"
    :title="label"
  >
    <span class="syn-social__icon" :style="iconStyle" aria-hidden="true" />
  </span>
</template>
