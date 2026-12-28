import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  isDiagnosticError,
  SynctrolDiagnosticError,
} from '../../src/compiler/diagnostics'
import {
  loadContentDefinitions,
  resolveDefinitionsPath,
} from '../../src/compiler/definitions'

const temporaryRoots = new Set<string>()

function writeDefinitions(body: string): string {
  const root = mkdtempSync(join(tmpdir(), 'synctrol-definitions-'))
  temporaryRoots.add(root)
  const path = join(root, 'definitions.yml')
  writeFileSync(path, body, 'utf8')
  return path
}

function expectDiagnostic(
  body: string,
  code: string,
  message?: string | RegExp,
): void {
  const path = writeDefinitions(body)
  try {
    loadContentDefinitions(path, 'zh')
    expect.unreachable('should have thrown')
  } catch (error) {
    expect(error).toBeInstanceOf(SynctrolDiagnosticError)
    expect(isDiagnosticError(error)).toBe(true)
    if (isDiagnosticError(error)) {
      expect(error.diagnostics).toHaveLength(1)
      expect(error.diagnostics[0]).toMatchObject({
        severity: 'error',
        code,
        path,
      })
      if (typeof message === 'string') {
        expect(error.diagnostics[0]!.message).toContain(message)
      } else if (message instanceof RegExp) {
        expect(error.diagnostics[0]!.message).toMatch(message)
      }
    }
  }
}

afterEach(() => {
  for (const root of temporaryRoots) {
    rmSync(root, { force: true, recursive: true })
  }
  temporaryRoots.clear()
})

describe('resolveDefinitionsPath', () => {
  it('defaults under sourceDir/content and resolves relative paths from configDir', () => {
    expect(resolveDefinitionsPath('/site/src', '/site/.vuepress')).toBe(
      resolve('/site/src', 'content/definitions.yml'),
    )
    expect(
      resolveDefinitionsPath('/site', '/site/.vuepress', './meta/defs.yml'),
    ).toBe(resolve('/site/.vuepress', './meta/defs.yml'))
  })
})

describe('loadContentDefinitions', () => {
  it('loads tag definitions with multilingual titles', () => {
    const path = writeDefinitions(`
tags:
  release:
    title:
      zh: 作品发布
      en: Releases
  tour:
    title: Tour
`)
    expect(loadContentDefinitions(path, 'zh')).toEqual({
      tags: {
        release: { title: { zh: '作品发布', en: 'Releases' } },
        tour: { title: 'Tour' },
      },
    })
  })

  it('defaults to an empty tag map when tags are omitted', () => {
    const path = writeDefinitions('{}')
    expect(loadContentDefinitions(path, 'zh')).toEqual({ tags: {} })
  })

  it('rejects retired platforms definitions and unknown fields', () => {
    expectDiagnostic(
      `platforms:\n  taobao:\n    category: physical\n    type: link\n    name: Taobao\n`,
      'UNKNOWN_FIELD',
      /platforms/,
    )
    expectDiagnostic(
      `tags:\n  release:\n    title: Releases\n    color: red\n`,
      'UNKNOWN_FIELD',
      /color/,
    )
  })

  it('rejects invalid tag keys, missing mainLocale, and non-string titles', () => {
    expectDiagnostic(
      `tags:\n  "__proto__":\n    title: X\n`,
      'INVALID_DEFINITION_KEY',
      /__proto__/,
    )
    expectDiagnostic(
      `tags:\n  release:\n    title:\n      en: Releases\n`,
      'MISSING_MAIN_LOCALE',
      /zh/,
    )
    expectDiagnostic(
      `tags:\n  release:\n    title: 42\n`,
      'INVALID_MULTILANGUAGE',
      /title/,
    )
  })
})
