import { computed, ref } from 'vue'
import {
  toClientThemeOptions,
  type ClientSynctrolThemeOptions,
} from '../../../src/shared/client-options.js'
import type { SynctrolClientContext } from '../../../src/client/composables/keys.js'
import { SYNCTROL_CONTEXT_KEY, SYNCTROL_THEME_OPTIONS_KEY } from '../../../src/client/composables/keys.js'
import type {
  LocalizedPageVariant,
  SynctrolPageData,
} from '../../../src/shared/page-data.js'
import {
  resolveThemeOptions,
  type SynctrolThemeOptions,
} from '../../../src/shared/options.js'
import { enMessages, zhMessages } from '../../../src/shared/messages.js'

export function makeTheme(
  overrides: Partial<SynctrolThemeOptions> = {},
): ClientSynctrolThemeOptions {
  return toClientThemeOptions(
    resolveThemeOptions({
      siteUrl: 'https://synctrol.com',
      mainLocale: 'zh',
      locales: {
        zh: { lang: 'zh-CN', label: '中文', messages: zhMessages },
        en: { lang: 'en-US', label: 'English', messages: enMessages },
      },
      palette: {
        base: '#001F42',
        surface: '#00345D',
        accent: '#79A1C0',
        highlight: '#D0DEE8',
      },
      brand: {
        logo: '/assets/global/logo.hash.png',
        mobileLogo: '/assets/global/mobile-logo.hash.png',
        textBrand: '/assets/global/text-brand.hash.png',
      },
      background: {
        src: './media/yoku.mp4',
        credits: { zh: '背景视频', en: 'Background video' },
      },
      navigation: {
        externalTarget: '_blank',
        items: [
          { label: { zh: '首页', en: 'Home' }, href: '/' },
          { label: { zh: '作品', en: 'Releases' }, href: '/releases/' },
          { label: { zh: '新闻', en: 'News' }, href: '/news/' },
          { label: 'CDCat', href: 'https://cdcat.net/' },
        ],
      },
      socialLinks: {
        items: [
          {
            label: 'GitHub',
            icon: '/assets/icons/github.svg',
            url: 'https://github.com/synctrol',
          },
        ],
      },
      seo: {
        name: { zh: 'Synctrol', en: 'Synctrol' },
        description: { zh: '中文描述', en: 'English description' },
        defaultImage: './assets/social.png',
        organization: { name: 'Synctrol', logo: './assets/logo.png' },
        collections: {
          release: {
            title: { zh: '作品', en: 'Releases' },
            description: { zh: '作品列表', en: 'Releases list' },
          },
          news: {
            title: { zh: '新闻', en: 'News' },
            description: { zh: '新闻列表', en: 'News list' },
          },
        },
      },
      ...overrides,
    }),
  )
}

