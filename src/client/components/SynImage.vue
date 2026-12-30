<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    src: string
    lqip?: string
    alt?: string
    loading?: 'eager' | 'lazy'
    fetchpriority?: 'high' | 'low' | 'auto'
    decoding?: 'async' | 'sync' | 'auto'
    width?: number | string
    height?: number | string
  }>(),
  {
    alt: '',
    loading: 'lazy',
    decoding: 'async',
  },
)

const image = ref<HTMLImageElement | null>(null)
const hydrated = ref(false)
const loaded = ref(false)
const failed = ref(false)

function markLoaded(): void {
  loaded.value = true
  failed.value = false
}

function markFailed(): void {
  failed.value = true
  loaded.value = false
}

function syncFromElement(): void {
  const element = image.value
  if (element === null || !element.complete) return
  if (element.naturalWidth > 0) markLoaded()
  else markFailed()
}

function onLoad(): void {
  markLoaded()
}

function onError(): void {
  markFailed()
}

onMounted(() => {
  hydrated.value = true
  syncFromElement()
})

watch(
  () => props.src,
  async () => {
    loaded.value = false
    failed.value = false
    await nextTick()
    syncFromElement()
  },
)
</script>

<template>
  <span
    v-if="lqip"
    class="syn-image"
    :class="{ 'is-loaded': loaded, 'is-failed': failed }"
  >
    <img
      class="syn-image__lqip"
      :src="lqip"
      alt=""
      aria-hidden="true"
      decoding="async"
    />
    <img
      ref="image"
      :src="src"
      :alt="alt"
      :loading="loading"
      :decoding="decoding"
      :fetchpriority="fetchpriority"
      :width="width"
      :height="height"
      class="syn-img"
      :class="{
        'is-pending': hydrated && !loaded && !failed,
        'is-loaded': loaded,
        'is-failed': failed,
      }"
      @load="onLoad"
      @error="onError"
    />
  </span>
  <img
    v-else
    ref="image"
    :src="src"
    :alt="alt"
    :loading="loading"
    :decoding="decoding"
    :fetchpriority="fetchpriority"
    :width="width"
    :height="height"
    class="syn-img"
    :class="{
      'is-pending': hydrated && !loaded && !failed,
      'is-loaded': loaded,
      'is-failed': failed,
    }"
    @load="onLoad"
    @error="onError"
  />
</template>
