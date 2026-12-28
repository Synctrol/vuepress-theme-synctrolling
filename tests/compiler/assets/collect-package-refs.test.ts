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
  it('collects artwork, cover, logo, backdrop and gift covers without duplicates', () => {
    const pkg: CompiledContentPackage = {
      dir: '/content/releases/demo',
      identity: 'release:demo',
      manifest: {
        type: 'release',
        slug: 'demo',
        date: '2026-01-01',
        draft: false,
        cover: './assets/cover.webp',
        artwork: './assets/artwork.webp',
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
              covers: ['./assets/poster.webp', './assets/cover.webp'],
            },
          ],
        },
      },
    }

    expect(collectPackageDeclaredPaths(pkg)).toEqual([
      './assets/cover.webp',
      './assets/artwork.webp',
      './assets/backdrop.mp4',
      './assets/poster.webp',
    ])
  })

  it('skips remote URLs and collects gift covers for gift books', () => {
    const pkg: CompiledContentPackage = {
      dir: '/content/releases/demo',
      identity: 'release:demo',
      manifest: {
        type: 'release',
        slug: 'demo',
        date: '2026-01-01',
        draft: false,
        cover: 'https://example.com/cover.webp',
        palette,
      },
      book: {
        type: 'gift',
        title: 'Merch',
        gift: {
          items: [
            { id: 'sticker', title: 'Sticker', covers: ['./assets/sticker.webp'] },
          ],
        },
      },
    }

    expect(collectPackageDeclaredPaths(pkg)).toEqual(['./assets/sticker.webp'])
  })
})
