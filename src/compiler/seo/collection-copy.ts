import {
  resolveCollectionCopyForLocale,
  type CollectionCopy,
} from '../../shared/collection-copy.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import type { CompiledPage } from '../../shared/route-types.js'
import type { ContentDefinitions } from '../../shared/types.js'

export type { CollectionCopy }

function collectionKind(identity: string): 'release' | 'news' | null {
  if (identity === 'release-index' || identity.startsWith('release-page:')) {
    return 'release'
  }
  if (
    identity === 'news-index' ||
    identity === 'news-tags-index' ||
    identity.startsWith('news-page:') ||
    identity.startsWith('news-tag:')
  ) {
    return 'news'
  }
  return null
}

export function resolveCollectionCopy(
  page: CompiledPage,
  options: ResolvedSynctrolThemeOptions,
  definitions: ContentDefinitions,
): CollectionCopy | null {
  const kind = collectionKind(String(page.identity))
  if (kind === null) return null

  return resolveCollectionCopyForLocale({
    kind,
    page: page.collection?.page ?? 1,
    ...(page.collection?.tag === undefined
      ? {}
      : { tag: page.collection.tag }),
    locale: options.mainLocale,
    options,
    definitions,
  })
}
