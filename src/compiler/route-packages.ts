import type {
  CompiledContentPackage,
  LocaleKey,
  LocaleMarkdown,
  RouteContentPackage,
} from '../shared/types.js'
import { readPackageLocaleMarkdown } from './locale-markdown.js'

export interface BuildRoutePackagesInput {
  packages: readonly CompiledContentPackage[]
  localeKeys: readonly LocaleKey[]
}

export function toRoutePackage(
  pkg: CompiledContentPackage,
  locales: Partial<Record<LocaleKey, LocaleMarkdown>>,
): RouteContentPackage {
  const manifest = pkg.manifest
  const routePackage: RouteContentPackage = {
    dir: pkg.dir,
    identity: pkg.identity,
    type: manifest.type,
    slug: manifest.type === 'home' ? null : manifest.slug,
    draft: manifest.draft,
    tags: manifest.type === 'news' ? [...manifest.tags] : [],
    locales,
  }

  if (manifest.type === 'release' || manifest.type === 'news') {
    routePackage.date = manifest.date
  }
  if (manifest.type === 'news' && manifest.updated !== undefined) {
    routePackage.updated = manifest.updated
  }
  if (manifest.type !== 'home') {
    if (manifest.path !== undefined) routePackage.path = manifest.path
    if (manifest.artwork !== undefined) routePackage.artwork = manifest.artwork
    if (manifest.sharingImage !== undefined) {
      routePackage.sharingImage = manifest.sharingImage
    }
  }
  if (manifest.type === 'news' && manifest.backdrop !== undefined) {
    routePackage.backdrop = manifest.backdrop
  }
  if (manifest.type === 'release') {
    if (manifest.hint !== undefined) routePackage.hint = manifest.hint
    if (manifest.logo !== undefined) routePackage.logo = manifest.logo
    if (manifest.logoEffect !== undefined) {
      routePackage.logoEffect = manifest.logoEffect
    }
    routePackage.palette = { ...manifest.palette }
    if (manifest.backdrop !== undefined) routePackage.backdrop = manifest.backdrop
    if (manifest.backdropCenter !== undefined) {
      routePackage.backdropCenter = [
        manifest.backdropCenter[0],
        manifest.backdropCenter[1],
      ]
    }
  }

  return routePackage
}

export function buildRoutePackages(
  input: BuildRoutePackagesInput,
): RouteContentPackage[] {
  return input.packages.map((pkg) =>
    toRoutePackage(
      pkg,
      readPackageLocaleMarkdown(pkg.dir, pkg.manifest.type, input.localeKeys),
    ),
  )
}
