<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useSynctrol } from '../../composables/useSynctrol.js'
import SynImage from '../SynImage.vue'

const props = defineProps<{ id: string }>()
const context = useSynctrol()
const item = computed(() => {
  const view = context.variant.value?.view
  if (view?.kind !== 'release-detail' || view.book?.type !== 'gift') {
    return undefined
  }
  return view.book.items.find((entry) => entry.id === props.id)
})

watchEffect(() => {
  if (item.value === undefined) {
    console.warn(
      `[vuepress-theme-synctrolling] GiftItem: unknown id "${props.id}"`,
    )
  }
})
</script>

<template>
  <article
    v-if="item"
    :id="`gift-${item.id}`"
    class="syn-gift-item"
    data-testid="gift-item"
  >
    <h3>{{ item.title }}</h3>
    <p v-if="item.desc" class="syn-gift-item__desc">{{ item.desc }}</p>
    <div v-if="item.covers.length" class="syn-gift-item__covers">
      <h4>{{ context.messages.value.covers }}</h4>
      <ul>
        <li v-for="(cover, i) in item.covers" :key="cover">
          <SynImage
            data-testid="gift-item-cover"
            :src="cover"
            :alt="`${item.title} ${context.messages.value.covers} ${i + 1}`"
            loading="lazy"
            fetchpriority="low"
          />
        </li>
      </ul>
    </div>
    <p v-if="item.copyright" class="syn-gift-item__copyright">{{ item.copyright }}</p>
  </article>
</template>
