import type { ContentType, LocaleKey } from './types.js'

export interface UrlLayers {
  /** Shared router path without origin or VuePress base, percent-encoded. */
  routePath: string
  /**
   * File path below VuePress dest; directory routes use index.html.
   * Percent-DECODED, matching VuePress `decodeURI(page.path)`.
   */
  outputPath: string
  /** VuePress base + routePath, used by browser links. */
  publicPath: string
  /** siteUrl origin + publicPath, used by canonical/OG/RSS later. */
  absoluteUrl: string
}

export type GeneratedCollectionIdentity =
  | 'release-index'
  | `release-page:${number}`
  | 'news-index'
  | `news-page:${number}`
  | 'news-tags-index'
  | `news-tag:${string}`
  | `news-tag:${string}:page:${number}`

export type ContentIdentity =
  | 'home'
  | `release:${string}`
  | `news:${string}`
  | `page:${string}`

export type PageIdentity = ContentIdentity | GeneratedCollectionIdentity

export interface BuildUrlLayersInput {
  /** Type default or page-specific suffix, normalized by the builder. */
  pathSuffix: string
  base: string
  siteUrl: string
}

export interface CompiledPageLocale {
  title: string
  description?: string
  isFallback: boolean
  isDraft: boolean
  noindex: boolean
  /** Locale whose Markdown body is rendered for this locale. */
  bodyLocale: LocaleKey
}

export interface CompiledPage {
  identity: PageIdentity
  contentType: ContentType | 'release-collection' | 'news-collection'
  url: UrlLayers
  /** Main-locale draft state (used by route/feed filters). */
  isDraft: boolean
  /** Main-locale noindex state (used by route/feed filters). */
  noindex: boolean
  /** Absolute package directory; absent for generated collection pages. */
  packagePath?: string
  slug?: string | null
  title: string
  description?: string
  /** Present for collection pages. */
  collection?: {
    page: number
    pageCount: number
    itemIdentities: ContentIdentity[]
    tag?: string
  }
  /** Shared-URL localized metadata; every configured locale has an entry. */
  locales: Record<LocaleKey, CompiledPageLocale>
}
