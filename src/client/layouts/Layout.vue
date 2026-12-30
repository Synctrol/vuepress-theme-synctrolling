<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useData } from 'vuepress/client'
import { formatCalendarDate } from '../../shared/format-calendar-date.js'
import { detectMediaKind } from '../../shared/media.js'
import type {
  LocalizedPageVariant,
  PageBackground,
  SynctrolPageData,
} from '../../shared/page-data.js'
import type { LocaleKey, LocaleMessages } from '../../shared/types.js'
import AlbumBrandSlot from '../components/AlbumBrandSlot.vue'
import HomePage from '../components/home/HomePage.vue'
import MediaBackground from '../components/MediaBackground.vue'
import MobileHeader from '../components/MobileHeader.vue'
import NavDrawer from '../components/NavDrawer.vue'
import NewsCollectionPage from '../components/NewsCollectionPage.vue'
import NewsDetailPage from '../components/NewsDetailPage.vue'
import NotFoundView from '../components/NotFoundView.vue'
import PageDetailPage from '../components/PageDetailPage.vue'
import ReleaseDetailPage from '../components/ReleaseDetailPage.vue'
import ReleaseIndexPage from '../components/ReleaseIndexPage.vue'
import RouteLoader from '../components/RouteLoader.vue'
import SideRail from '../components/SideRail.vue'
import {
  SYNCTROL_CONTEXT_KEY,
  SYNCTROL_THEME_OPTIONS_KEY,
  type SynctrolClientContext,
} from '../composables/keys.js'
import { useThemeOptions } from '../composables/useThemeOptions.js'
import { activeLocale } from '../i18n/active-locale.js'
import {
  persistLocalePreference,
  pickInitialLocale,
  readBrowserLanguages,
  readSavedLocale,
} from '../i18n/locale-state.js'
import { applyPaletteVars } from '../media/palette.js'
import {
  notifyPageEntered,
  resolveTransitionPath,
} from '../navigation/page-transition.js'

const theme = useThemeOptions()
provide(SYNCTROL_THEME_OPTIONS_KEY, theme)

const { page, siteData, routePath: vuepressRoutePath } = useData()

const data = computed(
  () => page.value.frontmatter.synctrol as SynctrolPageData | undefined,
)
const isNotFound = computed(
  () =>
    page.value.frontmatter.layout === 'NotFound' ||
    data.value === undefined,
)
const base = computed(() => siteData.value.base ?? '/')
const routePath = computed(() => page.value.path ?? '/')
const transitionPath = computed(() =>
  resolveTransitionPath(vuepressRoutePath.value, page.value.path),
)
const localeKeys = Object.keys(theme.locales)
const locale = ref<LocaleKey>(theme.mainLocale)
const drawerOpen = ref(false)
const albumHero = ref<HTMLElement | null>(null)

function setAlbumHero(element: HTMLElement | null): void {
  albumHero.value = element
}

function onPageEntered(): void {
  notifyPageEntered(transitionPath.value)
}

const messages = computed<LocaleMessages>(
  () =>
    theme.locales[locale.value]?.messages ??
    theme.locales[theme.mainLocale]!.messages,
)
const lang = computed(
  () =>
    theme.locales[locale.value]?.lang ??
    theme.locales[theme.mainLocale]!.lang,
)
const variant = computed<LocalizedPageVariant | undefined>(() => {
  const pageData = data.value
  if (pageData === undefined) return undefined
  return (
    pageData.locales[locale.value] ??
    pageData.locales[theme.mainLocale] ??
    Object.values(pageData.locales)[0]
  )
})

function applyLocaleLocal(next: LocaleKey): void {
  locale.value = next
}

function applyLocale(next: LocaleKey): void {
  applyLocaleLocal(next)
  if (typeof window !== 'undefined') {
    activeLocale.value = next
  }
}

function setLocale(next: LocaleKey): void {
  if (!Object.hasOwn(theme.locales, next)) return
  applyLocale(next)
  if (typeof window !== 'undefined') {
    persistLocalePreference(window.localStorage, next)
  }
}

function setDrawerOpen(open: boolean): void {
  drawerOpen.value = open
}

function formatDate(date: string): string {
  const localeOption =
    theme.locales[locale.value] ?? theme.locales[theme.mainLocale]!
  return formatCalendarDate(date, localeOption.lang, localeOption.dateFormat)
}

