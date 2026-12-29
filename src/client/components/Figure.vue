<script setup lang="ts">
import { computed } from 'vue'
import { resolveContentAsset } from '../assets/resolve-content-asset.js'
import SynImage from './SynImage.vue'

const props = defineProps<{
  src: string
  alt?: string
  caption?: string
}>()

const imageSrc = computed(() => {
  if (!props.src.startsWith('./')) return props.src
  try {
    return resolveContentAsset(props.src)
  } catch {
    console.warn(`Figure: unknown package asset "${props.src}"`)
    return ''
  }
})
</script>

<template>
  <figure class="syn-figure">
    <SynImage
      v-if="imageSrc"
      :src="imageSrc"
      :alt="alt ?? caption ?? ''"
      loading="lazy"
      fetchpriority="low"
    />
    <figcaption v-if="caption" class="syn-figure__caption">{{ caption }}</figcaption>
  </figure>
</template>
