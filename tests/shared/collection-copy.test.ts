import { describe, expect, it } from 'vitest'
import { resolveCollectionCopyForLocale } from '../../src/shared/collection-copy'
import { resolveThemeOptions } from '../../src/shared/options'
import type { ContentDefinitions } from '../../src/shared/types'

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
    name: 'Example',
    description: 'Description',
    defaultImage: './s.png',
    organization: { name: 'Example', logo: './l.png' },
    collections: {
      release: {
        title: { zh: '作品', en: 'Releases' },
        description: { zh: '全部作品', en: 'All releases' },
      },
      news: {
        title: { zh: '新闻', en: 'News' },
        description: { zh: '全部新闻', en: 'All news' },
      },
    },
  },
})

const definitions: ContentDefinitions = {
  tags: {
    tour: {
      title: { zh: '巡演', en: 'Tour' },
    },
  },
}

describe('resolveCollectionCopyForLocale', () => {
  it('localizes base copy and paginates collection titles', () => {
    expect(
      resolveCollectionCopyForLocale({
        kind: 'release',
        page: 1,
        locale: 'en',
        options,
        definitions,
      }),
    ).toEqual({ title: 'Releases', description: 'All releases' })

    expect(
      resolveCollectionCopyForLocale({
        kind: 'news',
        page: 2,
        locale: 'en',
        options,
        definitions,
      }),
    ).toEqual({ title: 'News · Page 2', description: 'All news' })
  })

  it('builds localized tag archive and paginated tag titles', () => {
    expect(
      resolveCollectionCopyForLocale({
        kind: 'news',
        page: 1,
        tag: 'tour',
        locale: 'en',
        options,
        definitions,
      }).title,
    ).toBe('Tour · News')

    expect(
      resolveCollectionCopyForLocale({
        kind: 'news',
        page: 3,
        tag: 'tour',
        locale: 'zh',
        options,
        definitions,
      }).title,
    ).toBe('巡演 · 新闻 · 第 3 页')
  })

  it('rejects an unknown tag', () => {
    expect(() =>
      resolveCollectionCopyForLocale({
        kind: 'news',
        page: 1,
        tag: 'missing',
        locale: 'zh',
        options,
        definitions,
      }),
    ).toThrow(/Unknown tag/)
  })
})
