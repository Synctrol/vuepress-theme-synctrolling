import type { Palette4 } from './palette.js'

export const CONTENT_TYPES = ['home', 'release', 'news', 'page'] as const
export type ContentType = (typeof CONTENT_TYPES)[number]
export type LocaleKey = string

export type Multilanguage =
  | string
  | Record<LocaleKey, string>

export function isMultilanguageMap(
  value: unknown,
): value is Record<LocaleKey, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }

  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) {
    return false
  }

  return Object.getOwnPropertyNames(value).every(
    (key) => typeof (value as Record<string, unknown>)[key] === 'string',
  )
}

export interface LocaleMessages {
  draft: string
  translationUnavailable: string
  menu: string
  close: string
  home: string
  language: string
  published: string
  previousPage: string
  nextPage: string
  updated: string
  album: string
  disc: string
  track: string
  giftDetails: string
  gifts: string
  giftItems: string
  readMore: string
  allReleases: string
  allNews: string
  latestRelease: string
  listenAndGet: string
  activateEmbed: string
  embedFailed: string
  openExternal: string
  emptyReleases: string
  emptyNews: string
  notFoundTitle: string
  notFoundDescription: string
  notFoundBackHome: string
  paginatedTitle: string
  tagArchiveTitle: string
  credits: string
  creditCopyright: string
  creditReleaseDate: string
  creditCatalogNumber: string
  creditIllustrator: string
  creditDesigner: string
  creditMastering: string
  creditMix: string
  creditWebDesign: string
  creditProducer: string
  creditSpecialThanks: string
  navigationLoading: string
  navigationFailed: string
}

export interface LocaleOptions {
  lang: string
  label: string
  dateFormat?: Intl.DateTimeFormatOptions
  messages?: Partial<LocaleMessages>
}

export interface TagDefinition {
  title: Multilanguage
}

export interface ContentDefinitions {
  tags: Record<string, TagDefinition>
}

export type AssetPath = string

export interface DiscoveredPackage {
  /** Absolute path to the package directory (directory that contains content.yml). */
  dir: string
  /** Absolute path to content.yml. */
  contentYmlPath: string
  /** Absolute path to book.yml when present. */
  bookYmlPath?: string
}

export type LocalePath = string

export type LogoEffect = 'none' | 'dark' | 'light'

/** Normalized [x, y] focal point of an album backdrop, each coordinate in 0..1. */
export type BackdropCenter = [number, number]

export interface ContentManifestBase {
  type: ContentType
  draft: boolean
  /** Shared path override for every locale (single URL). */
  path?: string
}

export interface HomeManifest extends ContentManifestBase {
  type: 'home'
}

export interface ReleaseManifest extends ContentManifestBase {
  type: 'release'
  slug: string
  date: string
  artwork?: string
  sharingImage?: string
  /** Optional release-page hint (does not repeat the title). */
  hint?: Multilanguage
  /** Optional album logo image; falls back to the localized title. */
  logo?: string
  /** Optional album logo treatment: none (no shadow/scrim), dark (dark shadow + dark mobile scrim), light (light glow + lighter navbar/scrim). */
  logoEffect?: LogoEffect
  /** Required album four-color palette. */
  palette: Palette4
  /** Optional album backdrop media; falls back to artwork. */
  backdrop?: string
  /** Normalized [x, y] focal point of the backdrop media; defaults to [0.5, 0.5]. */
  backdropCenter?: BackdropCenter
}

export interface NewsManifest extends ContentManifestBase {
  type: 'news'
  slug: string
  date: string
  updated?: string
  tags: string[]
  artwork?: string
  sharingImage?: string
  /** Optional news detail backdrop media. */
  backdrop?: string
}

export interface PageManifest extends ContentManifestBase {
  type: 'page'
  slug: string
  artwork?: string
  sharingImage?: string
}

export type ContentManifest =
  | HomeManifest
  | ReleaseManifest
  | NewsManifest
  | PageManifest

export const BOOK_CREDIT_KEYS = [
  'catalogNumber',
  'illustrator',
  'designer',
  'mastering',
  'mix',
  'webDesign',
  'producer',
  'specialThanks',
] as const

export type BookCreditKey = (typeof BOOK_CREDIT_KEYS)[number]

export type BookCredit = Partial<Record<BookCreditKey, string | string[]>>

export interface BookBase {
  title: Multilanguage
  copyright?: string
  credit?: BookCredit
}

export interface Track {
  title: Multilanguage
  artists: string[]
  duration: number
  desc?: Multilanguage
  copyright?: string
}

export interface Disc {
  title: Multilanguage
  desc?: Multilanguage
  tracks: Track[]
}

export interface AlbumBook extends BookBase {
  type: 'album'
  album: {
    discs?: Disc[]
  }
}

export interface GiftItem {
  id: string
  title: Multilanguage
  desc?: Multilanguage
  giftDetails?: AssetPath[]
  copyright?: string
}

export interface GiftBook extends BookBase {
  type: 'gift'
  gift: {
    items: GiftItem[]
  }
}

export type Book = AlbumBook | GiftBook

export interface CompiledContentPackage {
  dir: string
  identity: string
  manifest: ContentManifest
  book?: Book
}

export interface LocaleMarkdown {
  /** Absolute path to the locale Markdown file. */
  filePath: string
  title: string
  description?: string
  draft: boolean
  /** Markdown body after the frontmatter block. */
  body: string
}

export interface FooterLocaleMarkdown {
  /** Absolute path to the footer Markdown file. */
  filePath: string
  /** Raw Markdown body (no frontmatter required). */
  body: string
}

export interface FooterContent {
  dir: string
  locales: Partial<Record<LocaleKey, FooterLocaleMarkdown>>
}

/** Flattened package shape consumed by the route compiler. */
export interface RouteContentPackage {
  /** Absolute package directory. */
  dir: string
  /** Plan 02 identity: `home` or `${type}:${slug}`. */
  identity: string
  type: ContentType
  /** `null` for Home only. */
  slug: string | null
  date?: string
  updated?: string
  draft: boolean
  path?: string
  /** Empty for every type except News. */
  tags: string[]
  artwork?: string
  sharingImage?: string
  hint?: Multilanguage
  logo?: string
  logoEffect?: LogoEffect
  palette?: Palette4
  backdrop?: string
  backdropCenter?: BackdropCenter
  locales: Partial<Record<LocaleKey, LocaleMarkdown>>
}
