import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { compileAssets } from '../../src/compiler/assets/compile-assets'
import { processImageAssets } from '../../src/compiler/assets/image-processing'
import { selectAssetPackageSources } from '../../src/compiler/assets/select-asset-package-sources'
import { buildPageDataForPage } from '../../src/compiler/content/build-page-data'
import { toClientThemeOptions } from '../../src/shared/client-options'
import { buildSite } from '../../src/compiler/build-site'
import { buildSeoContentContext, emitSeoAndFeeds } from '../../src/compiler/seo'
import {
  collectCspFromOnlinePlayers,
  scanOnlinePlayers,
} from '../../src/platforms/online-player'
import type { SynctrolPageData } from '../../src/shared/page-data'
import { themeOptions } from '../helpers/route-fixtures'

const roots: string[] = []

function write(path: string, content: string): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, content)
}

function writeBytes(path: string, bytes: Buffer): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, bytes)
}

function makeSite(): {
  root: string
  sourceDir: string
  configDir: string
  destDir: string
} {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'synctrol-site-')))
  roots.push(root)
  const sourceDir = join(root, 'src')
  const configDir = join(sourceDir, '.vuepress')
  const destDir = join(configDir, 'dist')
  const content = join(sourceDir, 'content')
  mkdirSync(content, { recursive: true })
  mkdirSync(configDir, { recursive: true })

  writeBytes(join(configDir, 'assets', 'logo.svg'), Buffer.from('<svg/>'))
  writeBytes(join(configDir, 'assets', 'text-brand.png'), Buffer.from('brand'))
  writeBytes(join(configDir, 'media', 'yoku.mp4'), Buffer.from('video'))

  write(
    join(content, 'definitions.yml'),
    `tags:\n  release:\n    title:\n      zh: 作品发布\n      en: Releases\n  tour:\n    title:\n      zh: 巡演\n      en: Tour\n`,
  )

  write(join(content, 'home', 'content.yml'), 'type: home\n')
  writeBytes(
    join(content, 'home', 'assets', '\u5c01\u9762 \u56fe.webp'),
    Buffer.from('home-cover'),
  )
  writeBytes(
    join(content, 'home', 'assets', 'scaled.webp'),
    Buffer.from('home-scaled'),
  )
  writeBytes(
    join(content, 'home', 'assets', 'windows.webp'),
    Buffer.from('home-windows'),
  )
  write(
    join(content, 'home', 'zh.md'),
    `---\ntitle: \u540c\u6b65\u63a7\u5236\ndescription: \u4e2d\u6587\u9996\u9875\n---\n\n\u5173\u4e8e\u6211\u4eec\u7684\u6b63\u6587\u3002\n\n![\u5c01\u9762](<./assets/\u5c01\u9762 \u56fe.webp>)\n\n![scaled](./assets/scaled.webp?size=1#part)\n\n![windows](.\\assets\\windows.webp)\n\n<Button href="/releases/">\u67e5\u770b\u4f5c\u54c1</Button>\n`,
  )
  write(
    join(content, 'home', 'en.md'),
    `---\ntitle: Synctrol\ndescription: English home\n---\n\nAbout us body.\n\n<Button href="/releases/">Browse releases</Button>\n`,
  )

  for (let i = 1; i <= 8; i += 1) {
    const slug = `r${i}`
    const dir = join(content, 'releases', slug)
    write(
      join(dir, 'content.yml'),
      `type: release\nslug: ${slug}\ndate: 2026-01-0${i}\nartwork: ./assets/artwork.png\nsharingImage: ${i === 1 ? "'./assets/%63over.png'" : './assets/cover.png'}\nbackdrop: ${i === 1 ? "'.\\assets\\cover.png'" : './assets/cover.png'}\nhint:\n  zh: '2026 · \u4e13\u8f91 ${i}'\n  en: '2026 · Album ${i}'\n${i === 1 ? 'logo: ./assets/logo.png\nlogoEffect: light\nbackdropCenter: [0.3, 0.6]\n' : ''}palette:\n  base: '#001B33'\n  surface: '#0E4A5C'\n  accent: '#7FB7C4'\n  highlight: '#D8EEF2'\n`,
    )
    writeBytes(join(dir, 'assets', 'artwork.png'), Buffer.from(`art-${i}`))
    writeBytes(join(dir, 'assets', 'cover.png'), Buffer.from(`cover-${i}`))
    if (i === 1) writeBytes(join(dir, 'assets', 'logo.png'), Buffer.from('logo'))
    write(
      join(dir, 'book.yml'),
      `type: album\ntitle:\n  zh: \u4e13\u8f91 ${i}\n  en: Album ${i}\ncopyright: \u00a9 2026\ncredit:\n  catalogNumber: SYN-00${i}\nalbum:\n  discs:\n    - title:\n        zh: \u7b2c\u4e00\u789f\n        en: Disc One\n      tracks:\n        - title:\n            zh: \u7b2c\u4e00\u66f2\n            en: Track One\n          artists: [Synctrol]\n          duration: 125\n`,
    )
    write(
      join(dir, 'zh.md'),
      `---\ntitle: \u4e2d\u6587\u4f5c\u54c1 ${i}\ndescription: \u63cf\u8ff0 ${i}\n---\n\n\u6b63\u6587 ${i}\n`,
    )
    if (i !== 1) {
      write(
        join(dir, 'en.md'),
        `---\ntitle: Release ${i}\ndescription: Description ${i}\n---\n\nBody ${i}\n\n${
          i === 2
            ? '<OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />'
            : ''
        }\n`,
      )
    }
  }

  for (let i = 1; i <= 5; i += 1) {
    const slug = `n${i}`
    const dir = join(content, 'news', slug)
    write(
      join(dir, 'content.yml'),
      `type: news\nslug: ${slug}\ndate: 2026-02-0${i}\ntags: [release${i === 1 ? ', tour' : ''}]\nartwork: ./assets/artwork.png\nsharingImage: ./assets/cover.png\n`,
    )
    writeBytes(join(dir, 'assets', 'artwork.png'), Buffer.from(`news-art-${i}`))
    writeBytes(join(dir, 'assets', 'cover.png'), Buffer.from(`news-${i}`))
    write(
      join(dir, 'zh.md'),
      `---\ntitle: \u65b0\u95fb ${i}\ndescription: \u7b80\u4ecb ${i}\n---\n\n\u65b0\u95fb\u6b63\u6587 ${i}\n`,
    )
    write(
      join(dir, 'en.md'),
      `---\ntitle: News ${i}\ndescription: Summary ${i}\n---\n\nNews body ${i}\n`,
    )
  }

  write(join(content, 'pages', 'about', 'content.yml'), 'type: page\nslug: about\n')
  write(
    join(content, 'pages', 'about', 'zh.md'),
    `---\ntitle: \u5173\u4e8e\ndescription: \u5173\u4e8e\u6211\u4eec\n---\n\n\u5173\u4e8e\u6b63\u6587\n`,
  )

  return { root, sourceDir, configDir, destDir }
}

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
  roots.length = 0
})

