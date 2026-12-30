import type { AssetManifest } from '../../shared/asset-types.js'
import { lookupLqip, type LqipManifest } from '../../shared/lqip.js'
import type { HeadTag } from '../../shared/seo/types.js'
import { resolveCollectionCopyForLocale } from '../../shared/collection-copy.js'
import { copyBackdropCenter, DEFAULT_BACKDROP_CENTER } from '../../shared/backdrop.js'
import { detectMediaKind } from '../../shared/media.js'
import { resolveMultilanguage } from '../../shared/multilanguage.js'
import {
  resolveLocaleLang,
  resolveLocaleMessages,
  type ResolvedSynctrolThemeOptions,
} from '../../shared/options.js'
import type { Palette4 } from '../../shared/palette.js'
import type {
  AlbumPageData,
  AlbumBookView,
  DiscView,
  GiftBookView,
  HomeView,
  LatestReleaseView,
  LocalizedPageVariant,
  LocalizedPageViewModel,
  MediaRef,
  NewsCollectionView,
  NewsDetailView,
  NewsItemView,
  NewsTagCountView,
  NewsTagView,
  PageDetailView,
  ReleaseDetailView,
  ReleaseIndexView,
  ReleaseTileView,
  SynctrolPageData,
  TrackView,
} from '../../shared/page-data.js'
import { copyPalette } from '../../shared/palette.js'
import { joinPublicPath } from '../../shared/route-path.js'
import type { RenderUnit } from '../../shared/render-unit.js'
import type { CompiledPage } from '../../shared/route-types.js'
import {
  formatTrackDuration,
  numberDiscs,
} from '../../shared/release/numbering.js'
import type {
  Book,
  CompiledContentPackage,
  ContentDefinitions,
  FooterContent,
  LocaleKey,
  Multilanguage,
  RouteContentPackage,
} from '../../shared/types.js'
import {
  lookupAssetImageSize,
  lookupAssetThumbnail,
  lookupContentPublicPath,
  lookupGlobalPublicPath,
} from '../assets/asset-lookup.js'
import { parseAssetReference } from '../../shared/asset-ref.js'
import { buildPageSeo } from '../seo/build-page-seo.js'
import { serializeHeadTags } from '../seo/serialize-head.js'
import { resolveRenderUnitLinks } from './resolve-render-links.js'
import { compileMarkdownToRenderUnitsCached } from './markdown-to-render-units.js'

export interface BuildPageDataInput {
  compiled: CompiledPage
  allPages: readonly CompiledPage[]
  packages: readonly RouteContentPackage[]
  compiledPackages: readonly CompiledContentPackage[]
  assetManifest: AssetManifest
  lqipManifest?: LqipManifest
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
  footer?: FooterContent
  base?: string
}

interface ReleaseEntry {
  pkg: RouteContentPackage
  page: CompiledPage
  book?: Book
  artwork?: string
  artworkThumbnail?: string
  artworkLqip?: string
}

interface NewsEntry {
  pkg: RouteContentPackage
  page: CompiledPage
}

function variant(page: CompiledPage, locale: LocaleKey) {
  const found = page.locales[locale] ?? page.locales[Object.keys(page.locales)[0]!]
  if (found === undefined) throw new Error(`Missing locale variant for ${page.identity}`)
  return found
}

function localeText(
  value: Multilanguage,
  locale: LocaleKey,
  mainLocale: LocaleKey,
): string {
  return resolveMultilanguage(value, locale, mainLocale).text
}

