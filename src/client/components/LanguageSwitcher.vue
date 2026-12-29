<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'

defineOptions({ name: 'LanguageSwitcher' })

const context = useSynctrol()
const currentLabel = computed(
  () =>
    context.theme.locales[context.locale.value]?.label ??
    context.locale.value,
)

function cycleLocale(): void {
  const keys = context.localeKeys
  if (keys.length < 2) return
  const index = keys.indexOf(context.locale.value)
  const next = keys[(index + 1) % keys.length]!
  context.setLocale(next)
}
</script>

<template>
  <button
    type="button"
    class="syn-language-switcher"
    :aria-label="`${context.messages.value.language}: ${currentLabel}`"
    :disabled="context.localeKeys.length < 2"
    @click="cycleLocale"
  >
    <svg
      class="syn-language-switcher__icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.2"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M2 8h12M8 2c2.2 2 2.2 10 0 12M8 2c-2.2 2-2.2 10 0 12" />
    </svg>
    <span>{{ currentLabel }}</span>
  </button>
</template>