describe('single-URL localized compiler pipeline', () => {
  it('builds one clean-URL page per entity with all locale variants', () => {
    const site = makeSite()
    const options = themeOptions()
    const built = buildSite({
      sourceDir: site.sourceDir,
      configDir: site.configDir,
      options,
      base: '/',
    })

    expect(built.site.pages.map((page) => page.url.routePath).sort()).toEqual(
      expect.arrayContaining([
        '/',
        '/releases/',
        '/releases/r1/',
        '/releases/r8/',
        '/article/n1/',
        '/news/',
        '/news/tags/',
        '/news/tags/release/',
        '/about/',
      ]),
    )
    expect(
      built.site.pages.filter((page) => page.identity === 'home'),
    ).toHaveLength(1)
    expect(
      built.site.pages.some((page) => /\/(zh|en)\//.test(page.url.routePath)),
    ).toBe(false)

    const r1 = built.site.pages.find((page) => page.identity === 'release:r1')!
    expect(r1.locales.zh).toMatchObject({
      title: '\u4e2d\u6587\u4f5c\u54c1 1',
      isFallback: false,
    })
    expect(r1.locales.en).toMatchObject({
      title: '\u4e2d\u6587\u4f5c\u54c1 1',
      isFallback: true,
      noindex: true,
      bodyLocale: 'zh',
    })

    // Missing non-main locale does not produce an extra page or warning-only skip.
    const warnings = built.site.diagnostics.filter(
      (diagnostic) => diagnostic.code === 'LOCALE_FALLBACK',
    )
    expect(warnings.length).toBeGreaterThan(0)
  })

  it('builds localized page data, 7+1 home tiles, album palette/backdrop and feeds', () => {
    const site = makeSite()
    const options = themeOptions()
    const built = buildSite({
      sourceDir: site.sourceDir,
      configDir: site.configDir,
      options,
      base: '/',
    })
    const assetSources = selectAssetPackageSources({
      compiledPackages: built.compiledPackages,
      packages: built.packages,
      pages: built.site.pages,
    })
    const assetManifest = compileAssets({
      packages: assetSources,
      themeOptions: options,
      configDir: site.configDir,
      themeAssetsRoot: site.configDir,
      themeAssetPaths: [],
      base: '/',
      destDir: site.destDir,
    })

    const dataFor = (identity: string): SynctrolPageData => {
      const compiled = built.site.pages.find(
        (page) => page.identity === identity,
      )!
      return buildPageDataForPage({
        compiled,
        allPages: built.site.pages,
        packages: built.packages,
        compiledPackages: built.compiledPackages,
        assetManifest,
        options,
        definitions: built.definitions,
      })
    }

    const home = dataFor('home')
    expect(Object.keys(home.locales)).toEqual(['zh', 'en'])
    expect(Object.keys(home.meta.locales)).toEqual(['zh', 'en'])
    expect(home.meta.canonical).toBe('https://synctrol.com/')
    expect(home.brand.logo).toMatch(/^\/assets\/global\/logo\./)
    expect(home.brand.mobileLogo).toMatch(/^\/assets\/global\/logo\./)
    expect(home.brand.textBrand).toMatch(/^\/assets\/global\/text-brand\./)
    expect(home.background.src).toMatch(/^\/assets\/global\/yoku\./)
    expect(home.background.kind).toBe('video')
    expect(home.palette).toEqual(options.palette)

    const zhHome = home.locales.zh!
    expect(zhHome.view.kind).toBe('home')
    if (zhHome.view.kind === 'home') {
      expect(zhHome.view.releases).toHaveLength(8)
      expect(zhHome.view.releases.slice(0, 7).map((tile) => tile.title)).toEqual([
        '专辑 8',
        '专辑 7',
        '专辑 6',
        '专辑 5',
        '专辑 4',
        '专辑 3',
        '专辑 2',
      ])
      expect(zhHome.view.releases[7]).toMatchObject({
        isAllReleasesEntry: true,
        title: '全部作品',
        href: '/releases/',
      })
      expect(zhHome.view.latestRelease?.title).toBe('专辑 8')
      expect(zhHome.view.news).toHaveLength(4)
      expect(zhHome.view.news[0]?.title).toBe('新闻 5')
      expect(zhHome.view.allNewsHref).toBe('/news/')
    }
    expect(zhHome.body[0]).toEqual({
      type: 'paragraph',
      children: [{ type: 'text', text: '关于我们的正文。' }],
    })
    expect(zhHome.body[1]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'image',
          src: expect.stringMatching(
            /^\/assets\/content\/home\/%E5%B0%81%E9%9D%A2%20%E5%9B%BE\.[0-9a-f]{8}\.webp$/,
          ),
          alt: '封面',
        },
      ],
    })
    expect(zhHome.body[2]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'image',
          src: expect.stringMatching(
            /^\/assets\/content\/home\/scaled\.[0-9a-f]{8}\.webp\?size=1#part$/,
          ),
          alt: 'scaled',
        },
      ],
    })
    expect(zhHome.body[3]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'image',
          src: expect.stringMatching(
            /^\/assets\/content\/home\/windows\.[0-9a-f]{8}\.webp$/,
          ),
          alt: 'windows',
        },
      ],
    })
    const enHome = home.locales.en!
    expect(enHome.title).toBe('Synctrol')
    if (enHome.view.kind === 'home') {
      expect(enHome.view.releases[0]?.title).toBe('Album 8')
      expect(enHome.view.latestRelease?.hint).toBe('2026 · Album 8')
      expect(enHome.view.releases[7]?.title).toBe('All Releases')
      expect(enHome.view.news[0]?.title).toBe('News 5')
    }

    const hiddenLatestOptions = themeOptions({ showLatestRelease: false })
    const homeWithoutLatest = buildPageDataForPage({
      compiled: built.site.pages.find((page) => page.identity === 'home')!,
      allPages: built.site.pages,
      packages: built.packages,
      compiledPackages: built.compiledPackages,
      assetManifest,
      options: hiddenLatestOptions,
      definitions: built.definitions,
    })
    const zhHomeWithoutLatest = homeWithoutLatest.locales.zh!
    expect(zhHomeWithoutLatest.view.kind).toBe('home')
    if (zhHomeWithoutLatest.view.kind === 'home') {
      expect(zhHomeWithoutLatest.view.latestRelease).toBeUndefined()
      expect(zhHomeWithoutLatest.view.releases).toHaveLength(8)
    }

    const r1 = dataFor('release:r1')
    expect(r1.palette).toEqual({
      base: '#001B33',
      surface: '#0E4A5C',
      accent: '#7FB7C4',
      highlight: '#D8EEF2',
    })
    expect(r1.album?.backdrop).toEqual({
      src: expect.stringMatching(/^\/assets\/content\/release\/r1\/cover\./),
      kind: 'image',
    })
    expect(r1.background.src).toBe(r1.album?.backdrop?.src)
    expect(r1.background.backdropCenter).toEqual([0.3, 0.6])
    expect(r1.globalBackground.src).toMatch(/^\/assets\/global\/yoku\./)
    expect(r1.globalBackground.src).not.toBe(r1.background.src)
    expect(r1.globalBackground.backdropCenter).toBeUndefined()
    const r2Early = dataFor('release:r2')
    expect(r2Early.background.backdropCenter).toEqual([0.5, 0.5])
    expect(r1.album?.logo).toMatch(
      /^\/assets\/content\/release\/r1\/logo\./,
    )
    expect(r1.album?.logoEffect).toBe('light')
    const zhRelease = r1.locales.zh!
    expect(zhRelease.view).toMatchObject({
      kind: 'release-detail',
      displayTitle: '专辑 1',
      hint: '2026 · 专辑 1',
      logoEffect: 'light',
    })
    if (zhRelease.view.kind === 'release-detail') {
      expect(zhRelease.view.book?.type).toBe('album')
      if (zhRelease.view.book?.type === 'album') {
        expect(zhRelease.view.book.title).toBe('专辑 1')
        expect(zhRelease.view.book.discs[0]?.tracks[0]).toMatchObject({
          title: '第一曲',
          artists: ['Synctrol'],
          durationLabel: '2:05',
        })
      }
    }
    const enRelease = r1.locales.en!
    expect(enRelease.isFallback).toBe(true)
    if (enRelease.view.kind === 'release-detail') {
      expect(enRelease.view.displayTitle).toBe('Album 1')
      expect(enRelease.view.hint).toBe('2026 · Album 1')
    }

    const newsN1 = dataFor('news:n1')
    const zhNewsHead = newsN1.locales.zh!.head
    const enNewsHead = newsN1.locales.en!.head
    expect(
      zhNewsHead.find((tag) => tag.tag === 'title')?.text,
    ).toBe('新闻 1')
    expect(
      enNewsHead.find((tag) => tag.tag === 'title')?.text,
    ).toBe('News 1')
    expect(
      enNewsHead
        .filter(
          (tag) => tag.tag === 'script' && tag.attrs?.type === 'application/ld+json',
        )
        .map((tag) => JSON.parse(tag.text ?? '')),
    ).toEqual([
      expect.objectContaining({
        '@type': 'Article',
        headline: 'News 1',
        description: 'Summary 1',
      }),
    ])
    expect(
      enNewsHead.find(
        (tag) => tag.tag === 'meta' && tag.attrs?.property === 'og:locale',
      )?.attrs?.content,
    ).toBe('en-US')

    const r2 = dataFor('release:r2')
    const usages = scanOnlinePlayers(r2.locales.en!.body)
    expect(usages).toEqual([
      {
        type: 'youtube',
        link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
    ])

    const releaseIndex = dataFor('release-index')
    expect(releaseIndex.locales.zh!.view).toMatchObject({
      kind: 'release-index',
      collectionTitle: 'Releases',
    })
    if (releaseIndex.locales.zh!.view.kind === 'release-index') {
      expect(releaseIndex.locales.zh!.view.tiles).toHaveLength(8)
      expect(releaseIndex.locales.zh!.view.prevHref).toBeNull()
    }

    const newsIndex = dataFor('news-index')
    if (newsIndex.locales.zh!.view.kind === 'news-index') {
      expect(newsIndex.locales.zh!.view.items).toHaveLength(5)
      expect(newsIndex.locales.zh!.view.items[0]?.tags[0]).toMatchObject({
        key: 'release',
        title: '作品发布',
        href: '/news/tags/release/',
      })
    } else {
      expect.unreachable('expected news-index view')
    }

    const about = dataFor('page:about')
    expect(about.locales.zh!.view).toMatchObject({
      kind: 'page-detail',
      slug: 'about',
      title: '关于',
    })

    const seoContent = buildSeoContentContext({
      assetManifest,
      packages: built.packages,
      compiledPackages: built.compiledPackages,
      definitions: built.definitions,
      options,
    })
    const emitted = emitSeoAndFeeds({
      site: built.site,
      options,
      content: seoContent,
      base: '/',
    })
    const fileNames = emitted.filesToWrite.map((file) => file.outputPath)
    expect(fileNames).toEqual(
      expect.arrayContaining([
        'sitemap.xml',
        'sitemap.zh.xml',
        'sitemap.en.xml',
        'rss.zh.xml',
        'rss.en.xml',
      ]),
    )
    const sitemapIndex = emitted.filesToWrite.find(
      (file) => file.outputPath === 'sitemap.xml',
    )!.contents
    expect(sitemapIndex).toContain('https://synctrol.com/sitemap.zh.xml')
    expect(sitemapIndex).toContain('https://synctrol.com/sitemap.en.xml')
    const zhSitemap = emitted.filesToWrite.find(
      (file) => file.outputPath === 'sitemap.zh.xml',
    )!.contents
    const enSitemap = emitted.filesToWrite.find(
      (file) => file.outputPath === 'sitemap.en.xml',
    )!.contents
    expect(zhSitemap).not.toContain('/zh/')
    expect(zhSitemap).toBe(enSitemap)
    expect(zhSitemap).toContain('<loc>https://synctrol.com/releases/r1/</loc>')

    const homeHead = emitted.headTagsByRoute.get('/')!
    expect(
      homeHead.some(
        (tag) =>
          tag.tag === 'link' &&
          tag.attrs?.rel === 'alternate' &&
          tag.attrs.hreflang === 'zh-CN' &&
          tag.attrs.href === 'https://synctrol.com/',
      ),
    ).toBe(true)
    expect(
      homeHead.some(
        (tag) =>
          tag.attrs?.property === 'og:locale:alternate' &&
          tag.attrs.content === 'en-US',
      ),
    ).toBe(true)

    const r1Head = emitted.headTagsByRoute.get('/releases/r1/')!
    expect(
      r1Head.find(
        (tag) => tag.tag === 'meta' && tag.attrs?.property === 'og:image',
      )?.attrs?.content,
    ).toMatch(
      /^https:\/\/synctrol\.com\/assets\/content\/release\/r1\/cover\.[0-9a-f]{8}\.png$/,
    )

    const zhRss = emitted.filesToWrite.find(
      (file) => file.outputPath === 'rss.zh.xml',
    )!.contents
    expect(zhRss).toContain('<link>https://synctrol.com/releases/r1/</link>')
    expect(zhRss).toContain('中文作品 1')
    const enRss = emitted.filesToWrite.find(
      (file) => file.outputPath === 'rss.en.xml',
    )!.contents
    expect(enRss).toContain('Release 2')
    expect(enRss).not.toContain('Release 1')
  })

  it('applies non-root base exactly once for routes, assets, components and client options', () => {
    const site = makeSite()
    const aboutDir = join(site.sourceDir, 'content', 'pages', 'about')
    write(join(aboutDir, 'zh.md'), `---\ntitle: 关于\ndescription: 关于我们\n---\n\n[About](/about/)\n\n[Download](./assets/brochure.pdf)\n\n![Icon](/assets/icons/github.svg)\n\n<Button href="/releases/">Go</Button>\n\n<Figure src="./assets/doc.png" caption="Doc" />\n`)
    writeBytes(join(aboutDir, 'assets', 'brochure.pdf'), Buffer.from('pdf'))
    writeBytes(join(aboutDir, 'assets', 'doc.png'), Buffer.from('png'))
    const options = themeOptions()
    const built = buildSite({
      sourceDir: site.sourceDir,
      configDir: site.configDir,
      options,
      base: '/docs/',
    })
    const assetSources = selectAssetPackageSources({
      compiledPackages: built.compiledPackages,
      packages: built.packages,
      pages: built.site.pages,
    })
    const assetManifest = compileAssets({
      packages: assetSources,
      themeOptions: options,
      configDir: site.configDir,
      themeAssetsRoot: site.configDir,
      themeAssetPaths: [],
      base: '/docs/',
      destDir: site.destDir,
    })
    const compiled = built.site.pages.find((page) => page.identity === 'page:about')!
    const data = buildPageDataForPage({
      compiled,
      allPages: built.site.pages,
      packages: built.packages,
      compiledPackages: built.compiledPackages,
      assetManifest,
      options,
      definitions: built.definitions,
      base: '/docs/',
    })
    const body = data.locales.zh!.body
    expect(body[0]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'link',
          href: '/docs/about/',
          target: {
            kind: 'route',
            href: '/docs/about/',
            routePath: '/about/',
          },
          children: [{ type: 'text', text: 'About' }],
        },
      ],
    })
    expect(body[1]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'link',
          href: expect.stringMatching(
            /^\/docs\/assets\/content\/page\/about\/brochure\.[0-9a-f]{8}\.pdf$/,
          ),
          target: {
            kind: 'asset',
            href: expect.stringMatching(/^\/docs\/assets\/content\/page\/about\/brochure\./),
            download: true,
          },
          children: [{ type: 'text', text: 'Download' }],
        },
      ],
    })
    expect(body[2]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'image',
          src: '/docs/assets/icons/github.svg',
          alt: 'Icon',
        },
      ],
    })
    expect(body[3]).toEqual({
      type: 'component',
      name: 'Button',
      props: { href: '/docs/releases/' },
      children: [
        {
          type: 'paragraph',
          children: [{ type: 'text', text: 'Go' }],
        },
      ],
      propTargets: {
        href: {
          kind: 'route',
          href: '/docs/releases/',
          routePath: '/releases/',
        },
      },
    })
    expect(body[4]).toEqual({
      type: 'component',
      name: 'Figure',
      props: {
        src: expect.stringMatching(
          /^\/docs\/assets\/content\/page\/about\/doc\.[0-9a-f]{8}\.png$/,
        ),
        caption: 'Doc',
      },
      children: [],
      propTargets: {
        src: {
          kind: 'asset',
          href: expect.stringMatching(/^\/docs\/assets\/content\/page\/about\/doc\./),
        },
      },
    })
    expect(data.globalBackground.src).toMatch(/^\/docs\/assets\/global\/yoku\./)
    expect(JSON.stringify(data)).not.toContain('/docs/docs/')

    const clientOptions = toClientThemeOptions(
      options,
      assetManifest.globalPublicPaths,
      '/docs/',
    )
    expect(clientOptions.brand.logo).toMatch(/^\/docs\/assets\/global\/logo\./)
    expect(clientOptions.brand.logo).not.toContain('/docs/docs/')
    expect(clientOptions.background.src).toMatch(/^\/docs\/assets\/global\/yoku\./)
    expect(clientOptions.background.src).not.toContain('/docs/docs/')
  })



  it('publishes cross-line Button/Notice content and hashed package PDF downloads', () => {
    const site = makeSite()
    const aboutDir = join(site.sourceDir, 'content', 'pages', 'about')
    write(
      join(aboutDir, 'zh.md'),
      `---\ntitle: 关于\ndescription: 关于我们\n---\n\n<Button\n  href="./assets/only.pdf">MyDownload</Button>\n\n<Notice\n  title="Tip">MyNotice</Notice>\n`,
    )
    writeBytes(join(aboutDir, 'assets', 'only.pdf'), Buffer.from('only-pdf'))
    const options = themeOptions()
    const built = buildSite({
      sourceDir: site.sourceDir,
      configDir: site.configDir,
      options,
      base: '/docs/',
    })
    const assetSources = selectAssetPackageSources({
      compiledPackages: built.compiledPackages,
      packages: built.packages,
      pages: built.site.pages,
    })
    const assetManifest = compileAssets({
      packages: assetSources,
      themeOptions: options,
      configDir: site.configDir,
      themeAssetsRoot: site.configDir,
      themeAssetPaths: [],
      base: '/docs/',
      destDir: site.destDir,
    })
    const compiled = built.site.pages.find((page) => page.identity === 'page:about')!
    const data = buildPageDataForPage({
      compiled,
      allPages: built.site.pages,
      packages: built.packages,
      compiledPackages: built.compiledPackages,
      assetManifest,
      options,
      definitions: built.definitions,
      base: '/docs/',
    })
    const body = data.locales.zh!.body
    expect(body).toHaveLength(2)
    expect(body[0]).toEqual({
      type: 'component',
      name: 'Button',
      props: {
        href: expect.stringMatching(
          /^\/docs\/assets\/content\/page\/about\/only\.[0-9a-f]{8}\.pdf$/,
        ),
      },
      children: [
        {
          type: 'paragraph',
          children: [{ type: 'text', text: 'MyDownload' }],
        },
      ],
      propTargets: {
        href: {
          kind: 'asset',
          href: expect.stringMatching(
            /^\/docs\/assets\/content\/page\/about\/only\.[0-9a-f]{8}\.pdf$/,
          ),
          download: true,
        },
      },
    })
    expect(body[1]).toEqual({
      type: 'component',
      name: 'Notice',
      props: { title: 'Tip' },
      children: [
        {
          type: 'paragraph',
          children: [{ type: 'text', text: 'MyNotice' }],
        },
      ],
    })
    const contentMap = assetManifest.contentPublicPaths['page:about']!
    expect(contentMap['./assets/only.pdf']).toMatch(
      /^\/docs\/assets\/content\/page\/about\/only\.[0-9a-f]{8}\.pdf$/,
    )
  })


  it('keeps multiline inline code OnlinePlayer examples out of assets and CSP', () => {
    const site = makeSite()
    const aboutDir = join(site.sourceDir, 'content', 'pages', 'about')
    const variants = [
      'if a<b, see `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'Example:\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '`start\n2. next\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '`start\n-*-\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n*\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n1.\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '<b and `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> if a<b, see `start\n> middle\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '--\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '===\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- item `start\n===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> quote `start\n===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> > quote `start\n> x\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- - item `start\n  ===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- > quote `start\n  --\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - > quote `start\n>   --\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\nend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- > text `start\n> quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - > text `start\n> > quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n\tend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n\tend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - 1.     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - >     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- - -     item `start\n      end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
    ]
    write(
      join(aboutDir, 'zh.md'),
      `---\ntitle: 关于\ndescription: 关于我们\n---\n\n${variants.join('\n\n')}\n`,
    )
    const options = themeOptions()
    const built = buildSite({
      sourceDir: site.sourceDir,
      configDir: site.configDir,
      options,
      base: '/docs/',
    })
    const assetSources = selectAssetPackageSources({
      compiledPackages: built.compiledPackages,
      packages: built.packages,
      pages: built.site.pages,
    })
    const compile = () =>
      compileAssets({
        packages: assetSources,
        themeOptions: options,
        configDir: site.configDir,
        themeAssetsRoot: site.configDir,
        themeAssetPaths: [],
        base: '/docs/',
        destDir: site.destDir,
      })

    // Missing example.mp3 must not fail the build.
    const assetManifest = compile()
    expect(
      assetManifest.contentPublicPaths['page:about']?.[
        './assets/example.mp3'
      ],
    ).toBeUndefined()

    const compiled = built.site.pages.find(
      (page) => page.identity === 'page:about',
    )!
    const data = buildPageDataForPage({
      compiled,
      allPages: built.site.pages,
      packages: built.packages,
      compiledPackages: built.compiledPackages,
      assetManifest,
      options,
      definitions: built.definitions,
      base: '/docs/',
    })
    const body = data.locales.zh!.body
    expect(JSON.stringify(body)).not.toContain('"name":"OnlinePlayer"')
    expect(JSON.stringify(body)).toContain(
      'start <OnlinePlayer type=\\"audio\\" link=\\"./assets/example.mp3\\" /> end',
    )
    const usages = scanOnlinePlayers(body)
    expect(usages).toEqual([])
    expect(collectCspFromOnlinePlayers(usages)['media-src']).toEqual([])

    // Even when the file exists, code examples must not publish it.
    writeBytes(
      join(aboutDir, 'assets', 'example.mp3'),
      Buffer.from('f01-mp3'),
    )
    const manifestWithFile = compile()
    expect(
      manifestWithFile.contentPublicPaths['page:about']?.[
        './assets/example.mp3'
      ],
    ).toBeUndefined()
  })

  it('supports package assets from Button/audio links and encodes reserved public paths', () => {
    const site = makeSite()
    const aboutDir = join(site.sourceDir, 'content', 'pages', 'about')
    write(
      join(aboutDir, 'zh.md'),
      `---\ntitle: 关于\ndescription: 关于我们\n---\n\n![R1](/assets/a%23b.png?x=1)\n\n![R2](/assets/a%3Fb.png)\n\n![R3](/assets/a%25b.png)\n\n![R4](/assets/%E4%B8%AD%E6%96%87%20a.png)\n\n<Button href="./assets/button-only.pdf">Button PDF</Button>\n\n<OnlinePlayer type="audio" link="./assets/sample.mp3" />\n`,
    )
    writeBytes(join(aboutDir, 'assets', 'button-only.pdf'), Buffer.from('button-pdf'))
    writeBytes(join(aboutDir, 'assets', 'sample.mp3'), Buffer.from('audio-mp3'))
    const options = themeOptions()
    const built = buildSite({
      sourceDir: site.sourceDir,
      configDir: site.configDir,
      options,
      base: '/docs/',
    })
    const assetSources = selectAssetPackageSources({
      compiledPackages: built.compiledPackages,
      packages: built.packages,
      pages: built.site.pages,
    })
    const assetManifest = compileAssets({
      packages: assetSources,
      themeOptions: options,
      configDir: site.configDir,
      themeAssetsRoot: site.configDir,
      themeAssetPaths: [],
      base: '/docs/',
      destDir: site.destDir,
    })
    const compiled = built.site.pages.find((page) => page.identity === 'page:about')!
    const data = buildPageDataForPage({
      compiled,
      allPages: built.site.pages,
      packages: built.packages,
      compiledPackages: built.compiledPackages,
      assetManifest,
      options,
      definitions: built.definitions,
      base: '/docs/',
    })
    const body = data.locales.zh!.body
    expect(body[0]).toEqual({
      type: 'paragraph',
      children: [
        { type: 'image', src: '/docs/assets/a%23b.png?x=1', alt: 'R1' },
      ],
    })
    expect(body[1]).toEqual({
      type: 'paragraph',
      children: [{ type: 'image', src: '/docs/assets/a%3Fb.png', alt: 'R2' }],
    })
    expect(body[2]).toEqual({
      type: 'paragraph',
      children: [{ type: 'image', src: '/docs/assets/a%25b.png', alt: 'R3' }],
    })
    expect(body[3]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'image',
          src: '/docs/assets/%E4%B8%AD%E6%96%87%20a.png',
          alt: 'R4',
        },
      ],
    })
    const button = body[4]!
    expect(button).toEqual({
      type: 'component',
      name: 'Button',
      props: {
        href: expect.stringMatching(
          /^\/docs\/assets\/content\/page\/about\/button-only\.[0-9a-f]{8}\.pdf$/,
        ),
      },
      children: [
        { type: 'paragraph', children: [{ type: 'text', text: 'Button PDF' }] },
      ],
      propTargets: {
        href: {
          kind: 'asset',
          href: expect.stringMatching(
            /^\/docs\/assets\/content\/page\/about\/button-only\./,
          ),
          download: true,
        },
      },
    })
    const player = body[5]!
    expect(player).toEqual({
      type: 'component',
      name: 'OnlinePlayer',
      props: {
        type: 'audio',
        link: expect.stringMatching(
          /^\/docs\/assets\/content\/page\/about\/sample\.[0-9a-f]{8}\.mp3$/,
        ),
      },
      children: [],
      propTargets: {
        link: {
          kind: 'asset',
          href: expect.stringMatching(
            /^\/docs\/assets\/content\/page\/about\/sample\./,
          ),
          download: true,
        },
      },
    })
    const contentMap = assetManifest.contentPublicPaths['page:about']!
    expect(contentMap['./assets/button-only.pdf']).toMatch(
      /^\/docs\/assets\/content\/page\/about\/button-only\./,
    )
    expect(contentMap['./assets/sample.mp3']).toMatch(
      /^\/docs\/assets\/content\/page\/about\/sample\./,
    )
  })

  it('compiles content/footer locale Markdown and footer assets into page data', () => {
    const site = makeSite()
    const footerDir = join(site.sourceDir, 'content', 'footer')
    write(
      join(footerDir, 'zh.md'),
      `中文页脚\n\n<SocialLinks />\n\n<Divider />\n\n<LanguageSwitcher />\n\n<Figure src="./assets/footer.png" alt="Footer" />`,
    )
    write(
      join(footerDir, 'en.md'),
      `English footer\n\n<LanguageSwitcher />`,
    )
    writeBytes(join(footerDir, 'assets', 'footer.png'), Buffer.from('footer-png'))
    const options = themeOptions()
    const built = buildSite({
      sourceDir: site.sourceDir,
      configDir: site.configDir,
      options,
      base: '/docs/',
    })
    expect(built.footer?.locales.zh?.filePath).toBe(join(footerDir, 'zh.md'))
    expect(
      built.site.pages.some((page) => page.url.routePath === '/footer/'),
    ).toBe(false)

    const assetSources = selectAssetPackageSources({
      compiledPackages: built.compiledPackages,
      packages: built.packages,
      pages: built.site.pages,
      footer: built.footer,
    })
    const assetManifest = compileAssets({
      packages: assetSources,
      themeOptions: options,
      configDir: site.configDir,
      themeAssetsRoot: site.configDir,
      themeAssetPaths: [],
      base: '/docs/',
      destDir: site.destDir,
    })
    expect(
      assetManifest.contentPublicPaths.footer?.['./assets/footer.png'],
    ).toMatch(
      /^\/docs\/assets\/content\/footer\/footer\.[0-9a-f]{8}\.png$/,
    )
    expect(
      existsSync(
        join(
          site.destDir,
          'assets/content/footer',
          assetManifest.contentPublicPaths.footer!['./assets/footer.png']!
            .split('/')
            .at(-1)!,
        ),
      ),
    ).toBe(true)

    const compiled = built.site.pages.find((page) => page.identity === 'home')!
    const data = buildPageDataForPage({
      compiled,
      allPages: built.site.pages,
      packages: built.packages,
      compiledPackages: built.compiledPackages,
      assetManifest,
      options,
      definitions: built.definitions,
      footer: built.footer,
      base: '/docs/',
    })
    expect(data.footer?.zh).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: '中文页脚' }] },
      { type: 'component', name: 'SocialLinks', props: {}, children: [] },
      { type: 'component', name: 'Divider', props: {}, children: [] },
      { type: 'component', name: 'LanguageSwitcher', props: {}, children: [] },
      {
        type: 'component',
        name: 'Figure',
        props: {
          src: expect.stringMatching(
            /^\/docs\/assets\/content\/footer\/footer\.[0-9a-f]{8}\.png$/,
          ),
          alt: 'Footer',
        },
        children: [],
        propTargets: {
          src: {
            kind: 'asset',
            href: expect.stringMatching(
              /^\/docs\/assets\/content\/footer\/footer\./,
            ),
          },
        },
      },
    ])
    expect(data.footer?.en).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'English footer' }] },
      { type: 'component', name: 'LanguageSwitcher', props: {}, children: [] },
    ])
    expect(JSON.stringify(data)).not.toContain('/docs/docs/')
  })

  it('threads entry cover thumbnails into home and release index page data', async () => {
    const site = makeSite()
    const options = themeOptions()
    const png = await sharp({
      create: {
        width: 1000,
        height: 1000,
        channels: 3,
        background: { r: 20, g: 40, b: 60 },
      },
    })
      .png()
      .toBuffer()
    for (let i = 1; i <= 8; i += 1) {
      writeBytes(
        join(site.sourceDir, 'content', 'releases', `r${i}`, 'assets', 'artwork.png'),
        png,
      )
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const built = buildSite({
        sourceDir: site.sourceDir,
        configDir: site.configDir,
        options,
        base: '/',
      })
      const assetSources = selectAssetPackageSources({
        compiledPackages: built.compiledPackages,
        packages: built.packages,
        pages: built.site.pages,
      })
      const initial = compileAssets({
        packages: assetSources,
        themeOptions: options,
        configDir: site.configDir,
        themeAssetsRoot: site.configDir,
        themeAssetPaths: [],
        base: '/',
        destDir: site.destDir,
      })
      const { assetManifest } = await processImageAssets({
        assetManifest: initial,
        packages: built.packages,
        compiledPackages: built.compiledPackages,
        ...(built.footer === undefined ? {} : { footer: built.footer }),
        options,
        base: '/',
        destDir: site.destDir,
      })
      const dataFor = (identity: string): SynctrolPageData => {
        const compiled = built.site.pages.find(
          (page) => page.identity === identity,
        )!
        return buildPageDataForPage({
          compiled,
          allPages: built.site.pages,
          packages: built.packages,
          compiledPackages: built.compiledPackages,
          assetManifest,
          options,
          definitions: built.definitions,
        })
      }

      const home = dataFor('home')
      const homeView = home.locales.zh!.view
      if (homeView.kind !== 'home') throw new Error('expected home view')
      expect(homeView.latestRelease?.artworkThumbnail).toMatch(
        /^\/assets\/content\/release\/r8\/artwork\.thumb\.[0-9a-f]{8}\.png$/,
      )
      expect(homeView.latestRelease?.artwork).not.toBe(
        homeView.latestRelease?.artworkThumbnail,
      )
      for (const tile of homeView.releases.slice(0, 7)) {
        expect(tile.artworkThumbnail).toMatch(
          /^\/assets\/content\/release\/r\d\/artwork\.thumb\.[0-9a-f]{8}\.png$/,
        )
      }
      expect(homeView.releases[7]?.artworkThumbnail).toMatch(
        /^\/assets\/content\/release\/r1\/artwork\.thumb\.[0-9a-f]{8}\.png$/,
      )

      const releaseIndex = dataFor('release-index')
      const releaseView = releaseIndex.locales.zh!.view
      if (releaseView.kind !== 'release-index') {
        throw new Error('expected release-index view')
      }
      expect(releaseView.tiles).toHaveLength(8)
      for (const tile of releaseView.tiles) {
        expect(tile.artworkThumbnail).toMatch(
          /^\/assets\/content\/release\/r\d\/artwork\.thumb\.[0-9a-f]{8}\.png$/,
        )
      }
      const newsIndex = dataFor('news-index')
      expect(JSON.stringify(newsIndex)).not.toContain('artworkThumbnail')
    } finally {
      warn.mockRestore()
    }
  })
})
