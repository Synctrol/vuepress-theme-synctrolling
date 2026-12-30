import { enMessages, zhMessages } from './messages.js'
import { defaultDateFormat } from './format-calendar-date.js'
import {
  assertRouteSegment,
  validateThemeOptions,
} from './options-validation.js'
import type { Palette4 } from './palette.js'
import {
  DEFAULT_IMAGE_SIZES,
  IMAGE_SIZE_ROLES,
  type ImageSizesConfig,
  type ImageSizesInput,
} from './image-sizing.js'
import type {
  LocaleKey,
  LocaleMessages,
  LocaleOptions,
  Multilanguage,
} from './types.js'

export type { Palette4, PaletteKey } from './palette.js'
export { PALETTE_KEYS } from './palette.js'
export type { MediaKind } from './media.js'
export type {
  ImageRole,
  ImageSizeRole,
  ImageSizeRule,
  ImageSizesConfig,
  ImageSizesInput,
  ImageSourceRole,
} from './image-sizing.js'
export {
  DEFAULT_IMAGE_SIZES,
  IMAGE_ROLE_PRIORITY,
  IMAGE_SIZE_ROLES,
  IMAGE_SOURCE_ROLES,
} from './image-sizing.js'

export type UrlSegment = string

export interface NavigationItem {
  label: Multilanguage
  href: Multilanguage
  icon?: string
}

export interface NavigationOptions {
  items: NavigationItem[]
  externalTarget: '_blank' | '_self'
}

export interface SocialLink {
  label: Multilanguage
  icon: string
  url: string
}

export interface SocialLinksOptions {
  items: SocialLink[]
}

export interface ReleaseOptions {
  urlSegment: UrlSegment
  index: {
    enabled: boolean
    pagination: number | false
  }
  artworkPlaceholder?: string
}

export interface NewsOptions {
  urlSegment: UrlSegment
  articleUrlSegment: UrlSegment
  index: {
    enabled: boolean
    pagination: number | false
  }
  tags: {
    urlSegment: UrlSegment
    index: {
      enabled: boolean
    }
  }
}

export interface BrandOptions {
  /** Full site logo lockup image (masked with the highlight color). */
  logo: string
  /** Horizontal mobile logo lockup: emblem left, wordmark right (masked). */
  mobileLogo: string
  /** Homepage bottom-left text brand image (masked with highlight). */
  textBrand: string
}

export interface MediaBackgroundConfig {
  /** Single media path; kind is inferred from the extension. */
  src: string
  credits?: Multilanguage
}

export interface SeoCollectionCopy {
  title: Multilanguage
  description: Multilanguage
}

export interface SeoOptions {
  name: Multilanguage
  description: Multilanguage
  defaultImage: string
  organization: {
    name: string
    logo: string
  }
  collections: {
    release: SeoCollectionCopy
    news: SeoCollectionCopy
  }
}

export interface SynctrolThemeOptions {
  siteUrl: string
  definitionsPath?: string
  mainLocale: LocaleKey
  locales: Record<LocaleKey, LocaleOptions>
  showDrafts?: boolean
  /** Whether the home hero shows the latest release card. */
  showLatestRelease?: boolean
  /** Site-wide (non-album) four-color palette. Required. */
  palette: Palette4
  brand: BrandOptions
  background: MediaBackgroundConfig
  feeds?: {
    rss: boolean
    sitemap: boolean
  }
  navigation?: NavigationOptions
  socialLinks?: SocialLinksOptions
  release?: ReleaseOptions
  news?: NewsOptions
  /** Optional overrides for semantic image maximum sizes. */
  imageSizes?: ImageSizesInput
  seo: SeoOptions
}

export interface ResolvedLocaleOptions {
  lang: string
  label: string
  dateFormat: Intl.DateTimeFormatOptions
  messages: LocaleMessages
}

export interface ResolvedSynctrolThemeOptions {
  siteUrl: string
  definitionsPath?: string
  mainLocale: LocaleKey
  locales: Record<LocaleKey, ResolvedLocaleOptions>
  showDrafts: boolean
  showLatestRelease: boolean
  palette: Palette4
  brand: BrandOptions
  background: MediaBackgroundConfig
  feeds: { rss: boolean; sitemap: boolean }
  navigation: NavigationOptions
  socialLinks: SocialLinksOptions
  release: ReleaseOptions
  news: NewsOptions
  imageSizes: ImageSizesConfig
  seo: SeoOptions
}

const DEFAULT_MESSAGES: Record<'zh' | 'en', LocaleMessages> = {
  zh: zhMessages,
  en: enMessages,
}

