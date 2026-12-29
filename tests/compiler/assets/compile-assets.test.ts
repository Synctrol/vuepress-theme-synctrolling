import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isDiagnosticError } from '../../../src/compiler/diagnostics'
import { compileAssets } from '../../../src/compiler/assets/compile-assets'
import { hashFileContents } from '../../../src/compiler/assets/hash'
import { themeOptions } from '../../helpers/asset-fixtures'
import { toClientThemeOptions } from '../../../src/shared/client-options'
import type { AssetPackageSource } from '../../../src/shared/asset-types'

const fixtureRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../fixtures/assets/compile',
)

function packages(): AssetPackageSource[] {
  const homeDir = join(fixtureRoot, 'content/home')
  const releaseDir = join(fixtureRoot, 'content/releases/first-release')
  return [
    {
      packageDir: homeDir,
      type: 'home',
      slug: null,
      declaredPaths: [],
      localeMarkdown: [
        {
          filePath: join(homeDir, 'zh.md'),
          body: readFileSync(join(homeDir, 'zh.md'), 'utf8'),
        },
      ],
    },
    {
      packageDir: releaseDir,
      type: 'release',
      slug: 'first-release',
      declaredPaths: ['./assets/cover.webp'],
      localeMarkdown: [
        {
          filePath: join(releaseDir, 'zh.md'),
          body: readFileSync(join(releaseDir, 'zh.md'), 'utf8'),
        },
      ],
    },
  ]
}

