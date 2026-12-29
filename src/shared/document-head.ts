import type { ClientSynctrolThemeOptions } from './client-options.js'
import { paletteInlineCss } from './palette.js'
import type { SynctrolPageData } from './page-data.js'
import type { HeadTag } from './seo/types.js'
import type { LocaleKey } from './types.js'

export type HeadConfigEntry =
  | [string, Record<string, string | boolean>]
  | [string, Record<string, string | boolean>, string]

export function headTagsToEntries(
  tags: readonly HeadTag[],
): HeadConfigEntry[] {
  return tags.map((tag) =>
    tag.text === undefined
      ? [tag.tag, tag.attrs ?? {}]
      : [tag.tag, tag.attrs ?? {}, tag.text],
  )
}

function headEntryIdentifier(entry: HeadConfigEntry): string | null {
  const [tag, attrs, content] = entry
  if (tag === 'title' || tag === 'base') return tag
  if (!['link', 'meta', 'script', 'style', 'noscript', 'template'].includes(tag)) {
    return null
  }
  if (tag === 'meta' && attrs.name) return `meta.${String(attrs.name)}`
  if (tag === 'template' && attrs.id) return `template.${String(attrs.id)}`
  return JSON.stringify([
    tag,
    Object.entries(attrs)
      .map(([key, value]) =>
        typeof value === 'boolean' ? (value ? [key, ''] : null) : [key, value],
      )
      .filter((item) => item !== null)
      .sort(([left], [right]) => String(left).localeCompare(String(right))),
    content ?? '',
  ])
}

export function dedupeHeadEntries(
  entries: readonly HeadConfigEntry[],
): HeadConfigEntry[] {
  const seen = new Set<string>()
  const result: HeadConfigEntry[] = []
  for (const entry of entries) {
    const identifier = headEntryIdentifier(entry)
    if (identifier === null) {
      result.push(entry)
      continue
    }
    if (seen.has(identifier)) continue
    seen.add(identifier)
    result.push(entry)
  }
  return result
}

const FIXED_DARK_HEAD: HeadConfigEntry[] = [
  ['meta', { name: 'color-scheme', content: 'light dark' }],
  ['script', {}, "document.documentElement.dataset.theme='dark';"],
]

export function buildSynctrolHeadConfig(input: {
  data: SynctrolPageData | undefined
  locale: LocaleKey
  theme?: ClientSynctrolThemeOptions | undefined
  siteHead?: readonly HeadConfigEntry[] | undefined
}): HeadConfigEntry[] {
  const { data, locale, theme, siteHead = [] } = input
  if (data === undefined) {
    const title =
      theme?.locales[locale]?.messages.notFoundTitle ??
      theme?.locales[theme.mainLocale]?.messages.notFoundTitle ??
      ''
    const entries: HeadConfigEntry[] = [
      ...FIXED_DARK_HEAD,
      ...siteHead,
      ['title', {}, title],
      ['meta', { name: 'description', content: '' }],
      ['meta', { name: 'robots', content: 'noindex,follow' }],
    ]
    if (theme !== undefined) {
      entries.push([
        'style',
        { 'data-synctrol-palette': 'true' },
        `:root{${paletteInlineCss(theme.palette)}}`,
      ])
    }
    return dedupeHeadEntries(entries)
  }
  const variant =
    data.locales[locale] ??
    data.locales[data.mainLocale] ??
    Object.values(data.locales)[0]
  const entries: HeadConfigEntry[] = [
    ...FIXED_DARK_HEAD,
    ...headTagsToEntries(variant?.head ?? []),
    [
      'style',
      { 'data-synctrol-palette': 'true' },
      `:root{${paletteInlineCss(data.palette)}}`,
    ],
    ...siteHead,
  ]
  return dedupeHeadEntries(entries)
}
