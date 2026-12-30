import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  collectLqipTargets,
  generateLqipManifest,
  mediaKindOfAsset,
} from '../../../src/compiler/assets/lqip'
import type { AssetManifest, ResolvedAsset } from '../../../src/shared/asset-types'
import type { RouteContentPackage } from '../../../src/shared/types'
import {
  LQIP_DATA_URI_PREFIX,
  lookupLqip,
} from '../../../src/shared/lqip'
import { themeOptions } from '../../helpers/asset-fixtures'

const roots: string[] = []

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'synctrol-lqip-'))
  roots.push(root)
  return root
}

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
  roots.length = 0
})

function asset(
  kind: ResolvedAsset['kind'],
  sourcePath: string,
  publicPath: string,
): ResolvedAsset {
  return {
    kind,
    sourcePath,
    assetPath: publicPath,
    publicPath,
    absoluteUrl: `https://synctrol.com${publicPath}`,
    contentHash: '12345678',
  }
}

async function writePng(path: string, width: number, height: number): Promise<void> {
  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 220, g: 80, b: 40, alpha: 1 },
    },
  })
    .png()
    .toFile(path)
}

describe('LQIP generation', () => {
  it('generates 32px WebP data URIs for release artwork, backdrop and global background only', async () => {
    const root = makeRoot()
    const artworkPath = join(root, 'artwork.png')
    const backdropPath = join(root, 'backdrop.png')
    const logoPath = join(root, 'logo.png')
    const backgroundPath = join(root, 'background.png')
    await Promise.all([
      writePng(artworkPath, 160, 120),
      writePng(backdropPath, 200, 100),
      writePng(logoPath, 180, 60),
      writePng(backgroundPath, 120, 120),
    ])

    const artwork = asset(
      'content',
      artworkPath,
      '/assets/content/release/demo/artwork.12345678.png',
    )
    const backdrop = asset(
      'content',
      backdropPath,
      '/assets/content/release/demo/backdrop.12345678.png',
    )
    const logo = asset(
      'content',
      logoPath,
      '/assets/content/release/demo/logo.12345678.png',
    )
    const background = asset(
      'global',
      backgroundPath,
      '/assets/global/background.12345678.png',
    )
    const manifest: AssetManifest = {
      assets: [artwork, backdrop, logo, background],
      bySourcePath: {},
      contentPublicPaths: {
        'release:demo': {
          './assets/artwork.png': artwork.publicPath,
          './assets/backdrop.png': backdrop.publicPath,
          './assets/logo.png': logo.publicPath,
        },
      },
      globalPublicPaths: {
        './assets/background.png': background.publicPath,
      },
    }
    const pkg = {
      dir: root,
      identity: 'release:demo',
      type: 'release',
      slug: 'demo',
      draft: false,
      tags: [],
      artwork: './assets/artwork.png',
      logo: './assets/logo.png',
      backdrop: './assets/backdrop.png',
      locales: {},
    } as RouteContentPackage
    const options = themeOptions({
      background: { src: './assets/background.png' },
    })
    const input = {
      assetManifest: manifest,
      packages: [pkg],
      options,
    }

    expect(
      collectLqipTargets(input).map((target) => target.publicPath),
    ).toEqual([
      artwork.publicPath,
      backdrop.publicPath,
      background.publicPath,
    ])

    const lqips = await generateLqipManifest(input)
    expect(Object.keys(lqips)).toHaveLength(3)
    expect(lookupLqip(lqips, `${artwork.publicPath}?v=1#frag`)).toBe(
      lqips[artwork.publicPath],
    )

    for (const publicPath of [
      artwork.publicPath,
      backdrop.publicPath,
      background.publicPath,
    ]) {
      const lqip = lqips[publicPath]!
      expect(lqip.startsWith(LQIP_DATA_URI_PREFIX)).toBe(true)
      const buffer = Buffer.from(lqip.slice(LQIP_DATA_URI_PREFIX.length), 'base64')
      const metadata = await sharp(buffer).metadata()
      expect(metadata.format).toBe('webp')
      expect(metadata.width).toBeLessThanOrEqual(32)
      expect(metadata.height).toBeLessThanOrEqual(32)
    }
    expect(lqips[artwork.publicPath]).toBeDefined()
    const decoded = await sharp(
      Buffer.from(
        lqips[artwork.publicPath]!.slice(LQIP_DATA_URI_PREFIX.length),
        'base64',
      ),
    ).metadata()
    expect(decoded.width).toBe(32)
    expect(decoded.height).toBe(24)
  })

  it('includes artworkPlaceholder and news artwork but excludes logos and sharing images', async () => {
    const root = makeRoot()
    const placeholderPath = join(root, 'placeholder.png')
    const logoPath = join(root, 'logo.png')
    const newsArtworkPath = join(root, 'news-artwork.png')
    const newsCoverPath = join(root, 'news-cover.png')
    await Promise.all([
      writePng(placeholderPath, 64, 64),
      writePng(logoPath, 64, 64),
      writePng(newsArtworkPath, 64, 64),
      writePng(newsCoverPath, 64, 64),
    ])
    const placeholder = asset(
      'global',
      placeholderPath,
      '/assets/global/placeholder.12345678.png',
    )
    const logo = asset(
      'content',
      logoPath,
      '/assets/content/release/demo/logo.12345678.png',
    )
    const newsArtwork = asset(
      'content',
      newsArtworkPath,
      '/assets/content/news/story/artwork.12345678.png',
    )
    const newsCover = asset(
      'content',
      newsCoverPath,
      '/assets/content/news/story/cover.12345678.png',
    )
    const manifest: AssetManifest = {
      assets: [placeholder, logo, newsArtwork, newsCover],
      bySourcePath: {},
      contentPublicPaths: {
        'release:demo': { './assets/logo.png': logo.publicPath },
        'news:story': {
          './assets/artwork.png': newsArtwork.publicPath,
          './assets/cover.png': newsCover.publicPath,
        },
      },
      globalPublicPaths: { './assets/placeholder.png': placeholder.publicPath },
    }
    const releasePkg = {
      dir: root,
      identity: 'release:demo',
      type: 'release',
      slug: 'demo',
      draft: false,
      tags: [],
      logo: './assets/logo.png',
      locales: {},
    } as RouteContentPackage
    const newsPkg = {
      dir: root,
      identity: 'news:story',
      type: 'news',
      slug: 'story',
      draft: false,
      tags: [],
      artwork: './assets/artwork.png',
      sharingImage: './assets/cover.png',
      locales: {},
    } as RouteContentPackage
    const input = {
      assetManifest: manifest,
      packages: [releasePkg, newsPkg],
      options: themeOptions({
        background: { src: './assets/background.png' },
        release: {
          urlSegment: 'releases',
          index: { enabled: true, pagination: 12 },
          artworkPlaceholder: './assets/placeholder.png',
        },
      }),
    }
    expect(collectLqipTargets(input).map((target) => target.publicPath)).toEqual([
      newsArtwork.publicPath,
      placeholder.publicPath,
    ])
    const lqips = await generateLqipManifest(input)
    expect(Object.keys(lqips)).toEqual([
      newsArtwork.publicPath,
      placeholder.publicPath,
    ])
  })

  it('detects encoded special-character media paths by public URL', () => {
    const video = asset(
      'content',
      '/tmp/scene#1.mp4',
      '/assets/content/release/demo/scene%231.mp4',
    )
    const webm = asset(
      'content',
      '/tmp/what?1.webm',
      '/assets/content/release/demo/what%3F1.webm',
    )
    const apng = asset(
      'content',
      '/tmp/motion.apng',
      '/assets/content/release/demo/motion.12345678.apng',
    )
    expect(mediaKindOfAsset(video)).toBe('video')
    expect(mediaKindOfAsset(webm)).toBe('video')
    expect(mediaKindOfAsset(apng)).toBe('image')
  })

  it('extracts the first frame of animated GIF, APNG and animated WebP sources', async () => {
    const root = makeRoot()
    const width = 4
    const height = 4
    const frame = Buffer.alloc(width * height * 2 * 4)
    for (let y = 0; y < height * 2; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * 4
        const second = y >= height
        frame[index] = second ? 0 : 255
        frame[index + 1] = 0
        frame[index + 2] = second ? 255 : 0
        frame[index + 3] = 255
      }
    }
    const raw = {
      raw: {
        width,
        height: height * 2,
        channels: 4 as const,
        pageHeight: height,
      },
      animated: true,
    }
    const gifPath = join(root, 'anim.gif')
    const webpPath = join(root, 'anim.webp')
    const apngPath = join(root, 'anim.apng')
    writeFileSync(
      gifPath,
      await sharp(frame, raw).gif({ loop: 0, delay: [100, 100] }).toBuffer(),
    )
    writeFileSync(
      webpPath,
      await sharp(frame, raw).webp({ loop: 0, delay: [100, 100] }).toBuffer(),
    )
    const apngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAABAAAAAQBPJcTWAAAACGFjVEwAAAAKAAAAAMP92LEAAAAaZmNUTAAAAAAAAAAIAAAACAAAAAAAAAAAAAEAGQAA7C6nSwAAABJJREFUeJxj/MOAHbDgEB+kEgDQZAEaq7/CQQAAABpmY1RMAAAAAQAAAAEAAAABAAAAAAAAAAAAAQAZAADfbMctAAAAEGZkQVQAAAACeJxj/MPAAAAC/AD+5TWQCAAAABpmY1RMAAAAAwAAAAEAAAABAAAAAAAAAAAAAQAZAAAy+hTEAAAAEGZkQVQAAAAEeJxj/MPAAAAC/AD+RdBP1QAAABpmY1RMAAAABQAAAAEAAAABAAAAAAAAAAAAAQAZAADfMGa+AAAAEGZkQVQAAAAGeJxj/MPAAAAC/AD+JYz6ngAAABpmY1RMAAAABwAAAAEAAAABAAAAAAAAAAAAAQAZAAAyprVXAAAAEGZkQVQAAAAIeJxj/MPAAAAC3AD+32r2LgAAABpmY1RMAAAACQAAAAgAAAAIAAAAAAAAAAAAAQAZAAB35A65AAAAGGZkQVQAAAAKeJxjZGD4y4ANsGAVHbQSAM8xARvtLlt0AAAAGmZjVEwAAAALAAAAAQAAAAEAAAAAAAAAAAABABkAADJDV+IAAAAQZmRBVAAAAAx4nGNkYPgLAAEFAP9ksFAgAAAAGmZjVEwAAAANAAAAAQAAAAEAAAAAAAAAAAABABkAAN+JJZgAAAAQZmRBVAAAAA54nGNkYPgLAAEFAP8E7OVrAAAAGmZjVEwAAAAPAAAAAQAAAAEAAAAAAAAAAAABABkAADIf9nEAAAAQZmRBVAAAABB4nGNkYPgLAAEFAP9KDU8BAAAAGmZjVEwAAAARAAAAAQAAAAEAAAAAAAAAAAABABkAAN4eQWEAAAAQZmRBVAAAABJ4nGNkYPgLAAEFAP8qUfpKAAAAAElFTkSuQmCC'
    writeFileSync(apngPath, Buffer.from(apngBase64, 'base64'))
    const assets = [
      asset('content', gifPath, '/assets/content/release/demo/anim.gif'),
      asset('content', apngPath, '/assets/content/release/demo/anim.apng'),
      asset('content', webpPath, '/assets/content/release/demo/anim.webp'),
    ]
    const manifest: AssetManifest = {
      assets,
      bySourcePath: {},
      contentPublicPaths: {
        'release:demo': {
          './assets/anim.gif': assets[0]!.publicPath,
          './assets/anim.apng': assets[1]!.publicPath,
          './assets/anim.webp': assets[2]!.publicPath,
        },
      },
      globalPublicPaths: {
        './assets/anim.webp': assets[2]!.publicPath,
      },
    }
    const pkg = {
      dir: root,
      identity: 'release:demo',
      type: 'release',
      slug: 'demo',
      draft: false,
      tags: [],
      artwork: './assets/anim.gif',
      backdrop: './assets/anim.apng',
      locales: {},
    } as RouteContentPackage
    const lqips = await generateLqipManifest({
      assetManifest: manifest,
      packages: [pkg],
      options: themeOptions({
        background: { src: './assets/anim.webp' },
      }),
    })
    expect(Object.keys(lqips)).toHaveLength(3)
    for (const publicPath of [
      assets[0]!.publicPath,
      assets[1]!.publicPath,
      assets[2]!.publicPath,
    ]) {
      const lqip = lqips[publicPath]
      expect(lqip, `missing LQIP for ${publicPath}`).toBeDefined()
      const { data } = await sharp(
        Buffer.from(lqip!.slice(LQIP_DATA_URI_PREFIX.length), 'base64'),
      )
        .raw()
        .toBuffer({ resolveWithObject: true })
      expect(data[0]!).toBeGreaterThan(200)
      expect(data[2]!).toBeLessThan(80)
    }
  })

  it('uses the first animation frame for APNG with an independent default image', async () => {
    const root = makeRoot()
    const apngPath = join(root, 'default-green.apng')
    // Default PNG image is green; animation frames are red then blue.
    const base64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACGFjVEwAAAACAAAAAPONk3AAAAAPSURBVBiVY2D4TwCODAUAgxd/gRb8zZ8AAAAaZmNUTAAAAAAAAAAIAAAACAAAAAAAAAAAAAEACgAA8k66YgAAABZmZEFUAAAAARiVY/jPwPAfH2YYGQoAwtd/gTvZflsAAAAaZmNUTAAAAAIAAAAIAAAACAAAAAAAAAAAAAEACgAAH9hpiwAAABVmZEFUAAAAAxiVY2Bg+P8fPx4RCgBDV3+BN00LpAAAAABJRU5ErkJggg=='
    writeFileSync(apngPath, Buffer.from(base64, 'base64'))
    const assetItem = asset(
      'content',
      apngPath,
      '/assets/content/release/demo/default-green.apng',
    )
    const manifest: AssetManifest = {
      assets: [assetItem],
      bySourcePath: {},
      contentPublicPaths: {
        'release:demo': {
          './assets/default-green.apng': assetItem.publicPath,
        },
      },
      globalPublicPaths: {},
    }
    const pkg = {
      dir: root,
      identity: 'release:demo',
      type: 'release',
      slug: 'demo',
      draft: false,
      tags: [],
      artwork: './assets/default-green.apng',
      locales: {},
    } as RouteContentPackage
    const lqips = await generateLqipManifest({
      assetManifest: manifest,
      packages: [pkg],
      options: themeOptions(),
    })
    const lqip = lqips[assetItem.publicPath]
    expect(lqip).toBeDefined()
    const { data } = await sharp(
      Buffer.from(lqip!.slice(LQIP_DATA_URI_PREFIX.length), 'base64'),
    )
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect(data[0]!).toBeGreaterThan(200)
    expect(data[1]!).toBeLessThan(80)
    expect(data[2]!).toBeLessThan(80)
  })

  it('preserves PLTE and tRNS metadata when rebuilding independent APNG frames', async () => {
    const root = makeRoot()
    const fixtures = [
      {
        name: 'rgb-trns.apng',
        base64:
          'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACGFjVEwAAAACAAAAAPONk3AAAAAGdFJOUwD/AAAAAKTCwB0AAAAQSURBVAiZY2D4z4AdDS0JAOkwP8EZYX4cAAAAGmZjVEwAAAAAAAAACAAAAAgAAAAAAAAAAAABAAoAAPJOumIAAAAWZmRBVAAAAAEImWP4z8CAFWEXHbQSACj/P8HB/3VyAAAAGmZjVEwAAAACAAAACAAAAAgAAAAAAAAAAAABAAoAAB/YaYsAAAAUZmRBVAAAAAMImWNgYPiPAw0pCQCpcD/BHZ+iIgAAAABJRU5ErkJggg==',
        alphaBelow: 128,
      },
      {
        name: 'indexed-trns.apng',
        base64:
          'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAMAAADz0U65AAAACGFjVEwAAAACAAAAAPONk3AAAAAJUExURf8AAAD/AAAA/y1KzYoAAAADdFJOU4D//6VlzaEAAAAOSURBVHicY2CEAgbKGAAJSABBVRSW+QAAABpmY1RMAAAAAAAAAAgAAAAIAAAAAAAAAAAAAQAKAADyTrpiAAAAEGZkQVQAAAABeJxjYKAOAAAASAAB80R/qAAAABpmY1RMAAAAAgAAAAgAAAAIAAAAAAAAAAAAAQAKAAAf2GmLAAAAEmZkQVQAAAADeJxjYIICBsoYABJIAIHUR+pOAAAAAElFTkSuQmCC',
        alphaBelow: 250,
      },
    ]
    for (const fixture of fixtures) {
      const filePath = join(root, fixture.name)
      writeFileSync(filePath, Buffer.from(fixture.base64, 'base64'))
      const assetItem = asset(
        'content',
        filePath,
        `/assets/content/release/demo/${fixture.name}`,
      )
      const manifest: AssetManifest = {
        assets: [assetItem],
        bySourcePath: {},
        contentPublicPaths: {
          'release:demo': {
            [`./assets/${fixture.name}`]: assetItem.publicPath,
          },
        },
        globalPublicPaths: {},
      }
      const pkg = {
        dir: root,
        identity: 'release:demo',
        type: 'release',
        slug: 'demo',
        draft: false,
        tags: [],
        artwork: `./assets/${fixture.name}`,
        locales: {},
      } as RouteContentPackage
      const lqips = await generateLqipManifest({
        assetManifest: manifest,
        packages: [pkg],
        options: themeOptions(),
      })
      const lqip = lqips[assetItem.publicPath]
      expect(lqip, fixture.name).toBeDefined()
      const decoded = await sharp(
        Buffer.from(lqip!.slice(LQIP_DATA_URI_PREFIX.length), 'base64'),
      )
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      const pixel = decoded.data
      // LQIP is tiny; sample center pixel to avoid boundary interpolation.
      const center = (Math.floor(decoded.info.height / 2) * decoded.info.width +
        Math.floor(decoded.info.width / 2)) * 4
      expect(pixel[center]!, `${fixture.name} red`).toBeGreaterThan(150)
      expect(pixel[center + 3]!, `${fixture.name} alpha`).toBeLessThan(
        fixture.alphaBelow,
      )
    }
  })

  it('extracts a video first frame through a configured ffmpeg binary', async () => {
    const root = makeRoot()
    const videoPath = join(root, 'scene#1.mp4')
    writeFileSync(videoPath, 'video-placeholder')
    const fakeFfmpeg = join(root, 'fake-ffmpeg.mjs')
    writeFileSync(
      fakeFfmpeg,
      [
        '#!/usr/bin/env node',
        "process.stdout.write(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAE0lEQVQImWP4z8DwnwGM/zMwAAAf7gP9qS/A4gAAAABJRU5ErkJggg==', 'base64'))",
      ].join('\n'),
    )
    chmodSync(fakeFfmpeg, 0o755)
    const previous = process.env.SYNCTROL_FFMPEG_PATH
    process.env.SYNCTROL_FFMPEG_PATH = fakeFfmpeg
    try {
      const video = asset(
        'content',
        videoPath,
        '/assets/content/release/demo/scene%231.mp4',
      )
      const manifest: AssetManifest = {
        assets: [video],
        bySourcePath: {},
        contentPublicPaths: {
          'release:demo': { './assets/scene%231.mp4': video.publicPath },
        },
        globalPublicPaths: {},
      }
      const pkg = {
        dir: root,
        identity: 'release:demo',
        type: 'release',
        slug: 'demo',
        draft: false,
        tags: [],
        backdrop: './assets/scene%231.mp4',
        locales: {},
      } as RouteContentPackage
      const lqips = await generateLqipManifest({
        assetManifest: manifest,
        packages: [pkg],
        options: themeOptions(),
      })
      const lqip = lqips[video.publicPath]
      expect(lqip).toBeDefined()
      expect(lqip!.startsWith(LQIP_DATA_URI_PREFIX)).toBe(true)
    } finally {
      if (previous === undefined) delete process.env.SYNCTROL_FFMPEG_PATH
      else process.env.SYNCTROL_FFMPEG_PATH = previous
    }
  })

  it('skips video LQIP with a warning when ffmpeg is unavailable or fails', async () => {
    const root = makeRoot()
    const videoPath = join(root, 'clip.mp4')
    writeFileSync(videoPath, 'video-placeholder')
    const video = asset(
      'content',
      videoPath,
      '/assets/content/release/demo/clip.12345678.mp4',
    )
    const manifest: AssetManifest = {
      assets: [video],
      bySourcePath: {},
      contentPublicPaths: {
        'release:demo': { './assets/clip.mp4': video.publicPath },
      },
      globalPublicPaths: {},
    }
    const pkg = {
      dir: root,
      identity: 'release:demo',
      type: 'release',
      slug: 'demo',
      draft: false,
      tags: [],
      backdrop: './assets/clip.mp4',
      locales: {},
    } as RouteContentPackage
    const previous = process.env.SYNCTROL_FFMPEG_PATH
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      process.env.SYNCTROL_FFMPEG_PATH = join(root, 'missing-ffmpeg')
      const missing = await generateLqipManifest({
        assetManifest: manifest,
        packages: [pkg],
        options: themeOptions(),
      })
      expect(missing).toEqual({})
      expect(warn.mock.calls.flat().join('\n')).toMatch(/ffmpeg unavailable/)

      const failScript = join(root, 'fail-ffmpeg.sh')
      writeFileSync(failScript, '#!/bin/sh\necho boom >&2\nexit 1\n')
      chmodSync(failScript, 0o755)
      warn.mockClear()
      process.env.SYNCTROL_FFMPEG_PATH = failScript
      const failed = await generateLqipManifest({
        assetManifest: manifest,
        packages: [pkg],
        options: themeOptions(),
      })
      expect(failed).toEqual({})
      expect(warn.mock.calls.flat().join('\n')).toMatch(/failed to generate LQIP/)

      const slowScript = join(root, 'slow-ffmpeg.sh')
      writeFileSync(slowScript, '#!/bin/sh\nwhile :; do :; done\n')
      chmodSync(slowScript, 0o755)
      warn.mockClear()
      const previousTimeout = process.env.SYNCTROL_FFMPEG_TIMEOUT_MS
      process.env.SYNCTROL_FFMPEG_PATH = slowScript
      process.env.SYNCTROL_FFMPEG_TIMEOUT_MS = '50'
      try {
        const timedOut = await generateLqipManifest({
          assetManifest: manifest,
          packages: [pkg],
          options: themeOptions(),
        })
        expect(timedOut).toEqual({})
        expect(warn.mock.calls.flat().join('\n')).toMatch(/timed out/)
      } finally {
        if (previousTimeout === undefined) {
          delete process.env.SYNCTROL_FFMPEG_TIMEOUT_MS
        } else {
          process.env.SYNCTROL_FFMPEG_TIMEOUT_MS = previousTimeout
        }
      }

      const hugeScript = join(root, 'huge-ffmpeg.mjs')
      writeFileSync(
        hugeScript,
        [
          '#!/usr/bin/env node',
          "process.stdout.on('error', () => process.exit(0))",
          'process.stdout.write(Buffer.alloc(4096, 1))',
        ].join('\n'),
      )
      chmodSync(hugeScript, 0o755)
      warn.mockClear()
      const previousLimit = process.env.SYNCTROL_FFMPEG_MAX_FRAME_BYTES
      process.env.SYNCTROL_FFMPEG_PATH = hugeScript
      process.env.SYNCTROL_FFMPEG_MAX_FRAME_BYTES = '512'
      try {
        const oversized = await generateLqipManifest({
          assetManifest: manifest,
          packages: [pkg],
          options: themeOptions(),
        })
        expect(oversized).toEqual({})
        expect(warn.mock.calls.flat().join('\n')).toMatch(/exceeded size limit/)
      } finally {
        if (previousLimit === undefined) {
          delete process.env.SYNCTROL_FFMPEG_MAX_FRAME_BYTES
        } else {
          process.env.SYNCTROL_FFMPEG_MAX_FRAME_BYTES = previousLimit
        }
      }
    } finally {
      warn.mockRestore()
      if (previous === undefined) delete process.env.SYNCTROL_FFMPEG_PATH
      else process.env.SYNCTROL_FFMPEG_PATH = previous
    }
  })

  it('skips invalid source files without failing the manifest', async () => {
    const root = makeRoot()
    const badPath = join(root, 'bad.png')
    await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 3,
        background: { r: 1, g: 2, b: 3 },
      },
    })
      .png()
      .toBuffer()
    const { writeFileSync } = await import('node:fs')
    writeFileSync(badPath, 'not an image')
    const bad = asset(
      'content',
      badPath,
      '/assets/content/release/bad/bad.12345678.png',
    )
    const manifest: AssetManifest = {
      assets: [bad],
      bySourcePath: {},
      contentPublicPaths: {
        'release:bad': { './assets/bad.png': bad.publicPath },
      },
      globalPublicPaths: {},
    }
    const pkg = {
      dir: root,
      identity: 'release:bad',
      type: 'release',
      slug: 'bad',
      draft: false,
      tags: [],
      artwork: './assets/bad.png',
      locales: {},
    } as RouteContentPackage
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const lqips = await generateLqipManifest({
        assetManifest: manifest,
        packages: [pkg],
        options: themeOptions(),
      })
      expect(lqips).toEqual({})
      expect(warn).toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })
})
