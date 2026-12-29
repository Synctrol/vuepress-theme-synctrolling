import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFooter } from '../../../src/compiler/content/footer'
import {
  isDiagnosticError,
  SynctrolDiagnosticError,
} from '../../../src/compiler/diagnostics'

const roots: string[] = []

function makeContentRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'synctrol-footer-'))
  roots.push(root)
  return join(root, 'content')
}

function writeFooter(contentRoot: string, locale: string, body: string): string {
  const dir = join(contentRoot, 'footer')
  mkdirSync(dir, { recursive: true })
  const filePath = join(dir, `${locale}.md`)
  writeFileSync(filePath, body, 'utf8')
  return filePath
}

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
  roots.length = 0
})

describe('compileFooter', () => {
  it('returns undefined when content/footer does not exist', () => {
    const contentRoot = makeContentRoot()
    expect(
      compileFooter({ contentRoot, localeKeys: ['zh', 'en'], mainLocale: 'zh' }),
    ).toBeUndefined()
  })

  it('loads plain locale Markdown partials and strips BOM', () => {
    const contentRoot = makeContentRoot()
    const zhPath = writeFooter(
      contentRoot,
      'zh',
      '\uFEFF<SocialLinks />\n\n<Divider />\n\n<LanguageSwitcher />',
    )
    const enPath = writeFooter(contentRoot, 'en', 'Footer copy')
    expect(
      compileFooter({ contentRoot, localeKeys: ['zh', 'en'], mainLocale: 'zh' }),
    ).toEqual({
      dir: join(contentRoot, 'footer'),
      locales: {
        zh: {
          filePath: zhPath,
          body: '<SocialLinks />\n\n<Divider />\n\n<LanguageSwitcher />',
        },
        en: { filePath: enPath, body: 'Footer copy' },
      },
    })
  })

  it('allows optional non-main locale fallback by omitting the missing locale', () => {
    const contentRoot = makeContentRoot()
    writeFooter(contentRoot, 'zh', '<LanguageSwitcher />')
    const footer = compileFooter({
      contentRoot,
      localeKeys: ['zh', 'en'],
      mainLocale: 'zh',
    })
    expect(Object.keys(footer?.locales ?? {})).toEqual(['zh'])
  })

  it('rejects footer Markdown when mainLocale is missing', () => {
    const contentRoot = makeContentRoot()
    writeFooter(contentRoot, 'en', '<SocialLinks />')
    try {
      compileFooter({ contentRoot, localeKeys: ['zh', 'en'], mainLocale: 'zh' })
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(SynctrolDiagnosticError)
      expect(isDiagnosticError(error)).toBe(true)
      if (isDiagnosticError(error)) {
        expect(error.diagnostics[0]).toMatchObject({
          severity: 'error',
          code: 'MISSING_FOOTER_MAIN_LOCALE',
        })
      }
    }
  })

  it('rejects a non-directory footer path', () => {
    const contentRoot = makeContentRoot()
    mkdirSync(contentRoot, { recursive: true })
    writeFileSync(join(contentRoot, 'footer'), 'not a directory')
    try {
      compileFooter({ contentRoot, localeKeys: ['zh'], mainLocale: 'zh' })
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(isDiagnosticError(error)).toBe(true)
      if (isDiagnosticError(error)) {
        expect(error.diagnostics[0]).toMatchObject({
          severity: 'error',
          code: 'INVALID_FOOTER',
        })
      }
    }
  })
})
