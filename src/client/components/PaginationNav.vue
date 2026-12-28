<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  prevHref?: string | null
  nextHref?: string | null
  prevLabel?: string
  nextLabel?: string
  page: number
  pageCount: number
  title?: string
}>()

const pad = (value: number) => String(value).padStart(2, '0')
const status = computed(
  () => `PAGE ${pad(props.page)} / ${pad(props.pageCount)}`,
)
</script>

<template>
  <nav class="syn-pagination" aria-label="Pagination" data-testid="pagination">
    <a
      v-if="prevHref"
      class="syn-pagination__link"
      data-testid="pagination-prev"
      :href="prevHref"
    >{{ prevLabel ?? 'PREV' }}</a>
    <span v-else class="syn-pagination__slot" aria-hidden="true">{{ prevLabel ?? 'PREV' }}</span>

    <span class="syn-pagination__status" data-testid="pagination-status">
      {{ title ? `${title} · ` : '' }}{{ status }}
    </span>

    <a
      v-if="nextHref"
      class="syn-pagination__link"
      data-testid="pagination-next"
      :href="nextHref"
    >{{ nextLabel ?? 'NEXT' }}</a>
    <span v-else class="syn-pagination__slot" aria-hidden="true">{{ nextLabel ?? 'NEXT' }}</span>
  </nav>
</template>
