import { resolveMultilanguage } from '../../shared/multilanguage.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import { joinPublicPath, normalizeBase } from '../../shared/route-path.js'
import type { CompiledPage } from '../../shared/route-types.js'
import type { RssItem, SeoContentContext } from '../../shared/seo/types.js'
import type { LocaleKey } from '../../shared/types.js'

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

export function calendarDateToRfc1123(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year!, month! - 1, day!, 0, 0, 0)).toUTCString()
}

export function rssOutputPath(locale: LocaleKey, base: string): { routePath: string; outputPath: string; publicPath: string } {
  const routePath = `/rss.${locale}.xml`
  return { routePath, outputPath: `rss.${locale}.xml`, publicPath: joinPublicPath(normalizeBase(base), routePath) }
}

export function selectRssItems(
  pages: readonly CompiledPage[],
  locale: LocaleKey,
  options: ResolvedSynctrolThemeOptions,
  content: SeoContentContext,
): RssItem[] {
  const fallbackDescription = resolveMultilanguage(
    options.seo.description,
    locale,
    options.mainLocale,
  ).text
  return pages
    .filter((page) => (page.contentType === 'news' || page.contentType === 'release') && !page.isDraft && page.packagePath)
    .flatMap((page) => {
      const variant = page.locales[locale]
      if (variant === undefined || variant.isDraft || variant.isFallback) return []
      return [{ page, variant }]
    })
    .sort((left, right) => {
      const da = content.dateByPackagePath.get(left.page.packagePath!) ?? ''
      const db = content.dateByPackagePath.get(right.page.packagePath!) ?? ''
      if (da !== db) return db < da ? -1 : 1
      const ai = String(left.page.identity)
      const bi = String(right.page.identity)
      return ai < bi ? -1 : ai > bi ? 1 : 0
    })
    .map(({ page, variant }) => {
      const date = content.dateByPackagePath.get(page.packagePath!)
      if (!date) throw new Error(`Missing date for RSS item ${page.packagePath}`)
      return {
        title: variant.title,
        description: variant.description ?? fallbackDescription,
        link: page.url.absoluteUrl,
        guid: page.url.absoluteUrl,
        pubDate: calendarDateToRfc1123(date),
      }
    })
}

export function generateLocaleRssXml(input: { locale: LocaleKey; options: ResolvedSynctrolThemeOptions; channelLink: string; items: readonly RssItem[] }): string {
  const title = resolveMultilanguage(input.options.seo.name, input.locale, input.options.mainLocale).text
  const description = resolveMultilanguage(input.options.seo.description, input.locale, input.options.mainLocale).text
  const itemXml = input.items.map((item) => `    <item>\n      <title>${escapeXml(item.title)}</title>\n      <link>${escapeXml(item.link)}</link>\n      <guid>${escapeXml(item.guid)}</guid>\n      <pubDate>${escapeXml(item.pubDate)}</pubDate>\n      <description>${escapeXml(item.description)}</description>\n    </item>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>${escapeXml(title)}</title>\n    <link>${escapeXml(input.channelLink)}</link>\n    <description>${escapeXml(description)}</description>\n    <language>${escapeXml(input.options.locales[input.locale]!.lang)}</language>\n${itemXml}\n  </channel>\n</rss>\n`
}