function assertPagination(value: number | false, field: string): void {
  if (value === false) return
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Invalid ${field}: ${value}`)
  }
}

function resolveMessages(
  localeKey: LocaleKey,
  partial?: Partial<LocaleMessages>,
): LocaleMessages {
  const defaults = Object.hasOwn(DEFAULT_MESSAGES, localeKey)
    ? DEFAULT_MESSAGES[localeKey as 'zh' | 'en']
    : undefined
  if (defaults) {
    const resolved = { ...defaults }
    if (!partial) return resolved

    const keys = Object.keys(defaults) as Array<keyof LocaleMessages>
    for (const key of keys) {
      const override = partial[key]
      if (override === undefined) continue
      if (typeof override !== 'string') {
        throw new Error(`Locale ${localeKey} messages invalid ${key}`)
      }
      resolved[key] = override
    }
    return resolved
  }
  if (!partial) {
    throw new Error(`Locale ${localeKey} requires complete messages`)
  }
  const required = Object.keys(enMessages) as Array<keyof LocaleMessages>
  for (const key of required) {
    if (typeof partial[key] !== 'string') {
      throw new Error(`Locale ${localeKey} messages missing ${key}`)
    }
  }
  return { ...partial } as LocaleMessages
}

function copyMultilanguage(value: Multilanguage): Multilanguage {
  return typeof value === 'string' ? value : { ...value }
}

function copySeoCollection(value: SeoCollectionCopy): SeoCollectionCopy {
  return {
    title: copyMultilanguage(value.title),
    description: copyMultilanguage(value.description),
  }
}

function copySeo(value: SeoOptions): SeoOptions {
  return {
    name: copyMultilanguage(value.name),
    description: copyMultilanguage(value.description),
    defaultImage: value.defaultImage,
    organization: { ...value.organization },
    collections: {
      release: copySeoCollection(value.collections.release),
      news: copySeoCollection(value.collections.news),
    },
  }
}

function copyBrand(value: BrandOptions): BrandOptions {
  return {
    logo: value.logo,
    mobileLogo: value.mobileLogo,
    textBrand: value.textBrand,
  }
}

function copyBackground(
  value: MediaBackgroundConfig,
): MediaBackgroundConfig {
  return {
    src: value.src,
    ...(value.credits === undefined
      ? {}
      : { credits: copyMultilanguage(value.credits) }),
  }
}

export function resolveLocaleMessages(
  options: ResolvedSynctrolThemeOptions,
  locale: LocaleKey,
): LocaleMessages {
  return (
    options.locales[locale]?.messages ??
    options.locales[options.mainLocale]!.messages
  )
}

export function resolveLocaleLang(
  options: ResolvedSynctrolThemeOptions,
  locale: LocaleKey,
): string {
  return (
    options.locales[locale]?.lang ?? options.locales[options.mainLocale]!.lang
  )
}

export function resolveThemeOptions(
  input: SynctrolThemeOptions,
): ResolvedSynctrolThemeOptions {
  validateThemeOptions(input)

  const release: ReleaseOptions = {
    urlSegment:
      input.release?.urlSegment === undefined
        ? 'releases'
        : input.release.urlSegment,
    index: {
      enabled: input.release?.index?.enabled ?? true,
      pagination: input.release?.index?.pagination ?? 12,
    },
    artworkPlaceholder: input.release?.artworkPlaceholder,
  }

  assertRouteSegment(release.urlSegment, 'options.release.urlSegment')
  assertPagination(
    release.index.pagination,
    'options.release.index.pagination',
  )

  const news: NewsOptions = {
    urlSegment:
      input.news?.urlSegment === undefined ? 'news' : input.news.urlSegment,
    articleUrlSegment:
      input.news?.articleUrlSegment === undefined
        ? 'article'
        : input.news.articleUrlSegment,
    index: {
      enabled: input.news?.index?.enabled ?? true,
      pagination: input.news?.index?.pagination ?? 12,
    },
    tags: {
      urlSegment:
        input.news?.tags?.urlSegment === undefined
          ? 'tags'
          : input.news.tags.urlSegment,
      index: {
        enabled: input.news?.tags?.index?.enabled ?? true,
      },
    },
  }

  assertRouteSegment(news.urlSegment, 'options.news.urlSegment')
  assertRouteSegment(
    news.articleUrlSegment,
    'options.news.articleUrlSegment',
  )
  assertRouteSegment(news.tags.urlSegment, 'options.news.tags.urlSegment')
  assertPagination(news.index.pagination, 'options.news.index.pagination')

  const locales = Object.create(null) as Record<
    LocaleKey,
    ResolvedLocaleOptions
  >
  for (const [key, locale] of Object.entries(input.locales)) {
    locales[key] = {
      lang: locale.lang,
      label: locale.label,
      dateFormat: {
        ...(locale.dateFormat ?? defaultDateFormat(locale.lang)),
      },
      messages: resolveMessages(key, locale.messages),
    }
  }

  return {
    siteUrl: input.siteUrl.replace(/\/+$/, ''),
    definitionsPath: input.definitionsPath,
    mainLocale: input.mainLocale,
    locales,
    showDrafts: input.showDrafts ?? false,
    showLatestRelease: input.showLatestRelease ?? true,
    palette: {
      base: input.palette.base,
      surface: input.palette.surface,
      accent: input.palette.accent,
      highlight: input.palette.highlight,
    },
    brand: copyBrand(input.brand),
    background: copyBackground(input.background),
    feeds: {
      rss: input.feeds?.rss ?? true,
      sitemap: input.feeds?.sitemap ?? true,
    },
    navigation: {
      externalTarget: input.navigation?.externalTarget ?? '_blank',
      items: (input.navigation?.items ?? []).map((item) => ({
        label: copyMultilanguage(item.label),
        href: copyMultilanguage(item.href),
        ...(item.icon === undefined ? {} : { icon: item.icon }),
      })),
    },
    socialLinks: {
      items: (input.socialLinks?.items ?? []).map((item) => ({
        label: copyMultilanguage(item.label),
        icon: item.icon,
        url: item.url,
      })),
    },
    release,
    news,
    imageSizes: Object.fromEntries(
      IMAGE_SIZE_ROLES.map((role) => {
        const defaults = DEFAULT_IMAGE_SIZES[role]
        const override = input.imageSizes?.[role]
        return [
          role,
          {
            width: override?.width ?? defaults.width,
            height: override?.height ?? defaults.height,
          },
        ]
      }),
    ) as ImageSizesConfig,
    seo: copySeo(input.seo),
  }
}
