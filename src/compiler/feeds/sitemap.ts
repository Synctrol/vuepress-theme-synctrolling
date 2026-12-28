import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import type { CompiledPage } from '../../shared/route-types.js'
import type { LocaleKey } from '../../shared/types.js'

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

export function sitemapOutputPath(base: string): { routePath: string; outputPath: string; publicPath: string } {
  const routePath = '/sitemap.xml'
  return { routePath, outputPath: 'sitemap.xml', publicPath: joinPublicPath(normalizeBase(base), routePath) }
}

export function localeSitemapOutputPath(
  locale: LocaleKey,
  base: string,
): { routePath: string; outputPath: string; publicPath: string } {
  const routePath = `/sitemap.${locale}.xml`
  return {
    routePath,
    outputPath: `sitemap.${locale}.xml`,
    publicPath: joinPublicPath(normalizeBase(base), routePath),
  }
}

export function selectSitemapUrls(
  pages: readonly CompiledPage[],
  locale?: LocaleKey,
): string[] {
  return pages
    .filter((page) => {
      if (page.isDraft) return false
      if (locale === undefined) return true
      const variant = page.locales[locale]
      return variant !== undefined && !variant.isDraft
    })
    .map((page) => page.url.absoluteUrl)
    .sort()
}

export function generateSitemapXml(urls: readonly string[]): string {
  const body = urls.map((loc) => `  <url>\n    <loc>${escapeXml(loc)}</loc>\n  </url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
}

export function generateSitemapIndexXml(locators: readonly string[]): string {
  const body = locators
    .map((loc) => `  <sitemap>\n    <loc>${escapeXml(loc)}</loc>\n  </sitemap>`)
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`
}
