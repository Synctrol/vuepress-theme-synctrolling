import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { deflateSync } from 'node:zlib'
import sharp from 'sharp'
import { afterEach, describe, expect, it } from 'vitest'
import { compileAssets } from '../../../src/compiler/assets/compile-assets'
import {
  processImageAssets,
  writeSynctrolAssetsJson,
} from '../../../src/compiler/assets/image-processing'
import { lookupAssetThumbnail } from '../../../src/compiler/assets/asset-lookup'
import type { AssetPackageSource } from '../../../src/shared/asset-types'
import type { ImageSizesInput } from '../../../src/shared/options'
import type {
  CompiledContentPackage,
  FooterContent,
  RouteContentPackage,
} from '../../../src/shared/types'
import { themeOptions } from '../../helpers/asset-fixtures'

const roots: string[] = []

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
  roots.length = 0
})

async function writeImage(
  path: string,
  width: number,
  height: number,
  format: 'png' | 'jpeg' | 'webp' | 'avif',
  color = { r: 40, g: 110, b: 170 },
): Promise<void> {
  mkdirSync(dirname(path), { recursive: true })
  let pipeline = sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { ...color, alpha: 1 },
    },
  })
  if (format === 'png') pipeline = pipeline.png()
  else if (format === 'jpeg') pipeline = pipeline.jpeg()
  else if (format === 'webp') pipeline = pipeline.webp()
  else pipeline = pipeline.avif()
  await pipeline.toFile(path)
}

function writeText(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

async function writeOrientedJpeg(path: string): Promise<void> {
  mkdirSync(dirname(path), { recursive: true })
  await sharp({
    create: {
      width: 2000,
      height: 1000,
      channels: 3,
      background: { r: 200, g: 80, b: 40 },
    },
  })
    .jpeg({ quality: 90 })
    .withMetadata({ orientation: 6 })
    .toFile(path)
}

async function writeAnimatedWebp(
  path: string,
  width: number,
  height: number,
): Promise<void> {
  mkdirSync(dirname(path), { recursive: true })
  const frames = 2
  const raw = Buffer.alloc(width * height * frames * 4)
  for (let y = 0; y < height * frames; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4
      const second = y >= height
      raw[index] = second ? 20 : 220
      raw[index + 1] = 90
      raw[index + 2] = second ? 210 : 30
      raw[index + 3] = 255
    }
  }
  const webp = await sharp(raw, {
    raw: {
      width,
      height: height * frames,
      channels: 4,
      pageHeight: height,
    },
    animated: true,
  })
    .webp({ loop: 0, delay: [100, 100] })
    .toBuffer()
  writeFileSync(path, webp)
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let value = n
    for (let k = 0; k < 8; k += 1) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[n] = value >>> 0
  }
  return table
})()

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeBytes = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])))
  return Buffer.concat([length, typeBytes, data, crc])
}

