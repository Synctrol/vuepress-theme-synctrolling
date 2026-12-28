import { formatMessage } from '../shared/format-message.js'
import { resolveMultilanguage } from '../shared/multilanguage.js'
import type { ResolvedSynctrolThemeOptions } from '../shared/options.js'
import type {
  CompiledPage,
  CompiledPageLocale,
  ContentIdentity,
  GeneratedCollectionIdentity,
} from '../shared/route-types.js'
import type {
  ContentDefinitions,
  LocaleKey,
  RouteContentPackage,
} from '../shared/types.js'
import { encodeRouteSegment } from './path-suffix.js'
import { buildUrlLayers } from './url-layers.js'

export interface CollectionCompileInput {
  detailPages: readonly CompiledPage[]
  packages: readonly RouteContentPackage[]
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
  base: string
  localeKeys: readonly LocaleKey[]
}

type CollectionContentType = 'release-collection' | 'news-collection'

function compareText(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

function sortPackages(
  packages: readonly RouteContentPackage[],
): RouteContentPackage[] {
  return [...packages].sort((left, right) => {
    const byDate = compareText(right.date ?? '', left.date ?? '')
    if (byDate !== 0) return byDate
    return compareText(left.slug ?? '', right.slug ?? '')
  })
}

function chunk(
  identities: readonly ContentIdentity[],
  pagination: number | false,
): ContentIdentity[][] {
  if (pagination === false || identities.length === 0) return [[...identities]]

  const chunks: ContentIdentity[][] = []
  for (let index = 0; index < identities.length; index += pagination) {
    chunks.push(identities.slice(index, index + pagination))
  }
  return chunks
}

function localeMessages(
  options: ResolvedSynctrolThemeOptions,
  locale: LocaleKey,
) {
  return (
    options.locales[locale]?.messages ??
    options.locales[options.mainLocale]!.messages
  )
}

function localizedVariants(args: {
  kind: 'release' | 'news' | 'news-tags' | 'news-tag'
  page: number
  tag?: string
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
  localeKeys: readonly LocaleKey[]
}): Record<LocaleKey, CompiledPageLocale> {
  const { options, localeKeys } = args
  const variants: Record<LocaleKey, CompiledPageLocale> = {}

  for (const locale of localeKeys) {
    const messages = localeMessages(options, locale)
    const copyBlock =
      args.kind === 'release'
        ? options.seo.collections.release
        : options.seo.collections.news
    const baseTitle = resolveMultilanguage(
      copyBlock.title,
      locale,
      options.mainLocale,
    ).text
    const description = resolveMultilanguage(
      copyBlock.description,
      locale,
      options.mainLocale,
    ).text

    let title = baseTitle
    if (args.kind === 'news-tag' && args.tag !== undefined) {
      const tagDef = args.definitions.tags[args.tag]
      if (tagDef === undefined) {
        throw new Error(`Unknown tag in collection page: ${args.tag}`)
      }
      const tagTitle = resolveMultilanguage(
        tagDef.title,
        locale,
        options.mainLocale,
      ).text
      const archiveTitle = formatMessage(messages.tagArchiveTitle, {
        tag: tagTitle,
        title: baseTitle,
      })
      title =
        args.page <= 1
          ? archiveTitle
          : formatMessage(messages.paginatedTitle, {
              title: archiveTitle,
              page: args.page,
            })
    } else if (args.page > 1) {
      title = formatMessage(messages.paginatedTitle, {
        title: baseTitle,
        page: args.page,
      })
    }

    variants[locale] = {
      title,
      description,
      isFallback: false,
      isDraft: false,
      noindex: false,
      bodyLocale: locale,
    }
  }

  return variants
}

function collectionPage(args: {
  identity: GeneratedCollectionIdentity
  contentType: CollectionContentType
  pathSuffix: string
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
  base: string
  localeKeys: readonly LocaleKey[]
  page: number
  pageCount: number
  itemIdentities: ContentIdentity[]
  tag?: string
}): CompiledPage {
  const kind =
    args.contentType === 'release-collection'
      ? 'release'
      : args.identity === 'news-tags-index'
        ? 'news-tags'
        : args.tag !== undefined
          ? 'news-tag'
          : 'news'
  const locales = localizedVariants({
    kind,
    page: args.page,
    ...(args.tag === undefined ? {} : { tag: args.tag }),
    options: args.options,
    definitions: args.definitions,
    localeKeys: args.localeKeys,
  })
  const main = locales[args.options.mainLocale]!

  const page: CompiledPage = {
    identity: args.identity,
    contentType: args.contentType,
    url: buildUrlLayers({
      pathSuffix: args.pathSuffix,
      base: args.base,
      siteUrl: args.options.siteUrl,
    }),
    isDraft: false,
    noindex: false,
    title: main.title,
    locales,
    collection: {
      page: args.page,
      pageCount: args.pageCount,
      itemIdentities: args.itemIdentities,
    },
  }
  if (main.description !== undefined) page.description = main.description
  if (args.tag !== undefined) page.collection!.tag = args.tag
  return page
}

function emitPaged(args: {
  identities: ContentIdentity[]
  pagination: number | false
  indexIdentity: GeneratedCollectionIdentity
  pageIdentity: (page: number) => GeneratedCollectionIdentity
  indexSuffix: string
  pageSuffix: (page: number) => string
  contentType: CollectionContentType
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
  base: string
  localeKeys: readonly LocaleKey[]
  tag?: string
}): CompiledPage[] {
  const chunks = chunk(args.identities, args.pagination)
  const pageCount = chunks.length
  const pages: CompiledPage[] = [
    collectionPage({
      identity: args.indexIdentity,
      contentType: args.contentType,
      pathSuffix: args.indexSuffix,
      options: args.options,
      definitions: args.definitions,
      base: args.base,
      localeKeys: args.localeKeys,
      page: 1,
      pageCount,
      itemIdentities: chunks[0] ?? [],
      ...(args.tag === undefined ? {} : { tag: args.tag }),
    }),
  ]

  for (let page = 2; page <= pageCount; page += 1) {
    pages.push(
      collectionPage({
        identity: args.pageIdentity(page),
        contentType: args.contentType,
        pathSuffix: args.pageSuffix(page),
        options: args.options,
        definitions: args.definitions,
        base: args.base,
        localeKeys: args.localeKeys,
        page,
        pageCount,
        itemIdentities: chunks[page - 1] ?? [],
        ...(args.tag === undefined ? {} : { tag: args.tag }),
      }),
    )
  }

  return pages
}

export function compileCollectionRoutes(
  input: CollectionCompileInput,
): CompiledPage[] {
  const { options, definitions, base, localeKeys } = input
  const releaseSegment = encodeRouteSegment(
    options.release.urlSegment,
    'options.release.urlSegment',
  )
  const newsSegment = encodeRouteSegment(
    options.news.urlSegment,
    'options.news.urlSegment',
  )
  const tagsSegment = encodeRouteSegment(
    options.news.tags.urlSegment,
    'options.news.tags.urlSegment',
  )

  const releases = sortPackages(
    input.packages.filter((pkg) => pkg.type === 'release'),
  )
  const news = sortPackages(
    input.packages.filter((pkg) => pkg.type === 'news'),
  )
  const visible = new Set(
    input.detailPages.map((page) => page.identity as string),
  )
  const pages: CompiledPage[] = []

  if (options.release.index.enabled) {
    const identities = releases
      .map((pkg) => `release:${pkg.slug}` as ContentIdentity)
      .filter((identity) => visible.has(identity))

    pages.push(
      ...emitPaged({
        identities,
        pagination: options.release.index.pagination,
        indexIdentity: 'release-index',
        pageIdentity: (page) => `release-page:${page}`,
        indexSuffix: `/${releaseSegment}/`,
        pageSuffix: (page) => `/${releaseSegment}/page/${page}/`,
        contentType: 'release-collection',
        options,
        definitions,
        base,
        localeKeys,
      }),
    )
  }

  const visibleNews = news.filter((pkg) => visible.has(`news:${pkg.slug}`))

  if (options.news.index.enabled) {
    pages.push(
      ...emitPaged({
        identities: visibleNews.map(
          (pkg) => `news:${pkg.slug}` as ContentIdentity,
        ),
        pagination: options.news.index.pagination,
        indexIdentity: 'news-index',
        pageIdentity: (page) => `news-page:${page}`,
        indexSuffix: `/${newsSegment}/`,
        pageSuffix: (page) => `/${newsSegment}/page/${page}/`,
        contentType: 'news-collection',
        options,
        definitions,
        base,
        localeKeys,
      }),
    )
  }

  if (options.news.tags.index.enabled) {
    pages.push(
      collectionPage({
        identity: 'news-tags-index',
        contentType: 'news-collection',
        pathSuffix: `/${newsSegment}/${tagsSegment}/`,
        options,
        definitions,
        base,
        localeKeys,
        page: 1,
        pageCount: 1,
        itemIdentities: [],
      }),
    )
  }

  for (const tag of Object.keys(definitions.tags)) {
    const identities = visibleNews
      .filter((pkg) => pkg.tags.includes(tag))
      .map((pkg) => `news:${pkg.slug}` as ContentIdentity)
    if (identities.length === 0) continue

    const encoded = encodeRouteSegment(tag, 'tag')
    pages.push(
      ...emitPaged({
        identities,
        pagination: options.news.index.pagination,
        indexIdentity: `news-tag:${tag}`,
        pageIdentity: (page) => `news-tag:${tag}:page:${page}`,
        indexSuffix: `/${newsSegment}/${tagsSegment}/${encoded}/`,
        pageSuffix: (page) =>
          `/${newsSegment}/${tagsSegment}/${encoded}/page/${page}/`,
        contentType: 'news-collection',
        options,
        definitions,
        base,
        localeKeys,
        tag,
      }),
    )
  }

  return pages
}
