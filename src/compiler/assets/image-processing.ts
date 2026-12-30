import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, extname, join } from 'node:path'
import sharp from 'sharp'
import type {
  AssetClassificationEntry,
  AssetClassificationManifest,
  AssetManifest,
  ResolvedAsset,
} from '../../shared/asset-types.js'
import {
  DEFAULT_IMAGE_SIZES,
  IMAGE_ROLE_PRIORITY,
  type ImageRole,
  type ImageSizeRule,
  type ImageSizesConfig,
  type ImageSourceRole,
} from '../../shared/image-sizing.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import type {
  CompiledContentPackage,
  FooterContent,
  RouteContentPackage,
} from '../../shared/types.js'
import { lookupContentPublicPath, lookupGlobalPublicPath } from './asset-lookup.js'
import { buildAssetAbsoluteUrl, buildAssetPublicPath } from './emit-url.js'
import { hashFileContents } from './hash.js'
import { extractMarkdownMediaReferences } from './markdown-assets.js'

type RasterFormat = 'png' | 'jpeg' | 'webp' | 'avif'

const RASTER_FORMATS: Record<string, RasterFormat> = {
  '.png': 'png',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.webp': 'webp',
  '.avif': 'avif',
}

const ROLE_PRIORITY = new Map(
  IMAGE_ROLE_PRIORITY.map((role, index) => [role, index] as const),
)

export interface ProcessImageAssetsInput {
  assetManifest: AssetManifest
  packages: readonly RouteContentPackage[]
  /** Compiled content packages providing gift-item details when available. */
  compiledPackages?: readonly CompiledContentPackage[]
  /** Footer markdown providing embedded media roles when available. */
  footer?: FooterContent
  options: ResolvedSynctrolThemeOptions
  base: string
  destDir: string
}

export interface ProcessImageAssetsResult {
  assetManifest: AssetManifest
  classification: AssetClassificationManifest
}

interface RoleAssignment {
  role: ImageSourceRole
  roles: Set<ImageSourceRole>
}

function stripQueryAndHash(publicPath: string): string {
  const index = publicPath.search(/[?#]/)
  return index === -1 ? publicPath : publicPath.slice(0, index)
}

function rasterFormatFromPath(path: string): RasterFormat | null {
  return RASTER_FORMATS[extname(path).toLowerCase()] ?? null
}

function extensionFormat(path: string): string {
  const ext = extname(path).slice(1).toLowerCase()
  if (!ext) return 'unknown'
  return ext === 'jpg' ? 'jpeg' : ext
}

function copyImageSizes(config: ImageSizesConfig): ImageSizesConfig {
  return {
    releaseArtwork: { ...config.releaseArtwork },
    newsArtwork: { ...config.newsArtwork },
    giftDetails: { ...config.giftDetails },
    backdrop: { ...config.backdrop },
    albumLogo: { ...config.albumLogo },
    textBrand: { ...config.textBrand },
    desktopLogo: { ...config.desktopLogo },
    mobileLogo: { ...config.mobileLogo },
    sharingImage: { ...config.sharingImage },
    avatar: { ...config.avatar },
    embedded: { ...config.embedded },
    thumbnail: { ...config.thumbnail },
  }
}

function fitsWithin(
  width: number,
  height: number,
  rule: ImageSizeRule,
): boolean {
  return width <= rule.width && height <= rule.height
}

function deriveAssetPath(
  assetPath: string,
  oldHash: string,
  newHash: string,
  variant = '',
): string {
  const hashMarker = `.${oldHash}`
  const hashIndex = assetPath.lastIndexOf(hashMarker)
  const extensionIndex = assetPath.lastIndexOf('.')
  if (hashIndex === -1 || extensionIndex < hashIndex) {
    throw new Error(`Cannot derive hashed asset path for ${assetPath}`)
  }
  return `${assetPath.slice(0, hashIndex)}${variant}.${newHash}${assetPath.slice(extensionIndex)}`
}

function writeDestFile(destDir: string, assetPath: string, bytes: Buffer): void {
  const filePath = join(destDir, assetPath.replace(/^\/+/, ''))
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, bytes)
}

function isAnimatedPngSource(sourcePath: string): boolean {
  const bytes = readFileSync(sourcePath)
  if (
    bytes.length < 8 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return false
  }
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.toString('ascii', offset + 4, offset + 8)
    if (type === 'acTL') return true
    if (type === 'IDAT' || type === 'IEND') return false
    const next = offset + 12 + length
    if (next <= offset || next > bytes.length) return false
    offset = next
  }
  return false
}