describe('compileAssets', () => {
  it('hashes content, global, and theme assets and writes them under dest', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-assets-'))
    const manifest = compileAssets({
      packages: packages(),
      themeOptions: themeOptions(),
      configDir: join(fixtureRoot, '.vuepress'),
      themeAssetsRoot: join(fixtureRoot, 'theme-assets'),
      themeAssetPaths: ['./grid.svg'],
      base: '/docs/',
      destDir,
    })

    const releaseCover = manifest.assets.find((asset) =>
      asset.sourcePath.endsWith('first-release/assets/cover.webp'),
    )
    expect(releaseCover?.kind).toBe('content')
    expect(releaseCover?.assetPath).toMatch(
      /^\/assets\/content\/release\/first-release\/cover\.[0-9a-f]{8}\.webp$/,
    )
    expect(releaseCover?.publicPath.startsWith('/docs/assets/content/')).toBe(
      true,
    )
    expect(releaseCover?.absoluteUrl.startsWith('https://synctrol.com/docs/')).toBe(
      true,
    )
    expect(
      existsSync(join(destDir, releaseCover!.assetPath.slice(1))),
    ).toBe(true)

    const homeBody = manifest.contentPublicPaths.home['./assets/body.webp']
    expect(homeBody).toMatch(/^\/docs\/assets\/content\/home\/body\.[0-9a-f]{8}\.webp$/)

    expect(manifest.globalPublicPaths['./assets/logo.svg']).toMatch(
      /^\/docs\/assets\/global\/logo\.[0-9a-f]{8}\.svg$/,
    )

    const themeGrid = manifest.assets.find((asset) =>
      asset.sourcePath.endsWith('theme-assets/grid.svg'),
    )
    expect(themeGrid?.assetPath).toMatch(/^\/assets\/theme\/grid\.[0-9a-f]{8}\.svg$/)

    expect(
      manifest.assets.some((asset) =>
        asset.sourcePath.includes(`${join('.vuepress', 'public')}`),
      ),
    ).toBe(false)
    expect(existsSync(join(destDir, 'CNAME'))).toBe(false)
  })

  it('does not mirror content assets into .vuepress/public', () => {
    const work = mkdtempSync(join(tmpdir(), 'synctrol-assets-mirror-'))
    const configDir = join(work, '.vuepress')
    cpSync(join(fixtureRoot, '.vuepress'), configDir, { recursive: true })
    rmSync(join(configDir, 'public', 'assets'), {
      recursive: true,
      force: true,
    })
    const destDir = join(work, 'dist')
    const manifest = compileAssets({
      packages: packages(),
      themeOptions: themeOptions(),
      configDir,
      themeAssetsRoot: join(fixtureRoot, 'theme-assets'),
      themeAssetPaths: ['./grid.svg'],
      base: '/',
      destDir,
    })
    expect(existsSync(join(configDir, 'public', 'assets'))).toBe(false)
    for (const asset of manifest.assets.filter(
      (item) => item.kind === 'content',
    )) {
      expect(existsSync(join(destDir, asset.assetPath.slice(1)))).toBe(true)
    }
  })

  it('handles percent-encoded and Unicode asset refs consistently', () => {
    const work = mkdtempSync(join(tmpdir(), 'synctrol-assets-unicode-'))
    const packageDir = join(work, 'home')
    mkdirSync(join(packageDir, 'assets'), { recursive: true })
    writeFileSync(join(packageDir, 'assets', '封面 图.webp'), 'cover')
    const destDir = join(work, 'dist')
    const manifest = compileAssets({
      packages: [
        {
          packageDir,
          type: 'home',
          slug: null,
          declaredPaths: [],
          localeMarkdown: [
            {
              filePath: join(packageDir, 'zh.md'),
              body: [
                '![封面](./assets/封面 图.webp)',
                '',
                "<Figure src='./assets/封面 图.webp' caption=\"Cover\" />",
              ].join('\n'),
            },
          ],
        },
      ],
      themeOptions: themeOptions({
        seo: {
          name: 'Synctrol',
          description: 'd',
          defaultImage: '/images/og.png',
          organization: { name: 'Synctrol', logo: '/images/logo.png' },
          collections: {
            release: { title: 'R', description: 'r' },
            news: { title: 'N', description: 'n' },
          },
        },
        socialLinks: { items: [] },
        brand: {
          logo: '/images/logo.svg',
          mobileLogo: '/images/mobile-logo.svg',
          textBrand: '/images/text-brand.png',
        },
        background: { src: '/media/yoku.mp4' },
        release: {
          urlSegment: 'releases',
          index: { enabled: true, pagination: 12 },
        },
      }),
      configDir: join(fixtureRoot, '.vuepress'),
      themeAssetsRoot: join(fixtureRoot, 'theme-assets'),
      themeAssetPaths: [],
      base: '/docs/',
      destDir,
    })
    const publicPath =
      manifest.contentPublicPaths.home['./assets/封面 图.webp']
    expect(publicPath).toMatch(
      /^\/docs\/assets\/content\/home\/%E5%B0%81%E9%9D%A2%20%E5%9B%BE\.[0-9a-f]{8}\.webp$/,
    )
    expect(
      manifest.contentPublicPaths.home['assets/封面 图.webp'],
    ).toBe(publicPath)
    const asset = manifest.assets.find((item) =>
      item.sourcePath.endsWith('封面 图.webp'),
    )
    expect(asset).toBeDefined()
    expect(asset?.publicPath).toBe(publicPath)
    expect(asset?.absoluteUrl).toMatch(/^https:\/\/synctrol\.com\/docs\//)
    expect(asset?.absoluteUrl).toContain('%E5%B0%81%E9%9D%A2%20%E5%9B%BE')
    expect(existsSync(join(destDir, asset!.assetPath.slice(1)))).toBe(true)
  })


  it('does not double-decode asset refs during collection and resolution', () => {
    const work = mkdtempSync(join(tmpdir(), 'synctrol-assets-decode-once-'))
    const packageDir = join(work, 'home')
    mkdirSync(join(packageDir, 'assets'), { recursive: true })
    writeFileSync(join(packageDir, 'assets', 'cover.webp'), 'cover')
    const destDir = join(work, 'dist')
    try {
      compileAssets({
        packages: [
          {
            packageDir,
            type: 'home',
            slug: null,
            declaredPaths: [],
            localeMarkdown: [
              {
                filePath: join(packageDir, 'zh.md'),
                body: '![cover](./assets/%2563over.webp)',
              },
            ],
          },
        ],
        themeOptions: themeOptions({
          seo: {
            name: 'Synctrol',
            description: 'd',
            defaultImage: '/images/og.png',
            organization: { name: 'Synctrol', logo: '/images/logo.png' },
            collections: {
              release: { title: 'R', description: 'r' },
              news: { title: 'N', description: 'n' },
            },
          },
          socialLinks: { items: [] },
          brand: {
            logo: '/images/logo.svg',
            mobileLogo: '/images/mobile-logo.svg',
            textBrand: '/images/text-brand.png',
          },
          background: { src: '/media/yoku.mp4' },
          release: {
            urlSegment: 'releases',
            index: { enabled: true, pagination: 12 },
          },
        }),
        configDir: join(fixtureRoot, '.vuepress'),
        themeAssetsRoot: join(fixtureRoot, 'theme-assets'),
        themeAssetPaths: [],
        base: '/',
        destDir,
      })
      expect.unreachable('expected missing %63over.webp asset')
    } catch (error) {
      expect(isDiagnosticError(error)).toBe(true)
      if (isDiagnosticError(error)) {
        expect(error.diagnostics[0]?.code).toBe('ASSET_MISSING')
      }
    }
  })

  it('does not hash root-absolute global option refs', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-assets-abs-'))
    const manifest = compileAssets({
      packages: [],
      themeOptions: themeOptions({
        seo: {
          name: 'Synctrol',
          description: 'd',
          defaultImage: '/images/og.png',
          organization: { name: 'Synctrol', logo: '/images/logo.png' },
          collections: {
            release: { title: 'R', description: 'r' },
            news: { title: 'N', description: 'n' },
          },
        },
        socialLinks: { items: [] },
        brand: {
          logo: '/images/logo.svg',
          mobileLogo: '/images/mobile-logo.svg',
          textBrand: '/images/text-brand.png',
        },
        background: { src: '/media/yoku.mp4' },
        release: {
          urlSegment: 'releases',
          index: {
            enabled: true,
            pagination: 12,
                                  },
        },
      }),
      configDir: join(fixtureRoot, '.vuepress'),
      themeAssetsRoot: join(fixtureRoot, 'theme-assets'),
      themeAssetPaths: [],
      base: '/',
      destDir,
    })
    expect(Object.keys(manifest.globalPublicPaths)).toEqual([])
    expect(manifest.assets.filter((a) => a.kind === 'global')).toEqual([])
  })

  it('fails when Markdown contains raw HTML relative assets', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-assets-bad-'))
    const homeDir = join(fixtureRoot, 'content/home')
    try {
      compileAssets({
        packages: [
          {
            packageDir: homeDir,
            type: 'home',
            slug: null,
            declaredPaths: [],
            localeMarkdown: [
              {
                filePath: join(homeDir, 'zh.md'),
                body: '<img src="./assets/body.webp" alt="x">',
              },
            ],
          },
        ],
        themeOptions: themeOptions(),
        configDir: join(fixtureRoot, '.vuepress'),
        themeAssetsRoot: join(fixtureRoot, 'theme-assets'),
        themeAssetPaths: [],
        base: '/',
        destDir,
      })
      expect.unreachable('expected raw html failure')
    } catch (error) {
      expect(isDiagnosticError(error)).toBe(true)
      if (isDiagnosticError(error)) {
        expect(error.diagnostics[0]?.code).toBe('ASSET_RAW_HTML_RELATIVE')
      }
    }
  })

  it('rejects .vuepress/public refs before hashing or copying into dest', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-assets-public-'))
    const publicCname = join(fixtureRoot, '.vuepress/public/CNAME')
    const pollutedName = `CNAME.${hashFileContents(readFileSync(publicCname))}`

    try {
      compileAssets({
        packages: [],
        themeOptions: themeOptions({
          seo: {
            name: 'Synctrol',
            description: 'd',
            defaultImage: './public/CNAME',
            organization: { name: 'Synctrol', logo: '/images/logo.png' },
            collections: {
              release: { title: 'R', description: 'r' },
              news: { title: 'N', description: 'n' },
            },
          },
          socialLinks: { items: [] },
          release: {
            urlSegment: 'releases',
            index: {
              enabled: true,
              pagination: 12,
                                        },
          },
        }),
        configDir: join(fixtureRoot, '.vuepress'),
        themeAssetsRoot: join(fixtureRoot, 'theme-assets'),
        themeAssetPaths: [],
        base: '/',
        destDir,
      })
      expect.unreachable('expected .vuepress/public rejection')
    } catch (error) {
      expect(String(error)).toMatch(
        /\.vuepress\/public|must not enter the hashed asset pipeline/i,
      )
    }

    expect(existsSync(join(destDir, 'assets/global', pollutedName))).toBe(false)
    const written = existsSync(destDir)
      ? readdirSync(destDir, { recursive: true }).map(String)
      : []
    expect(written.some((entry) => entry.includes('CNAME'))).toBe(false)
  })

  it('resolves global asset refs with query, fragment and reserved/Unicode paths', () => {
    const work = mkdtempSync(join(tmpdir(), 'synctrol-global-refs-'))
    const configDir = join(work, '.vuepress')
    mkdirSync(join(configDir, 'assets'), { recursive: true })
    mkdirSync(join(configDir, 'media'), { recursive: true })
    writeFileSync(join(configDir, 'assets', 'logo.svg'), '<svg/>')
    writeFileSync(join(configDir, 'assets', '图标 图.svg'), '<svg/>')
    writeFileSync(join(configDir, 'assets', '100%.svg'), '<svg/>')
    writeFileSync(join(configDir, 'media', 'bg.mp4'), 'video')
    const options = themeOptions({
      siteUrl: 'https://synctrol.com',
      seo: {
        name: 'Synctrol',
        description: 'd',
        defaultImage: './assets/logo.svg',
        organization: { name: 'Synctrol', logo: './assets/logo.svg' },
        collections: {
          release: { title: 'R', description: 'r' },
          news: { title: 'N', description: 'n' },
        },
      },
      socialLinks: {
        items: [
          {
            label: 'GitHub',
            icon: './assets/图标 图.svg?x=1#icon',
            url: 'https://github.com/synctrol',
          },
        ],
      },
      brand: {
        logo: './assets/logo.svg?v=2#logo',
        mobileLogo: './assets/图标 图.svg',
        textBrand: './assets/100%.svg',
      },
      background: { src: './media/bg.mp4?v=2' },
      release: {
        urlSegment: 'releases',
        index: { enabled: true, pagination: 12 },
      },
    })
    const manifest = compileAssets({
      packages: [],
      themeOptions: options,
      configDir,
      themeAssetsRoot: configDir,
      themeAssetPaths: [],
      base: '/docs/',
      destDir: join(work, 'dist'),
    })
    const clientOptions = toClientThemeOptions(
      options,
      manifest.globalPublicPaths,
      '/docs/',
    )
    expect(clientOptions.brand.logo).toMatch(
      /^\/docs\/assets\/global\/logo\.[0-9a-f]{8}\.svg\?v=2#logo$/,
    )
    expect(clientOptions.brand.mobileLogo).toMatch(
      /^\/docs\/assets\/global\/%E5%9B%BE%E6%A0%87%20%E5%9B%BE\.[0-9a-f]{8}\.svg$/,
    )
    expect(clientOptions.brand.textBrand).toMatch(
      /^\/docs\/assets\/global\/100%25\.[0-9a-f]{8}\.svg$/,
    )
    expect(clientOptions.background.src).toMatch(
      /^\/docs\/assets\/global\/bg\.[0-9a-f]{8}\.mp4\?v=2$/,
    )
    expect(clientOptions.socialLinks.items[0]?.icon).toMatch(
      /^\/docs\/assets\/global\/%E5%9B%BE%E6%A0%87%20%E5%9B%BE\.[0-9a-f]{8}\.svg\?x=1#icon$/,
    )
  })

})
