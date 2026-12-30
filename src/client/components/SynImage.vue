<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { whenImageDecoded } from '../media/decode-image.js'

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
let loadRequest = 0
let decodePending = false

function markLoaded(): void {
  decodePending = false
  loaded.value = true
  failed.value = false
}

function markFailed(): void {
  decodePending = false
  failed.value = true
  loaded.value = false
}

function decodeLoadedElement(element: HTMLImageElement): void {
  if (decodePending || loaded.value || failed.value) return
  decodePending = true
  const request = loadRequest
  whenImageDecoded(
    element,
    () => {
      if (request !== loadRequest) return
      markLoaded()
    },
    () => {
      if (request !== loadRequest) return
      markFailed()
    },
  )
}

function syncFromElement(): void {
  const element = image.value
  if (element === null || !element.complete) return
  if (element.naturalWidth > 0) decodeLoadedElement(element)
  else markFailed()
}

function onLoad(): void {
  const element = image.value
  if (element !== null) decodeLoadedElement(element)
}

function onError(): void {
  loadRequest += 1
  markFailed()
}

onMounted(() => {
  hydrated.value = true
  syncFromElement()
})

onBeforeUnmount(() => {
  loadRequest += 1
  decodePending = false
})

watch(
  () => props.src,
  async () => {
    loadRequest += 1
    decodePending = false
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
