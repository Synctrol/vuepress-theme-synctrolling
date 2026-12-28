import type { ResolvedSynctrolThemeOptions } from '../shared/options.js'
import type { CompiledPage, ContentIdentity } from '../shared/route-types.js'
import type { LocaleKey, RouteContentPackage } from '../shared/types.js'
import type { SynctrolDiagnostic } from './diagnostics.js'
import { fail } from './diagnostics.js'
import { decideHomeAvailability } from './home-availability.js'
import {
  decidePackageAvailability,
  type LocaleAvailability,
} from './package-availability.js'
import { resolveDetailPathSuffix } from './path-suffix.js'
import { buildUrlLayers } from './url-layers.js'

export interface DetailCompileContext {
  options: ResolvedSynctrolThemeOptions
  base: string
  localeKeys: readonly LocaleKey[]
}

export function contentIdentity(pkg: RouteContentPackage): ContentIdentity {
  if (pkg.type === 'home') return 'home'
  if (pkg.slug === null) {
    fail({
      severity: 'error',
      code: 'MISSING_SLUG',
      message: `Missing slug for ${pkg.type} package`,
      path: pkg.dir,
    })
  }
  return `${pkg.type}:${pkg.slug}`
}

function toPage(
  pkg: RouteContentPackage,
  locales: Partial<Record<LocaleKey, LocaleAvailability>>,
  ctx: DetailCompileContext,
): CompiledPage {
  const main = locales[ctx.options.mainLocale]
  if (main === undefined) {
    throw new Error(`Missing main-locale availability for ${pkg.identity}`)
  }

  const pageLocales: CompiledPage['locales'] = {}
  for (const locale of ctx.localeKeys) {
    const availability = locales[locale]
    if (availability === undefined) continue
    pageLocales[locale] = {
      title: availability.title,
      ...(availability.description === undefined
        ? {}
        : { description: availability.description }),
      isFallback: availability.isFallback,
      isDraft: availability.isDraft,
      noindex: availability.noindex,
      bodyLocale: availability.bodyLocale,
    }
  }

  const page: CompiledPage = {
    identity: contentIdentity(pkg),
    contentType: pkg.type,
    url: buildUrlLayers({
      pathSuffix: resolveDetailPathSuffix(pkg, ctx.options),
      base: ctx.base,
      siteUrl: ctx.options.siteUrl,
    }),
    isDraft: main.isDraft,
    noindex: main.noindex,
    packagePath: pkg.dir,
    slug: pkg.slug,
    title: main.title,
    locales: pageLocales,
  }

  if (main.description !== undefined) page.description = main.description
  return page
}

export function compileDetailRoutes(
  packages: readonly RouteContentPackage[],
  ctx: DetailCompileContext,
): { pages: CompiledPage[]; diagnostics: SynctrolDiagnostic[] } {
  const pages: CompiledPage[] = []
  const diagnostics: SynctrolDiagnostic[] = []
  const availabilityCtx = {
    mainLocale: ctx.options.mainLocale,
    showDrafts: ctx.options.showDrafts,
    localeKeys: ctx.localeKeys,
  }

  for (const pkg of packages) {
    const result =
      pkg.type === 'home'
        ? decideHomeAvailability(pkg, availabilityCtx)
        : decidePackageAvailability(pkg, availabilityCtx)

    diagnostics.push(...result.diagnostics)
    if (result.packageDecision !== 'publish') continue
    pages.push(toPage(pkg, result.locales, ctx))
  }

  return { pages, diagnostics }
}
