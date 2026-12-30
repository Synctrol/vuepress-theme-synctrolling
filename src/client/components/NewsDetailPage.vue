<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import ArticleMeta from './ArticleMeta.vue'
import DraftBadge from './DraftBadge.vue'
import LocaleContent from './LocaleContent.vue'
import SynImage from './SynImage.vue'
import TranslationUnavailableBadge from './TranslationUnavailableBadge.vue'

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  return current?.kind === 'news-detail' ? current : undefined
})
const artworkStyle = computed<Record<string, string> | undefined>(() => {
  const width = view.value?.artworkWidth
  const height = view.value?.artworkHeight
  if (width === undefined || height === undefined || width <= 0 || height <= 0) {
    return undefined
  }
  return {
    '--syn-news-artwork-width': `min(700px, 100%, ${((700 * width) / height).toFixed(4)}px)`,
    '--syn-news-artwork-aspect': `${width} / ${height}`,
  }
})
</script>

<template>
  <article
    v-if="view"
    class="syn-inner syn-article syn-news-detail"
    data-testid="news-detail"
  >
    <div
      v-if="view.artwork"
      class="syn-news-artwork"
      :style="artworkStyle"
    >
      <SynImage
        class="syn-article__cover"
        :src="view.artwork"
        :lqip="view.artworkLqip"
        :width="view.artworkWidth"
        :height="view.artworkHeight"
        :alt="view.title"
        loading="eager"
        fetchpriority="high"
      />
    </div>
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
    <ArticleMeta
      :date="view.date"
      :updated="view.updated"
      :published-label="context.messages.value.published"
      :updated-label="context.messages.value.updated"
      :format-date="context.formatDate"
      :tags="view.tags"
    />
    <div class="syn-article-body" data-testid="article-body">
      <LocaleContent :units="context.variant.value?.body ?? []" />
    </div>
  </article>
</template>