function resolveGlobalRef(
  manifest: AssetManifest,
  ref: string | undefined,
  base = '/',
): string | undefined {
  if (ref === undefined) return undefined
  const mapped = lookupGlobalPublicPath(manifest, ref)
  if (mapped !== undefined) return mapped
  if (/^https?:\/\//i.test(ref) || ref.startsWith('//')) return ref
  if (ref.startsWith('/') && !ref.startsWith('//')) {
    const reference = parseAssetReference(ref)
    return (
      joinPublicPath(base, reference.encodedPathname) +
      reference.search +
      reference.hash
    )
  }
  return ref
}

function resolveContentRef(
  manifest: AssetManifest,
  identity: string,
  ref: string | undefined,
): string | undefined {
  if (ref === undefined) return undefined
  return (
    lookupContentPublicPath(manifest, identity, ref) ??
    (ref.startsWith('/') ? ref : undefined)
  )
}

interface ResolvedBackdropAsset {
  backdrop?: MediaRef
  backdropLqip?: string
}

function resolveBackdropAsset(
  manifest: AssetManifest,
  identity: string,
  ref: string | undefined,
  lqipManifest?: LqipManifest,
): ResolvedBackdropAsset {
  const publicPath = resolveContentRef(manifest, identity, ref)
  let backdrop: MediaRef | undefined
  if (ref !== undefined && publicPath !== undefined) {
    const kind = detectMediaKind(ref) ?? detectMediaKind(publicPath)
    if (kind !== null) backdrop = { src: publicPath, kind }
  }
  const backdropLqip = lookupLqip(lqipManifest, backdrop?.src)
  return {
    ...(backdrop === undefined ? {} : { backdrop }),
    ...(backdropLqip === undefined ? {} : { backdropLqip }),
  }
}

interface ResolvedReleaseAssets {
  artwork?: string
  artworkLqip?: string
  sharingImage?: string
  logo?: string
  backdrop?: MediaRef
  backdropLqip?: string
}

function resolveReleaseAssets(
  manifest: AssetManifest,
  pkg: RouteContentPackage,
  lqipManifest?: LqipManifest,
): ResolvedReleaseAssets {
  const artwork = resolveContentRef(manifest, pkg.identity, pkg.artwork)
  const sharingImage = resolveContentRef(
    manifest,
    pkg.identity,
    pkg.sharingImage,
  )
  const logo = resolveContentRef(manifest, pkg.identity, pkg.logo)
  const { backdrop, backdropLqip } = resolveBackdropAsset(
    manifest,
    pkg.identity,
    pkg.backdrop ?? pkg.artwork,
    lqipManifest,
  )
  const artworkLqip = lookupLqip(lqipManifest, artwork)
  return {
    ...(artwork === undefined ? {} : { artwork }),
    ...(artworkLqip === undefined ? {} : { artworkLqip }),
    ...(sharingImage === undefined ? {} : { sharingImage }),
    ...(logo === undefined ? {} : { logo }),
    ...(backdrop === undefined ? {} : { backdrop }),
    ...(backdropLqip === undefined ? {} : { backdropLqip }),
  }
}

function sortByDateDesc<T extends { pkg: RouteContentPackage }>(entries: T[]): T[] {
  return [...entries].sort((left, right) => {
    const byDate = (right.pkg.date ?? '').localeCompare(left.pkg.date ?? '')
    if (byDate !== 0) return byDate
    return (left.pkg.slug ?? '').localeCompare(right.pkg.slug ?? '')
  })
}

function truncate(text: string, lang: string): string {
  const limit = lang.toLowerCase().startsWith('zh') ? 80 : 100
  return text.length <= limit ? text : `${text.slice(0, limit)}…`
}

function coverAbsoluteUrl(
  options: ResolvedSynctrolThemeOptions,
  publicPath: string | undefined,
): string | undefined {
  if (publicPath === undefined) return undefined
  if (/^https?:\/\//.test(publicPath)) return publicPath
  return `${options.siteUrl}${publicPath}`
}

function absoluteGlobalAssetUrl(
  manifest: AssetManifest,
  options: ResolvedSynctrolThemeOptions,
  ref: string,
  base = '/',
): string {
  if (/^https:\/\//.test(ref)) return ref
  if (/^http:\/\//.test(ref)) {
    throw new Error(`SEO asset must use HTTPS: ${ref}`)
  }
  const publicPath = resolveGlobalRef(manifest, ref, base) ?? ref
  if (/^https?:\/\//.test(publicPath)) return publicPath
  return `${options.siteUrl}${publicPath}`
}

function absoluteContentAssetUrl(
  manifest: AssetManifest,
  options: ResolvedSynctrolThemeOptions,
  identity: string,
  ref: string,
): string {
  if (/^https:\/\//.test(ref)) return ref
  if (/^http:\/\//.test(ref)) {
    throw new Error(`SEO asset must use HTTPS: ${ref}`)
  }
  const publicPath = resolveContentRef(manifest, identity, ref)
  if (publicPath === undefined) {
    throw new Error(`Missing hashed SEO asset for ${ref}`)
  }
  if (/^https?:\/\//.test(publicPath)) return publicPath
  return `${options.siteUrl}${publicPath}`
}

export function buildPageDataForPage(
  input: BuildPageDataInput,
): SynctrolPageData {
  const {
    compiled,
    allPages,
    packages,
    compiledPackages,
    assetManifest,
    lqipManifest,
    options,
    definitions,
    footer,
    base = '/',
  } = input
  const mainLocale = options.mainLocale
  const localeKeys = Object.keys(options.locales)
  const knownRoutes = new Set<string>()
  for (const page of allPages) {
    knownRoutes.add(page.url.routePath)
    try {
      knownRoutes.add(decodeURI(page.url.routePath))
    } catch {
      // ignore malformed route encoding
    }
  }
  const pageByIdentity = new Map(allPages.map((page) => [page.identity, page]))
  const bookByDir = new Map(
    compiledPackages.map((entry) => [entry.dir, entry.book] as const),
  )
  const pkg =
    compiled.packagePath === undefined
      ? undefined
      : packages.find((candidate) => candidate.dir === compiled.packagePath)
  const book = pkg === undefined ? undefined : bookByDir.get(pkg.dir)
  const releaseArtworkPlaceholder = resolveGlobalRef(
    assetManifest,
    options.release.artworkPlaceholder,
    base,
  )

  const releaseEntries: ReleaseEntry[] = sortByDateDesc(
    packages
      .filter(
        (candidate): candidate is RouteContentPackage & { slug: string } =>
          candidate.type === 'release' &&
          candidate.slug !== null &&
          pageByIdentity.has(`release:${candidate.slug}`),
      )
      .map((candidate) => {
        const entryBook = bookByDir.get(candidate.dir)
        const artwork =
          resolveContentRef(assetManifest, candidate.identity, candidate.artwork) ??
          releaseArtworkPlaceholder
        const artworkThumbnail = lookupAssetThumbnail(assetManifest, artwork)
        const artworkLqip = lookupLqip(lqipManifest, artwork)
        return {
          pkg: candidate,
          page: pageByIdentity.get(`release:${candidate.slug}`)!,
          ...(entryBook === undefined ? {} : { book: entryBook }),
          ...(artwork === undefined ? {} : { artwork }),
          ...(artworkThumbnail === undefined ? {} : { artworkThumbnail }),
          ...(artworkLqip === undefined ? {} : { artworkLqip }),
        }
      }),
  )

  const newsEntries: NewsEntry[] = sortByDateDesc(
    packages
      .filter(
        (candidate): candidate is RouteContentPackage & { slug: string } =>
          candidate.type === 'news' &&
          candidate.slug !== null &&
          pageByIdentity.has(`news:${candidate.slug}`),
      )
      .map((candidate) => ({
        pkg: candidate,
        page: pageByIdentity.get(`news:${candidate.slug}`)!,
      })),
  )
  const releaseEntryByIdentity = new Map(
    releaseEntries.map((entry) => [entry.page.identity, entry] as const),
  )
  const newsEntryByDir = new Map(
    newsEntries.map((entry) => [entry.pkg.dir, entry] as const),
  )

  const identity = compiled.identity
  const contentAssets = assetManifest.contentPublicPaths[identity] ?? {}

  const releaseTitle = (
    entry: ReleaseEntry,
    locale: LocaleKey,
  ): string => {
    if (entry.book !== undefined) {
      return localeText(entry.book.title, locale, mainLocale)
    }
    return variant(entry.page, locale).title
  }

  const tagArchiveHref = (tag: string): string | undefined =>
    pageByIdentity.get(`news-tag:${tag}` as CompiledPage['identity'])?.url
      .publicPath

  const tagViews = (pkgEntry: RouteContentPackage, locale: LocaleKey): NewsTagView[] =>
    pkgEntry.tags.map((key) => {
      const href = tagArchiveHref(key)
      return {
        key,
        title: localeText(definitions.tags[key]!.title, locale, mainLocale),
        ...(href === undefined ? {} : { href }),
      }
    })

  const newsItemFor = (
    entry: NewsEntry,
    locale: LocaleKey,
  ): NewsItemView => {
    const pageVariant = variant(entry.page, locale)
    const lang = resolveLocaleLang(options, locale)
    const description =
      pageVariant.description === undefined
        ? undefined
        : truncate(pageVariant.description, lang)
    const artwork = resolveContentRef(
      assetManifest,
      entry.pkg.identity,
      entry.pkg.artwork,
    )
    return {
      identity: entry.page.identity,
      slug: entry.pkg.slug!,
      title: pageVariant.title,
      href: entry.page.url.publicPath,
      date: entry.pkg.date ?? '',
      ...(entry.pkg.updated === undefined ? {} : { updated: entry.pkg.updated }),
      ...(description === undefined ? {} : { description }),
      ...(artwork === undefined ? {} : { artwork }),
      tags: tagViews(entry.pkg, locale),
      isDraft: pageVariant.isDraft,
      isFallback: pageVariant.isFallback,
    }
  }

  const releaseTileFor = (
    entry: ReleaseEntry,
    locale: LocaleKey,
  ): ReleaseTileView => {
    const pageVariant = variant(entry.page, locale)
    return {
      identity: entry.page.identity,
      title: releaseTitle(entry, locale),
      href: entry.page.url.publicPath,
      ...(entry.artwork === undefined ? {} : { artwork: entry.artwork }),
      ...(entry.artworkThumbnail === undefined
        ? {}
        : { artworkThumbnail: entry.artworkThumbnail }),
      ...(entry.artworkLqip === undefined
        ? {}
        : { artworkLqip: entry.artworkLqip }),
      isDraft: pageVariant.isDraft,
      showDraftBadge: Boolean(options.showDrafts && pageVariant.isDraft),
    }
  }

  const unitCache = new Map<string, RenderUnit[]>()
  const unitsForPackage = (
    pkgEntry: RouteContentPackage,
    bodyLocale: LocaleKey,
  ): RenderUnit[] => {
    const key = `${pkgEntry.identity}:${bodyLocale}`
    const cached = unitCache.get(key)
    if (cached !== undefined) return cached
    const markdown = pkgEntry.locales[bodyLocale]
    if (markdown === undefined) {
      unitCache.set(key, [])
      return []
    }
    const compiledUnits = compileMarkdownToRenderUnitsCached(markdown.body, {
      path: markdown.filePath,
    })
    const rewritten = resolveRenderUnitLinks(compiledUnits, {
      base,
      knownRoutes,
      resolveContentAsset: (ref) =>
        resolveContentRef(assetManifest, pkgEntry.identity, ref),
    })
    unitCache.set(key, rewritten)
    return rewritten
  }

  const footerUnitCache = new Map<string, RenderUnit[]>()
  const footerUnitsFor = (locale: LocaleKey): RenderUnit[] => {
    const source = footer?.locales[locale] ?? footer?.locales[mainLocale]
    if (source === undefined) return []
    const cached = footerUnitCache.get(source.filePath)
    if (cached !== undefined) return cached
    const compiledUnits = compileMarkdownToRenderUnitsCached(source.body, {
      path: source.filePath,
    })
    const rewritten = resolveRenderUnitLinks(compiledUnits, {
      base,
      knownRoutes,
      resolveContentAsset: (ref) =>
        resolveContentRef(assetManifest, 'footer', ref),
    })
    footerUnitCache.set(source.filePath, rewritten)
    return rewritten
  }
  const footerUnits =
    footer === undefined
      ? undefined
      : (Object.fromEntries(
          localeKeys.map((locale) => [locale, footerUnitsFor(locale)]),
        ) as Record<LocaleKey, RenderUnit[]>)

  const releaseIndexPage = pageByIdentity.get('release-index')
  const newsIndexPage = pageByIdentity.get('news-index')

  const globalBackgroundSrc =
    resolveGlobalRef(assetManifest, options.background.src, base) ??
    options.background.src
  const globalBackgroundKind =
    detectMediaKind(options.background.src) ?? 'image'
  const globalBackgroundLqip = lookupLqip(lqipManifest, globalBackgroundSrc)
  const globalBackground: SynctrolPageData['globalBackground'] = {
    src: globalBackgroundSrc,
    kind: globalBackgroundKind,
    ...(globalBackgroundLqip === undefined ? {} : { lqip: globalBackgroundLqip }),
    ...(options.background.credits === undefined
      ? {}
      : { credits: options.background.credits }),
  }
  const brandLogo =
    resolveGlobalRef(assetManifest, options.brand.logo, base) ?? options.brand.logo
  const brandMobileLogo =
    resolveGlobalRef(assetManifest, options.brand.mobileLogo, base) ??
    options.brand.mobileLogo
  const brandText =
    resolveGlobalRef(assetManifest, options.brand.textBrand, base) ??
    options.brand.textBrand

  let effectivePalette: Palette4 = copyPalette(options.palette)
  let effectiveBackground: SynctrolPageData['background'] = {
    ...globalBackground,
  }
  let albumData: AlbumPageData | undefined
  const releaseAssets =
    pkg !== undefined && compiled.contentType === 'release'
      ? resolveReleaseAssets(assetManifest, pkg, lqipManifest)
      : undefined
  const newsBackdropAssets =
    pkg !== undefined && compiled.contentType === 'news' && pkg.backdrop !== undefined
      ? resolveBackdropAsset(assetManifest, pkg.identity, pkg.backdrop, lqipManifest)
      : undefined
  if (newsBackdropAssets?.backdrop !== undefined) {
    effectiveBackground = {
      src: newsBackdropAssets.backdrop.src,
      kind: newsBackdropAssets.backdrop.kind,
      ...(newsBackdropAssets.backdropLqip === undefined
        ? {}
        : { lqip: newsBackdropAssets.backdropLqip }),
    }
  }

  if (pkg !== undefined && releaseAssets !== undefined && compiled.contentType === 'release') {
    const palette = pkg.palette ?? options.palette
    effectivePalette = copyPalette(palette)
    if (releaseAssets.backdrop !== undefined) {
      effectiveBackground = {
        src: releaseAssets.backdrop.src,
        kind: releaseAssets.backdrop.kind,
        ...(releaseAssets.backdropLqip === undefined
          ? {}
          : { lqip: releaseAssets.backdropLqip }),
        backdropCenter: copyBackdropCenter(
          pkg.backdropCenter ?? DEFAULT_BACKDROP_CENTER,
        ),
      }
    }

    albumData = {
      date: pkg.date ?? '',
      palette: copyPalette(palette),
      ...(releaseAssets.artwork === undefined
        ? {}
        : { artwork: releaseAssets.artwork }),
      ...(releaseAssets.artworkLqip === undefined
        ? {}
        : { artworkLqip: releaseAssets.artworkLqip }),
      ...(releaseAssets.sharingImage === undefined
        ? {}
        : { sharingImage: releaseAssets.sharingImage }),
      ...(releaseAssets.backdrop === undefined
        ? {}
        : { backdrop: releaseAssets.backdrop }),
      ...(releaseAssets.logo === undefined
        ? {}
        : { logo: releaseAssets.logo }),
      ...(pkg.logoEffect === undefined
        ? {}
        : { logoEffect: pkg.logoEffect }),
      ...(pkg.hint === undefined ? {} : { hint: pkg.hint }),
      ...(book === undefined ? {} : { bookType: book.type }),
    }
  }

  const buildView = (locale: LocaleKey): LocalizedPageViewModel => {
    const messages = resolveLocaleMessages(options, locale)
    const pageVariant = variant(compiled, locale)

    if (compiled.contentType === 'home') {
      const latestEntry = options.showLatestRelease ? releaseEntries[0] : undefined
      let latestRelease: LatestReleaseView | undefined
      if (latestEntry !== undefined) {
        const hint =
          latestEntry.pkg.hint === undefined
            ? undefined
            : localeText(latestEntry.pkg.hint, locale, mainLocale)
        latestRelease = {
          title: releaseTitle(latestEntry, locale),
          href: latestEntry.page.url.publicPath,
          date: latestEntry.pkg.date ?? '',
          ...(hint === undefined ? {} : { hint }),
          ...(latestEntry.artwork === undefined
            ? {}
            : { artwork: latestEntry.artwork }),
          ...(latestEntry.artworkThumbnail === undefined
            ? {}
            : { artworkThumbnail: latestEntry.artworkThumbnail }),
          ...(latestEntry.artworkLqip === undefined
            ? {}
            : { artworkLqip: latestEntry.artworkLqip }),
        }
      }

      const allReleasesHref = releaseIndexPage?.url.publicPath
      const releaseTiles: ReleaseTileView[] = []
      const take = releaseEntries.slice(0, 8)
      if (allReleasesHref !== undefined && take.length > 0) {
        const detailEntries =
          take.length === 8 ? take.slice(0, 7) : take.slice(0, take.length - 1)
        for (const entry of detailEntries) {
          releaseTiles.push(releaseTileFor(entry, locale))
        }
        const source = take[take.length - 1]!
        releaseTiles.push({
          identity: 'all-releases',
          title: messages.allReleases,
          href: allReleasesHref,
          ...(source.artwork === undefined
            ? {}
            : { artwork: source.artwork }),
          ...(source.artworkThumbnail === undefined
            ? {}
            : { artworkThumbnail: source.artworkThumbnail }),
          ...(source.artworkLqip === undefined
            ? {}
            : { artworkLqip: source.artworkLqip }),
          isDraft: false,
          showDraftBadge: false,
          isAllReleasesEntry: true,
        })
      } else {
        for (const entry of take) {
          releaseTiles.push(releaseTileFor(entry, locale))
        }
      }

      const news = newsEntries
        .slice(0, 4)
        .map((entry) => newsItemFor(entry, locale))

      const view: HomeView = {
        kind: 'home',
        ...(latestRelease === undefined ? {} : { latestRelease }),
        releases: releaseTiles,
        ...(allReleasesHref === undefined ? {} : { allReleasesHref }),
        news,
        ...(newsIndexPage === undefined
          ? {}
          : { allNewsHref: newsIndexPage.url.publicPath }),
      }
      return view
    }

    if (compiled.contentType === 'release-collection') {
      const collection = compiled.collection!
      const collectionTitle = resolveCollectionCopyForLocale({
        kind: 'release',
        page: collection.page,
        locale,
        options,
        definitions,
      }).title
      const tiles: ReleaseTileView[] = []
      for (const itemIdentity of collection.itemIdentities) {
        const entry = releaseEntryByIdentity.get(itemIdentity)
        if (entry !== undefined) tiles.push(releaseTileFor(entry, locale))
      }
      const siblings = allPages.filter(
        (candidate) => candidate.contentType === 'release-collection',
      )
      const prev = siblings.find(
        (candidate) => candidate.collection?.page === collection.page - 1,
      )
      const next = siblings.find(
        (candidate) => candidate.collection?.page === collection.page + 1,
      )
      const view: ReleaseIndexView = {
        kind: 'release-index',
        collectionTitle,
        page: collection.page,
        pageCount: collection.pageCount,
        tiles,
        empty: tiles.length === 0,
        prevHref: prev?.url.publicPath ?? null,
        nextHref: next?.url.publicPath ?? null,
      }
      return view
    }

    if (compiled.contentType === 'release') {
      const pkgEntry = pkg!
      const assets = releaseAssets!
      let bookView: ReleaseDetailView['book']
      if (book !== undefined) {
        const common = {
          title: localeText(book.title, locale, mainLocale),
          ...(book.copyright === undefined ? {} : { copyright: book.copyright }),
          ...(book.credit === undefined ? {} : { credit: book.credit }),
        }
        if (book.type === 'album') {
          const numbered = numberDiscs(book.album.discs ?? [])
          const discs: DiscView[] = numbered.map((disc) => ({
            number: disc.number,
            anchor: disc.anchor,
            title: localeText(disc.title, locale, mainLocale),
            ...(disc.desc === undefined
              ? {}
              : { desc: localeText(disc.desc, locale, mainLocale) }),
            tracks: disc.tracks.map((track): TrackView => ({
              number: track.number,
              anchor: track.anchor,
              title: localeText(track.title, locale, mainLocale),
              artists: track.artists,
              duration: track.durationSeconds,
              durationLabel:
                track.durationLabel ?? formatTrackDuration(track.durationSeconds),
              ...(track.desc === undefined
                ? {}
                : { desc: localeText(track.desc, locale, mainLocale) }),
              ...(track.copyright === undefined
                ? {}
                : { copyright: track.copyright }),
            })),
          }))
          const albumBookView: AlbumBookView = {
            type: 'album',
            ...common,
            discs,
          }
          bookView = albumBookView
        } else {
          const giftView: GiftBookView = {
            type: 'gift',
            ...common,
            items: book.gift.items.map((item) => ({
              id: item.id,
              title: localeText(item.title, locale, mainLocale),
              ...(item.desc === undefined
                ? {}
                : { desc: localeText(item.desc, locale, mainLocale) }),
              giftDetails: (item.giftDetails ?? []).flatMap((ref) => {
                const resolved = resolveContentRef(
                  assetManifest,
                  pkgEntry.identity,
                  ref,
                )
                return resolved === undefined ? [] : [resolved]
              }),
              ...(item.copyright === undefined
                ? {}
                : { copyright: item.copyright }),
            })),
          }
          bookView = giftView
        }
      }

      const hint =
        pkgEntry.hint === undefined
          ? undefined
          : localeText(pkgEntry.hint, locale, mainLocale)
      const view: ReleaseDetailView = {
        kind: 'release-detail',
        date: pkgEntry.date ?? '',
        displayTitle:
          book === undefined
            ? pageVariant.title
            : localeText(book.title, locale, mainLocale),
        ...(hint === undefined ? {} : { hint }),
        ...(assets.logo === undefined ? {} : { logo: assets.logo }),
        ...(pkgEntry.logoEffect === undefined
          ? {}
          : { logoEffect: pkgEntry.logoEffect }),
        ...(assets.artwork === undefined ? {} : { artwork: assets.artwork }),
        ...(assets.artworkLqip === undefined
          ? {}
          : { artworkLqip: assets.artworkLqip }),
        ...(assets.sharingImage === undefined
          ? {}
          : { sharingImage: assets.sharingImage }),
        ...(assets.backdrop === undefined
          ? {}
          : { backdrop: assets.backdrop }),
        ...(bookView === undefined ? {} : { book: bookView }),
        showDraftBadge: Boolean(options.showDrafts && pageVariant.isDraft),
        draftLabel: messages.draft,
      }
      return view
    }

    if (compiled.contentType === 'news-collection') {
      const collection = compiled.collection!
      const identityString = String(compiled.identity)
      const isTag = identityString.startsWith('news-tag:')
      const collectionCopy = resolveCollectionCopyForLocale({
        kind: 'news',
        page: collection.page,
        ...(isTag && collection.tag !== undefined
          ? { tag: collection.tag }
          : {}),
        locale,
        options,
        definitions,
      })
      const { title: heading, description } = collectionCopy

      if (identityString === 'news-tags-index') {
        const tags: NewsTagCountView[] = Object.keys(definitions.tags).map(
          (key) => {
            const href = tagArchiveHref(key)
            return {
              key,
              title: localeText(definitions.tags[key]!.title, locale, mainLocale),
              count: newsEntries.filter((entry) => entry.pkg.tags.includes(key))
                .length,
              ...(href === undefined ? {} : { href }),
            }
          },
        )
        const view: NewsCollectionView = {
          kind: 'news-tags-index',
          heading,
          description,
          items: [],
          tags,
          pagination: null,
        }
        return view
      }

      const newsItemByIdentity = new Map(
        newsEntries.map((entry) => {
          const item = newsItemFor(entry, locale)
          return [item.identity, item] as const
        }),
      )
      const items = collection.itemIdentities.flatMap((itemIdentity) => {
        const found = newsItemByIdentity.get(itemIdentity)
        return found === undefined ? [] : [found]
      })

      const siblings = allPages.filter((candidate) => {
        if (candidate.contentType !== 'news-collection') return false
        if (isTag) {
          return candidate.collection?.tag === collection.tag
        }
        return (
          candidate.identity === 'news-index' ||
          String(candidate.identity).startsWith('news-page:')
        )
      })
      const prev = siblings.find(
        (candidate) => candidate.collection?.page === collection.page - 1,
      )
      const next = siblings.find(
        (candidate) => candidate.collection?.page === collection.page + 1,
      )

      const view: NewsCollectionView = {
        kind: isTag ? 'news-tag' : 'news-index',
        heading,
        description,
        items,
        ...(isTag ? { tagKey: collection.tag } : {}),
        pagination: {
          page: collection.page,
          pageCount: collection.pageCount,
          ...(prev === undefined ? {} : { prevHref: prev.url.publicPath }),
          ...(next === undefined ? {} : { nextHref: next.url.publicPath }),
        },
      }
      return view
    }

    if (compiled.contentType === 'news') {
      const entry = pkg === undefined ? undefined : newsEntryByDir.get(pkg.dir)
      if (entry === undefined) {
        throw new Error(`Missing news package for ${String(compiled.identity)}`)
      }
      const item = newsItemFor(entry, locale)
      const newsSharingImage =
        pkg === undefined
          ? undefined
          : resolveContentRef(assetManifest, pkg.identity, pkg.sharingImage)
      const newsArtworkLqip = lookupLqip(lqipManifest, item.artwork)
      const newsArtworkSize = lookupAssetImageSize(assetManifest, item.artwork)
      const view: NewsDetailView = {
        kind: 'news-detail',
        slug: item.slug,
        title: item.title,
        date: item.date,
        ...(item.updated === undefined ? {} : { updated: item.updated }),
        ...(item.artwork === undefined ? {} : { artwork: item.artwork }),
        ...(newsArtworkLqip === undefined ? {} : { artworkLqip: newsArtworkLqip }),
        ...(newsArtworkSize === undefined
          ? {}
          : {
              artworkWidth: newsArtworkSize.width,
              artworkHeight: newsArtworkSize.height,
            }),
        ...(newsSharingImage === undefined
          ? {}
          : { sharingImage: newsSharingImage }),
        ...(newsBackdropAssets?.backdrop === undefined
          ? {}
          : { backdrop: newsBackdropAssets.backdrop }),
        tags: item.tags,
        isFallback: item.isFallback,
        isDraft: item.isDraft,
        ...(item.isFallback
          ? { translationUnavailableMessage: messages.translationUnavailable }
          : {}),
      }
      return view
    }

    // page detail
    const artwork =
      pkg === undefined
        ? undefined
        : resolveContentRef(assetManifest, pkg.identity, pkg.artwork)
    const sharingImage =
      pkg === undefined
        ? undefined
        : resolveContentRef(assetManifest, pkg.identity, pkg.sharingImage)
    const view: PageDetailView = {
      kind: 'page-detail',
      slug: String(pkg?.slug ?? compiled.slug ?? ''),
      title: pageVariant.title,
      ...(artwork === undefined ? {} : { artwork }),
      ...(sharingImage === undefined ? {} : { sharingImage }),
      isFallback: pageVariant.isFallback,
      isDraft: pageVariant.isDraft,
      ...(pageVariant.isFallback
        ? { translationUnavailableMessage: messages.translationUnavailable }
        : {}),
    }
    return view
  }

  const sharingImageAbsoluteUrlByPackagePath = new Map<string, string>()
  if (pkg !== undefined && pkg.sharingImage !== undefined) {
    sharingImageAbsoluteUrlByPackagePath.set(
      pkg.dir,
      absoluteContentAssetUrl(
        assetManifest,
        options,
        pkg.identity,
        pkg.sharingImage,
      ),
    )
  }
  const pageSeoContent = {
    assets: {
      defaultImageAbsoluteUrl: absoluteGlobalAssetUrl(
        assetManifest,
        options,
        options.seo.defaultImage,
        base,
      ),
      organizationLogoAbsoluteUrl: absoluteGlobalAssetUrl(
        assetManifest,
        options,
        options.seo.organization.logo,
        base,
      ),
      sharingImageAbsoluteUrlByPackagePath,
    },
    definitions,
    bookByPackagePath:
      pkg !== undefined && book !== undefined
        ? new Map([[pkg.dir, book]])
        : new Map(),
    dateByPackagePath:
      pkg !== undefined && pkg.date !== undefined
        ? new Map([[pkg.dir, pkg.date]])
        : new Map(),
    updatedByPackagePath:
      pkg !== undefined && pkg.updated !== undefined
        ? new Map([[pkg.dir, pkg.updated]])
        : new Map(),
  }
  const headByLocale: Record<LocaleKey, HeadTag[]> = {}
  for (const locale of localeKeys) {
    headByLocale[locale] = serializeHeadTags(
      buildPageSeo(compiled, allPages, options, pageSeoContent, locale),
    )
  }
  const locales: Record<LocaleKey, LocalizedPageVariant> = {}
  for (const locale of localeKeys) {
    const pageVariant = variant(compiled, locale)
    const lang = resolveLocaleLang(options, locale)
    const description =
      pageVariant.description ??
      localeText(options.seo.description, locale, mainLocale)
    const body =
      pkg === undefined || compiled.packagePath === undefined
        ? []
        : unitsForPackage(pkg, pageVariant.bodyLocale)
    locales[locale] = {
      lang,
      title: pageVariant.title,
      description,
      isFallback: pageVariant.isFallback,
      isDraft: pageVariant.isDraft,
      noindex: pageVariant.noindex,
      head: headByLocale[locale] ?? [],
      body,
      view: buildView(locale),
    }
  }

  let ogImage: string | undefined
  if (
    pkg !== undefined &&
    pkg.type !== 'home' &&
    pkg.sharingImage !== undefined
  ) {
    const sharingImage = resolveContentRef(
      assetManifest,
      pkg.identity,
      pkg.sharingImage,
    )
    ogImage = coverAbsoluteUrl(options, sharingImage)
  }

  const metaLocales: SynctrolPageData['meta']['locales'] = {}
  for (const locale of localeKeys) {
    const pageVariant = locales[locale]!
    metaLocales[locale] = {
      locale,
      lang: pageVariant.lang,
      title: pageVariant.title,
      description: pageVariant.description,
      isFallback: pageVariant.isFallback,
      isDraft: pageVariant.isDraft,
      noindex: pageVariant.noindex,
      ...(ogImage === undefined ? {} : { ogImage }),
    }
  }

  return {
    identity: String(compiled.identity),
    routePath: compiled.url.routePath,
    contentType: compiled.contentType,
    mainLocale,
    isDraft: compiled.isDraft,
    palette: effectivePalette,
    brand: {
      logo: brandLogo,
      mobileLogo: brandMobileLogo,
      textBrand: brandText,
    },
    background: effectiveBackground,
    globalBackground,
    meta: {
      canonical: compiled.url.absoluteUrl,
      locales: metaLocales,
    },
    locales,
    contentAssets,
    ...(footerUnits === undefined ? {} : { footer: footerUnits }),
    ...(albumData === undefined ? {} : { album: albumData }),
  }
}