function writeAnimatedPng(path: string, width: number, height: number): void {
  mkdirSync(dirname(path), { recursive: true })
  const rowLength = 1 + width * 4
  const frame = Buffer.alloc(rowLength * height)
  for (let y = 0; y < height; y += 1) {
    const row = y * rowLength
    frame[row] = 0
    for (let x = 0; x < width; x += 1) {
      const index = row + 1 + x * 4
      frame[index] = 30
      frame[index + 1] = 120
      frame[index + 2] = 220
      frame[index + 3] = 255
    }
  }
  const compressed = deflateSync(frame)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const frameControl = (sequence: number) => {
    const control = Buffer.alloc(26)
    control.writeUInt32BE(sequence, 0)
    control.writeUInt32BE(width, 4)
    control.writeUInt32BE(height, 8)
    control.writeUInt16BE(1, 20)
    control.writeUInt16BE(10, 22)
    return control
  }
  const actl = Buffer.alloc(8)
  actl.writeUInt32BE(2, 0)
  actl.writeUInt32BE(0, 4)
  const fdat = Buffer.alloc(4 + compressed.length)
  fdat.writeUInt32BE(2, 0)
  compressed.copy(fdat, 4)
  const bytes = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('acTL', actl),
    pngChunk('fcTL', frameControl(0)),
    pngChunk('IDAT', compressed),
    pngChunk('fcTL', frameControl(1)),
    pngChunk('fdAT', fdat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
  writeFileSync(path, bytes)
}

async function createFixture(imageSizes?: ImageSizesInput) {
  const root = mkdtempSync(join(tmpdir(), 'synctrol-image-sizing-'))
  roots.push(root)
  const configDir = join(root, '.vuepress')
  const distDir = join(root, 'dist')
  const assetsDir = join(configDir, 'assets')
  await Promise.all([
    writeImage(join(assetsDir, 'desktop.png'), 512, 512, 'png'),
    writeImage(join(assetsDir, 'mobile.png'), 512, 116, 'png'),
    writeImage(join(assetsDir, 'text-brand.png'), 1200, 400, 'png'),
    writeImage(join(assetsDir, 'background.png'), 2400, 1200, 'png'),
    writeImage(join(assetsDir, 'placeholder.png'), 300, 300, 'png'),
    writeImage(join(assetsDir, 'social-default.webp'), 360, 360, 'webp'),
    writeText(join(assetsDir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>'),
    writeText(join(assetsDir, 'github.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>'),
  ])

  const demoDir = join(root, 'content/releases/demo')
  await Promise.all([
    writeImage(join(demoDir, 'assets/artwork.png'), 1200, 1200, 'png'),
    writeImage(join(demoDir, 'assets/cover.png'), 1000, 1000, 'png'),
    writeImage(join(demoDir, 'assets/logo.png'), 1600, 400, 'png'),
    writeImage(join(demoDir, 'assets/backdrop.png'), 2500, 1500, 'png'),
    writeImage(join(demoDir, 'assets/body.png'), 500, 500, 'png'),
    writeImage(join(demoDir, 'assets/body-large.png'), 2000, 1200, 'png'),
  ])
  const webpDir = join(root, 'content/releases/webp-album')
  await Promise.all([
    writeImage(join(webpDir, 'assets/artwork.webp'), 900, 900, 'webp'),
    writeImage(join(webpDir, 'assets/gift.webp'), 1000, 1000, 'webp'),
  ])
  const newsDir = join(root, 'content/news/story')
  await Promise.all([
    writeImage(join(newsDir, 'assets/artwork.png'), 2000, 1200, 'png'),
    writeImage(join(newsDir, 'assets/share.png'), 1000, 1000, 'png'),
  ])
  const orientedDir = join(root, 'content/releases/oriented')
  await writeOrientedJpeg(join(orientedDir, 'assets/artwork.jpg'))
  const animatedDir = join(root, 'content/releases/animated')
  await writeAnimatedWebp(join(animatedDir, 'assets/artwork.webp'), 1000, 600)
  const apngDir = join(root, 'content/releases/apng-artwork')
  writeAnimatedPng(join(apngDir, 'assets/artwork.png'), 900, 900)
  const teamDir = join(root, 'content/pages/team')
  await Promise.all([
    writeImage(join(teamDir, 'assets/avatar.png'), 300, 300, 'png'),
    writeImage(join(teamDir, 'assets/large.png'), 2000, 1000, 'png'),
    writeText(join(teamDir, 'assets/attachment.pdf'), '%PDF-1.4'),
  ])
  const teamBody = [
    '<Member name="Alice" avatar="./assets/avatar.png">',
    '',
    '![Portrait](./assets/avatar.png)',
    '',
    '</Member>',
    '',
    '![Large](./assets/large.png)',
    '',
    '[Attachment](./assets/attachment.pdf)',
  ].join('\n')
  const demoBody = [
    '![Body](./assets/body.png)',
    '',
    '![Large body](./assets/body-large.png)',
  ].join('\n')
  const footerDir = join(root, 'content/footer')
  await writeImage(join(footerDir, 'assets/footer.png'), 1600, 800, 'png')
  const footerBody = '![Footer](./assets/footer.png)'

  const options = themeOptions({
    brand: {
      logo: './assets/desktop.png',
      mobileLogo: './assets/mobile.png',
      textBrand: './assets/text-brand.png',
    },
    background: { src: './assets/background.png' },
    socialLinks: {
      items: [
        {
          label: 'GitHub',
          icon: './assets/github.svg',
          url: 'https://github.com/synctrol',
        },
      ],
    },
    release: {
      urlSegment: 'releases',
      index: { enabled: true, pagination: 12 },
      artworkPlaceholder: './assets/placeholder.png',
    },
    ...(imageSizes === undefined ? {} : { imageSizes }),
  })

  const assetPackages: AssetPackageSource[] = [
    {
      packageDir: demoDir,
      type: 'release',
      slug: 'demo',
      declaredPaths: [
        './assets/artwork.png',
        './assets/cover.png',
        './assets/logo.png',
        './assets/backdrop.png',
      ],
      localeMarkdown: [
        {
          filePath: join(demoDir, 'zh.md'),
          body: demoBody,
        },
      ],
    },
    {
      packageDir: webpDir,
      type: 'release',
      slug: 'webp-album',
      declaredPaths: ['./assets/artwork.webp', './assets/gift.webp'],
      localeMarkdown: [],
    },
    {
      packageDir: teamDir,
      type: 'page',
      slug: 'team',
      declaredPaths: [],
      localeMarkdown: [
        {
          filePath: join(teamDir, 'zh.md'),
          body: teamBody,
        },
      ],
    },
    {
      packageDir: newsDir,
      type: 'news',
      slug: 'story',
      declaredPaths: ['./assets/artwork.png', './assets/share.png'],
      localeMarkdown: [],
    },
    {
      packageDir: orientedDir,
      type: 'release',
      slug: 'oriented',
      declaredPaths: ['./assets/artwork.jpg'],
      localeMarkdown: [],
    },
    {
      packageDir: animatedDir,
      type: 'release',
      slug: 'animated',
      declaredPaths: ['./assets/artwork.webp'],
      localeMarkdown: [],
    },
    {
      packageDir: apngDir,
      type: 'release',
      slug: 'apng-artwork',
      declaredPaths: ['./assets/artwork.png'],
      localeMarkdown: [],
    },
    {
      packageDir: footerDir,
      type: 'footer',
      slug: null,
      declaredPaths: [],
      localeMarkdown: [
        {
          filePath: join(footerDir, 'zh.md'),
          body: footerBody,
        },
      ],
    },
  ]
  const packages: RouteContentPackage[] = [
    {
      dir: demoDir,
      identity: 'release:demo',
      type: 'release',
      slug: 'demo',
      date: '2026-01-01',
      draft: false,
      tags: [],
      artwork: './assets/artwork.png',
      sharingImage: './assets/cover.png',
      logo: './assets/logo.png',
      backdrop: './assets/backdrop.png',
      locales: {
        zh: {
          filePath: join(demoDir, 'zh.md'),
          title: 'Demo',
          draft: false,
          body: demoBody,
        },
      },
    },
    {
      dir: webpDir,
      identity: 'release:webp-album',
      type: 'release',
      slug: 'webp-album',
      date: '2026-01-02',
      draft: false,
      tags: [],
      artwork: './assets/artwork.webp',
      locales: {},
    },
    {
      dir: newsDir,
      identity: 'news:story',
      type: 'news',
      slug: 'story',
      date: '2026-01-03',
      draft: false,
      tags: [],
      artwork: './assets/artwork.png',
      sharingImage: './assets/share.png',
      locales: {},
    },
    {
      dir: teamDir,
      identity: 'page:team',
      type: 'page',
      slug: 'team',
      draft: false,
      tags: [],
      locales: {
        zh: {
          filePath: join(teamDir, 'zh.md'),
          title: 'Team',
          draft: false,
          body: teamBody,
        },
      },
    },
    {
      dir: orientedDir,
      identity: 'release:oriented',
      type: 'release',
      slug: 'oriented',
      date: '2026-01-04',
      draft: false,
      tags: [],
      artwork: './assets/artwork.jpg',
      locales: {},
    },
    {
      dir: animatedDir,
      identity: 'release:animated',
      type: 'release',
      slug: 'animated',
      date: '2026-01-05',
      draft: false,
      tags: [],
      artwork: './assets/artwork.webp',
      locales: {},
    },
    {
      dir: apngDir,
      identity: 'release:apng-artwork',
      type: 'release',
      slug: 'apng-artwork',
      date: '2026-01-06',
      draft: false,
      tags: [],
      artwork: './assets/artwork.png',
      locales: {},
    },
  ]
  const compiledPackages: CompiledContentPackage[] = [
    {
      dir: demoDir,
      identity: 'release:demo',
      manifest: {
        type: 'release',
        slug: 'demo',
        date: '2026-01-01',
        draft: false,
        palette: options.palette,
      },
    },
    {
      dir: webpDir,
      identity: 'release:webp-album',
      manifest: {
        type: 'release',
        slug: 'webp-album',
        date: '2026-01-02',
        draft: false,
        palette: options.palette,
      },
      book: {
        type: 'gift',
        title: 'Gift set',
        gift: {
          items: [
            {
              id: 'set',
              title: 'Gift set',
              giftDetails: ['./assets/artwork.webp', './assets/gift.webp'],
            },
          ],
        },
      },
    },
  ]
  const footer: FooterContent = {
    dir: footerDir,
    locales: {
      zh: {
        filePath: join(footerDir, 'zh.md'),
        body: footerBody,
      },
    },
  }
  const initialManifest = compileAssets({
    packages: assetPackages,
    themeOptions: options,
    configDir,
    themeAssetsRoot: configDir,
    themeAssetPaths: [],
    base: '/docs/',
    destDir: distDir,
  })
  const processed = await processImageAssets({
    assetManifest: initialManifest,
    packages,
    compiledPackages,
    footer,
    options,
    base: '/docs/',
    destDir: distDir,
  })
  return { root, configDir, distDir, options, initialManifest, processed }
}

async function metadata(path: string) {
  return sharp(path).metadata()
}

describe('processImageAssets', () => {
  it('resizes semantic roles without changing format, generates entry thumbnails and emits classifications', async () => {
    const { root, configDir, distDir, options, initialManifest, processed } =
      await createFixture()
    const { assetManifest, classification } = processed

    const bySource = (suffix: string) =>
      assetManifest.assets.find((asset) => asset.sourcePath.endsWith(suffix))!
    const initialBySource = (suffix: string) =>
      initialManifest.assets.find((asset) => asset.sourcePath.endsWith(suffix))!

    const artwork = bySource('demo/assets/artwork.png')
    const initialArtwork = initialBySource('demo/assets/artwork.png')
    expect(artwork.publicPath).toMatch(
      /^\/docs\/assets\/content\/release\/demo\/artwork\.[0-9a-f]{8}\.png$/,
    )
    expect(artwork.publicPath).not.toBe(initialArtwork.publicPath)
    expect(artwork.image).toMatchObject({
      role: 'releaseArtwork',
      format: 'png',
      width: 800,
      height: 800,
      originalWidth: 1200,
      originalHeight: 1200,
      resized: true,
    })
    expect(
      assetManifest.contentPublicPaths['release:demo']?.['./assets/artwork.png'],
    ).toBe(artwork.publicPath)
    expect(
      existsSync(join(distDir, initialArtwork.assetPath.replace(/^\//, ''))),
    ).toBe(false)
    const artworkFile = join(distDir, artwork.assetPath.replace(/^\//, ''))
    expect(existsSync(artworkFile)).toBe(true)
    const artworkMeta = await metadata(artworkFile)
    expect(artworkMeta.format).toBe('png')
    expect(artworkMeta.width).toBe(800)
    expect(artworkMeta.height).toBe(800)

    const thumbnail = artwork.thumbnail!
    expect(thumbnail.publicPath).toMatch(
      /^\/docs\/assets\/content\/release\/demo\/artwork\.thumb\.[0-9a-f]{8}\.png$/,
    )
    expect(thumbnail.format).toBe('png')
    expect(thumbnail.width).toBe(400)
    expect(thumbnail.height).toBe(400)
    expect(assetManifest.thumbnailPublicPaths?.[artwork.publicPath]).toBe(
      thumbnail.publicPath,
    )
    expect(
      lookupAssetThumbnail(assetManifest, `${artwork.publicPath}?v=1#top`),
    ).toBe(`${thumbnail.publicPath}?v=1#top`)
    const thumbnailMeta = await metadata(
      join(distDir, thumbnail.assetPath.replace(/^\//, '')),
    )
    expect(thumbnailMeta.format).toBe('png')
    expect(thumbnailMeta.width).toBe(400)
    expect(thumbnailMeta.height).toBe(400)

    const webpArtwork = bySource('webp-album/assets/artwork.webp')
    expect(webpArtwork.publicPath).toMatch(
      /^\/docs\/assets\/content\/release\/webp-album\/artwork\.[0-9a-f]{8}\.webp$/,
    )
    expect(webpArtwork.image).toMatchObject({
      role: 'releaseArtwork',
      format: 'webp',
      width: 800,
      height: 800,
      resized: true,
    })
    expect(webpArtwork.thumbnail).toMatchObject({
      width: 400,
      height: 400,
      format: 'webp',
    })
    expect(webpArtwork.thumbnail?.publicPath).toMatch(/\.thumb\.[0-9a-f]{8}\.webp$/)
    expect(
      (
        await metadata(
          join(distDir, webpArtwork.thumbnail!.assetPath.replace(/^\//, '')),
        )
      ).format,
    ).toBe('webp')

    const giftWebp = bySource('webp-album/assets/gift.webp')
    expect(giftWebp.image).toMatchObject({
      role: 'giftDetails',
      format: 'webp',
      width: 800,
      height: 800,
      resized: true,
    })
    expect(giftWebp.thumbnail).toBeUndefined()

    const sharingImage = bySource('demo/assets/cover.png')
    expect(sharingImage.image).toMatchObject({
      role: 'sharingImage',
      width: 500,
      height: 500,
      resized: true,
    })
    expect(sharingImage.thumbnail).toBeUndefined()

    const newsArtwork = bySource('news/story/assets/artwork.png')
    expect(newsArtwork.image).toMatchObject({
      role: 'newsArtwork',
      format: 'png',
      width: 1400,
      height: 840,
      originalWidth: 2000,
      originalHeight: 1200,
      resized: true,
    })
    expect(newsArtwork.thumbnail).toBeUndefined()
    const newsSharingImage = bySource('news/story/assets/share.png')
    expect(newsSharingImage.image).toMatchObject({
      role: 'sharingImage',
      format: 'png',
      width: 500,
      height: 500,
      resized: true,
    })
    expect(newsSharingImage.thumbnail).toBeUndefined()

    const backdrop = bySource('demo/assets/backdrop.png')
    expect(backdrop.image).toMatchObject({
      role: 'backdrop',
      width: 2000,
      height: 1200,
      resized: true,
    })
    const albumLogo = bySource('demo/assets/logo.png')
    expect(albumLogo.image).toMatchObject({
      role: 'albumLogo',
      width: 840,
      height: 210,
      resized: true,
    })
    const textBrand = bySource('.vuepress/assets/text-brand.png')
    expect(textBrand.image).toMatchObject({
      role: 'textBrand',
      width: 800,
      height: 267,
      originalWidth: 1200,
      originalHeight: 400,
      resized: true,
    })
    const desktopLogo = bySource('.vuepress/assets/desktop.png')
    expect(desktopLogo.image).toMatchObject({
      role: 'desktopLogo',
      width: 256,
      height: 256,
      resized: true,
    })
    const mobileLogo = bySource('.vuepress/assets/mobile.png')
    expect(mobileLogo.image).toMatchObject({
      role: 'mobileLogo',
      width: 160,
      height: 36,
      resized: true,
    })
    const background = bySource('.vuepress/assets/background.png')
    expect(background.image).toMatchObject({
      role: 'backdrop',
      width: 2000,
      height: 1000,
      resized: true,
    })

    const placeholder = bySource('.vuepress/assets/placeholder.png')
    expect(placeholder.image).toMatchObject({
      role: 'releaseArtwork',
      width: 300,
      height: 300,
      originalWidth: 300,
      originalHeight: 300,
      resized: false,
    })
    expect(placeholder.thumbnail?.publicPath).toBe(placeholder.publicPath)
    expect(assetManifest.thumbnailPublicPaths?.[placeholder.publicPath]).toBe(
      placeholder.publicPath,
    )

    const body = bySource('demo/assets/body.png')
    expect(body.image).toMatchObject({
      role: 'embedded',
      width: 500,
      height: 500,
      resized: false,
    })
    expect(body.publicPath).toBe(initialBySource('demo/assets/body.png').publicPath)

    const bodyLarge = bySource('demo/assets/body-large.png')
    expect(bodyLarge.image).toMatchObject({
      role: 'embedded',
      format: 'png',
      width: 1400,
      height: 840,
      originalWidth: 2000,
      originalHeight: 1200,
      resized: true,
    })
    expect(bodyLarge.thumbnail).toBeUndefined()

    const avatar = bySource('pages/team/assets/avatar.png')
    expect(avatar.image).toMatchObject({
      role: 'avatar',
      format: 'png',
      width: 100,
      height: 100,
      originalWidth: 300,
      originalHeight: 300,
      resized: true,
    })
    expect(avatar.thumbnail).toBeUndefined()
    expect(avatar.publicPath).not.toBe(
      initialBySource('pages/team/assets/avatar.png').publicPath,
    )

    const teamLarge = bySource('pages/team/assets/large.png')
    expect(teamLarge.image).toMatchObject({
      role: 'embedded',
      width: 1400,
      height: 700,
      resized: true,
    })

    const footerImage = bySource('footer/assets/footer.png')
    expect(footerImage.image).toMatchObject({
      role: 'embedded',
      width: 1400,
      height: 700,
      resized: true,
    })

    const attachment = bySource('pages/team/assets/attachment.pdf')
    expect(attachment.image).toBeUndefined()
    expect(attachment.publicPath).toBe(
      initialBySource('pages/team/assets/attachment.pdf').publicPath,
    )

    const socialDefault = bySource('.vuepress/assets/social-default.webp')
    expect(socialDefault.image).toMatchObject({
      role: 'unmanaged',
      format: 'webp',
      width: 360,
      height: 360,
      resized: false,
    })
    expect(socialDefault.thumbnail).toBeUndefined()
    expect(socialDefault.publicPath).toBe(
      initialBySource('.vuepress/assets/social-default.webp').publicPath,
    )

    expect(classification.version).toBe(1)
    expect(classification.base).toBe('/docs/')
    expect(classification.imageSizes).toEqual(options.imageSizes)
    expect(classification.imageSizes.textBrand).toEqual({
      width: 800,
      height: 800,
    })
    expect(classification.imageSizes.avatar).toEqual({
      width: 100,
      height: 100,
    })
    expect(classification.imageSizes.embedded).toEqual({
      width: 1400,
      height: 1400,
    })
    expect(classification.imageSizes.releaseArtwork).toEqual({
      width: 800,
      height: 800,
    })
    expect(classification.imageSizes.newsArtwork).toEqual({
      width: 1400,
      height: 1400,
    })
    expect(classification.imageSizes.giftDetails).toEqual({
      width: 800,
      height: 800,
    })
    expect(classification.imageSizes.sharingImage).toEqual({
      width: 500,
      height: 500,
    })
    expect(classification.assets.every((entry) => entry.role !== null)).toBe(true)
    expect(classification.assets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          publicPath: avatar.publicPath,
          role: 'avatar',
          resized: true,
        }),
        expect.objectContaining({
          publicPath: teamLarge.publicPath,
          role: 'embedded',
          resized: true,
        }),
        expect.objectContaining({
          publicPath: footerImage.publicPath,
          role: 'embedded',
          resized: true,
        }),
        expect.objectContaining({
          publicPath: giftWebp.publicPath,
          role: 'giftDetails',
          resized: true,
        }),
        expect.objectContaining({
          publicPath: newsArtwork.publicPath,
          role: 'newsArtwork',
          resized: true,
        }),
        expect.objectContaining({
          publicPath: newsSharingImage.publicPath,
          role: 'sharingImage',
          resized: true,
        }),
        expect.objectContaining({
          publicPath: attachment.publicPath,
          role: 'unmanaged',
          format: 'pdf',
        }),
        expect.objectContaining({
          publicPath: socialDefault.publicPath,
          role: 'unmanaged',
          resized: false,
        }),
      ]),
    )
    const giftEntry = classification.assets.find(
      (entry) => entry.publicPath === giftWebp.publicPath,
    )
    expect(giftEntry).toMatchObject({ role: 'giftDetails' })
    expect(giftEntry?.thumbnail).toBeUndefined()
    const attachmentEntry = classification.assets.find(
      (entry) => entry.publicPath === attachment.publicPath,
    )
    expect(attachmentEntry).toMatchObject({ role: 'unmanaged', format: 'pdf' })
    expect(attachmentEntry).not.toHaveProperty('width')
    expect(attachmentEntry).not.toHaveProperty('resized')
    const artworkEntry = classification.assets.find(
      (entry) => entry.publicPath === artwork.publicPath,
    )
    expect(artworkEntry).toMatchObject({
      role: 'releaseArtwork',
      format: 'png',
      width: 800,
      height: 800,
      originalWidth: 1200,
      originalHeight: 1200,
      resized: true,
      thumbnail: thumbnail.publicPath,
    })
    const thumbnailEntry = classification.assets.find(
      (entry) => entry.publicPath === thumbnail.publicPath,
    )
    expect(thumbnailEntry).toMatchObject({
      role: 'thumbnail',
      format: 'png',
      width: 400,
      height: 400,
      resized: true,
      source: artwork.publicPath,
      sourceRole: 'releaseArtwork',
    })
    expect(
      classification.assets.find(
        (entry) => entry.publicPath === placeholder.publicPath,
      ),
    ).toMatchObject({ role: 'releaseArtwork', resized: false, thumbnail: placeholder.publicPath })
    expect(
      classification.assets.some(
        (entry) =>
          entry.role === 'thumbnail' &&
          entry.source === placeholder.publicPath &&
          entry.publicPath !== placeholder.publicPath,
      ),
    ).toBe(false)
    expect(JSON.stringify(classification)).not.toContain(root)

    const manifestPath = writeSynctrolAssetsJson(distDir, classification)
    expect(manifestPath).toBe(join(distDir, 'synctrol-assets.json'))
    expect(JSON.parse(readFileSync(manifestPath, 'utf8'))).toEqual(
      classification,
    )
    expect(configDir).toContain('.vuepress')
  })

  it('auto-orients resized images and leaves animated sources untouched', async () => {
    const { distDir, initialManifest, processed } = await createFixture()
    const { assetManifest } = processed
    const bySource = (suffix: string) =>
      assetManifest.assets.find((asset) => asset.sourcePath.endsWith(suffix))!
    const initialBySource = (suffix: string) =>
      initialManifest.assets.find((asset) => asset.sourcePath.endsWith(suffix))!

    const oriented = bySource('oriented/assets/artwork.jpg')
    expect(oriented.image).toMatchObject({
      role: 'releaseArtwork',
      format: 'jpeg',
      width: 400,
      height: 800,
      originalWidth: 1000,
      originalHeight: 2000,
      resized: true,
    })
    const orientedMeta = await metadata(
      join(distDir, oriented.assetPath.replace(/^\//, '')),
    )
    expect(orientedMeta.width).toBe(400)
    expect(orientedMeta.height).toBe(800)
    expect(orientedMeta.orientation).toBeUndefined()
    expect(oriented.thumbnail).toMatchObject({
      format: 'jpeg',
      width: 200,
      height: 400,
    })

    const animated = bySource('animated/assets/artwork.webp')
    expect(animated.image).toMatchObject({
      role: 'releaseArtwork',
      format: 'webp',
      width: 1000,
      height: 600,
      originalWidth: 1000,
      originalHeight: 600,
      resized: false,
    })
    expect(animated.publicPath).toBe(
      initialBySource('animated/assets/artwork.webp').publicPath,
    )
    expect(animated.thumbnail).toBeUndefined()
    const animatedMeta = await metadata(
      join(distDir, animated.assetPath.replace(/^\//, '')),
    )
    expect(animatedMeta.width).toBe(1000)
    expect(animatedMeta.height).toBe(600)
    expect(animatedMeta.pages).toBe(2)

    const apng = bySource('apng-artwork/assets/artwork.png')
    expect(apng.image).toMatchObject({
      role: 'releaseArtwork',
      format: 'png',
      width: 900,
      height: 900,
      originalWidth: 900,
      originalHeight: 900,
      resized: false,
    })
    expect(apng.publicPath).toBe(
      initialBySource('apng-artwork/assets/artwork.png').publicPath,
    )
    expect(apng.thumbnail).toBeUndefined()
    const apngBytes = readFileSync(
      join(distDir, apng.assetPath.replace(/^\//, '')),
    )
    expect(apngBytes.includes(Buffer.from('acTL', 'ascii'))).toBe(true)
  })

  it('uses configured image size overrides for main images and thumbnails', async () => {
    const { processed } = await createFixture({
      releaseArtwork: { width: 600, height: 600 },
      newsArtwork: { width: 700, height: 700 },
      sharingImage: { width: 250, height: 250 },
      textBrand: { width: 500 },
      avatar: { width: 60 },
      embedded: { width: 1000, height: 1000 },
      thumbnail: { width: 200, height: 200 },
    })
    const { assetManifest } = processed
    const artwork = assetManifest.assets.find((asset) =>
      asset.sourcePath.endsWith('demo/assets/artwork.png'),
    )!
    expect(artwork.image).toMatchObject({
      width: 600,
      height: 600,
      resized: true,
    })
    expect(artwork.thumbnail).toMatchObject({
      width: 200,
      height: 200,
    })
    const textBrand = assetManifest.assets.find((asset) =>
      asset.sourcePath.endsWith('.vuepress/assets/text-brand.png'),
    )!
    expect(textBrand.image).toMatchObject({
      width: 500,
      height: 167,
      resized: true,
    })
    const avatar = assetManifest.assets.find((asset) =>
      asset.sourcePath.endsWith('pages/team/assets/avatar.png'),
    )!
    expect(avatar.image).toMatchObject({
      width: 60,
      height: 60,
      resized: true,
    })
    const embedded = assetManifest.assets.find((asset) =>
      asset.sourcePath.endsWith('pages/team/assets/large.png'),
    )!
    expect(embedded.image).toMatchObject({
      width: 1000,
      height: 500,
      resized: true,
    })
    const newsArtwork = assetManifest.assets.find((asset) =>
      asset.sourcePath.endsWith('news/story/assets/artwork.png'),
    )!
    expect(newsArtwork.image).toMatchObject({
      width: 700,
      height: 420,
      resized: true,
    })
    const newsSharingImage = assetManifest.assets.find((asset) =>
      asset.sourcePath.endsWith('news/story/assets/share.png'),
    )!
    expect(newsSharingImage.image).toMatchObject({
      width: 250,
      height: 250,
      resized: true,
    })
  })
})