export function makeHomeData(theme: ClientSynctrolThemeOptions): SynctrolPageData {
  const zh: LocalizedPageVariant = {
    lang: 'zh-CN',
    title: '首页',
    description: '中文首页',
    isFallback: false,
    isDraft: false,
    noindex: false,
    head: [
      { tag: 'title', text: '首页' },
      {
        tag: 'meta',
        attrs: { name: 'description', content: '中文首页' },
      },
      {
        tag: 'meta',
        attrs: { name: 'robots', content: 'index,follow' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:title', content: '首页' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:description', content: '中文首页' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:locale', content: 'zh-CN' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:locale:alternate', content: 'en-US' },
      },
      {
        tag: 'link',
        attrs: { rel: 'canonical', href: 'https://synctrol.com/' },
      },
      {
        tag: 'script',
        attrs: { type: 'application/ld+json' },
        text: JSON.stringify({ '@type': 'WebSite', name: '中文首页' }),
      },
    ],
    body: [
      {
        type: 'paragraph',
        children: [{ type: 'text', text: '关于正文' }],
      },
      {
        type: 'component',
        name: 'Button',
        props: { href: '/releases/' },
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: '查看作品' }],
          },
        ],
      },
    ],
    view: {
      kind: 'home',
      latestRelease: {
        title: '最新专辑',
        href: '/releases/latest/',
        date: '2026-12-26',
        hint: '2026.12.26 · 专辑',
        artwork: '/assets/latest.webp',
        artworkThumbnail: '/assets/latest.thumb.webp',
      },
      releases: [
        ...Array.from({ length: 7 }, (_, index) => ({
          identity: `release:r${index + 1}`,
          title: `专辑 ${index + 1}`,
          href: `/releases/r${index + 1}/`,
          artwork: `/assets/r${index + 1}.webp`,
          artworkThumbnail: `/assets/r${index + 1}.thumb.webp`,
          isDraft: false,
          showDraftBadge: false,
        })),
        {
          identity: 'all-releases',
          title: '全部作品',
          href: '/releases/',
          artwork: '/assets/r8.webp',
          artworkThumbnail: '/assets/r8.thumb.webp',
          isDraft: false,
          showDraftBadge: false,
          isAllReleasesEntry: true,
        },
      ],
      allReleasesHref: '/releases/',
      news: Array.from({ length: 4 }, (_, index) => ({
        identity: `news:n${index + 1}`,
        slug: `n${index + 1}`,
        title: `新闻 ${index + 1}`,
        href: `/article/n${index + 1}/`,
        date: `2026-12-0${index + 1}`,
        description: `摘要 ${index + 1}`,
        tags: [{ key: 'release', title: '作品发布' }],
        isDraft: false,
        isFallback: false,
      })),
      allNewsHref: '/news/',
    },
  }
  const en: LocalizedPageVariant = {
    ...zh,
    lang: 'en-US',
    title: 'Home',
    description: 'English home',
    head: [
      { tag: 'title', text: 'Home' },
      {
        tag: 'meta',
        attrs: { name: 'description', content: 'English home' },
      },
      {
        tag: 'meta',
        attrs: { name: 'robots', content: 'index,follow' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:title', content: 'Home' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:description', content: 'English home' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:locale', content: 'en-US' },
      },
      {
        tag: 'meta',
        attrs: { property: 'og:locale:alternate', content: 'zh-CN' },
      },
      {
        tag: 'link',
        attrs: { rel: 'canonical', href: 'https://synctrol.com/' },
      },
      {
        tag: 'script',
        attrs: { type: 'application/ld+json' },
        text: JSON.stringify({ '@type': 'WebSite', name: 'English home' }),
      },
    ],
    body: [
      { type: 'paragraph', children: [{ type: 'text', text: 'About body' }] },
    ],
    view: {
      kind: 'home',
      latestRelease: {
        title: 'Latest Album',
        href: '/releases/latest/',
        date: '2026-12-26',
        artwork: '/assets/latest.webp',
        artworkThumbnail: '/assets/latest.thumb.webp',
      },
      releases: zh.view.kind === 'home' && zh.view.releases.every(() => true)
        ? zh.view.releases.map((tile) => ({
            ...tile,
            title: tile.isAllReleasesEntry ? 'All Releases' : tile.title,
          }))
        : [],
      news: zh.view.kind === 'home' && zh.view.news.every(() => true)
        ? zh.view.news.map((item) => ({ ...item, title: item.title }))
        : [],
      allReleasesHref: '/releases/',
      allNewsHref: '/news/',
    },
  }
  return {
    identity: 'home',
    routePath: '/',
    contentType: 'home',
    mainLocale: 'zh',
    isDraft: false,
    palette: theme.palette,
    brand: {
      logo: theme.brand.logo,
      mobileLogo: theme.brand.mobileLogo,
      textBrand: theme.brand.textBrand,
    },
    background: {
      src: '/assets/global/yoku.hash.mp4',
      kind: 'video',
      ...(theme.background.credits === undefined
        ? {}
        : { credits: theme.background.credits }),
    },
    globalBackground: {
      src: '/assets/global/yoku.hash.mp4',
      kind: 'video',
      ...(theme.background.credits === undefined
        ? {}
        : { credits: theme.background.credits }),
    },
    meta: {
      canonical: 'https://synctrol.com/',
      locales: {
        zh: {
          locale: 'zh',
          lang: 'zh-CN',
          title: '首页',
          description: '中文首页',
          isFallback: false,
          isDraft: false,
          noindex: false,
        },
        en: {
          locale: 'en',
          lang: 'en-US',
          title: 'Home',
          description: 'English home',
          isFallback: false,
          isDraft: false,
          noindex: false,
        },
      },
    },
    locales: { zh, en },
    contentAssets: {},
  }
}

export function makeContext(
  overrides: Partial<SynctrolClientContext> = {},
): SynctrolClientContext {
  const theme = overrides.theme ?? makeTheme()
  const data = overrides.data ?? computed(() => makeHomeData(theme))
  const locale = overrides.locale ?? ref('zh')
  const drawerOpen = ref(false)
  const albumHero = ref<HTMLElement | null>(null)
  const messages = computed(
    () =>
      theme.locales[locale.value]?.messages ??
      theme.locales[theme.mainLocale]!.messages,
  )
  const lang = computed(
    () =>
      theme.locales[locale.value]?.lang ??
      theme.locales[theme.mainLocale]!.lang,
  )
  const variant = computed(
    () => data.value?.locales[locale.value] ?? data.value?.locales[theme.mainLocale],
  )
  const context: SynctrolClientContext = {
    theme,
    locale,
    localeKeys: Object.keys(theme.locales),
    setLocale: (next) => {
      locale.value = next
    },
    messages,
    lang,
    data,
    variant,
    isNotFound: computed(() => data.value === undefined),
    base: computed(() => '/'),
    routePath: computed(() => data.value?.routePath ?? '/'),
    albumHero,
    setAlbumHero: (element) => {
      albumHero.value = element
    },
    drawerOpen,
    setDrawerOpen: (open) => {
      drawerOpen.value = open
    },
    formatDate: () => '2026年12月26日',
    ...overrides,
  }
  return context
}

export function provideContext(context: SynctrolClientContext) {
  return {
    global: {
      provide: {
        [SYNCTROL_CONTEXT_KEY as symbol]: context,
        [SYNCTROL_THEME_OPTIONS_KEY as symbol]: context.theme,
      },
    },
  }
}
