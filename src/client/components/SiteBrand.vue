<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'

const props = withDefaults(defineProps<{ compact?: boolean }>(), {
  compact: false,
})

const context = useSynctrol()
const logo = computed(
  () => context.data.value?.brand.logo ?? context.theme.brand.logo,
)
const maskStyle = computed(() => ({
  '--syn-mask-image': `url("${logo.value}")`,
}))
</script>

<template>
  <span
    class="syn-brand-mark"
    :class="{ 'syn-brand-mark--compact': props.compact }"
    :style="maskStyle"
    role="img"
    aria-label="Synctrol"
  />
</template>
