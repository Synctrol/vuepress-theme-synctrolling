<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'

const props = withDefaults(defineProps<{ mobile?: boolean }>(), {
  mobile: false,
})

const context = useSynctrol()
const logo = computed(() => {
  const pageBrand = context.data.value?.brand
  if (props.mobile) {
    return pageBrand?.mobileLogo ?? context.theme.brand.mobileLogo
  }
  return pageBrand?.logo ?? context.theme.brand.logo
})
const maskStyle = computed(() => ({
  '--syn-mask-image': `url("${logo.value}")`,
}))
</script>

<template>
  <span
    class="syn-brand-mark"
    :class="{ 'syn-brand-mark--mobile': props.mobile }"
    :style="maskStyle"
    role="img"
    aria-label="Synctrol"
  />
</template>
