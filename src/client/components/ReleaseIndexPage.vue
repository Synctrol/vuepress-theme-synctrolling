<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../composables/useSynctrol.js'
import DraftBadge from './DraftBadge.vue'
import PaginationNav from './PaginationNav.vue'
import SynImage from './SynImage.vue'

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  return current?.kind === 'release-index' ? current : undefined
})
</script>

<template>
  <section
    v-if="view"
    class="syn-inner syn-release-index"
    data-testid="release-index-root"
  >
    <header class="syn-inner-head">
      <h1 data-testid="release-index-heading">{{ view.collectionTitle }}</h1>
    </header>

    <p v-if="view.empty" class="syn-empty" data-testid="release-index-empty">
      {{ context.messages.value.emptyReleases }}
    </p>

    <div v-else class="syn-release-grid">
      <a
        v-for="tile in view.tiles"
        :key="tile.identity"
        class="syn-grid-tile"
        :href="tile.href"
        data-testid="release-index-tile"
      >
        <div class="syn-cover">
          <SynImage
            v-if="tile.artwork"
            :src="tile.artworkThumbnail ?? tile.artwork"
            :lqip="tile.artworkLqip"
            :alt="tile.title"
            loading="lazy"
            fetchpriority="low"
          />
          <DraftBadge
            v-if="tile.showDraftBadge"
            class="syn-tile-draft"
            :label="context.messages.value.draft"
          />
        </div>
        <div class="syn-grid-tile__meta">
          <h3>{{ tile.title }}</h3>
        </div>
      </a>
    </div>

    <PaginationNav
      v-if="view.pageCount > 1"
      :prev-href="view.prevHref"
      :next-href="view.nextHref"
      :prev-label="context.messages.value.previousPage"
      :next-label="context.messages.value.nextPage"
      :page="view.page"
      :page-count="view.pageCount"
    />
  </section>
</template>
