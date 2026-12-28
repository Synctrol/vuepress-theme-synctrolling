<script setup lang="ts">
import { computed } from 'vue'
import { formatMessage } from '../../../shared/format-message.js'
import { useSynctrol } from '../../composables/useSynctrol.js'

const props = withDefaults(
  defineProps<{
    showArtist?: boolean
    showDesc?: boolean
  }>(),
  {
    showArtist: true,
    showDesc: false,
  },
)

const context = useSynctrol()
const album = computed(() => {
  const view = context.variant.value?.view
  if (view?.kind !== 'release-detail') return undefined
  return view.book?.type === 'album' ? view.book : undefined
})
</script>

<template>
  <section
    v-if="album && album.discs.length"
    class="syn-album-section syn-album-tracklist"
    data-testid="album-tracklist"
  >
    <article
      v-for="disc in album.discs"
      :id="disc.anchor"
      :key="disc.anchor"
      class="syn-album-disc"
    >
      <h3 v-if="album.discs.length > 1" class="syn-album-disc__title">
        {{ formatMessage(context.messages.value.disc, { number: disc.number }) }}
        <span v-if="disc.title" class="syn-album-disc__sub">{{ disc.title }}</span>
      </h3>
      <p v-if="disc.desc" class="syn-album-disc__desc">{{ disc.desc }}</p>
      <ol class="syn-album-tracks">
        <li
          v-for="track in disc.tracks"
          :id="track.anchor"
          :key="track.anchor"
          data-testid="track-row"
          class="syn-album-track"
        >
          <span class="syn-album-track__number" aria-hidden="true">
            {{ String(track.number).padStart(2, '0') }}
          </span>
          <span class="syn-album-track__main">
            <span class="syn-album-track__title">{{ track.title }}</span>
            <span
              v-if="props.showArtist && track.artists.length"
              class="syn-album-track__artists"
            >{{ track.artists.join(' / ') }}</span>
            <span
              v-if="props.showDesc && track.desc"
              class="syn-album-track__desc"
              data-testid="track-desc"
            >{{ track.desc }}</span>
          </span>
          <span class="syn-album-track__duration">{{ track.durationLabel }}</span>
        </li>
      </ol>
    </article>
  </section>
</template>
