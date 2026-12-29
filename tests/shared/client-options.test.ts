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
    expect(clientOptions.showLatestRelease).toBe(true)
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

  it('rewrites global asset refs to hashed public paths for 404/fallback rendering', () => {
    const resolved = resolveThemeOptions({
      ...base,
      socialLinks: {
        items: [{ label: 'GitHub', icon: './assets/github.svg', url: 'https://github.com' }],
      },
      release: {
        urlSegment: 'releases',
        index: { enabled: true, pagination: 12 },
        artworkPlaceholder: './assets/placeholder.svg',
      },
    })
    const clientOptions = toClientThemeOptions(resolved, {
      './assets/logo.svg': '/assets/global/logo.12345678.svg',
      './assets/mobile-logo.png': '/assets/global/mobile-logo.12345678.png',
      './assets/text-brand.png': '/assets/global/text-brand.12345678.png',
      './media/yoku.mp4': '/assets/global/yoku.12345678.mp4',
      './assets/github.svg': '/assets/global/github.12345678.svg',
      './assets/placeholder.svg': '/assets/global/placeholder.12345678.svg',
    })
    expect(clientOptions.brand).toEqual({
      logo: '/assets/global/logo.12345678.svg',
      mobileLogo: '/assets/global/mobile-logo.12345678.png',
      textBrand: '/assets/global/text-brand.12345678.png',
    })
    expect(clientOptions.background.src).toBe('/assets/global/yoku.12345678.mp4')
    expect(clientOptions.socialLinks.items[0]?.icon).toBe(
      '/assets/global/github.12345678.svg',
    )
    expect(clientOptions.release.artworkPlaceholder).toBe(
      '/assets/global/placeholder.12345678.svg',
    )
  })


  it('applies non-root base once to public refs and keeps hashed globals unprefixed twice', () => {
    const resolved = resolveThemeOptions({
      ...base,
      socialLinks: {
        items: [
          { label: 'GitHub', icon: '/assets/icons/github.svg', url: 'https://github.com' },
        ],
      },
      background: { src: '/media/background.mp4' },
    })
    const clientOptions = toClientThemeOptions(
      resolved,
      {
        './assets/logo.svg': '/docs/assets/global/logo.12345678.svg',
        './assets/mobile-logo.png': '/docs/assets/global/mobile-logo.12345678.png',
        './assets/text-brand.png': '/docs/assets/global/text-brand.12345678.png',
      },
      '/docs/',
    )
    expect(clientOptions.brand.logo).toBe(
      '/docs/assets/global/logo.12345678.svg',
    )
    expect(clientOptions.brand.logo).not.toContain('/docs/docs/')
    expect(clientOptions.socialLinks.items[0]?.icon).toBe(
      '/docs/assets/icons/github.svg',
    )
    expect(clientOptions.background.src).toBe('/docs/media/background.mp4')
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
