<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import DraftBadge from './DraftBadge.vue'
import LocaleContent from './LocaleContent.vue'

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  return current?.kind === 'release-detail' ? current : undefined
})
</script>

<template>
  <article
    v-if="view"
    class="syn-release-detail syn-album-page"
    data-testid="release-detail-root"
  >
    <section class="syn-album-hero">
      <div class="syn-album-hero__center">
        <div v-if="view.artwork" class="syn-album-cover">
          <img :src="view.artwork" :alt="view.displayTitle" />
        </div>
      </div>
      <div class="syn-album-hero__meta">
        <div>
          <DraftBadge
            v-if="view.showDraftBadge"
            :label="view.draftLabel"
          />
          <h1>{{ view.displayTitle }}</h1>
          <p v-if="view.hint" class="syn-album-hero__hint">{{ view.hint }}</p>
        </div>
        <p class="syn-album-hero__date">{{ view.date }}</p>
      </div>
    </section>

    <section class="syn-album-body">
      <LocaleContent :units="context.variant.value?.body ?? []" />
    </section>
  </article>
</template>
