import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseBook, parseGiftBook } from '../../src/compiler/book'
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
        path: directPath,
      })
      if (typeof message === 'string') {
        expect(error.diagnostics[0]!.message).toContain(message)
      } else {
        expect(error.diagnostics[0]!.message).toMatch(message)
      }
    }
  }
}

describe('parseBook gift YAML', () => {
  it('parses gift items with giftDetails and rejects retired links', () => {
    const path = writeBook(`
type: gift
title:
  zh: 周边
  en: Merch
gift:
  items:
    - id: poster
      title:
        zh: 海报
        en: Poster
      desc:
        zh: 描述
        en: Description
      giftDetails:
        - ./assets/poster.webp
      copyright: © Synctrol
`)

    expect(parseBook(path, 'zh')).toEqual({
      type: 'gift',
      title: { zh: '周边', en: 'Merch' },
      gift: {
        items: [
          {
            id: 'poster',
            title: { zh: '海报', en: 'Poster' },
            desc: { zh: '描述', en: 'Description' },
            giftDetails: ['./assets/poster.webp'],
            copyright: '© Synctrol',
          },
        ],
      },
    })

    expectDiagnostic(
      () =>
        parseGiftBook(
          {
            type: 'gift',
            title: 'Merch',
            gift: {
              items: [
                {
                  id: 'poster',
                  title: 'Poster',
                  links: [{ platform: 'taobao', url: 'https://item.taobao.com/x' }],
                },
              ],
            },
          },
          'zh',
          directPath,
        ),
      'UNKNOWN_FIELD',
      /links/,
    )
  })

  it('rejects duplicate gift item ids and invalid item shapes', () => {
    expectDiagnostic(
      () =>
        parseGiftBook(
          {
            type: 'gift',
            title: 'Merch',
            gift: {
              items: [
                { id: 'poster', title: 'Poster' },
                { id: 'poster', title: 'Poster 2' },
              ],
            },
          },
          'zh',
          directPath,
        ),
      'DUPLICATE_GIFT_ITEM_ID',
      /poster/,
    )

    expectDiagnostic(
      () =>
        parseGiftBook(
          { type: 'gift', title: 'Merch', gift: { items: [{ id: '', title: 'X' }] } },
          'zh',
          directPath,
        ),
      'INVALID_BOOK',
      /id/,
    )
  })
})
