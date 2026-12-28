import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import type { CompiledPage } from '../../shared/route-types.js'
import type { HreflangAlternate } from '../../shared/seo/types.js'

export function resolveLang(page: CompiledPage, options: ResolvedSynctrolThemeOptions): string {
  void page
  return options.locales[options.mainLocale]!.lang
}

export function resolveRobots(page: CompiledPage): 'index,follow' | 'noindex,follow' {
  return page.noindex ? 'noindex,follow' : 'index,follow'
}

export function resolveCanonicalUrl(page: CompiledPage): string {
  return page.url.absoluteUrl
}

export function resolveHreflang(
  page: CompiledPage,
  options: ResolvedSynctrolThemeOptions,
): HreflangAlternate[] {
  return Object.keys(options.locales)
    .filter((locale) => page.locales[locale] !== undefined)
    .map((locale) => ({
      hreflang: options.locales[locale]!.lang,
      href: page.url.absoluteUrl,
    }))
}
