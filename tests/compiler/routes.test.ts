import { describe, expect, it } from 'vitest'
import { buildUrlLayers } from '../../src/compiler/url-layers'
import { resolveDetailPathSuffix } from '../../src/compiler/path-suffix'
import { resolveThemeOptions } from '../../src/shared/options'
import type { RouteContentPackage } from '../../src/shared/types'

const options = resolveThemeOptions({
  siteUrl: 'https://example.com',
  mainLocale: 'zh',
  locales: { zh: { lang: 'zh-CN', label: '中文' } },
  palette: {
    base: '#001F42',
    surface: '#00345D',
    accent: '#79A1C0',
    highlight: '#D0DEE8',
  },
  brand: { logo: './l.svg', mobileLogo: './m.svg', textBrand: './t.png' },
  background: { src: './bg.mp4' },
  seo: {
    name: 'Example',
    description: 'Description',
    defaultImage: './s.png',
    organization: { name: 'Example', logo: './l.svg' },
    collections: {
      release: { title: 'Releases', description: 'Releases' },
      news: { title: 'News', description: 'News' },
    },
  },
})

function pkg(overrides: Partial<RouteContentPackage>): RouteContentPackage {
  return {
    dir: '/content/example',
    identity: 'page:example',
    type: 'page',
    slug: 'example',
    draft: false,
    tags: [],
    locales: {},
    ...overrides,
  }
}

describe('single-URL route helpers', () => {
  it('prefixes base for public and absolute URLs without locale segments', () => {
    const layers = buildUrlLayers({
      pathSuffix: '/releases/demo/',
      base: '/repo/',
      siteUrl: 'https://example.com',
    })
    expect(layers).toEqual({
      routePath: '/releases/demo/',
      outputPath: 'releases/demo/index.html',
      publicPath: '/repo/releases/demo/',
      absoluteUrl: 'https://example.com/repo/releases/demo/',
    })
    expect(
      buildUrlLayers({ pathSuffix: '/', base: '/repo/', siteUrl: 'https://example.com' }),
    ).toMatchObject({
      routePath: '/',
      outputPath: 'index.html',
      publicPath: '/repo/',
    })
  })

  it('resolves default and shared custom path suffixes', () => {
    expect(resolveDetailPathSuffix(pkg({ type: 'release', slug: '.demo' }), options)).toBe(
      '/releases/.demo/',
    )
    expect(resolveDetailPathSuffix(pkg({ type: 'home', slug: null }), options)).toBe('/')
    expect(
      resolveDetailPathSuffix(
        pkg({ type: 'page', path: '/custom/about/' }),
        options,
      ),
    ).toBe('/custom/about/')
  })

  it('rejects remapping the home path', () => {
    expect(() =>
      resolveDetailPathSuffix(pkg({ type: 'home', slug: null, path: '/x/' }), options),
    ).toThrow(/HOME_PATH_REMAP|Home always uses/)
  })
})
