<script setup lang="ts">
import { computed } from 'vue'
import { resolveMultilanguage } from '../../../shared/multilanguage.js'
import { useSynctrol } from '../../composables/useSynctrol.js'
import DraftBadge from '../DraftBadge.vue'
import SynImage from '../SynImage.vue'
import LocaleContent from '../LocaleContent.vue'

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  return current?.kind === 'home' ? current : undefined
})
const isZh = computed(() =>
  (context.lang.value ?? '').toLowerCase().startsWith('zh'),
)
const latestInfo = computed(() => {
  const latest = view.value?.latestRelease
  if (latest === undefined) return ''
  return latest.hint ?? context.formatDate(latest.date)
})
const credits = computed(() => {
  const value = context.data.value?.background.credits
  if (value === undefined) return undefined
  return resolveMultilanguage(
    value,
    context.locale.value,
    context.theme.mainLocale,
  ).text
})
const textBrandStyle = computed(() => {
  const src =
    context.data.value?.brand.textBrand ?? context.theme.brand.textBrand
  return {
    '--syn-mask-image': `url("${src}")`,
  }
})
</script>

<template>
  <template v-if="view">
    <section class="syn-chapter syn-hero" data-testid="home-hero">
      <p v-if="credits" class="syn-bg-credits">{{ credits }}</p>
      <div class="syn-hero__bottom">
        <div class="syn-hero__brand">
          <span
            class="syn-hero__text-brand"
            :style="textBrandStyle"
            role="img"
            aria-label="Synctrol — We shape wave and describe sound"
          />
        </div>
        <a
          v-if="view.latestRelease && context.theme.showLatestRelease"
          class="syn-latest-box"
          :href="view.latestRelease.href"
          data-testid="latest-release"
        >
          <div class="syn-latest-box__cover">
            <SynImage
              v-if="view.latestRelease.artwork"
              :src="
                view.latestRelease.artworkThumbnail ??
                view.latestRelease.artwork
              "
              :lqip="view.latestRelease.artworkLqip"
              :alt="view.latestRelease.title"
              loading="eager"
              fetchpriority="high"
            />
          </div>
          <div class="syn-latest-box__info">
            <span class="syn-micro syn-latest-box__label">{{
              context.messages.value.latestRelease
            }}</span>
            <h3>{{ view.latestRelease.title }}</h3>
            <p>{{ latestInfo }}</p>
          </div>
          <svg
            class="syn-latest-box__arrow"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.3"
            aria-hidden="true"
          >
            <path d="M5 15L15 5M7 5h8v8" />
          </svg>
        </a>
      </div>
    </section>

    <section
      v-if="view.releases.length"
      class="syn-chapter syn-chapter--releases"
      data-testid="home-releases"
    >
      <div class="syn-sec-head">
        <h2>Releases <span v-if="isZh">作品</span></h2>
      </div>
      <div class="syn-home-releases">
        <a
          v-for="tile in view.releases"
          :key="tile.identity"
          class="syn-home-tile"
          :class="{ 'is-all': tile.isAllReleasesEntry }"
          :href="tile.href"
          data-testid="home-release-tile"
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
          <div v-if="tile.isAllReleasesEntry" class="syn-all-overlay">
            <span class="syn-all-overlay__ring" aria-hidden="true">
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
              >
                <path d="M4 10h12M11 5l5 5-5 5" />
              </svg>
            </span>
            <span class="syn-all-overlay__label">{{ tile.title }}</span>
          </div>
          <div v-else class="syn-home-tile__meta">
            <h3>{{ tile.title }}</h3>
          </div>
        </a>
      </div>
    </section>

    <section
      v-if="view.news.length"
      class="syn-chapter syn-chapter--news"
      data-testid="home-news"
    >
      <div class="syn-sec-head">
        <h2>News <span v-if="isZh">新闻</span></h2>
      </div>
      <div class="syn-home-news">
        <a
          v-for="item in view.news"
          :key="item.identity"
          class="syn-news-row"
          :href="item.href"
          data-testid="home-news-row"
        >
          <time class="syn-news-row__date" :datetime="item.date">
            {{ context.formatDate(item.date) }}
          </time>
          <div class="syn-news-row__main">
            <h3>{{ item.title }}</h3>
            <p v-if="item.description">{{ item.description }}</p>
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
      <div v-if="view.allNewsHref" class="syn-home-news-foot">
        <a class="syn-sec-link" :href="view.allNewsHref">{{
          context.messages.value.allNews
        }}</a>
      </div>
    </section>

    <section class="syn-chapter syn-chapter--about" data-testid="home-about">
      <div class="syn-home-about">
        <h2>{{ isZh ? '关于我们' : 'About us' }}</h2>
        <p class="syn-home-about__sub">
          We shape wave and describe sound.
        </p>
        <LocaleContent :units="context.variant.value?.body ?? []" />
      </div>
    </section>
  </template>
</template>
