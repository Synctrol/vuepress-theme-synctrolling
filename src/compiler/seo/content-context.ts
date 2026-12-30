import type { AssetManifest } from '../../shared/asset-types.js'
import { parseAssetReference } from '../../shared/asset-ref.js'
import { joinPublicPath } from '../../shared/route-path.js'
import {
  lookupContentPublicPath,
  lookupGlobalPublicPath,
} from '../assets/asset-lookup.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import type { SeoContentContext } from '../../shared/seo/types.js'
import type { CompiledContentPackage, ContentDefinitions, RouteContentPackage } from '../../shared/types.js'

function absoluteUrlForRef(
  ref: string,
  options: ResolvedSynctrolThemeOptions,
  manifest: AssetManifest,
  global: boolean,
  identity?: string,
  inputBase = '/',
): string {
  if (ref.startsWith('https://')) return ref
  if (ref.startsWith('http://')) throw new Error(`SEO asset must use HTTPS: ${ref}`)

  const publicPath = global
    ? lookupGlobalPublicPath(manifest, ref)
    : identity === undefined
      ? undefined
      : lookupContentPublicPath(manifest, identity, ref)

  if (publicPath) return `${options.siteUrl}${publicPath}`
  if (ref.startsWith('/') && !ref.startsWith('//')) {
    const base = inputBase ?? '/'
    const reference = parseAssetReference(ref)
    return `${options.siteUrl}${joinPublicPath(base, reference.encodedPathname)}${reference.search}${reference.hash}`
  }

  throw new Error(`Missing hashed SEO asset for ${ref}`)
}

export function buildSeoContentContext(input: {
  assetManifest: AssetManifest
  packages: readonly RouteContentPackage[]
  compiledPackages: readonly CompiledContentPackage[]
  definitions: ContentDefinitions
  options: ResolvedSynctrolThemeOptions
  base?: string
}): SeoContentContext {
  const sharingImageAbsoluteUrlByPackagePath = new Map<string, string>()
  const dateByPackagePath = new Map<string, string>()
  const updatedByPackagePath = new Map<string, string>()
  const bookByPackagePath = new Map(input.compiledPackages.flatMap((pkg) => (pkg.book ? [[pkg.dir, pkg.book] as const] : [])))

  for (const pkg of input.packages) {
    if (pkg.date) dateByPackagePath.set(pkg.dir, pkg.date)
    if (pkg.updated) updatedByPackagePath.set(pkg.dir, pkg.updated)
    if (pkg.sharingImage) {
      sharingImageAbsoluteUrlByPackagePath.set(
        pkg.dir,
        absoluteUrlForRef(pkg.sharingImage, input.options, input.assetManifest, false, pkg.identity, input.base ?? '/'),
      )
    }
  }

  return {
    assets: {
      defaultImageAbsoluteUrl: absoluteUrlForRef(input.options.seo.defaultImage, input.options, input.assetManifest, true, undefined, input.base ?? '/'),
      organizationLogoAbsoluteUrl: absoluteUrlForRef(input.options.seo.organization.logo, input.options, input.assetManifest, true, undefined, input.base ?? '/'),
      sharingImageAbsoluteUrlByPackagePath,
    },
    definitions: input.definitions,
    bookByPackagePath,
    dateByPackagePath,
    updatedByPackagePath,
  }
}
