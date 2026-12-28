import { describe, expect, it } from 'vitest'
import { synctrolTheme } from '../../src/index'
import {
  toClientThemeOptions,
  type ClientSynctrolThemeOptions,
} from '../../src/shared/client-options'
import { resolveThemeOptions } from '../../src/shared/options'

const base = {
  siteUrl: 'https://synctrol.com',
  definitionsPath: './content/definitions.yml',
  mainLocale: 'zh',
  locales: {
    zh: { lang: 'zh-CN', label: '中文' },
    en: { lang: 'en-US', label: 'English' },
  },
  palette: {
    base: '#001B33',
    surface: '#0E4A5C',
    accent: '#7FB7C4',
    highlight: '#D8EEF2',
  },
  brand: {
    logo: './assets/logo.svg',
    mobileLogo: './assets/mobile-logo.png',
    textBrand: './assets/text-brand.png',
  },
  background: {
    src: './media/yoku.mp4',
    credits: { zh: '背景视频', en: 'Background video' },
  },
  feeds: { rss: true, sitemap: true },
  seo: {
    name: 'Synctrol',
    description: 'Official website of the Synctrol music team',
    defaultImage: './assets/social-default.webp',
    organization: { name: 'Synctrol', logo: './assets/logo.svg' },
    collections: {
      release: {
        title: 'Releases',
        description: 'Synctrol releases',
      },
      news: {
        title: 'News',
        description: 'Synctrol news',
      },
    },
  },
}

describe('client theme options', () => {
  it('projects a complete JSON-safe payload without server-only fields', () => {
    const resolved = resolveThemeOptions({
      ...base,
      release: { urlSegment: 'releases', index: { enabled: true, pagination: 6 } },
    })

    const clientOptions: ClientSynctrolThemeOptions =
      toClientThemeOptions(resolved)

    expect(clientOptions).not.toHaveProperty('definitionsPath')
    expect(clientOptions).not.toHaveProperty('feeds')
    expect(clientOptions).not.toHaveProperty('seo')
    expect(clientOptions).not.toHaveProperty('platforms')
    expect(clientOptions).not.toHaveProperty('sounds')
    expect(clientOptions).not.toHaveProperty('music')
    expect(clientOptions.palette).toEqual(base.palette)
    expect(clientOptions.brand).toEqual(base.brand)
    expect(clientOptions.background).toEqual(base.background)
    expect(clientOptions.release.index.pagination).toBe(6)
    expect(JSON.parse(JSON.stringify(clientOptions))).toEqual(clientOptions)
  })

  it('defines only the serializable client projection on the theme', () => {
    const theme = synctrolTheme(base)

    const clientOptions = theme.define.__SYNCTROL_THEME_OPTIONS__
    expect(clientOptions).not.toHaveProperty('seo')
    expect(clientOptions.palette).toEqual(base.palette)
    expect(clientOptions.brand).toEqual(base.brand)
    expect(clientOptions.background).toEqual(base.background)
    expect(JSON.parse(JSON.stringify(clientOptions))).toEqual(clientOptions)
  })

  it('rejects retained nested functions instead of dropping them during serialization', () => {
    const resolved = resolveThemeOptions(base)
    ;(
      resolved.locales.zh.dateFormat as Record<string, unknown>
    ).unsafeFormatter = () => 'not serializable'

    expect(() => toClientThemeOptions(resolved)).toThrow(
      /clientOptions.*not JSON-safe/,
    )
  })

  it('rejects sparse arrays that JSON serialization would rewrite', () => {
    const resolved = resolveThemeOptions({
      ...base,
      navigation: {
        externalTarget: '_blank',
        items: new Array(1),
      },
    })

    expect(() => toClientThemeOptions(resolved)).toThrow(
      /clientOptions\.navigation\.items\[0\].*JSON-safe/,
    )
  })
})
