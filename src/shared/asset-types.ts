import type { LocaleMarkdown, ContentType } from './types.js'
import type { ResolvedSynctrolThemeOptions } from './options.js'
import type {
  ImageRole,
  ImageSizesConfig,
  ImageSourceRole,
} from './image-sizing.js'

export type AssetKind = 'content' | 'global' | 'theme'

export interface AssetImageInfo {
  role: ImageSourceRole
  format: string
  width: number
  height: number
  originalWidth: number
  originalHeight: number
  resized: boolean
}

export interface AssetThumbnailInfo {
  assetPath: string
  publicPath: string
  absoluteUrl: string
  contentHash: string
  format: string
  width: number
  height: number
}

export interface ResolvedAsset {
  kind: AssetKind
  /** Absolute filesystem path of the source file */
  sourcePath: string
  /** Locale-free logical path beginning with /assets/… including content hash */
  assetPath: string
  /** VuePress-base-prefixed browser path */
  publicPath: string
  /** siteUrl + publicPath */
  absoluteUrl: string
  /** SHA-256 truncated content hash used in the filename */
  contentHash: string
  /** Image classification and dimensions after optional build-time resizing. */
  image?: AssetImageInfo
  /** 400px-class entry thumbnail when this asset is an entry cover. */
  thumbnail?: AssetThumbnailInfo
}

export interface AssetManifest {
  assets: ResolvedAsset[]
  /** Absolute source path → ResolvedAsset */
  bySourcePath: Record<string, ResolvedAsset>
  /**
   * Per content package identity → original relative ref → publicPath.
   * Identity uses Plan 02 rules: `home` or `{type}:{slug}`.
   */
  contentPublicPaths: Record<string, Record<string, string>>
  /** Config-relative original ref → publicPath for hashed global option assets */
  globalPublicPaths: Record<string, string>
  /** Final entry-cover publicPath → thumbnail publicPath. */
  thumbnailPublicPaths?: Record<string, string>
}

export interface AssetClassificationEntry {
  kind: AssetKind
  role: ImageRole
  /** Path relative to the build output directory. */
  path: string
  publicPath: string
  format: string
  width?: number
  height?: number
  originalWidth?: number
  originalHeight?: number
  resized?: boolean
  /** Parent thumbnail publicPath when a thumbnail variant exists. */
  thumbnail?: string
  /** Parent publicPath for a derived thumbnail entry. */
  source?: string
  /** Parent semantic role for a derived thumbnail entry. */
  sourceRole?: ImageSourceRole
}

export interface AssetClassificationManifest {
  version: 1
  base: string
  imageSizes: ImageSizesConfig
  assets: AssetClassificationEntry[]
}

/** Subset of Plan 03 LocaleMarkdown used for Markdown asset scanning. */
export type AssetLocaleMarkdown = Pick<LocaleMarkdown, 'filePath' | 'body'>

export type AssetContentType = ContentType | 'footer'

export interface AssetPackageSource {
  /** Absolute package directory (contains content.yml or footer Markdown) */
  packageDir: string
  type: AssetContentType
  /** null for Home/Footer — emits /assets/content/home/… or /assets/content/footer/… */
  slug: string | null
  /** Package-relative refs already known from manifest/book (./assets/…) */
  declaredPaths: string[]
  localeMarkdown: AssetLocaleMarkdown[]
}

export type CompileAssetsThemeOptions = Pick<
  ResolvedSynctrolThemeOptions,
  'siteUrl' | 'socialLinks' | 'release' | 'seo' | 'brand' | 'background'
>

export interface CompileAssetsOptions {
  packages: AssetPackageSource[]
  themeOptions: CompileAssetsThemeOptions
  /** Absolute directory containing the VuePress config file */
  configDir: string
  /** Absolute directory of explicit theme static assets (package theme/assets) */
  themeAssetsRoot: string
  /** Explicit theme-relative paths under themeAssetsRoot to hash (may be empty) */
  themeAssetPaths: string[]
  /** VuePress base, e.g. `/` or `/docs/` */
  base: string
  /** Absolute build destination root; hashed files are written here */
  destDir: string
}
