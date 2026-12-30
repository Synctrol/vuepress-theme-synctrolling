import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  isDiagnosticError,
  SynctrolDiagnosticError,
} from '../../src/compiler/diagnostics'
import { parseContentManifest } from '../../src/compiler/manifest'

interface ManifestFixture {
  root: string
  dir: string
  path: string
}

const temporaryRoots = new Set<string>()

function writeManifest(
  body: string,
  packageName = 'content-package',
): ManifestFixture {
  const root = mkdtempSync(join(tmpdir(), 'synctrol-manifest-'))
  temporaryRoots.add(root)
  const dir = join(root, packageName)
  mkdirSync(dir)
  const path = join(dir, 'content.yml')
  writeFileSync(path, body, 'utf8')
  return { root, dir, path }
}

afterEach(() => {
  for (const root of temporaryRoots) {
    rmSync(root, { force: true, recursive: true })
  }
  temporaryRoots.clear()
})

function expectDiagnostic(
  fixture: ManifestFixture,
  code: string,
  message: RegExp | string,
  mainLocale?: string,
): void {
  try {
    parseContentManifest(fixture.path, fixture.dir, mainLocale)
    expect.unreachable('should have thrown')
  } catch (error) {
    expect(error).toBeInstanceOf(SynctrolDiagnosticError)
    expect(isDiagnosticError(error)).toBe(true)
    if (isDiagnosticError(error)) {
      expect(error.diagnostics).toHaveLength(1)
      expect(error.diagnostics[0]).toMatchObject({
        severity: 'error',
        code,
        path: fixture.path,
      })
      if (typeof message === 'string') {
        expect(error.diagnostics[0]!.message).toContain(message)
      } else {
        expect(error.diagnostics[0]!.message).toMatch(message)
      }
    }
  }
}

const palette = `palette:
  base: '#001B33'
  surface: '#0E4A5C'
  accent: '#7FB7C4'
  highlight: '#D8EEF2'`

