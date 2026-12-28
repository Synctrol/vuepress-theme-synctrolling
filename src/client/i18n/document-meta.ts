import type { ClientSynctrolThemeOptions } from '../../shared/client-options.js'
import type { SynctrolPageData } from '../../shared/page-data.js'
import type { LocaleKey } from '../../shared/types.js'

function setMeta(
  selector: string,
  attributes: Record<string, string>,
  content: string | undefined,
): void {
  if (typeof document === 'undefined') return
  let element = document.head.querySelector<HTMLMetaElement>(selector)
  if (content === undefined) {
    element?.remove()
    return
  }
  if (element === null) {
    element = document.createElement('meta')
    document.head.appendChild(element)
  }
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value)
  }
  element.setAttribute('content', content)
}

function setCanonical(href: string | undefined): void {
  if (typeof document === 'undefined') return
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (href === undefined) {
    link?.remove()
    return
  }
  if (link === null) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

/** Keep document metadata synchronized with the active client-side locale. */
export function applyDocumentLocale(input: {
  theme: ClientSynctrolThemeOptions
  data: SynctrolPageData | undefined
  locale: LocaleKey
  titleFallback: string
}): void {
  if (typeof document === 'undefined') return
  const { theme, data, locale, titleFallback } = input
  const localeOption = theme.locales[locale] ?? theme.locales[theme.mainLocale]!
  const meta = data?.meta.locales[locale]
  const title = meta?.title ?? data?.meta.locales[theme.mainLocale]?.title ?? titleFallback
  const description = meta?.description
  document.documentElement.lang = localeOption.lang
  document.documentElement.dataset.theme = 'dark'
  document.title = title
  setMeta('meta[name="description"]', { name: 'description' }, description)
  setMeta('meta[property="og:title"]', { property: 'og:title' }, title)
  setMeta(
    'meta[property="og:description"]',
    { property: 'og:description' },
    description,
  )
  setMeta(
    'meta[property="og:locale"]',
    { property: 'og:locale' },
    localeOption.lang,
  )
  setCanonical(data?.meta.canonical)

  if (typeof document.head.querySelectorAll === 'function') {
    document.head
      .querySelectorAll('meta[property="og:locale:alternate"]')
      .forEach((element) => element.remove())
    for (const [key, option] of Object.entries(theme.locales)) {
      if (key === locale) continue
      const alternate = document.createElement('meta')
      alternate.setAttribute('property', 'og:locale:alternate')
      alternate.setAttribute('content', option.lang)
      document.head.appendChild(alternate)
    }
  }
}
