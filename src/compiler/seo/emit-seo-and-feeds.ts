import type { CompiledSite } from '../compile-site-routes.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import type { HeadTag, PageSeo, SeoContentContext } from '../../shared/seo/types.js'
import { generateLocaleRssXml, rssOutputPath, selectRssItems } from '../feeds/rss.js'
import {
  generateSitemapIndexXml,
  generateSitemapXml,
  localeSitemapOutputPath,
  selectSitemapUrls,
  sitemapOutputPath,
} from '../feeds/sitemap.js'
import { buildSiteSeo } from './build-page-seo.js'
import { serializeHeadTags } from './serialize-head.js'

export interface FeedFileToWrite {
  outputPath: string
  publicPath: string
  contents: string
}

export interface EmitSeoAndFeedsResult {
  pageSeo: Map<string, PageSeo>
  headTagsByRoute: Map<string, HeadTag[]>
  filesToWrite: FeedFileToWrite[]
}

export function emitSeoAndFeeds(input: {
  site: CompiledSite
  options: ResolvedSynctrolThemeOptions
  content: SeoContentContext
  base: string
}): EmitSeoAndFeedsResult {
  const pageSeo = buildSiteSeo(input.site, input.options, input.content)
  const headTagsByRoute = new Map([...pageSeo].map(([key, seo]) => [key, serializeHeadTags(seo)] as const))
  const filesToWrite: FeedFileToWrite[] = []
  const locales = Object.keys(input.options.locales)

  if (input.options.feeds.rss) {
    const home = input.site.pages.find((page) => page.identity === 'home')
    if (!home) throw new Error('Missing home page for locale RSS channel')
    for (const locale of locales) {
      const paths = rssOutputPath(locale, input.base)
      filesToWrite.push({
        outputPath: paths.outputPath,
        publicPath: paths.publicPath,
        contents: generateLocaleRssXml({
          locale,
          options: input.options,
          channelLink: home.url.absoluteUrl,
          items: selectRssItems(input.site.pages, locale, input.options, input.content),
        }),
      })
    }
  }

  if (input.options.feeds.sitemap) {
    const paths = sitemapOutputPath(input.base)
    const indexLocators: string[] = []
    for (const locale of locales) {
      const localePaths = localeSitemapOutputPath(locale, input.base)
      filesToWrite.push({
        outputPath: localePaths.outputPath,
        publicPath: localePaths.publicPath,
        contents: generateSitemapXml(selectSitemapUrls(input.site.pages, locale)),
      })
      indexLocators.push(`${input.options.siteUrl}${localePaths.publicPath}`)
    }
    filesToWrite.push({
      outputPath: paths.outputPath,
      publicPath: paths.publicPath,
      contents: generateSitemapIndexXml(indexLocators),
    })
  }

  return { pageSeo, headTagsByRoute, filesToWrite }
}