describe('parseContentManifest', () => {
  it('parses release presentation fields and defaults slug to the directory name', () => {
    const fixture = writeManifest(
      `
type: release
date: 2026-08-11
draft: true
artwork: ./assets/album-entry.webp
sharingImage: ./assets/article-cover.webp
logo: ./assets/logo.svg
logoEffect: light
backdrop: ./assets/backdrop.mp4
hint:
  zh: 2026 专辑
  en: 2026 Album
path: /releases/custom/
${palette}
`,
      'first-release',
    )

    expect(parseContentManifest(fixture.path, fixture.dir, 'zh')).toEqual({
      type: 'release',
      slug: 'first-release',
      date: '2026-08-11',
      draft: true,
      artwork: './assets/album-entry.webp',
      sharingImage: './assets/article-cover.webp',
      logo: './assets/logo.svg',
      logoEffect: 'light',
      backdrop: './assets/backdrop.mp4',
      hint: { zh: '2026 专辑', en: '2026 Album' },
      path: '/releases/custom/',
      palette: {
        base: '#001B33',
        surface: '#0E4A5C',
        accent: '#7FB7C4',
        highlight: '#D8EEF2',
      },
    })
  })

  it('accepts video, GIF and image backdrops', () => {
    for (const backdrop of ['a.mp4', 'a.webm', 'a.gif', 'a.apng', 'a.png', 'a.jpg', 'a.webp', 'a.avif']) {
      const fixture = writeManifest(`type: release\ndate: 2026-01-01\nbackdrop: ./assets/${backdrop}\n${palette}`)
      const parsed = parseContentManifest(fixture.path, fixture.dir)
      expect(parsed.type).toBe('release')
      if (parsed.type === 'release') {
        expect(parsed.backdrop).toBe(`./assets/${backdrop}`)
      }
    }
  })

  it('parses an optional normalized backdropCenter focal point', () => {
    const fixture = writeManifest(
      `type: release\ndate: 2026-01-01\nbackdrop: ./assets/backdrop.webp\nbackdropCenter: [0.3, 0.7]\n${palette}`,
    )
    const parsed = parseContentManifest(fixture.path, fixture.dir)
    expect(parsed.type).toBe('release')
    if (parsed.type === 'release') {
      expect(parsed.backdropCenter).toEqual([0.3, 0.7])
    }

    for (const invalid of [
      'backdropCenter: [0.5]',
      'backdropCenter: [0.5, 0.5, 0.5]',
      'backdropCenter: [1.2, 0.5]',
      'backdropCenter: [-0.1, 0.5]',
      'backdropCenter: [0.5, -0.1]',
      'backdropCenter: [0.5, 1.2]',
      'backdropCenter: { x: 0.5, y: 0.5 }',
      'backdropCenter: 0.5',
    ]) {
      const bad = writeManifest(
        `type: release\ndate: 2026-01-01\n${invalid}\n${palette}`,
      )
      expectDiagnostic(bad, 'INVALID_BACKDROP_CENTER', /backdropCenter/)
    }
  })

  it('requires a complete valid four-color palette on every release', () => {
    const missing = writeManifest('type: release\ndate: 2026-01-01')
    expectDiagnostic(missing, 'INVALID_PALETTE', /palette/)

    const invalid = writeManifest(
      `type: release\ndate: 2026-01-01\npalette:\n  base: '#000000'\n  surface: '#111111'\n  accent: nope\n  highlight: '#ffffff'`,
    )
    expectDiagnostic(invalid, 'INVALID_PALETTE', /palette\.accent/)
  })

  it('accepts none, dark and light logoEffect values and rejects unknown ones', () => {
    for (const effect of ['none', 'dark', 'light']) {
      const fixture = writeManifest(
        `type: release\ndate: 2026-01-01\nlogoEffect: ${effect}\n${palette}`,
      )
      const parsed = parseContentManifest(fixture.path, fixture.dir, 'zh')
      expect(parsed.type).toBe('release')
      if (parsed.type === 'release') {
        expect(parsed.logoEffect).toBe(effect)
      }
    }
    const invalid = writeManifest(
      `type: release\ndate: 2026-01-01\nlogoEffect: bright\n${palette}`,
    )
    expectDiagnostic(invalid, 'INVALID_LOGO_EFFECT', /logoEffect/)
  })

  it('rejects unsupported backdrop media and empty asset strings', () => {
    const badBackdrop = writeManifest(
      `type: release\ndate: 2026-01-01\nbackdrop: ./assets/file.txt\n${palette}`,
    )
    expectDiagnostic(badBackdrop, 'INVALID_BACKDROP', /backdrop/)

    const badLogo = writeManifest(
      `type: release\ndate: 2026-01-01\nlogo: ''\n${palette}`,
    )
    expectDiagnostic(badLogo, 'INVALID_LOGO', /logo/)

    const badLogoEffect = writeManifest(
      `type: release\ndate: 2026-01-01\nlogoEffect: bright\n${palette}`,
    )
    expectDiagnostic(
      badLogoEffect,
      'INVALID_LOGO_EFFECT',
      /logoEffect/,
    )
  })

  it('requires hint to be a multilanguage value containing mainLocale', () => {
    const fixture = writeManifest(
      `type: release\ndate: 2026-01-01\nhint:\n  en: Album only\n${palette}`,
    )
    expectDiagnostic(
      fixture,
      'INVALID_HINT',
      /hint\.zh.*mainLocale "zh"/,
      'zh',
    )
  })

  it('only accepts a single shared path string', () => {
    const mapPath = writeManifest(
      `type: news\ndate: 2026-01-01\ntags: []\npath:\n  zh: /zh/news/\n  en: /en/news/`,
    )
    expectDiagnostic(mapPath, 'INVALID_PATH', /path/)
  })

  it('rejects top-level links and unknown fields', () => {
    const links = writeManifest('type: news\ndate: 2026-01-01\ntags: []\nlinks: []')
    expectDiagnostic(links, 'ILLEGAL_LINKS', /links/)

    const unknown = writeManifest(
      `type: release\ndate: 2026-01-01\ncoverArt: ./x.webp\n${palette}`,
    )
    expectDiagnostic(unknown, 'UNKNOWN_FIELD', /coverArt/)

    const legacyCover = writeManifest(
      'type: page\nslug: about\ncover: ./cover.webp',
    )
    expectDiagnostic(legacyCover, 'UNKNOWN_FIELD', /cover/)
  })

  it('parses news and page manifests', () => {
    const news = writeManifest(
      `type: news\nslug: launch\ndate: 2026-08-11\nupdated: 2026-08-12\ntags: [release]\nartwork: ./a.webp\nsharingImage: ./c.webp\nbackdrop: ./backdrop.webp\npath: /updates/launch/`,
    )
    expect(parseContentManifest(news.path, news.dir)).toEqual({
      type: 'news',
      slug: 'launch',
      date: '2026-08-11',
      updated: '2026-08-12',
      draft: false,
      tags: ['release'],
      artwork: './a.webp',
      sharingImage: './c.webp',
      backdrop: './backdrop.webp',
      path: '/updates/launch/',
    })

    const page = writeManifest(
      'type: page\nslug: about\nartwork: ./art.webp\nsharingImage: ./cover.webp',
    )
    expect(parseContentManifest(page.path, page.dir)).toEqual({
      type: 'page',
      slug: 'about',
      draft: false,
      artwork: './art.webp',
      sharingImage: './cover.webp',
    })

    const home = writeManifest('type: home\ndraft: false')
    expect(parseContentManifest(home.path, home.dir)).toEqual({
      type: 'home',
      draft: false,
    })
  })

  it('validates dates, date order, slugs, tags and dangerous keys', () => {
    expectDiagnostic(
      writeManifest('type: news\ndate: 2026-02-30\ntags: []'),
      'INVALID_DATE',
      /date/,
    )
    expectDiagnostic(
      writeManifest('type: news\ndate: 2026-02-03\nupdated: 2026-02-01\ntags: []'),
      'INVALID_DATE_ORDER',
      /updated/,
    )
    expectDiagnostic(
      writeManifest('type: news\ndate: 2026-02-01\ntags: [1]'),
      'INVALID_TAGS',
      /tags/,
    )
    expectDiagnostic(
      writeManifest('type: page\nslug: "a/b"'),
      'INVALID_SLUG',
      /slug/,
    )
    expectDiagnostic(
      writeManifest('type: home\n__proto__: {}'),
      'UNKNOWN_FIELD',
      /__proto__/,
    )
  })
})
