import type { AssetManifest } from '../../shared/asset-types.js'
import { formatMessage } from '../../shared/format-message.js'
import { detectMediaKind } from '../../shared/media.js'
import { resolveMultilanguage } from '../../shared/multilanguage.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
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
  LocaleKey,
  LocaleMessages,
  Multilanguage,
  RouteContentPackage,
} from '../../shared/types.js'
import {
  compileMarkdownToRenderUnits,
  rewriteRenderUnitAssets,
} from './markdown-to-render-units.js'

export interface BuildPageDataInput {
  compiled: CompiledPage
  allPages: readonly CompiledPage[]
  packages: readonly RouteContentPackage[]
  compiledPackages: readonly CompiledContentPackage[]
  assetManifest: AssetManifest
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
}

interface ReleaseEntry {
  pkg: RouteContentPackage
  page: CompiledPage
  book?: Book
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

function messagesFor(
  options: ResolvedSynctrolThemeOptions,
  locale: LocaleKey,
): LocaleMessages {
  return (
    options.locales[locale]?.messages ??
    options.locales[options.mainLocale]!.messages
  )
}

function langFor(
  options: ResolvedSynctrolThemeOptions,
  locale: LocaleKey,
): string {
  return (
    options.locales[locale]?.lang ??
    options.locales[options.mainLocale]!.lang
  )
}

function resolveGlobalRef(
  manifest: AssetManifest,
  ref: string | undefined,
): string | undefined {
  if (ref === undefined) return undefined
  return manifest.globalPublicPaths[ref] ?? ref
}

function resolveContentRef(
  manifest: AssetManifest,
  identity: string,
  ref: string | undefined,
): string | undefined {
  if (ref === undefined) return undefined
  const map = manifest.contentPublicPaths[identity] ?? {}
  const normalized = ref.startsWith('./') ? ref : `./${ref}`
  return map[ref] ?? map[normalized] ?? (ref.startsWith('/') ? ref : undefined)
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

export function buildPageDataForPage(
  input: BuildPageDataInput,
): SynctrolPageData {
  const {
    compiled,
    allPages,
    packages,
    compiledPackages,
    assetManifest,
    options,
    definitions,
  } = input
  const mainLocale = options.mainLocale
  const localeKeys = Object.keys(options.locales)
  const pageByIdentity = new Map(allPages.map((page) => [page.identity, page]))
  const pkg =
    compiled.packagePath === undefined
      ? undefined
      : packages.find((candidate) => candidate.dir === compiled.packagePath)
  const book =
    pkg === undefined
      ? undefined
      : compiledPackages.find((candidate) => candidate.dir === pkg.dir)?.book

  const releaseEntries: ReleaseEntry[] = sortByDateDesc(
    packages
      .filter(
        (candidate): candidate is RouteContentPackage & { slug: string } =>
          candidate.type === 'release' &&
          candidate.slug !== null &&
          pageByIdentity.has(`release:${candidate.slug}`),
      )
      .map((candidate) => ({
        pkg: candidate,
        page: pageByIdentity.get(`release:${candidate.slug}`)!,
        ...(() => {
          const foundBook = compiledPackages.find(
            (entry) => entry.dir === candidate.dir,
          )?.book
          return foundBook === undefined ? {} : { book: foundBook }
        })(),
      })),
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

  const identity = compiled.identity
  const contentAssets = assetManifest.contentPublicPaths[identity] ?? {}

  const artworkFor = (entry: ReleaseEntry): string | undefined =>
    resolveContentRef(assetManifest, entry.pkg.identity, entry.pkg.artwork) ??
    resolveGlobalRef(assetManifest, options.release.artworkPlaceholder)

  const releaseTitle = (
    entry: ReleaseEntry,
    locale: LocaleKey,
  ): string => {
    if (entry.book !== undefined) {
      return localeText(entry.book.title, locale, mainLocale)
    }
    return variant(entry.page, locale).title
  }

  const displayTitleForRelease = (
    pkgEntry: RouteContentPackage,
    entryBook: Book | undefined,
    locale: LocaleKey,
    fallback: string,
  ): string =>
    entryBook === undefined
      ? fallback
      : localeText(entryBook.title, locale, mainLocale)

  const tagArchiveHref = (tag: string): string | undefined =>
    pageByIdentity.get(`news-tag:${tag}` as CompiledPage['identity'])?.url
      .publicPath

  const tagViews = (pkgEntry: RouteContentPackage, locale: LocaleKey): NewsTagView[] =>
    pkgEntry.tags.map((key) => ({
      key,
      title: localeText(definitions.tags[key]!.title, locale, mainLocale),
      ...(tagArchiveHref(key) === undefined
        ? {}
        : { href: tagArchiveHref(key) }),
    }))

  const newsItemFor = (
    entry: NewsEntry,
    locale: LocaleKey,
  ): NewsItemView => {
    const pageVariant = variant(entry.page, locale)
    const lang = langFor(options, locale)
    const description =
      pageVariant.description === undefined
        ? undefined
        : truncate(pageVariant.description, lang)
    const cover = resolveContentRef(
      assetManifest,
      entry.pkg.identity,
      entry.pkg.cover,
    )
    return {
      identity: entry.page.identity,
      slug: entry.pkg.slug!,
      title: pageVariant.title,
      href: entry.page.url.publicPath,
      date: entry.pkg.date ?? '',
      ...(entry.pkg.updated === undefined ? {} : { updated: entry.pkg.updated }),
      ...(description === undefined ? {} : { description }),
      ...(cover === undefined ? {} : { cover }),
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
      ...(artworkFor(entry) === undefined
        ? {}
        : { artwork: artworkFor(entry) }),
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
    const compiledUnits = compileMarkdownToRenderUnits(markdown.body, {
      path: markdown.filePath,
    })
    const rewritten = rewriteRenderUnitAssets(compiledUnits, (ref) =>
      resolveContentRef(assetManifest, pkgEntry.identity, ref),
    )
    unitCache.set(key, rewritten)
    return rewritten
  }

  const releaseIndexPage = pageByIdentity.get('release-index')
  const newsIndexPage = pageByIdentity.get('news-index')

  const globalBackgroundSrc =
    resolveGlobalRef(assetManifest, options.background.src) ??
    options.background.src
  const globalBackgroundKind =
    detectMediaKind(options.background.src) ?? 'image'
  const globalBackground: SynctrolPageData['globalBackground'] = {
    src: globalBackgroundSrc,
    kind: globalBackgroundKind,
    ...(options.background.credits === undefined
      ? {}
      : { credits: options.background.credits }),
  }
  const brandLogo =
    resolveGlobalRef(assetManifest, options.brand.logo) ?? options.brand.logo
  const brandMobileLogo =
    resolveGlobalRef(assetManifest, options.brand.mobileLogo) ??
    options.brand.mobileLogo
  const brandText =
    resolveGlobalRef(assetManifest, options.brand.textBrand) ??
    options.brand.textBrand

  let effectivePalette: Palette4 = copyPalette(options.palette)
  let effectiveBackground: SynctrolPageData['background'] = {
    ...globalBackground,
  }
  let albumData: AlbumPageData | undefined

  if (pkg !== undefined && compiled.contentType === 'release') {
    const palette = pkg.palette ?? options.palette
    effectivePalette = copyPalette(palette)
    const artworkPublic = resolveContentRef(
      assetManifest,
      pkg.identity,
      pkg.artwork,
    )
    const coverPublic = resolveContentRef(assetManifest, pkg.identity, pkg.cover)
    const logoPublic = resolveContentRef(assetManifest, pkg.identity, pkg.logo)
    const backdropRef = pkg.backdrop ?? pkg.artwork
    const backdropPublic = resolveContentRef(
      assetManifest,
      pkg.identity,
      backdropRef,
    )
    let backdrop: MediaRef | undefined
    if (backdropRef !== undefined && backdropPublic !== undefined) {
      const kind = detectMediaKind(backdropRef) ?? detectMediaKind(backdropPublic)
      if (kind !== null) backdrop = { src: backdropPublic, kind }
    }
    if (backdrop !== undefined) {
      effectiveBackground = {
        src: backdrop.src,
        kind: backdrop.kind,
      }
    }

    albumData = {
      date: pkg.date ?? '',
      palette: copyPalette(palette),
      ...(artworkPublic === undefined ? {} : { artwork: artworkPublic }),
      ...(coverPublic === undefined ? {} : { cover: coverPublic }),
      ...(backdrop === undefined ? {} : { backdrop }),
      ...(logoPublic === undefined ? {} : { logo: logoPublic }),
      ...(pkg.hint === undefined ? {} : { hint: pkg.hint }),
      ...(book === undefined ? {} : { bookType: book.type }),
    }
  }

  const buildView = (locale: LocaleKey): LocalizedPageViewModel => {
    const messages = messagesFor(options, locale)
    const pageVariant = variant(compiled, locale)

    if (compiled.contentType === 'home') {
      const latestEntry = releaseEntries[0]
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
          ...(artworkFor(latestEntry) === undefined
            ? {}
            : { artwork: artworkFor(latestEntry) }),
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
        const sourceArtwork = artworkFor(source)
        releaseTiles.push({
          identity: 'all-releases',
          title: messages.allReleases,
          href: allReleasesHref,
          ...(sourceArtwork === undefined ? {} : { artwork: sourceArtwork }),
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
      const collectionTitle = localeText(
        options.seo.collections.release.title,
        locale,
        mainLocale,
      )
      const tiles: ReleaseTileView[] = []
      for (const itemIdentity of collection.itemIdentities) {
        const entry = releaseEntries.find(
          (candidate) => candidate.page.identity === itemIdentity,
        )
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
      const artworkPublic = resolveContentRef(
        assetManifest,
        pkgEntry.identity,
        pkgEntry.artwork,
      )
      const coverPublic = resolveContentRef(
        assetManifest,
        pkgEntry.identity,
        pkgEntry.cover,
      )
      const logoPublic = resolveContentRef(
        assetManifest,
        pkgEntry.identity,
        pkgEntry.logo,
      )
      const backdropRef = pkgEntry.backdrop ?? pkgEntry.artwork
      const backdropPublic = resolveContentRef(
        assetManifest,
        pkgEntry.identity,
        backdropRef,
      )
      let backdrop: MediaRef | undefined
      if (backdropRef !== undefined && backdropPublic !== undefined) {
        const kind =
          detectMediaKind(backdropRef) ?? detectMediaKind(backdropPublic)
        if (kind !== null) backdrop = { src: backdropPublic, kind }
      }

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
              covers: (item.covers ?? []).flatMap((ref) => {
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
          displayTitleForRelease(
            pkgEntry,
            book,
            locale,
            variant(compiled, locale).title,
          ),
        ...(hint === undefined ? {} : { hint }),
        ...(logoPublic === undefined ? {} : { logo: logoPublic }),
        ...(artworkPublic === undefined ? {} : { artwork: artworkPublic }),
        ...(coverPublic === undefined ? {} : { cover: coverPublic }),
        ...(backdrop === undefined ? {} : { backdrop }),
        ...(bookView === undefined ? {} : { book: bookView }),
        showDraftBadge: Boolean(options.showDrafts && pageVariant.isDraft),
        draftLabel: messages.draft,
      }
      return view
    }

    if (compiled.contentType === 'news-collection') {
      const collection = compiled.collection!
      const identityString = String(compiled.identity)
      const allItems = newsEntries.map((entry) => newsItemFor(entry, locale))
      const description = localeText(
        options.seo.collections.news.description,
        locale,
        mainLocale,
      )
      const baseTitle = localeText(
        options.seo.collections.news.title,
        locale,
        mainLocale,
      )

      if (identityString === 'news-tags-index') {
        const tags: NewsTagCountView[] = Object.keys(definitions.tags).map(
          (key) => ({
            key,
            title: localeText(definitions.tags[key]!.title, locale, mainLocale),
            count: newsEntries.filter((entry) => entry.pkg.tags.includes(key))
              .length,
            ...(tagArchiveHref(key) === undefined
              ? {}
              : { href: tagArchiveHref(key) }),
          }),
        )
        const view: NewsCollectionView = {
          kind: 'news-tags-index',
          heading: baseTitle,
          description,
          items: [],
          tags,
          pagination: null,
        }
        return view
      }

      const items = collection.itemIdentities.flatMap((itemIdentity) => {
        const found = allItems.find((item) => item.identity === itemIdentity)
        return found === undefined ? [] : [found]
      })

      const isTag = identityString.startsWith('news-tag:')
      let heading = baseTitle
      if (collection.page > 1) {
        heading = formatMessage(messages.paginatedTitle, {
          title: baseTitle,
          page: collection.page,
        })
      }
      if (isTag && collection.tag !== undefined) {
        const tagTitle = localeText(
          definitions.tags[collection.tag]!.title,
          locale,
          mainLocale,
        )
        const archiveTitle = formatMessage(messages.tagArchiveTitle, {
          tag: tagTitle,
          title: baseTitle,
        })
        heading =
          collection.page <= 1
            ? archiveTitle
            : formatMessage(messages.paginatedTitle, {
                title: archiveTitle,
                page: collection.page,
              })
      }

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
      const entry = newsEntries.find((candidate) => candidate.pkg.dir === pkg?.dir)
      if (entry === undefined) {
        throw new Error(`Missing news package for ${String(compiled.identity)}`)
      }
      const item = newsItemFor(entry, locale)
      const view: NewsDetailView = {
        kind: 'news-detail',
        slug: item.slug,
        title: item.title,
        date: item.date,
        ...(item.updated === undefined ? {} : { updated: item.updated }),
        ...(item.cover === undefined ? {} : { cover: item.cover }),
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
    const view: PageDetailView = {
      kind: 'page-detail',
      slug: String(pkg?.slug ?? compiled.slug ?? ''),
      title: pageVariant.title,
      ...(pkg?.cover === undefined
        ? {}
        : (() => {
            const cover = resolveContentRef(
              assetManifest,
              pkg.identity,
              pkg.cover,
            )
            return cover === undefined ? {} : { cover }
          })()),
      isFallback: pageVariant.isFallback,
      isDraft: pageVariant.isDraft,
      ...(pageVariant.isFallback
        ? { translationUnavailableMessage: messages.translationUnavailable }
        : {}),
    }
    return view
  }

  const locales: Record<LocaleKey, LocalizedPageVariant> = {}
  for (const locale of localeKeys) {
    const pageVariant = variant(compiled, locale)
    const lang = langFor(options, locale)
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
      body,
      view: buildView(locale),
    }
  }

  let ogImage: string | undefined
  if (pkg !== undefined && pkg.type !== 'home' && pkg.cover !== undefined) {
    const cover = resolveContentRef(assetManifest, pkg.identity, pkg.cover)
    ogImage = coverAbsoluteUrl(options, cover)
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
    ...(albumData === undefined ? {} : { album: albumData }),
  }
}
