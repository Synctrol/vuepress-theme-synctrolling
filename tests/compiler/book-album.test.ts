import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseAlbumBook, parseBook } from '../../src/compiler/book'
import {
  isDiagnosticError,
  SynctrolDiagnosticError,
} from '../../src/compiler/diagnostics'

const directPath = '/content/releases/example/book.yml'
const temporaryRoots = new Set<string>()

function writeBook(body: string): string {
  const root = mkdtempSync(join(tmpdir(), 'synctrol-book-'))
  temporaryRoots.add(root)
  const path = join(root, 'book.yml')
  writeFileSync(path, body, 'utf8')
  return path
}

afterEach(() => {
  for (const root of temporaryRoots) {
    rmSync(root, { force: true, recursive: true })
  }
  temporaryRoots.clear()
})

function expectDiagnostic(
  action: () => unknown,
  code: string,
  message: string | RegExp,
  path = directPath,
): void {
  try {
    action()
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
      } else {
        expect(error.diagnostics[0]!.message).toMatch(message)
      }
    }
  }
}

function parseDirect(raw: Record<string, unknown>) {
  return parseAlbumBook(raw, 'zh', directPath)
}

describe('parseBook album YAML', () => {
  it('parses title, copyright, credit, discs and tracks', () => {
    const path = writeBook(`
type: album
title:
  zh: 第一张专辑
  en: First Album
copyright: © 2026 Synctrol
credit:
  catalogNumber: SYN-001
  illustrator:
    - Alice
    - Bob
album:
  discs:
    - title:
        zh: 第一碟
        en: Disc One
      desc:
        zh: 说明
        en: Notes
      tracks:
        - title:
            zh: 第一曲
            en: Track One
          artists: [Synctrol]
          duration: 272
          desc:
            zh: 曲目说明
            en: Track notes
          copyright: © Track
    - title: Disc Two
      tracks:
        - title: Track Two
          artists: [Synctrol, Guest]
          duration: 61
`)

    expect(parseBook(path, 'zh')).toEqual({
      type: 'album',
      title: { zh: '第一张专辑', en: 'First Album' },
      copyright: '© 2026 Synctrol',
      credit: {
        catalogNumber: 'SYN-001',
        illustrator: ['Alice', 'Bob'],
      },
      album: {
        discs: [
          {
            title: { zh: '第一碟', en: 'Disc One' },
            desc: { zh: '说明', en: 'Notes' },
            tracks: [
              {
                title: { zh: '第一曲', en: 'Track One' },
                artists: ['Synctrol'],
                duration: 272,
                desc: { zh: '曲目说明', en: 'Track notes' },
                copyright: '© Track',
              },
            ],
          },
          {
            title: 'Disc Two',
            tracks: [
              {
                title: 'Track Two',
                artists: ['Synctrol', 'Guest'],
                duration: 61,
              },
            ],
          },
        ],
      },
    })
  })

  it('rejects retired album covers and links fields', () => {
    expectDiagnostic(
      () =>
        parseDirect({
          type: 'album',
          title: 'Album',
          album: { covers: ['./covers/front.webp'] },
        }),
      'UNKNOWN_FIELD',
      /album\.covers/,
    )

    expectDiagnostic(
      () =>
        parseDirect({
          type: 'album',
          title: 'Album',
          album: { links: [{ platform: 'bilibili', bvid: 'BV1' }] },
        }),
      'UNKNOWN_FIELD',
      /album\.links/,
    )
  })

  it('rejects unknown credit keys and malformed nested fields', () => {
    expectDiagnostic(
      () => parseDirect({ type: 'album', title: 'Album', credit: { composer: 'X' }, album: {} }),
      'UNKNOWN_FIELD',
      /credit\.composer/,
    )
    expectDiagnostic(
      () =>
        parseDirect({
          type: 'album',
          title: 'Album',
          album: { discs: [{ title: 'D', tracks: [{ title: 'T', artists: [], duration: 1 }] }] },
        }),
      'INVALID_BOOK',
      /artists/,
    )
    expectDiagnostic(
      () =>
        parseDirect({
          type: 'album',
          title: 'Album',
          album: { discs: [{ title: 'D', tracks: [{ title: 'T', artists: ['A'], duration: -1 }] }] },
        }),
      'INVALID_BOOK',
      /duration/,
    )
  })

  it('rejects missing album branch and wrong branch type', () => {
    expectDiagnostic(
      () => parseDirect({ type: 'album', title: 'Album' }),
      'INVALID_BOOK_BRANCH',
      /album branch/,
    )
    expectDiagnostic(
      () => parseDirect({ type: 'album', title: 'Album', album: {}, gift: {} }),
      'INVALID_BOOK_BRANCH',
      /forbids gift/,
    )
  })

  it('requires mainLocale in multilanguage fields', () => {
    expectDiagnostic(
      () =>
        parseDirect({
          type: 'album',
          title: { en: 'English only' },
          album: {},
        }),
      'MISSING_MAIN_LOCALE',
      /zh/,
    )
  })
})
