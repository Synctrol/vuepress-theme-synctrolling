import { describe, expect, it } from 'vitest'
import { buildSynctrolHeadConfig } from '../../../src/shared/document-head'
import { makeHomeData, makeTheme } from '../helpers/context'

describe('buildSynctrolHeadConfig', () => {
  it('builds one complete localized head from the active locale variant', () => {
    const theme = makeTheme()
    const data = makeHomeData(theme)
    const zh = buildSynctrolHeadConfig({ data, locale: 'zh', theme })
    const en = buildSynctrolHeadConfig({ data, locale: 'en', theme })

    const titles = (head: typeof zh) =>
      head.filter(([tag]) => tag === 'title').map((entry) => entry[2])
    expect(titles(zh)).toEqual(['首页'])
    expect(titles(en)).toEqual(['Home'])
    const descriptions = (head: typeof zh) =>
      head
        .filter(
          ([tag, attrs]) =>
            tag === 'meta' && attrs.name === 'description',
        )
        .map((entry) => entry[1].content)
    expect(descriptions(zh)).toEqual(['中文首页'])
    expect(descriptions(en)).toEqual(['English home'])
    expect(
      zh.filter(
        ([tag, attrs]) =>
          tag === 'meta' && attrs.property === 'og:locale',
      ),
    ).toHaveLength(1)
    expect(
      en.filter(
        ([tag, attrs]) =>
          tag === 'meta' && attrs.property === 'og:locale',
      )[0]?.[1].content,
    ).toBe('en-US')
    expect(
      zh.some(
        ([tag]) => tag === 'script',
      ),
    ).toBe(true)
    expect(
      zh.some(
        ([tag]) => tag === 'style',
      ),
    ).toBe(true)
  })

  it('builds safe fallback head for 404 pages', () => {
    const theme = makeTheme()
    const head = buildSynctrolHeadConfig({
      data: undefined,
      locale: 'en',
      theme,
    })
    expect(
      head.find(([tag]) => tag === 'title')?.[2],
    ).toBe('PAGE NOT FOUND')
    expect(
      head.some(
        ([tag, attrs]) =>
          tag === 'meta' &&
          attrs.name === 'description' &&
          attrs.content === '',
      ),
    ).toBe(true)
  })

  it('merges global and page head semantically with theme SEO priority', () => {
    const theme = makeTheme()
    const data = makeHomeData(theme)
    const head = buildSynctrolHeadConfig({
      data,
      locale: 'zh',
      theme,
      siteHead: [
        ['meta', { name: 'robots', content: 'index,follow' }],
        ['meta', { name: 'description', content: 'global description' }],
        ['meta', { property: 'og:title', content: 'Global title' }],
        ['meta', { property: 'og:locale:alternate', content: 'fr-FR' }],
        ['link', { rel: 'canonical', href: 'https://global.example/' }],
        ['link', { rel: 'stylesheet', href: '/global.css' }],
        ['meta', { name: 'global-custom', content: 'keep' }],
      ],
      pageHead: [
        ['meta', { name: 'robots', content: 'noindex' }],
        ['meta', { name: 'description', content: 'page description' }],
        ['meta', { property: 'og:title', content: 'Page title' }],
        ['link', { rel: 'canonical', href: 'https://page.example/' }],
        ['meta', { name: 'page-custom', content: 'keep-page' }],
      ],
    })
    const byName = (name: string) =>
      head.filter(
        ([tag, attrs]) =>
          tag === 'meta' && attrs.name === name,
      )
    const byProperty = (property: string) =>
      head.filter(
        ([tag, attrs]) =>
          tag === 'meta' && attrs.property === property,
      )
    expect(byName('description')).toHaveLength(1)
    expect(byName('description')[0]?.[1].content).toBe('中文首页')
    expect(byName('robots')).toHaveLength(1)
    expect(byName('robots')[0]?.[1].content).toBe('index,follow')
    expect(byProperty('og:title')).toHaveLength(1)
    expect(byProperty('og:title')[0]?.[1].content).toBe('首页')
    expect(byProperty('og:locale')).toHaveLength(1)
    expect(byProperty('og:locale:alternate')).toHaveLength(2)
    expect(
      byProperty('og:locale:alternate').map((entry) => entry[1].content),
    ).toEqual(expect.arrayContaining(['en-US', 'fr-FR']))
    const canonical = head.filter(
      ([tag, attrs]) => tag === 'link' && attrs.rel === 'canonical',
    )
    expect(canonical).toHaveLength(1)
    expect(canonical[0]?.[1].href).toBe('https://synctrol.com/')
    expect(
      head.some(
        ([tag, attrs]) => tag === 'link' && attrs.href === '/global.css',
      ),
    ).toBe(true)
    expect(byName('global-custom')).toHaveLength(1)
    expect(byName('page-custom')).toHaveLength(1)
  })

  it('filters global/page SEO out of the 404 fallback while keeping non-conflicting head', () => {
    const theme = makeTheme()
    const head = buildSynctrolHeadConfig({
      data: undefined,
      locale: 'en',
      theme,
      siteHead: [
        ['meta', { name: 'description', content: 'global description' }],
        ['meta', { name: 'robots', content: 'index,follow' }],
        ['meta', { property: 'og:title', content: 'Global title' }],
        ['meta', { property: 'og:locale:alternate', content: 'zh-CN' }],
        ['link', { rel: 'canonical', href: 'https://global.example/' }],
        ['link', { rel: 'stylesheet', href: '/global.css' }],
        ['script', { type: 'application/ld+json' }, '{"@type":"Thing"}'],
      ],
      pageHead: [
        ['meta', { name: 'robots', content: 'index,follow' }],
        ['meta', { name: 'description', content: 'page description' }],
        ['meta', { property: 'og:title', content: 'Page title' }],
        ['link', { rel: 'canonical', href: 'https://page.example/' }],
        ['meta', { name: 'page-custom', content: 'keep-page' }],
      ],
    })
    const titleTags = head.filter(([tag]) => tag === 'title')
    expect(titleTags).toHaveLength(1)
    expect(titleTags[0]?.[2]).toBe('PAGE NOT FOUND')
    const descriptions = head.filter(
      ([tag, attrs]) => tag === 'meta' && attrs.name === 'description',
    )
    expect(descriptions).toHaveLength(1)
    expect(descriptions[0]?.[1].content).toBe('')
    const robots = head.filter(
      ([tag, attrs]) => tag === 'meta' && attrs.name === 'robots',
    )
    expect(robots).toHaveLength(1)
    expect(robots[0]?.[1].content).toBe('noindex,follow')
    expect(
      head.some(
        ([tag, attrs]) =>
          tag === 'meta' &&
          typeof attrs.property === 'string' &&
          attrs.property.startsWith('og:'),
      ),
    ).toBe(false)
    expect(
      head.some(
        ([tag, attrs]) => tag === 'link' && attrs.rel === 'canonical',
      ),
    ).toBe(false)
    expect(
      head.some(
        ([tag, attrs]) =>
          tag === 'script' && attrs.type === 'application/ld+json',
      ),
    ).toBe(false)
    expect(
      head.some(
        ([tag, attrs]) => tag === 'link' && attrs.href === '/global.css',
      ),
    ).toBe(true)
    expect(
      head.some(
        ([tag, attrs]) =>
          tag === 'meta' && attrs.name === 'page-custom',
      ),
    ).toBe(true)
  })

})
