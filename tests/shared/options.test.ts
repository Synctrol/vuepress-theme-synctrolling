import { describe, expect, it } from 'vitest'
import { resolveThemeOptions } from '../../src/shared/options'
import { enMessages, zhMessages } from '../../src/shared/messages'
import type { SynctrolThemeOptions } from '../../src/shared/options'

describe('resolveThemeOptions', () => {
  const base = {
    siteUrl: 'https://synctrol.com',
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
    seo: {
      name: { zh: 'Synctrol', en: 'Synctrol' },
      description: {
        zh: 'Synctrol 音乐团队官方网站',
        en: 'Official website of the Synctrol music team',
      },
      defaultImage: './assets/social-default.webp',
      organization: {
        name: 'Synctrol',
        logo: './assets/logo.svg',
      },
      collections: {
        release: {
          title: { zh: '作品', en: 'Releases' },
          description: { zh: 'Synctrol 作品列表', en: 'Synctrol releases' },
        },
        news: {
          title: { zh: '新闻', en: 'News' },
          description: { zh: 'Synctrol 新闻', en: 'Synctrol news' },
        },
      },
    },
  }

  const resolveRuntimeOptions = (input: unknown) =>
    resolveThemeOptions(input as SynctrolThemeOptions)

  const multilanguageLocations = [
    ['options.background.credits', ['background', 'credits']],
    ['options.navigation.items[0].label', ['navigation', 'items', 0, 'label']],
    ['options.navigation.items[0].href', ['navigation', 'items', 0, 'href']],
    ['options.socialLinks.items[0].label', ['socialLinks', 'items', 0, 'label']],
    ['options.seo.name', ['seo', 'name']],
    ['options.seo.description', ['seo', 'description']],
    [
      'options.seo.collections.release.title',
      ['seo', 'collections', 'release', 'title'],
    ],
    [
      'options.seo.collections.release.description',
      ['seo', 'collections', 'release', 'description'],
    ],
    [
      'options.seo.collections.news.title',
      ['seo', 'collections', 'news', 'title'],
    ],
    [
      'options.seo.collections.news.description',
      ['seo', 'collections', 'news', 'description'],
    ],
  ] as const

  const inputWithMultilanguageValue = (
    path: readonly (string | number)[],
    value: unknown,
  ): unknown => {
    const input = structuredClone({
      ...base,
      navigation: {
        externalTarget: '_blank',
        items: [{ label: 'About', href: '/about' }],
      },
      socialLinks: {
        items: [{ label: 'GitHub', icon: 'github', url: 'https://github.com' }],
      },
    }) as Record<string | number, unknown>
    let container = input

    for (const segment of path.slice(0, -1)) {
      container = container[segment] as Record<string | number, unknown>
    }
    container[path.at(-1)!] = value
    return input
  }

  it('fills collection, feed, navigation, and palette defaults', () => {
    const options = resolveThemeOptions(base)
    expect(options.feeds).toEqual({ rss: true, sitemap: true })
    expect(options.showLatestRelease).toBe(true)
    expect(options.release).toEqual({
      urlSegment: 'releases',
      index: {
        enabled: true,
        pagination: 12,
      },
    })
    expect(options.news).toEqual({
      urlSegment: 'news',
      articleUrlSegment: 'article',
      index: {
        enabled: true,
        pagination: 12,
      },
      tags: {
        urlSegment: 'tags',
        index: { enabled: true },
      },
    })
    expect(options.navigation).toEqual({
      externalTarget: '_blank',
      items: [],
    })
    expect(options.socialLinks).toEqual({ items: [] })
    expect(options.palette).toEqual(base.palette)
    expect(options.brand).toEqual(base.brand)
    expect(options.background).toEqual(base.background)
    expect(options.imageSizes).toEqual({
      releaseArtwork: { width: 800, height: 800 },
      newsArtwork: { width: 1400, height: 1400 },
      giftDetails: { width: 800, height: 800 },
      backdrop: { width: 2000, height: 2000 },
      albumLogo: { width: 840, height: 220 },
      textBrand: { width: 800, height: 800 },
      desktopLogo: { width: 256, height: 256 },
      mobileLogo: { width: 160, height: 48 },
      sharingImage: { width: 500, height: 500 },
      avatar: { width: 100, height: 100 },
      embedded: { width: 1400, height: 1400 },
      thumbnail: { width: 400, height: 400 },
    })
    expect(options).not.toHaveProperty('defaultColorMode')
    expect(options).not.toHaveProperty('platforms')
    expect(options).not.toHaveProperty('sounds')
    expect(options).not.toHaveProperty('music')
  })

  it('requires a complete valid four-color palette', () => {
    expect(() =>
      resolveRuntimeOptions({
        ...base,
        palette: { ...base.palette, accent: undefined },
      }),
    ).toThrow(/options\.palette\.accent/)

    expect(() =>
      resolveRuntimeOptions({
        ...base,
        palette: { ...base.palette, base: 'navy' },
      }),
    ).toThrow(/options\.palette\.base/)

    expect(() =>
      resolveRuntimeOptions({
        ...base,
        palette: { ...base.palette, highlight: '#12345' },
      }),
    ).toThrow(/options\.palette\.highlight/)

    expect(() =>
      resolveRuntimeOptions({
        ...base,
        palette: { ...base.palette, extra: '#ffffff' },
      }),
    ).toThrow(/options\.palette\.extra/)

    expect(() => resolveRuntimeOptions({ ...base, palette: undefined })).toThrow(
      /options\.palette/,
    )
  })

  it('requires brand images and a supported background media path', () => {
    expect(() =>
      resolveRuntimeOptions({
        ...base,
        brand: { logo: '', mobileLogo: 'm.png', textBrand: 'a.png' },
      }),
    ).toThrow(/options\.brand\.logo/)

    expect(() =>
      resolveRuntimeOptions({
        ...base,
        brand: { logo: 'a.svg', textBrand: 'a.png' },
      }),
    ).toThrow(/options\.brand\.mobileLogo/)

    expect(() =>
      resolveRuntimeOptions({
        ...base,
        brand: { logo: 'a.svg', mobileLogo: 'm.png' },
      }),
    ).toThrow(/options\.brand\.textBrand/)

    expect(() =>
      resolveRuntimeOptions({ ...base, background: { src: './media/file.txt' } }),
    ).toThrow(/options\.background\.src/)

    expect(() =>
      resolveRuntimeOptions({ ...base, background: { src: '' } }),
    ).toThrow(/options\.background\.src/)

    expect(() =>
      resolveRuntimeOptions({ ...base, background: './backgrounds/host' }),
    ).toThrow(/options\.background/)

    for (const src of ['bg.mp4', 'bg.webm', 'bg.gif', 'bg.apng', 'bg.png', 'bg.jpg', 'bg.webp', 'bg.avif']) {
      expect(
        resolveThemeOptions({ ...base, background: { src } }).background.src,
      ).toBe(src)
    }
  })

  it('rejects legacy options that were removed in the redesign', () => {
    const legacy = {
      defaultColorMode: 'auto',
      topbarText: 'SYNCTROL © 2026',
      footbarText: 'Footer',
      featureFont: 'Arial',
      linkCloud: { items: [] },
      sounds: { enabled: true },
      music: '/music/track.mp3',
      platforms: { loadStrategy: 'interaction', types: {} },
      typography: {},
    }
    for (const [key, value] of Object.entries(legacy)) {
      expect(() =>
        resolveRuntimeOptions({ ...base, [key]: value }),
      ).toThrow(new RegExp(`Unknown field options\\.${key}`))
    }
  })

  it('requires own, safe locale keys and creates a safe locale dictionary', () => {
    expect(() =>
      resolveRuntimeOptions({
        ...base,
        mainLocale: 'toString',
      }),
    ).toThrow(/mainLocale.*not configured/)

    const pollutedLocales = JSON.parse(`{
      "zh": { "lang": "zh-CN", "label": "中文" },
      "__proto__": { "lang": "en-US", "label": "Unsafe" }
    }`) as unknown

    expect(() =>
      resolveRuntimeOptions({
        ...base,
        locales: pollutedLocales,
      }),
    ).toThrow(/locales\.__proto__/)

    expect(() =>
      resolveRuntimeOptions({
        ...base,
        mainLocale: 'constructor',
      }),
    ).toThrow(/mainLocale.*constructor/)

    const options = resolveThemeOptions(base)
    expect(Object.getPrototypeOf(options.locales)).toBeNull()
    expect({ ...options.locales }).toEqual({
      zh: expect.objectContaining({ lang: 'zh-CN', label: '中文' }),
      en: expect.objectContaining({ lang: 'en-US', label: 'English' }),
    })
  })

  it.each(multilanguageLocations)(
    'requires an own mainLocale string at %s',
    (field, path) => {
      expect(() =>
        resolveRuntimeOptions(
          inputWithMultilanguageValue(path, { en: 'English only' }),
        ),
      ).toThrow(
        `Invalid ${field}.zh: expected an own string for mainLocale "zh"`,
      )
    },
  )

  it('does not accept an inherited mainLocale multilanguage value', () => {
    Object.defineProperty(Object.prototype, 'zh', {
      configurable: true,
      value: 'Inherited Chinese',
    })

    try {
      expect(() =>
        resolveRuntimeOptions({
          ...base,
          background: { src: './bg.mp4', credits: { en: 'English only' } },
        }),
      ).toThrow(
        /Invalid options\.background\.credits\.zh: expected an own string for mainLocale "zh"/,
      )
    } finally {
      Reflect.deleteProperty(Object.prototype, 'zh')
    }
  })

  it('continues sharing scalar multilanguage values across locales', () => {
    expect(
      resolveThemeOptions({
        ...base,
        background: { src: './bg.mp4', credits: 'Shared credit' },
        seo: {
          ...base.seo,
          name: 'Shared name',
          description: 'Shared description',
          collections: {
            release: {
              title: 'Shared release title',
              description: 'Shared release description',
            },
            news: {
              title: 'Shared news title',
              description: 'Shared news description',
            },
          },
        },
      }).background.credits,
    ).toBe('Shared credit')
  })

  it.each([
    ['options', null],
    ['options', []],
    ['options.locales', { ...base, locales: [] }],
    [
      'options.locales.zh',
      { ...base, locales: { ...base.locales, zh: null } },
    ],
    ['options.feeds', { ...base, feeds: [] }],
    ['options.navigation', { ...base, navigation: null }],
    ['options.socialLinks', { ...base, socialLinks: [] }],
    ['options.release', { ...base, release: [] }],
    ['options.release.index', { ...base, release: { index: [] } }],
    ['options.news', { ...base, news: [] }],
    ['options.news.tags', { ...base, news: { tags: [] } }],
    ['options.seo', { ...base, seo: [] }],
    [
      'options.seo.organization',
      { ...base, seo: { ...base.seo, organization: [] } },
    ],
    [
      'options.seo.collections',
      { ...base, seo: { ...base.seo, collections: null } },
    ],
  ] as const)('rejects non-plain %s', (field, input) => {
    expect(() => resolveRuntimeOptions(input)).toThrow(
      new RegExp(field.replaceAll('.', '\\.')),
    )
  })

  it.each([
    ['options.contentDir', { ...base, contentDir: 'content' }],
    ['options.routes', { ...base, routes: {} }],
    ['options.visualTokens', { ...base, visualTokens: {} }],
    ['options.breakpoints', { ...base, breakpoints: {} }],
    ['options.backgrounds', { ...base, backgrounds: {} }],
    [
      'options.socialLinks.iconSize',
      { ...base, socialLinks: { items: [], iconSize: 24 } },
    ],
    [
      'options.release.artworkLoading',
      { ...base, release: { artworkLoading: 'lazy' } },
    ],
    [
      'options.locales.zh.fallback',
      {
        ...base,
        locales: {
          ...base.locales,
          zh: { ...base.locales.zh, fallback: true },
        },
      },
    ],
    [
      'options.seo.organization.url',
      {
        ...base,
        seo: {
          ...base.seo,
          organization: { ...base.seo.organization, url: base.siteUrl },
        },
      },
    ],
  ] as const)('rejects unsupported field %s', (field, input) => {
    expect(() => resolveRuntimeOptions(input)).toThrow(
      new RegExp(field.replaceAll('.', '\\.')),
    )
  })

  it.each([
    ['options.showDrafts', { ...base, showDrafts: 'false' }],
    ['options.showLatestRelease', { ...base, showLatestRelease: 'false' }],
    ['options.feeds.rss', { ...base, feeds: { rss: 1 } }],
    ['options.feeds.sitemap', { ...base, feeds: { sitemap: 'yes' } }],
    [
      'options.navigation.externalTarget',
      { ...base, navigation: { externalTarget: '_parent' } },
    ],
    ['options.navigation.items', { ...base, navigation: { items: {} } }],
    ['options.socialLinks.items', { ...base, socialLinks: { items: {} } }],
    [
      'options.release.index.enabled',
      { ...base, release: { index: { enabled: 1 } } },
    ],
    [
      'options.news.index.enabled',
      { ...base, news: { index: { enabled: 'yes' } } },
    ],
    [
      'options.news.tags.index.enabled',
      { ...base, news: { tags: { index: { enabled: null } } } },
    ],
  ] as const)('rejects invalid enum, boolean, or array at %s', (field, input) => {
    expect(() => resolveRuntimeOptions(input)).toThrow(
      new RegExp(field.replaceAll('.', '\\.')),
    )
  })

  it('rejects locale-prefixed internal hrefs in navigation', () => {
    expect(() =>
      resolveThemeOptions({
        ...base,
        navigation: {
          externalTarget: '_blank',
          items: [{ label: '作品', href: '/zh/releases/' }],
        },
      }),
    ).toThrow(/locale-agnostic/)

    expect(() =>
      resolveThemeOptions({
        ...base,
        navigation: {
          externalTarget: '_blank',
          items: [{ label: { zh: '作品', en: 'Releases' }, href: { zh: '/releases/', en: '/en/releases/' } }],
        },
      }),
    ).toThrow(/options\.navigation\.items\[0\]\.href\.en/)
  })

  it('accepts locale-agnostic internal hrefs', () => {
    const resolved = resolveThemeOptions({
      ...base,
      navigation: {
        externalTarget: '_blank',
        items: [{ label: '作品', href: '/releases/' }],
      },
    })
    expect(resolved.navigation.items[0]?.href).toBe('/releases/')
  })

  it.each([
    ['options.siteUrl', { ...base, siteUrl: 42 }],
    ['options.siteUrl', { ...base, siteUrl: '   ' }],
    ['options.mainLocale', { ...base, mainLocale: 42 }],
    ['options.mainLocale', { ...base, mainLocale: '' }],
    [
      'options.locales.zh.lang',
      {
        ...base,
        locales: { ...base.locales, zh: { lang: 42, label: '中文' } },
      },
    ],
    [
      'options.locales.zh.label',
      {
        ...base,
        locales: { ...base.locales, zh: { lang: 'zh-CN', label: null } },
      },
    ],
  ] as const)('rejects invalid required string at %s', (field, input) => {
    expect(() => resolveRuntimeOptions(input)).toThrow(
      new RegExp(field.replaceAll('.', '\\.')),
    )
  })

  it('merges locale message overrides onto zh/en defaults', () => {
    const options = resolveThemeOptions({
      ...base,
      locales: {
        zh: {
          lang: 'zh-CN',
          label: '中文',
          messages: { draft: '未发布' },
        },
        en: {
          lang: 'en-US',
          label: 'English',
        },
      },
    })
    expect(options.locales.zh.messages.draft).toBe('未发布')
    expect(options.locales.zh.messages.emptyNews).toBe(zhMessages.emptyNews)
    expect(options.locales.en.messages).toEqual(enMessages)
    expect(options.locales.zh.dateFormat).toEqual({
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
    expect(options.locales.en.dateFormat).toEqual({
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  })

  it('ignores undefined built-in message overrides', () => {
    const options = resolveThemeOptions({
      ...base,
      locales: {
        ...base.locales,
        zh: {
          lang: 'zh-CN',
          label: '中文',
          messages: { draft: undefined },
        },
      },
    })

    expect(options.locales.zh.messages.draft).toBe(zhMessages.draft)
    expect(Object.keys(options.locales.zh.messages)).toHaveLength(
      Object.keys(zhMessages).length,
    )
    expect(
      Object.values(options.locales.zh.messages).every(
        (message) => typeof message === 'string',
      ),
    ).toBe(true)
  })

  it('rejects non-string built-in message overrides', () => {
    expect(() =>
      resolveThemeOptions({
        ...base,
        locales: {
          ...base.locales,
          zh: {
            lang: 'zh-CN',
            label: '中文',
            messages: {
              draft: 42 as unknown as string,
            },
          },
        },
      }),
    ).toThrow(/messages.*draft/)
  })

  it('merges partial image size overrides with the defaults', () => {
    const options = resolveThemeOptions({
      ...base,
      imageSizes: {
        releaseArtwork: { width: 640 },
        newsArtwork: { width: 1200, height: 1200 },
        giftDetails: { height: 600 },
        sharingImage: { width: 400, height: 400 },
        textBrand: { width: 720, height: 360 },
        avatar: { width: 80 },
        embedded: { height: 1200 },
        thumbnail: { height: 320 },
      },
    })
    expect(options.imageSizes.releaseArtwork).toEqual({ width: 640, height: 800 })
    expect(options.imageSizes.newsArtwork).toEqual({ width: 1200, height: 1200 })
    expect(options.imageSizes.giftDetails).toEqual({ width: 800, height: 600 })
    expect(options.imageSizes.sharingImage).toEqual({ width: 400, height: 400 })
    expect(options.imageSizes.textBrand).toEqual({ width: 720, height: 360 })
    expect(options.imageSizes.avatar).toEqual({ width: 80, height: 100 })
    expect(options.imageSizes.embedded).toEqual({ width: 1400, height: 1200 })
    expect(options.imageSizes.thumbnail).toEqual({ width: 400, height: 320 })
    expect(options.imageSizes.backdrop).toEqual({ width: 2000, height: 2000 })
  })

  it('validates image size options strictly', () => {
    const invalid = [
      ['options.imageSizes', { ...base, imageSizes: [] }],
      ['options.imageSizes.unknown', { ...base, imageSizes: { unknown: { width: 1, height: 1 } } }],
      ['options.imageSizes.unmanaged', { ...base, imageSizes: { unmanaged: { width: 1, height: 1 } } }],
      ['options.imageSizes.giftDetails.extra', { ...base, imageSizes: { giftDetails: { width: 1, height: 1, extra: true } } }],
      ['options.imageSizes.releaseArtwork.width', { ...base, imageSizes: { releaseArtwork: { width: 0, height: 1 } } }],
      ['options.imageSizes.newsArtwork.height', { ...base, imageSizes: { newsArtwork: { width: 1, height: -2 } } }],
      ['options.imageSizes.sharingImage.width', { ...base, imageSizes: { sharingImage: { width: 0, height: 1 } } }],
      ['options.imageSizes.cover', { ...base, imageSizes: { cover: { width: 1, height: 1 } } }],
      ['options.imageSizes.thumbnail.width', { ...base, imageSizes: { thumbnail: { width: 1.5, height: 1 } } }],
      ['options.imageSizes.backdrop', { ...base, imageSizes: { backdrop: null } }],
    ] as const
    for (const [field, input] of invalid) {
      expect(() => resolveRuntimeOptions(input)).toThrow(
        new RegExp(field.replace(/\./g, '\\.')),
      )
    }
  })

  it('allows disabling the latest release card in theme options', () => {
    const options = resolveThemeOptions({ ...base, showLatestRelease: false })
    expect(options.showLatestRelease).toBe(false)
  })

  it('defaults missing release and news nesting in runtime config', () => {
    const options = resolveThemeOptions({
      ...base,
      release: { urlSegment: 'catalog' },
      news: { urlSegment: 'updates' },
    } as unknown as SynctrolThemeOptions)

    expect(options.release).toMatchObject({
      urlSegment: 'catalog',
      index: {
        enabled: true,
        pagination: 12,
      },
    })
    expect(options.news).toEqual({
      urlSegment: 'updates',
      articleUrlSegment: 'article',
      index: { enabled: true, pagination: 12 },
      tags: {
        urlSegment: 'tags',
        index: { enabled: true },
      },
    })
  })

  it('defaults missing news tag index in runtime config', () => {
    const options = resolveThemeOptions({
      ...base,
      news: {
        urlSegment: 'updates',
        tags: { urlSegment: 'topics' },
      },
    } as unknown as SynctrolThemeOptions)

    expect(options.news.tags).toEqual({
      urlSegment: 'topics',
      index: { enabled: true },
    })
  })

  it('rejects unsafe route segments', () => {
    for (const urlSegment of [
      ' releases',
      'releases ',
      'releases\\archive',
      'releases%2Farchive',
      '%2e%2e',
      'constructor',
    ]) {
      expect(() =>
        resolveThemeOptions({
          ...base,
          release: { urlSegment },
        } as unknown as SynctrolThemeOptions),
      ).toThrow(/urlSegment/)
    }
  })

  it.each(['zh-Hant', 'pt_BR', '日本語'])(
    'preserves valid locale key %s',
    (localeKey) => {
      const locales = Object.create(null) as Record<string, unknown>
      locales[localeKey] = {
        lang: localeKey,
        label: localeKey,
        messages: { ...enMessages },
      }

      const options = resolveRuntimeOptions({
        ...base,
        mainLocale: localeKey,
        locales,
        background: { src: './bg.mp4', credits: { [localeKey]: 'Credit' } },
        seo: {
          ...base.seo,
          name: { [localeKey]: 'Synctrol' },
          description: { [localeKey]: 'Description' },
          collections: {
            release: {
              title: { [localeKey]: 'Releases' },
              description: { [localeKey]: 'Release description' },
            },
            news: {
              title: { [localeKey]: 'News' },
              description: { [localeKey]: 'News description' },
            },
          },
        },
      }) as ReturnType<typeof resolveThemeOptions>

      expect(Object.hasOwn(options.locales, localeKey)).toBe(true)
    },
  )

  it('removes all trailing slashes from siteUrl', () => {
    const options = resolveThemeOptions({
      ...base,
      siteUrl: 'https://synctrol.com///',
    })

    expect(options.siteUrl).toBe('https://synctrol.com')
  })

  it('requires complete messages for non-default locales', () => {
    expect(() =>
      resolveThemeOptions({
        ...base,
        locales: {
          ...base.locales,
          ja: {
            lang: 'ja-JP',
            label: '日本語',
            messages: { draft: '下書き' },
          },
        },
      }),
    ).toThrow(/messages/)
  })

  it('isolates resolved containers from later input mutation', () => {
    const customMessages = { ...enMessages, draft: 'Draft before mutation' }
    const dateFormat: Intl.DateTimeFormatOptions = { dateStyle: 'short' }
    const palette = { ...base.palette }
    const brand = { ...base.brand }
    const credits = { zh: '版权', en: 'Credit' }
    const background = { src: './bg.mp4', credits }
    const navigationLabel = { zh: '关于', en: 'About' }
    const navigationHref = { zh: '/guanyu', en: '/about' }
    const navigationItems = [
      { label: navigationLabel, href: navigationHref },
    ]
    const socialLabel = { zh: '视频', en: 'Video' }
    const socialItems = [
      {
        label: socialLabel,
        icon: 'youtube',
        url: 'https://youtube.com/@synctrol',
      },
    ]
    const seoName = { zh: '同步控制', en: 'Synctrol' }
    const releaseTitle = { zh: '作品', en: 'Releases' }
    const input: SynctrolThemeOptions = {
      ...base,
      palette,
      brand,
      background,
      locales: {
        ...base.locales,
        ja: {
          lang: 'ja-JP',
          label: '日本語',
          dateFormat,
          messages: customMessages,
        },
      },
      navigation: {
        externalTarget: '_self',
        items: navigationItems,
      },
      socialLinks: { items: socialItems },
      seo: {
        ...base.seo,
        name: seoName,
        organization: { ...base.seo.organization },
        collections: {
          release: {
            ...base.seo.collections.release,
            title: releaseTitle,
          },
          news: { ...base.seo.collections.news },
        },
      },
    }

    const resolved = resolveThemeOptions(input)

    customMessages.draft = 'Draft after mutation'
    dateFormat.dateStyle = 'full'
    palette.base = '#000000'
    brand.logo = './changed.svg'
    credits.zh = '已改变'
    background.src = './changed.mp4'
    navigationLabel.zh = '已改变'
    navigationHref.en = '/changed'
    navigationItems.push({
      label: { zh: '新增', en: 'Added' },
      href: { zh: '/xinzeng', en: '/added' },
    })
    socialLabel.zh = '已改变'
    socialItems[0].url = 'https://example.com/changed'
    seoName.zh = '已改变'
    input.seo.organization.name = 'Changed organization'
    releaseTitle.zh = '已改变'

    expect(resolved.locales.ja.messages.draft).toBe('Draft before mutation')
    expect(resolved.locales.ja.dateFormat.dateStyle).toBe('short')
    expect(resolved.palette.base).toBe('#001B33')
    expect(resolved.brand.logo).toBe('./assets/logo.svg')
    expect(resolved.background).toEqual({
      src: './bg.mp4',
      credits: { zh: '版权', en: 'Credit' },
    })
    expect(resolved.navigation.items).toEqual([
      {
        label: { zh: '关于', en: 'About' },
        href: { zh: '/guanyu', en: '/about' },
      },
    ])
    expect(resolved.socialLinks.items).toEqual([
      {
        label: { zh: '视频', en: 'Video' },
        icon: 'youtube',
        url: 'https://youtube.com/@synctrol',
      },
    ])
    expect(resolved.seo.name).toEqual({ zh: '同步控制', en: 'Synctrol' })
    expect(resolved.seo.organization.name).toBe('Synctrol')
    expect(resolved.seo.collections.release.title).toEqual({
      zh: '作品',
      en: 'Releases',
    })
  })

  it('does not mutate the input object', () => {
    const input = {
      ...base,
      locales: {
        zh: { lang: 'zh-CN', label: '中文' },
        en: { lang: 'en-US', label: 'English' },
      },
    }
    const snapshot = JSON.parse(JSON.stringify(input))
    resolveThemeOptions(input)
    expect(input).toEqual(snapshot)
  })
})
