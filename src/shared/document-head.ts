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

const MULTI_VALUE_META_PROPERTIES = new Set([
  'og:locale:alternate',
  'article:tag',
])

function headEntryIdentifier(entry: HeadConfigEntry): string | null {
  const [tag, attrs, content] = entry
  if (tag === 'title' || tag === 'base') return tag
  if (!['link', 'meta', 'script', 'style', 'noscript', 'template'].includes(tag)) {
    return null
  }
  if (tag === 'meta') {
    if (attrs.name !== undefined) {
      return `meta.name.${String(attrs.name).toLowerCase()}`
    }
    if (attrs.property !== undefined) {
      const property = String(attrs.property).toLowerCase()
      if (MULTI_VALUE_META_PROPERTIES.has(property)) {
        const value = attrs.content ?? content ?? ''
        return `meta.property.${property}.${JSON.stringify(value)}`
      }
      return `meta.property.${property}`
    }
  }
  if (tag === 'link') {
    const rel =
      typeof attrs.rel === 'string' ? attrs.rel.toLowerCase() : undefined
    if (rel === 'canonical') return 'link.rel.canonical'
    if (rel === 'alternate' && attrs.hreflang !== undefined) {
      return `link.rel.alternate.${String(attrs.hreflang).toLowerCase()}`
    }
  }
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

function sanitizeHeadEntries(value: unknown): HeadConfigEntry[] {
  if (!Array.isArray(value)) return []
  const entries: HeadConfigEntry[] = []
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length < 2) continue
    if (typeof entry[0] !== 'string') continue
    const rawAttrs = entry[1]
    const attrs: Record<string, string | boolean> = {}
    if (typeof rawAttrs === 'object' && rawAttrs !== null) {
      for (const [key, attrValue] of Object.entries(rawAttrs)) {
        if (typeof attrValue === 'string' || typeof attrValue === 'boolean') {
          attrs[key] = attrValue
        }
      }
    }
    if (entry.length >= 3 && typeof entry[2] === 'string') {
      entries.push([entry[0], attrs, entry[2]])
    } else {
      entries.push([entry[0], attrs])
    }
  }
  return entries
}

function stripSeoHeadForNotFound(
  entries: readonly HeadConfigEntry[],
): HeadConfigEntry[] {
  return entries.filter(([tag, attrs]) => {
    if (tag === 'title' || tag === 'base') return false
    if (tag === 'meta') {
      const name =
        typeof attrs.name === 'string' ? attrs.name.toLowerCase() : ''
      if (name === 'description' || name === 'robots') return false
      if (name.startsWith('twitter:')) return false
      const property =
        typeof attrs.property === 'string' ? attrs.property.toLowerCase() : ''
      if (property.startsWith('og:')) return false
    }
    if (tag === 'link') {
      const rel = typeof attrs.rel === 'string' ? attrs.rel.toLowerCase() : ''
      if (rel === 'canonical') return false
      if (rel === 'alternate' && attrs.hreflang !== undefined) return false
    }
    if (
      tag === 'script' &&
      typeof attrs.type === 'string' &&
      attrs.type.toLowerCase() === 'application/ld+json'
    ) {
      return false
    }
    return true
  })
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
  siteHead?: unknown
  pageHead?: unknown
}): HeadConfigEntry[] {
  const {
    data,
    locale,
    theme,
    siteHead = [],
    pageHead = [],
  } = input
  const safeSiteHead = sanitizeHeadEntries(siteHead)
  const safePageHead = sanitizeHeadEntries(pageHead)
  if (data === undefined) {
    const title =
      theme?.locales[locale]?.messages.notFoundTitle ??
      theme?.locales[theme.mainLocale]?.messages.notFoundTitle ??
      ''
    const entries: HeadConfigEntry[] = [
      ...FIXED_DARK_HEAD,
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
    entries.push(
      ...stripSeoHeadForNotFound(safePageHead),
      ...stripSeoHeadForNotFound(safeSiteHead),
    )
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
    ...safePageHead,
    ...safeSiteHead,
  ]
  return dedupeHeadEntries(entries)
}