const activePalette = computed(() => data.value?.palette ?? theme.palette)
const fallbackBackground = computed<PageBackground>(() => ({
  src: theme.background.src,
  kind: detectMediaKind(theme.background.src) ?? 'image',
  ...(theme.background.lqip === undefined
    ? {}
    : { lqip: theme.background.lqip }),
  ...(theme.background.credits === undefined
    ? {}
    : { credits: theme.background.credits }),
}))
const activeBackground = computed<PageBackground>(
  () => data.value?.background ?? fallbackBackground.value,
)
const globalBackground = computed<PageBackground>(
  () => data.value?.globalBackground ?? fallbackBackground.value,
)
const isHome = computed(() => data.value?.contentType === 'home')
const isAlbum = computed(
  () =>
    data.value?.contentType === 'release' && data.value.album !== undefined,
)
const initialIsAlbum = isAlbum.value
const hasNavigated = ref(false)
const suppressInitialMotion = computed(
  () => initialIsAlbum && !hasNavigated.value,
)
watch(transitionPath, (next, previous) => {
  if (next !== previous) hasNavigated.value = true
})
const logoEffect = computed(() => {
  if (!isAlbum.value) return undefined
  return data.value?.album?.logoEffect ?? 'none'
})

const context: SynctrolClientContext = {
  theme,
  locale,
  localeKeys,
  setLocale,
  messages,
  lang,
  data,
  variant,
  isNotFound,
  base,
  routePath,
  albumHero,
  setAlbumHero,
  drawerOpen,
  setDrawerOpen,
  formatDate,
}
provide(SYNCTROL_CONTEXT_KEY, context)

function syncDocument(): void {
  if (typeof document === 'undefined') return
  applyPaletteVars(document.documentElement, activePalette.value)
  document.documentElement.dataset.theme = 'dark'
}

watch(
  [activePalette, data, locale],
  () => {
    syncDocument()
  },
  { immediate: true },
)

watch(drawerOpen, (open) => {
  if (typeof document === 'undefined') return
  document.body.style.overflow = open ? 'hidden' : ''
})

onMounted(() => {
  if (typeof window !== 'undefined') {
    const initial = pickInitialLocale(
      theme,
      readSavedLocale(window.localStorage),
      readBrowserLanguages(),
    )
    const syncSharedLocale = () => {
      activeLocale.value = initial
    }
    // Wait until VuePress setupUpdateHead has taken over the SSR head
    // elements, then update the shared locale so the single head manager
    // swaps them for the active locale cleanly.
    applyLocaleLocal(initial)
    syncDocument()
    queueMicrotask(syncSharedLocale)
    return
  }
  syncDocument()
})

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.body.style.overflow = ''
  }
})
</script>

<template>
  <div
    class="syn-app"
    :class="{ 'is-initial-album': suppressInitialMotion }"
    :data-album="isAlbum ? 'true' : 'false'"
    :data-logo-effect="logoEffect"
    :data-content="data?.contentType ?? 'not-found'"
    :lang="lang"
  >
    <MediaBackground
      :background="activeBackground"
      :global-background="globalBackground"
      :hero-element="albumHero"
      :album-backdrop="isAlbum"
      :scroll-veil="isHome || isAlbum"
    />
    <SideRail />
    <AlbumBrandSlot v-if="isAlbum" />
    <MobileHeader />
    <NavDrawer />
    <RouteLoader />
    <main id="syn-main" class="syn-stage">
      <Transition
        name="syn-page"
        mode="out-in"
        @enter="onPageEntered"
        @after-enter="onPageEntered"
      >
        <div :key="transitionPath" class="syn-page">
          <HomePage v-if="variant?.view.kind === 'home'" />
          <ReleaseIndexPage v-else-if="variant?.view.kind === 'release-index'" />
          <ReleaseDetailPage
            v-else-if="variant?.view.kind === 'release-detail'"
          />
          <NewsCollectionPage
            v-else-if="
              variant?.view.kind === 'news-index' ||
              variant?.view.kind === 'news-tag' ||
              variant?.view.kind === 'news-tags-index'
            "
          />
          <NewsDetailPage v-else-if="variant?.view.kind === 'news-detail'" />
          <PageDetailPage v-else-if="variant?.view.kind === 'page-detail'" />
          <NotFoundView v-else />
        </div>
      </Transition>
    </main>
  </div>
</template>
