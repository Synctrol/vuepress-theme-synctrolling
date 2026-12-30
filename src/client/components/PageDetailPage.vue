<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import DraftBadge from './DraftBadge.vue'
import LocaleContent from './LocaleContent.vue'
import SynImage from './SynImage.vue'
import TranslationUnavailableBadge from './TranslationUnavailableBadge.vue'

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  return current?.kind === 'page-detail' ? current : undefined
})
</script>

<template>
  <article
    v-if="view"
    class="syn-inner syn-article syn-page-detail"
    data-testid="page-detail"
  >
    <SynImage
      v-if="view.artwork"
      class="syn-article__cover"
      :src="view.artwork"
      :alt="view.title"
      loading="eager"
      fetchpriority="high"
    />
    <div class="syn-article__badges">
      <DraftBadge
        v-if="view.isDraft"
        :label="context.messages.value.draft"
      />
      <TranslationUnavailableBadge
        v-if="view.isFallback && view.translationUnavailableMessage"
        :label="view.translationUnavailableMessage"
      />
    </div>
    <h1>{{ view.title }}</h1>
    <div class="syn-article-body" data-testid="article-body">
      <LocaleContent :units="context.variant.value?.body ?? []" />
    </div>
  </article>
</template>
