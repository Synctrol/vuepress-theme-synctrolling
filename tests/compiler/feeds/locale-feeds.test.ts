import { describe, expect, it } from 'vitest'
import {
  generateSitemapIndexXml,
  generateSitemapXml,
  localeSitemapOutputPath,
  selectSitemapUrls,
  sitemapOutputPath,
} from '../../../src/compiler/feeds/sitemap'
import {
  generateLocaleRssXml,
  rssOutputPath,
} from '../../../src/compiler/feeds/rss'
import { resolveThemeOptions } from '../../../src/shared/options'

const options = resolveThemeOptions({
  siteUrl: 'https://example.com',
  mainLocale: 'zh',
  locales: {
    zh: { lang: 'zh-CN', label: '中文' },
    en: { lang: 'en-US', label: 'English' },
  },
  palette: {
    base: '#001F42',
    surface: '#00345D',
    accent: '#79A1C0',
    highlight: '#D0DEE8',
  },
  brand: { logo: './l.png', mobileLogo: './m.png', textBrand: './t.png' },
  background: { src: './bg.mp4' },
  seo: {
    name: { zh: '示例', en: 'Example' },
    description: { zh: '描述', en: 'Description' },
    defaultImage: './s.png',
    organization: { name: 'Example', logo: './l.png' },
    collections: {
      release: {
        title: { zh: '作品', en: 'Releases' },
        description: { zh: '作品', en: 'Releases' },
      },
      news: {
        title: { zh: '新闻', en: 'News' },
        description: { zh: '新闻', en: 'News' },
      },
    },
  },
})

describe('locale sitemap and RSS outputs', () => {
  it('uses sitemap index plus per-locale sitemap files', () => {
    expect(sitemapOutputPath('/docs/')).toMatchObject({
      outputPath: 'sitemap.xml',
      publicPath: '/docs/sitemap.xml',
    })
    expect(localeSitemapOutputPath('zh', '/docs/')).toMatchObject({
      outputPath: 'sitemap.zh.xml',
      publicPath: '/docs/sitemap.zh.xml',
    })
    expect(localeSitemapOutputPath('en', '/docs/')).toMatchObject({
      outputPath: 'sitemap.en.xml',
    })
    const index = generateSitemapIndexXml([
      'https://example.com/sitemap.zh.xml',
      'https://example.com/sitemap.en.xml',
    ])
    expect(index).toContain('<sitemapindex')
    expect(index).toContain('https://example.com/sitemap.en.xml')
    expect(generateSitemapXml(['https://example.com/'])).toContain(
      '<loc>https://example.com/</loc>',
    )
  })

  it('excludes drafts from the shared URL list per locale', () => {
    const page = {
      identity: 'release:demo',
      contentType: 'release',
      url: {
        routePath: '/releases/demo/',
        outputPath: 'releases/demo/index.html',
        publicPath: '/releases/demo/',
        absoluteUrl: 'https://example.com/releases/demo/',
      },
      isDraft: false,
      noindex: false,
      title: 'Demo',
      locales: {
        zh: {
          title: 'Demo',
          isFallback: false,
          isDraft: false,
          noindex: false,
          bodyLocale: 'zh',
        },
        en: {
          title: 'Demo',
          isFallback: true,
          isDraft: false,
          noindex: true,
          bodyLocale: 'zh',
        },
      },
    } as const
    expect(selectSitemapUrls([page as never])).toEqual([
      'https://example.com/releases/demo/',
    ])
    expect(selectSitemapUrls([page as never], 'en')).toEqual([
      'https://example.com/releases/demo/',
    ])
    const draft = {
      ...page,
      isDraft: true,
      locales: {
        zh: { ...page.locales.zh, isDraft: true },
        en: { ...page.locales.en, isDraft: true },
      },
    }
    expect(selectSitemapUrls([draft as never])).toEqual([])
    expect(selectSitemapUrls([draft as never], 'zh')).toEqual([])
  })

  it('uses rss.{locale}.xml and includes the locale language', () => {
    expect(rssOutputPath('zh', '/')).toMatchObject({
      outputPath: 'rss.zh.xml',
      publicPath: '/rss.zh.xml',
    })
    const xml = generateLocaleRssXml({
      locale: 'en',
      options,
      channelLink: 'https://example.com/',
      items: [
        {
          title: 'Hello & <World>',
          description: 'Desc',
          link: 'https://example.com/article/hello/',
          guid: 'https://example.com/article/hello/',
          pubDate: 'Mon, 01 Jan 2026 00:00:00 GMT',
        },
      ],
    })
    expect(xml).toContain('<language>en-US</language>')
    expect(xml).toContain('<title>Hello &amp; &lt;World&gt;</title>')
  })
})
