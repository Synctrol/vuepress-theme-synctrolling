import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  classifyLinks,
  extractPaletteFromPixels,
  parseAlbumMarkdown,
  parseReleaseDate,
} from '../../scripts/scrape-cdcat.mjs'
import { parseContentManifest } from '../../src/compiler/manifest'
import { parseBook } from '../../src/compiler/book'
import { isValidHexColor } from '../../src/shared/palette'

const SAMPLE = `# Gemini Fables

- **Catalog number**：RSV-EP7
- **Release date**：Jun 19, 2026
- **Type**：Album
- **Publisher**：[RESOLVERS](https://cdcat.net/artists/2081)
- **Discs**：1
- **Tracks**：2
- **Cover**：[https://img.cdcat.net/images/cover.webp](https://img.cdcat.net/images/cover.webp)

## Description

A trance album.

## Credits

- **Mastering**：LelouchSound
- **Illustrator**：黑鹿
- **Designer**：333xd

## Tracklist

| # | Title | Length | Composer | Arranger |
| --- | --- | --- | --- | --- |
| 1 | Moonnight (Intro) | 1:51 | LelouchSound | LelouchSound |
| 2 | Elegy | 6:23 | LelouchSound | LelouchSound |

## Links

- [Bilibili · XFD](https://www.bilibili.com/video/BV1TAjT6GEvH/)
- [NetEase Music](http://music.163.com/album/379405776/?userid=1)
- [Spotify](https://open.spotify.com/artist/6OMaRrtXzoPCz7KLDuLWgb)
- [dizzylab](https://www.dizzylab.net/d/RSV-EP7/)
`