async function encodeResizedImage(
  sourcePath: string,
  width: number,
  height: number,
  format: RasterFormat,
): Promise<{ data: Buffer; width: number; height: number }> {
  let pipeline = sharp(sourcePath).autoOrient().resize({
    width,
    height,
    fit: 'inside',
    withoutEnlargement: true,
  })
  switch (format) {
    case 'png':
      pipeline = pipeline.png({ compressionLevel: 9 })
      break
    case 'jpeg':
      pipeline = pipeline.jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
      break
    case 'webp':
      pipeline = pipeline.webp({ quality: 95, effort: 4 })
      break
    case 'avif':
      pipeline = pipeline.avif({ quality: 90, effort: 4 })
      break
  }
  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

export async function processImageAssets(
  input: ProcessImageAssetsInput,
): Promise<ProcessImageAssetsResult> {
  const {
    assetManifest,
    packages,
    compiledPackages,
    footer,
    options,
    base,
    destDir,
  } = input
  const imageSizes = copyImageSizes(options.imageSizes ?? DEFAULT_IMAGE_SIZES)
  const assetsByPublicPath = new Map<string, ResolvedAsset>()
  for (const asset of assetManifest.assets) {
    assetsByPublicPath.set(asset.publicPath, asset)
  }
  const booksByDir = new Map(
    (compiledPackages ?? []).map((entry) => [entry.dir, entry.book] as const),
  )

  const rolesBySource = new Map<string, RoleAssignment>()
  const thumbnailTargets = new Set<string>()
  const assignRole = (
    publicPath: string | undefined,
    role: ImageSourceRole,
  ): ResolvedAsset | undefined => {
    if (publicPath === undefined) return undefined
    const asset = assetsByPublicPath.get(stripQueryAndHash(publicPath))
    if (asset === undefined) return undefined
    const existing = rolesBySource.get(asset.sourcePath)
    if (existing === undefined) {
      rolesBySource.set(asset.sourcePath, {
        role,
        roles: new Set([role]),
      })
    } else {
      existing.roles.add(role)
      if (
        (ROLE_PRIORITY.get(role) ?? Infinity) <
        (ROLE_PRIORITY.get(existing.role) ?? Infinity)
      ) {
        existing.role = role
      }
    }
    return asset
  }
  const markThumbnailTarget = (publicPath: string | undefined): void => {
    if (publicPath === undefined) return
    const asset = assetsByPublicPath.get(stripQueryAndHash(publicPath))
    if (asset !== undefined) thumbnailTargets.add(asset.sourcePath)
  }

  assignRole(
    lookupGlobalPublicPath(assetManifest, options.background.src),
    'backdrop',
  )
  assignRole(
    lookupGlobalPublicPath(assetManifest, options.brand.logo),
    'desktopLogo',
  )
  assignRole(
    lookupGlobalPublicPath(assetManifest, options.brand.mobileLogo),
    'mobileLogo',
  )
  assignRole(
    lookupGlobalPublicPath(assetManifest, options.brand.textBrand),
    'textBrand',
  )
  for (const item of options.socialLinks.items) {
    assignRole(
      lookupGlobalPublicPath(assetManifest, item.icon),
      'embedded',
    )
  }
  if (options.release.artworkPlaceholder !== undefined) {
    const placeholder = lookupGlobalPublicPath(
      assetManifest,
      options.release.artworkPlaceholder,
    )
    assignRole(placeholder, 'releaseArtwork')
    markThumbnailTarget(placeholder)
  }

  for (const pkg of packages) {
    if (pkg.type !== 'home' && pkg.sharingImage !== undefined) {
      assignRole(
        lookupContentPublicPath(assetManifest, pkg.identity, pkg.sharingImage),
        'sharingImage',
      )
    }
    if (
      (pkg.type === 'release' || pkg.type === 'news') &&
      pkg.backdrop !== undefined
    ) {
      assignRole(
        lookupContentPublicPath(assetManifest, pkg.identity, pkg.backdrop),
        'backdrop',
      )
    }
    if (pkg.type === 'release' && pkg.artwork !== undefined) {
      const artwork = lookupContentPublicPath(
        assetManifest,
        pkg.identity,
        pkg.artwork,
      )
      assignRole(artwork, 'releaseArtwork')
      markThumbnailTarget(artwork)
    } else if (pkg.type === 'news' && pkg.artwork !== undefined) {
      assignRole(
        lookupContentPublicPath(assetManifest, pkg.identity, pkg.artwork),
        'newsArtwork',
      )
    } else if (pkg.type !== 'home' && pkg.artwork !== undefined) {
      assignRole(
        lookupContentPublicPath(assetManifest, pkg.identity, pkg.artwork),
        'releaseArtwork',
      )
    }
    if (pkg.type === 'release') {
      if (pkg.logo !== undefined) {
        assignRole(
          lookupContentPublicPath(assetManifest, pkg.identity, pkg.logo),
          'albumLogo',
        )
      }
      const book = booksByDir.get(pkg.dir)
      if (book?.type === 'gift') {
        for (const item of book.gift.items) {
          for (const detail of item.giftDetails ?? []) {
            assignRole(
              lookupContentPublicPath(assetManifest, pkg.identity, detail),
              'giftDetails',
            )
          }
        }
      }
    }
    for (const markdown of Object.values(pkg.locales)) {
      if (markdown === undefined) continue
      for (const reference of extractMarkdownMediaReferences(
        markdown.body,
        { path: markdown.filePath },
      )) {
        assignRole(
          lookupContentPublicPath(
            assetManifest,
            pkg.identity,
            reference.path,
          ),
          reference.role,
        )
      }
    }
  }

  if (footer !== undefined) {
    for (const markdown of Object.values(footer.locales)) {
      if (markdown === undefined) continue
      for (const reference of extractMarkdownMediaReferences(
        markdown.body,
        { path: markdown.filePath },
      )) {
        assignRole(
          lookupContentPublicPath(
            assetManifest,
            'footer',
            reference.path,
          ),
          reference.role,
        )
      }
    }
  }

  const replacements = new Map<string, string>()
  const thumbnailPublicPaths: Record<string, string> = {}
  const nextAssets: ResolvedAsset[] = []
  const classificationEntries: AssetClassificationEntry[] = []
  let resizedCount = 0
  let thumbnailCount = 0

  for (const asset of assetManifest.assets) {
    const assignment = rolesBySource.get(asset.sourcePath)
    const role: ImageSourceRole = assignment?.role ?? 'unmanaged'
    const rasterFormat = rasterFormatFromPath(asset.assetPath)
    let updated: ResolvedAsset = { ...asset }
    let originalWidth: number | undefined
    let originalHeight: number | undefined
    let imageFormat: string | undefined
    let animatedImage = false

    if (rasterFormat !== null) {
      try {
        const metadata = await sharp(asset.sourcePath).metadata()
        if (metadata.width !== undefined && metadata.height !== undefined) {
          originalWidth = metadata.autoOrient.width
          originalHeight = metadata.autoOrient.height
          imageFormat = metadata.format ?? rasterFormat
          animatedImage =
            (metadata.pages ?? 1) > 1 ||
            (metadata.format === 'png' &&
              isAnimatedPngSource(asset.sourcePath))
          let finalWidth = originalWidth
          let finalHeight = originalHeight
          let resized = false
          const rule = role === 'unmanaged' ? undefined : imageSizes[role]
          if (
            !animatedImage &&
            rule !== undefined &&
            !fitsWithin(originalWidth, originalHeight, rule)
          ) {
            const output = await encodeResizedImage(
              asset.sourcePath,
              rule.width,
              rule.height,
              rasterFormat,
            )
            finalWidth = output.width
            finalHeight = output.height
            resized = true
            const newHash = hashFileContents(output.data)
            const newAssetPath = deriveAssetPath(
              asset.assetPath,
              asset.contentHash,
              newHash,
            )
            const newPublicPath = buildAssetPublicPath(newAssetPath, base)
            writeDestFile(destDir, newAssetPath, output.data)
            if (newAssetPath !== asset.assetPath) {
              const oldFile = join(destDir, asset.assetPath.replace(/^\/+/, ''))
              if (existsSync(oldFile)) unlinkSync(oldFile)
            }
            const oldPublicPath = updated.publicPath
            updated = {
              ...updated,
              assetPath: newAssetPath,
              publicPath: newPublicPath,
              absoluteUrl: buildAssetAbsoluteUrl(
                newPublicPath,
                options.siteUrl,
              ),
              contentHash: newHash,
            }
            replacements.set(oldPublicPath, newPublicPath)
            replacements.set(asset.publicPath, newPublicPath)
            resizedCount += 1
          }
          updated = {
            ...updated,
            image: {
              role,
              format: imageFormat,
              width: finalWidth,
              height: finalHeight,
              originalWidth,
              originalHeight,
              resized,
            },
          }
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error)
        console.warn(
          `[vuepress-theme-synctrolling] skipped image sizing for ${asset.publicPath}: ${message}`,
        )
      }
    }

    if (
      updated.image !== undefined &&
      rasterFormat !== null &&
      originalWidth !== undefined &&
      originalHeight !== undefined &&
      imageFormat !== undefined &&
      thumbnailTargets.has(asset.sourcePath)
    ) {
      const thumbnailRule = imageSizes.thumbnail
      try {
        if (fitsWithin(originalWidth, originalHeight, thumbnailRule)) {
          thumbnailPublicPaths[updated.publicPath] = updated.publicPath
          updated = {
            ...updated,
            thumbnail: {
              assetPath: updated.assetPath,
              publicPath: updated.publicPath,
              absoluteUrl: updated.absoluteUrl,
              contentHash: updated.contentHash,
              format: updated.image.format,
              width: updated.image.width,
              height: updated.image.height,
            },
          }
        } else if (!animatedImage) {
          const thumbnail = await encodeResizedImage(
            asset.sourcePath,
            thumbnailRule.width,
            thumbnailRule.height,
            rasterFormat,
          )
          const thumbHash = hashFileContents(thumbnail.data)
          const thumbAssetPath = deriveAssetPath(
            asset.assetPath,
            asset.contentHash,
            thumbHash,
            '.thumb',
          )
          const thumbPublicPath = buildAssetPublicPath(thumbAssetPath, base)
          writeDestFile(destDir, thumbAssetPath, thumbnail.data)
          thumbnailPublicPaths[updated.publicPath] = thumbPublicPath
          updated = {
            ...updated,
            thumbnail: {
              assetPath: thumbAssetPath,
              publicPath: thumbPublicPath,
              absoluteUrl: buildAssetAbsoluteUrl(
                thumbPublicPath,
                options.siteUrl,
              ),
              contentHash: thumbHash,
              format: imageFormat,
              width: thumbnail.width,
              height: thumbnail.height,
            },
          }
          thumbnailCount += 1
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error)
        console.warn(
          `[vuepress-theme-synctrolling] skipped thumbnail for ${updated.publicPath}: ${message}`,
        )
      }
    }

    nextAssets.push(updated)
  }

  const replacePath = (value: string): string =>
    replacements.get(value) ?? value
  const contentPublicPaths = Object.fromEntries(
    Object.entries(assetManifest.contentPublicPaths).map(
      ([identity, paths]) => [
        identity,
        Object.fromEntries(
          Object.entries(paths).map(([ref, publicPath]) => [
            ref,
            replacePath(publicPath),
          ]),
        ),
      ],
    ),
  )
  const globalPublicPaths = Object.fromEntries(
    Object.entries(assetManifest.globalPublicPaths).map(
      ([ref, publicPath]) => [ref, replacePath(publicPath)],
    ),
  )
  const nextManifest: AssetManifest = {
    assets: nextAssets,
    bySourcePath: Object.fromEntries(
      nextAssets.map((asset) => [asset.sourcePath, asset] as const),
    ),
    contentPublicPaths,
    globalPublicPaths,
    ...(Object.keys(thumbnailPublicPaths).length === 0
      ? {}
      : { thumbnailPublicPaths }),
  }

  for (const asset of nextAssets) {
    const role: ImageRole =
      asset.image?.role ??
      rolesBySource.get(asset.sourcePath)?.role ??
      'unmanaged'
    const entry: AssetClassificationEntry = {
      kind: asset.kind,
      role,
      path: asset.assetPath.replace(/^\/+/, ''),
      publicPath: asset.publicPath,
      format: asset.image?.format ?? extensionFormat(asset.assetPath),
      ...(asset.image === undefined
        ? {}
        : {
            width: asset.image.width,
            height: asset.image.height,
            originalWidth: asset.image.originalWidth,
            originalHeight: asset.image.originalHeight,
            resized: asset.image.resized,
          }),
      ...(asset.thumbnail === undefined
        ? {}
        : { thumbnail: asset.thumbnail.publicPath }),
    }
    classificationEntries.push(entry)
    if (
      asset.thumbnail !== undefined &&
      asset.thumbnail.publicPath !== asset.publicPath
    ) {
      classificationEntries.push({
        kind: asset.kind,
        role: 'thumbnail',
        path: asset.thumbnail.assetPath.replace(/^\/+/, ''),
        publicPath: asset.thumbnail.publicPath,
        format: asset.thumbnail.format,
        width: asset.thumbnail.width,
        height: asset.thumbnail.height,
        originalWidth: asset.image?.originalWidth ?? asset.thumbnail.width,
        originalHeight: asset.image?.originalHeight ?? asset.thumbnail.height,
        resized: true,
        source: asset.publicPath,
        sourceRole: asset.image?.role ?? 'releaseArtwork',
      })
    }
  }

  if (resizedCount > 0 || thumbnailCount > 0) {
    console.log(
      `[vuepress-theme-synctrolling] image sizing: ${resizedCount} resized, ${thumbnailCount} thumbnails generated`,
    )
  }

  return {
    assetManifest: nextManifest,
    classification: {
      version: 1,
      base,
      imageSizes,
      assets: classificationEntries,
    },
  }
}

export function writeSynctrolAssetsJson(
  destDir: string,
  manifest: AssetClassificationManifest,
): string {
  const target = join(destDir, 'synctrol-assets.json')
  writeFileSync(target, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  return target
}
