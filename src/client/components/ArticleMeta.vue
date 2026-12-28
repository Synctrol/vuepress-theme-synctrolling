<script setup lang="ts">
import type { NewsTagView } from '../../shared/page-data.js'

defineProps<{
  date: string
  updated?: string
  publishedLabel: string
  updatedLabel: string
  formatDate: (date: string) => string
  tags: NewsTagView[]
}>()
</script>

<template>
  <div class="syn-article-meta" data-testid="article-meta">
    <p class="syn-article-meta__dates">
      <span class="syn-article-meta__label">{{ publishedLabel }}</span>
      <time data-testid="published-date" :datetime="date">{{ formatDate(date) }}</time>
      <template v-if="updated">
        <span class="syn-article-meta__label">{{ updatedLabel }}</span>
        <time data-testid="updated-date" :datetime="updated">{{ formatDate(updated) }}</time>
      </template>
    </p>
    <ul v-if="tags.length > 0" class="syn-article-meta__tags" data-testid="article-tags">
      <li v-for="tag in tags" :key="tag.key">
        <a v-if="tag.href" class="syn-badge" :href="tag.href">{{ tag.title }}</a>
        <span v-else class="syn-badge">{{ tag.title }}</span>
      </li>
    </ul>
  </div>
</template>
