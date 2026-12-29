import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveDevAssetFile } from '../../../src/compiler/assets/dev-assets'

describe('resolveDevAssetFile', () => {
  it('serves hashed assets from dest under the root or configured base', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-dev-assets-'))
    mkdirSync(join(destDir, 'assets', 'content', 'home'), { recursive: true })
    const file = join(
      destDir,
      'assets',
      'content',
      'home',
      '封面.12345678.webp',
    )
    writeFileSync(file, 'x')

    expect(
      resolveDevAssetFile({
        url: '/assets/content/home/%E5%B0%81%E9%9D%A2.12345678.webp?v=1',
        destDir,
        base: '/',
      }),
    ).toBe(file)
    expect(
      resolveDevAssetFile({
        url: '/docs/assets/content/home/%E5%B0%81%E9%9D%A2.12345678.webp',
        destDir,
        base: '/docs/',
      }),
    ).toBe(file)
    expect(
      resolveDevAssetFile({
        url: '/assets/content/home/missing.webp',
        destDir,
        base: '/',
      }),
    ).toBeUndefined()
    expect(
      resolveDevAssetFile({
        url: '/assets/content/../../package.json',
        destDir,
        base: '/',
      }),
    ).toBeUndefined()
  })
})
