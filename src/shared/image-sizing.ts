export const IMAGE_SOURCE_ROLES = [
  'releaseArtwork',
  'newsArtwork',
  'giftDetails',
  'backdrop',
  'albumLogo',
  'textBrand',
  'desktopLogo',
  'mobileLogo',
  'sharingImage',
  'avatar',
  'embedded',
  'unmanaged',
] as const

export type ImageSourceRole = (typeof IMAGE_SOURCE_ROLES)[number]

/** Roles accepted by imageSizes configuration. */
export const IMAGE_SIZE_ROLES = [
  'releaseArtwork',
  'newsArtwork',
  'giftDetails',
  'backdrop',
  'albumLogo',
  'textBrand',
  'desktopLogo',
  'mobileLogo',
  'sharingImage',
  'avatar',
  'embedded',
  'thumbnail',
] as const

export type ImageSizeRole = (typeof IMAGE_SIZE_ROLES)[number]

export type ImageRole = ImageSourceRole | 'thumbnail'

export interface ImageSizeRule {
  width: number
  height: number
}

export type ImageSizesInput = Partial<
  Record<ImageSizeRole, Partial<ImageSizeRule>>
>

export type ImageSizesConfig = Record<ImageSizeRole, ImageSizeRule>

/** Default maximum boxes. Images are only scaled down, preserving aspect ratio. */
export const DEFAULT_IMAGE_SIZES: ImageSizesConfig = {
  releaseArtwork: { width: 800, height: 800 },
  newsArtwork: { width: 1400, height: 1400 },
  giftDetails: { width: 800, height: 800 },
  backdrop: { width: 2000, height: 2000 },
  albumLogo: { width: 840, height: 220 },
  textBrand: { width: 800, height: 800 },
  desktopLogo: { width: 256, height: 256 },
  mobileLogo: { width: 160, height: 48 },
  sharingImage: { width: 500, height: 500 },
  avatar: { width: 100, height: 100 },
  embedded: { width: 1400, height: 1400 },
  thumbnail: { width: 400, height: 400 },
}

/** Priority used when the same source asset is referenced by multiple roles. */
export const IMAGE_ROLE_PRIORITY: readonly ImageSourceRole[] =
  IMAGE_SOURCE_ROLES
