import type { MediaKind } from './media.js'
import type { Palette4 } from './palette.js'
import type { RenderUnit } from './render-unit.js'
import type { HeadTag } from './seo/types.js'
import type {
  BackdropCenter,
  BookCredit,
  ContentType,
  LocaleKey,
  LogoEffect,
  Multilanguage,
} from './types.js'

export interface LocaleMeta {
  locale: LocaleKey
  lang: string
  title: string
  description: string
  isFallback: boolean
  isDraft: boolean
  noindex: boolean
  ogImage?: string
}

export interface PageMeta {
  canonical: string
  locales: Record<LocaleKey, LocaleMeta>
}

export interface MediaRef {
  src: string
  kind: MediaKind
}

export interface PageBackground extends MediaRef {
  /** Inline low-quality placeholder generated at build time. */
  lqip?: string
  credits?: Multilanguage
  /** Album backdrop focal point; present on album overlays. */
  backdropCenter?: BackdropCenter
}

export interface PageBrand {
  logo: string
  mobileLogo: string
  textBrand: string
}

export interface ReleaseTileView {
  identity: string
  title: string
  href: string
  artwork?: string
  /** Smaller 400px-class cover used for entry tiles. */
  artworkThumbnail?: string
  artworkLqip?: string
  isDraft: boolean
  showDraftBadge: boolean
  isAllReleasesEntry?: boolean
}

export interface LatestReleaseView {
  title: string
  href: string
  date: string
  hint?: string
  artwork?: string
  /** Smaller 400px-class cover used for entry cards. */
  artworkThumbnail?: string
  artworkLqip?: string
}

export interface NewsTagView {
  key: string
  title: string
  href?: string
}

export interface NewsItemView {
  identity: string
  slug: string
  title: string
  href: string
  date: string
  updated?: string
  description?: string
  artwork?: string
  tags: NewsTagView[]
  isDraft: boolean
  isFallback: boolean
}

export interface HomeView {
  kind: 'home'
  latestRelease?: LatestReleaseView
  releases: ReleaseTileView[]
  allReleasesHref?: string
  news: NewsItemView[]
  allNewsHref?: string
}

export interface ReleaseIndexView {
  kind: 'release-index'
  collectionTitle: string
  page: number
  pageCount: number
  tiles: ReleaseTileView[]
  empty: boolean
  prevHref: string | null
  nextHref: string | null
}

export interface TrackView {
  number: number
  anchor: string
  title: string
  artists: string[]
  duration: number
  durationLabel: string
  desc?: string
  copyright?: string
}

export interface DiscView {
  number: number
  anchor: string
  title: string
  desc?: string
  tracks: TrackView[]
}

export interface AlbumBookView {
  type: 'album'
  title: string
  copyright?: string
  credit?: BookCredit
  discs: DiscView[]
}

export interface GiftItemView {
  id: string
  title: string
  desc?: string
  giftDetails: string[]
  copyright?: string
}

export interface GiftBookView {
  type: 'gift'
  title: string
  copyright?: string
  credit?: BookCredit
  items: GiftItemView[]
}

export interface ReleaseDetailView {
  kind: 'release-detail'
  date: string
  displayTitle: string
  hint?: string
  logo?: string
  logoEffect?: LogoEffect
  artwork?: string
  artworkLqip?: string
  sharingImage?: string
  backdrop?: MediaRef
  book?: AlbumBookView | GiftBookView
  showDraftBadge: boolean
  draftLabel: string
}

export interface NewsPaginationView {
  page: number
  pageCount: number
  prevHref?: string
  nextHref?: string
}

export interface NewsTagCountView {
  key: string
  title: string
  count: number
  href?: string
}

export interface NewsCollectionView {
  kind: 'news-index' | 'news-tags-index' | 'news-tag'
  heading: string
  description: string
  items: NewsItemView[]
  tags?: NewsTagCountView[]
  tagKey?: string
  pagination: NewsPaginationView | null
}

export interface NewsDetailView {
  kind: 'news-detail'
  slug: string
  title: string
  date: string
  updated?: string
  artwork?: string
  artworkLqip?: string
  artworkWidth?: number
  artworkHeight?: number
  sharingImage?: string
  backdrop?: MediaRef
  tags: NewsTagView[]
  isFallback: boolean
  isDraft: boolean
  translationUnavailableMessage?: string
}

export interface PageDetailView {
  kind: 'page-detail'
  slug: string
  title: string
  artwork?: string
  sharingImage?: string
  isFallback: boolean
  isDraft: boolean
  translationUnavailableMessage?: string
}

export type LocalizedPageViewModel =
  | HomeView
  | ReleaseIndexView
  | ReleaseDetailView
  | NewsCollectionView
  | NewsDetailView
  | PageDetailView

export interface LocalizedPageVariant {
  lang: string
  title: string
  description: string
  isFallback: boolean
  isDraft: boolean
  noindex: boolean
  head: HeadTag[]
  body: RenderUnit[]
  view: LocalizedPageViewModel
}

export interface AlbumPageData {
  date: string
  palette: Palette4
  artwork?: string
  artworkLqip?: string
  sharingImage?: string
  backdrop?: MediaRef
  logo?: string
  logoEffect?: LogoEffect
  hint?: Multilanguage
  bookType?: 'album' | 'gift'
}

export interface SynctrolPageData {
  identity: string
  routePath: string
  contentType: ContentType | 'release-collection' | 'news-collection'
  mainLocale: LocaleKey
  isDraft: boolean
  palette: Palette4
  brand: PageBrand
  background: PageBackground
  /** Persistent site-wide background (never replaced by album backdrops). */
  globalBackground: PageBackground
  meta: PageMeta
  locales: Record<LocaleKey, LocalizedPageVariant>
  contentAssets: Record<string, string>
  /** Configured navigation footer Markdown per locale (absent = default footer). */
  footer?: Record<LocaleKey, RenderUnit[]>
  album?: AlbumPageData
}
