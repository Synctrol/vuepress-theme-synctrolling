<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import DraftBadge from './DraftBadge.vue'
import PaginationNav from './PaginationNav.vue'
import TranslationUnavailableBadge from './TranslationUnavailableBadge.vue'

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  if (
    current?.kind === 'news-index' ||
    current?.kind === 'news-tag' ||
    current?.kind === 'news-tags-index'
  ) {
    return current
  }
  return undefined
})
</script>

<template>
  <section
    v-if="view"
    class="syn-inner syn-news-index"
    data-testid="news-index"
  >
    <header class="syn-inner-head">
      <h1>{{ view.heading }}</h1>
      <p v-if="view.description">{{ view.description }}</p>
    </header>

    <div
      v-if="view.kind === 'news-tags-index' && view.tags"
      class="syn-tag-index"
    >
      <a
        v-for="tag in view.tags"
        :key="tag.key"
        class="syn-tag-index__item"
        :href="tag.href"
      >
        <span class="syn-tag-index__title">{{ tag.title }}</span>
        <span class="syn-tag-index__count">{{ tag.count }}</span>
      </a>
    </div>

    <div v-if="view.kind !== 'news-tags-index' && view.items.length" class="syn-news-list">
      <a
        v-for="item in view.items"
        :key="item.identity"
        class="syn-news-row"
        :href="item.href"
        data-testid="news-row"
      >
        <time class="syn-news-row__date" :datetime="item.date">
          {{ context.formatDate(item.date) }}
        </time>
        <div class="syn-news-row__main">
          <h3>{{ item.title }}</h3>
          <p v-if="item.description">{{ item.description }}</p>
          <TranslationUnavailableBadge
            v-if="item.isFallback"
            :label="context.messages.value.translationUnavailable"
          />
        </div>
        <div class="syn-news-row__tags">
          <DraftBadge
            v-if="item.isDraft"
            :label="context.messages.value.draft"
          />
          <span
            v-for="tag in item.tags"
            :key="tag.key"
            class="syn-badge"
          >{{ tag.title }}</span>
        </div>
      </a>
    </div>
    <p
      v-else-if="view.kind !== 'news-tags-index'"
      class="syn-empty"
      data-testid="news-index-empty"
    >{{ context.messages.value.emptyNews }}</p>

    <PaginationNav
      v-if="view.pagination && view.pagination.pageCount > 1"
      :prev-href="view.pagination.prevHref"
      :next-href="view.pagination.nextHref"
      :prev-label="context.messages.value.previousPage"
      :next-label="context.messages.value.nextPage"
      :page="view.pagination.page"
      :page-count="view.pagination.pageCount"
    />
  </section>
</template>
