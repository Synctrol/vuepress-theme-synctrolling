<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { resolveOnlinePlayer } from '../../shared/online-player.js'
import { formatMessage } from '../../shared/format-message.js'
import { useSynctrol } from '../composables/useSynctrol.js'
import { SYNCTROL_TAB_PANEL_ACTIVE_KEY } from './release/tabs-context.js'

const props = defineProps<{
  type: string
  link: string
  label?: string
}>()

const context = useSynctrol()
const resolved = computed(() => {
  try {
    return resolveOnlinePlayer(props.type, props.link, props.label)
  } catch (error) {
    console.warn(
      `[vuepress-theme-synctrolling] OnlinePlayer: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
    return undefined
  }
})

const state = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')
const panelActive = inject(SYNCTROL_TAB_PANEL_ACTIVE_KEY, null)
let warnedFailure = false

const activateLabel = computed(() =>
  formatMessage(context.messages.value.activateEmbed, {
    platform: resolved.value?.title ?? props.type,
  }),
)
const failedLabel = computed(() =>
  formatMessage(context.messages.value.embedFailed, {
    platform: resolved.value?.title ?? props.type,
  }),
)
const openLabel = computed(() =>
  formatMessage(context.messages.value.openExternal, {
    platform: resolved.value?.title ?? props.type,
  }),
)

function activate(): void {
  if (state.value !== 'idle' || resolved.value === undefined) return
  state.value = 'loading'
}

function onReady(): void {
  if (state.value === 'loading') state.value = 'ready'
}

function onError(): void {
  if (state.value === 'failed') return
  state.value = 'failed'
  if (!warnedFailure) {
    warnedFailure = true
    console.warn(
      `[vuepress-theme-synctrolling] OnlinePlayer failed to load ${props.type} (${props.link})`,
    )
  }
}

if (panelActive !== null) {
  watch(
    panelActive,
    (active) => {
      if (active) activate()
    },
    { immediate: true },
  )
}
</script>

<template>
  <div
    v-if="resolved"
    class="syn-online-player"
    :data-state="state"
    :data-mode="resolved.mode"
    :data-type="resolved.type"
  >
    <button
      v-if="state === 'idle'"
      type="button"
      class="syn-online-player__activate"
      @click="activate"
    >
      {{ activateLabel }}
    </button>
    <template v-else-if="state === 'loading' || state === 'ready'">
      <iframe
        v-if="resolved.mode === 'iframe'"
        class="syn-online-player__frame"
        :src="resolved.src"
        :title="resolved.title"
        loading="lazy"
        referrerpolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen
        @load="onReady"
        @error="onError"
      />
      <audio
        v-else
        class="syn-online-player__audio"
        controls
        :src="resolved.src"
        @loadedmetadata="onReady"
        @loadeddata="onReady"
        @canplay="onReady"
        @error="onError"
      />
      <div
        v-if="state === 'loading'"
        class="syn-online-player__loading"
        role="status"
        :aria-label="resolved.title"
      >
        <span class="syn-online-player__spinner" aria-hidden="true" />
        <span class="syn-online-player__loading-label">
          {{ resolved.title }}
        </span>
      </div>
    </template>
    <p v-else class="syn-online-player__failed">
      <span>{{ failedLabel }}</span>
      <a
        :href="resolved.fallbackUrl"
        target="_blank"
        rel="noopener noreferrer"
      >{{ openLabel }}</a>
    </p>
  </div>
</template>