describe('CDCat scraper parsing', () => {
  it('parses both English and Japanese date formats', () => {
    expect(parseReleaseDate('Jun 19, 2026')).toBe('2026-06-19')
    expect(parseReleaseDate('2026年12月26日')).toBe('2026-12-26')
    expect(parseReleaseDate('unknown')).toBe('2026-01-01')
  })

  it('parses album metadata, credits, tracks and links', () => {
    const album = parseAlbumMarkdown(SAMPLE, { albumId: 259 })
    expect(album).toMatchObject({
      albumId: 259,
      title: 'Gemini Fables',
      catalogNumber: 'RSV-EP7',
      releaseDate: '2026-06-19',
      artist: 'RESOLVERS',
      publisher: 'RESOLVERS',
      coverUrl: 'https://img.cdcat.net/images/cover.webp',
      credits: {
        mastering: 'LelouchSound',
        illustrator: '黑鹿',
        designer: '333xd',
      },
    })
    expect(album.discs).toEqual([
      {
        title: 'Disc 1',
        tracks: [
          { title: 'Moonnight (Intro)', duration: 111, composer: 'LelouchSound' },
          { title: 'Elegy', duration: 383, composer: 'LelouchSound' },
        ],
      },
    ])
  })

  it('classifies playable links and falls back to buttons', () => {
    const album = parseAlbumMarkdown(SAMPLE, { albumId: 259 })
    const { players, buttons } = classifyLinks(album.links)
    expect(players).toEqual([
      {
        type: 'bilibili',
        link: 'https://www.bilibili.com/video/BV1TAjT6GEvH/',
        label: 'Bilibili',
      },
      {
        type: 'netease',
        link: 'https://music.163.com/#/album?id=379405776',
        label: 'NetEase Music',
      },
    ])
    expect(buttons).toEqual([
      {
        label: 'Spotify',
        href: 'https://open.spotify.com/artist/6OMaRrtXzoPCz7KLDuLWgb',
      },
      {
        label: 'dizzylab',
        href: 'https://www.dizzylab.net/d/RSV-EP7',
      },
    ])
  })

  it('extracts a usable four-color palette from sampled cover pixels', () => {
    const pixels = [
      ...Array.from({ length: 60 }, () => [15, 22, 40]),
      ...Array.from({ length: 25 }, () => [58, 76, 110]),
      ...Array.from({ length: 20 }, () => [230, 150, 70]),
      ...Array.from({ length: 8 }, () => [250, 244, 236]),
    ]
    const palette = extractPaletteFromPixels(pixels)
    for (const value of Object.values(palette)) {
      expect(isValidHexColor(value)).toBe(true)
    }
    const luminance = (hex: string) => {
      const [r, g, b] = [
        Number.parseInt(hex.slice(1, 3), 16),
        Number.parseInt(hex.slice(3, 5), 16),
        Number.parseInt(hex.slice(5, 7), 16),
      ]
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    expect(luminance(palette.base)).toBeLessThan(60)
    expect(luminance(palette.highlight)).toBeGreaterThan(190)
    expect(luminance(palette.surface)).toBeGreaterThan(luminance(palette.base))
  })
})

describe('showcase content', () => {
  const root = resolve('examples/showcase')
  const contentRoot = resolve(root, 'content')

  it('ships all eight available CDCat albums with cover/backdrop and required palettes', () => {
    const releaseRoot = resolve(contentRoot, 'releases')
    const slugs = readdirSync(releaseRoot).sort()
    expect(slugs).toContain('synctrol-gift-archive')
    const albumSlugs = slugs.filter((slug) => slug !== 'synctrol-gift-archive')
    expect(albumSlugs).toEqual([
      'alato-ef-ost',
      'candy-live',
      'clannad-ost',
      'dtmwiki-tutorial-master-01',
      'gemini-fables',
      'masterpiece',
      'save-point',
      'summer-pockets-ost',
    ])

    for (const slug of albumSlugs) {
      const dir = resolve(releaseRoot, slug)
      const manifest = parseContentManifest(
        resolve(dir, 'content.yml'),
        dir,
        'zh',
      )
      expect(manifest.type).toBe('release')
      if (manifest.type !== 'release') continue
      expect(isValidHexColor(manifest.palette.base)).toBe(true)
      expect(isValidHexColor(manifest.palette.surface)).toBe(true)
      expect(isValidHexColor(manifest.palette.accent)).toBe(true)
      expect(isValidHexColor(manifest.palette.highlight)).toBe(true)
      expect(manifest.backdrop).toBe(manifest.sharingImage)
      expect(manifest.artwork).toBe(manifest.sharingImage)
      if (manifest.logo !== undefined) {
        expect(existsSync(resolve(dir, manifest.logo))).toBe(true)
      } else {
        expect(existsSync(resolve(dir, 'assets/logo.png'))).toBe(false)
      }
      expect(existsSync(resolve(dir, 'assets/cover.webp'))).toBe(true)

      const book = parseBook(resolve(dir, 'book.yml'), 'zh')
      expect(book.type).toBe('album')
      if (book.type === 'album') {
        expect(book.album.discs?.length ?? 0).toBeGreaterThan(0)
        expect(book.album.discs?.[0]?.tracks.length ?? 0).toBeGreaterThan(0)
      }
      expect(readFileSync(resolve(dir, 'zh.md'), 'utf8')).toContain(
        '<AlbumTracklist />',
      )
    }
  })

  it('ships a multi-cover gift release and a news item with artwork, sharing image and backdrop', () => {
    const giftDir = resolve(contentRoot, 'releases/synctrol-gift-archive')
    const giftBook = parseBook(resolve(giftDir, 'book.yml'), 'zh')
    expect(giftBook.type).toBe('gift')
    if (giftBook.type === 'gift') {
      expect(giftBook.gift.items).toHaveLength(2)
      expect(giftBook.gift.items[0]?.giftDetails).toHaveLength(4)
      expect(giftBook.gift.items[1]?.giftDetails).toHaveLength(2)
    }

    const newsDir = resolve(contentRoot, 'news/winter-gift-notes')
    const news = parseContentManifest(resolve(newsDir, 'content.yml'), newsDir, 'zh')
    expect(news.type).toBe('news')
    if (news.type === 'news') {
      expect(news.artwork).toBe('./assets/artwork.webp')
      expect(news.sharingImage).toBe('./assets/sharing-image.webp')
      expect(news.backdrop).toBe('./assets/backdrop.webp')
    }
  })

  it('uses the modern theme config and content contract without retired features', () => {
    const config = readFileSync(resolve(root, '.vuepress/config.ts'), 'utf8')
    expect(config).toContain('synctrolTheme({')
    expect(config).toContain('palette:')
    expect(config).toContain('brand:')
    expect(config).toContain('background:')
    expect(config).toContain('yoku.mp4')
    expect(config).not.toMatch(
      /topbarText|footbarText|featureFont|linkCloud|sounds:|music:|defaultColorMode|platforms:/,
    )

    const homeZh = readFileSync(resolve(contentRoot, 'home/zh.md'), 'utf8')
    expect(homeZh).not.toContain('home-logo')
    expect(homeZh).toContain('<ButtonGroup>')
    expect(readFileSync(resolve(contentRoot, 'definitions.yml'), 'utf8')).not.toContain(
      'platforms:',
    )
    expect(existsSync(resolve(root, '.vuepress/media/yoku.mp4'))).toBe(true)
    expect(existsSync(resolve(root, '.vuepress/assets/logo.png'))).toBe(true)
    expect(existsSync(resolve(root, '.vuepress/assets/mobile-logo.png'))).toBe(true)
    expect(config).toContain('mobileLogo:')
    expect(existsSync(resolve(root, '.vuepress/assets/text-brand.png'))).toBe(true)
  })
})
