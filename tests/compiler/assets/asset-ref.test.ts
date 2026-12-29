import { describe, expect, it } from 'vitest'
import {
  canonicalAssetRef,
  isPackageAssetPath,
  parseAssetReference,
} from '../../../src/compiler/assets/asset-ref'

describe('asset reference parsing', () => {
  it('decodes URL paths exactly once and preserves query and fragment', () => {
    expect(parseAssetReference('./assets/cover.webp?size=1#part')).toEqual({
      raw: './assets/cover.webp?size=1#part',
      path: './assets/cover.webp',
      search: '?size=1',
      hash: '#part',
    })
    expect(canonicalAssetRef('./assets/%63over.webp')).toBe(
      './assets/cover.webp',
    )
    expect(canonicalAssetRef('./assets/%2563over.webp')).toBe(
      './assets/%63over.webp',
    )
  })

  it('normalizes percent-encoded and raw Windows-style separators', () => {
    expect(canonicalAssetRef('.\\assets\\cover.webp')).toBe(
      './assets/cover.webp',
    )
    expect(canonicalAssetRef('.%5Cassets%5Ccover.webp')).toBe(
      './assets/cover.webp',
    )
    expect(canonicalAssetRef('./assets/%E5%B0%81%E9%9D%A2.webp')).toBe(
      './assets/封面.webp',
    )
    expect(isPackageAssetPath(canonicalAssetRef('.\\assets\\cover.webp'))).toBe(
      true,
    )
  })
})
