import { formatMessage } from './format-message.js'
import { resolveMultilanguage } from './multilanguage.js'
import {
  resolveLocaleMessages,
  type ResolvedSynctrolThemeOptions,
} from './options.js'
import type {
  ContentDefinitions,
  LocaleKey,
  Multilanguage,
} from './types.js'

export interface CollectionCopy {
  title: string
  description: string
}

export interface CollectionCopyInput {
  kind: 'release' | 'news'
  page: number
  tag?: string
  locale: LocaleKey
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
}

function resolveCopy(
  value: Multilanguage,
  locale: LocaleKey,
  mainLocale: LocaleKey,
): string {
  return resolveMultilanguage(value, locale, mainLocale).text
}

/** Resolve the localized title and description for a collection page. */
export function resolveCollectionCopyForLocale(
  input: CollectionCopyInput,
): CollectionCopy {
  const { kind, page, tag, locale, options, definitions } = input
  const block = options.seo.collections[kind]
  const baseTitle = resolveCopy(block.title, locale, options.mainLocale)
  const description = resolveCopy(
    block.description,
    locale,
    options.mainLocale,
  )
  const messages = resolveLocaleMessages(options, locale)

  let title = baseTitle
  if (kind === 'news' && tag !== undefined) {
    const tagDef = definitions.tags[tag]
    if (tagDef === undefined) {
      throw new Error(`Unknown tag in collection page: ${tag}`)
    }
    const tagTitle = resolveCopy(tagDef.title, locale, options.mainLocale)
    const archiveTitle = formatMessage(messages.tagArchiveTitle, {
      tag: tagTitle,
      title: baseTitle,
    })
    title =
      page <= 1
        ? archiveTitle
        : formatMessage(messages.paginatedTitle, {
            title: archiveTitle,
            page,
          })
  } else if (page > 1) {
    title = formatMessage(messages.paginatedTitle, {
      title: baseTitle,
      page,
    })
  }

  return { title, description }
}
