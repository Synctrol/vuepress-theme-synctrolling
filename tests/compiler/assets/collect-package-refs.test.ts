import { describe, expect, it } from 'vitest'
import { collectPackageDeclaredPaths } from '../../../src/compiler/assets/collect-package-refs'
import type { CompiledContentPackage } from '../../../src/shared/types'

const palette = {
  base: '#001B33',
  surface: '#0E4A5C',
  accent: '#7FB7C4',
  highlight: '#D8EEF2',
}

describe('collectPackageDeclaredPaths', () => {
  it('collects artwork, sharing image, logo, backdrop and gift details without duplicates', () => {
    const pkg: CompiledContentPackage = {
      dir: '/content/releases/demo',
      identity: 'release:demo',
      manifest: {
        type: 'release',
        slug: 'demo',
        date: '2026-01-01',
        draft: false,
        artwork: './assets/artwork.webp',
        sharingImage: './assets/cover.webp',
        logo: './assets/cover.webp',
        backdrop: './assets/backdrop.mp4',
        palette,
      },
      book: {
        type: 'gift',
        title: 'Merch',
        gift: {
          items: [
            {
              id: 'poster',
              title: 'Poster',
              giftDetails: ['./assets/poster.webp', './assets/cover.webp'],
            },
          ],
        },
      },
    }

    expect(collectPackageDeclaredPaths(pkg)).toEqual([
      './assets/artwork.webp',
      './assets/cover.webp',
      './assets/backdrop.mp4',
      './assets/poster.webp',
    ])
  })

  it('skips remote URLs and collects gift details for gift books', () => {
    const pkg: CompiledContentPackage = {
      dir: '/content/releases/demo',
      identity: 'release:demo',
      manifest: {
        type: 'release',
        slug: 'demo',
        date: '2026-01-01',
        draft: false,
        sharingImage: 'https://example.com/cover.webp',
        palette,
      },
      book: {
        type: 'gift',
        title: 'Merch',
        gift: {
          items: [
            { id: 'sticker', title: 'Sticker', giftDetails: ['./assets/sticker.webp'] },
          ],
        },
      },
    }

    expect(collectPackageDeclaredPaths(pkg)).toEqual(['./assets/sticker.webp'])
  })
})
