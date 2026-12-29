import type { CompiledSite } from '../compile-site-routes.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import type { CompiledPage } from '../../shared/route-types.js'
import { resolveMultilanguage } from '../../shared/multilanguage.js'
import type { LocaleKey } from '../../shared/types.js'
import type { PageSeo, SeoContentContext } from '../../shared/seo/types.js'
import { buildPageJsonLd } from './json-ld.js'
import { buildOpenGraph } from './open-graph.js'
import { resolveCanonicalUrl, resolveHreflang } from './resolve-alternates.js'
import { resolveOgImage } from './resolve-og-image.js'

export function buildPageSeo(
  page: CompiledPage,
  _pages: readonly CompiledPage[],
  options: ResolvedSynctrolThemeOptions,
  content: SeoContentContext,
  locale: LocaleKey = options.mainLocale,
): PageSeo {
  const variant =
    page.locales[locale] ?? page.locales[options.mainLocale]
  const title = variant?.title ?? page.title
  const description =
    variant?.description ??
    resolveMultilanguage(
      options.seo.description,
      locale,
      options.mainLocale,
    ).text
  const canonicalUrl = resolveCanonicalUrl(page)
  const lang =
    options.locales[locale]?.lang ??
    options.locales[options.mainLocale]!.lang
  const image = resolveOgImage(page, content.assets)
  const robots: PageSeo['robots'] =
    (variant?.noindex ?? page.noindex) ? 'noindex,follow' : 'index,follow'
  const hreflang = resolveHreflang(page, options)
  const openGraph = buildOpenGraph({
    contentType: page.contentType,
    title,
    description,
    canonicalUrl,
    image,
    lang,
  })
  const jsonLd = buildPageJsonLd(
    page,
    options,
    content,
    { title, description, canonicalUrl, image },
    locale,
  )
  return { title, description, canonicalUrl, lang, robots, openGraph, hreflang, jsonLd }
}

export function buildSiteSeo(
  site: CompiledSite,
  options: ResolvedSynctrolThemeOptions,
  content: SeoContentContext,
): Map<string, PageSeo> {
  const map = new Map<string, PageSeo>()
  for (const page of site.pages) {
    map.set(page.url.routePath, buildPageSeo(page, site.pages, options, content))
  }
  return map
}
