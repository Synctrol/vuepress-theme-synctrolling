import type { ResolvedSynctrolThemeOptions } from '../shared/options.js'
import type { CompiledPage } from '../shared/route-types.js'
import type { ContentDefinitions, LocaleKey, RouteContentPackage } from '../shared/types.js'
import { compileCollectionRoutes } from './collection-routes.js'
import { compileDetailRoutes } from './detail-routes.js'
import { detectRouteCollisions } from './detect-collisions.js'
import { SynctrolDiagnosticError, type SynctrolDiagnostic } from './diagnostics.js'

export interface CompileSiteRoutesInput {
  packages: readonly RouteContentPackage[]
  options: ResolvedSynctrolThemeOptions
  definitions: ContentDefinitions
  base: string
}

export interface CompiledSite {
  pages: CompiledPage[]
  /** Warnings only; error-severity diagnostics are thrown. */
  diagnostics: SynctrolDiagnostic[]
}

export function compileSiteRoutes(
  input: CompileSiteRoutesInput,
): CompiledSite {
  const localeKeys = Object.keys(input.options.locales) as LocaleKey[]

  const detail = compileDetailRoutes(input.packages, {
    options: input.options,
    base: input.base,
    localeKeys,
  })
  const collections = compileCollectionRoutes({
    detailPages: detail.pages,
    packages: input.packages,
    options: input.options,
    definitions: input.definitions,
    base: input.base,
    localeKeys,
  })

  const pages = [...detail.pages, ...collections]
  const diagnostics = [
    ...detail.diagnostics,
    ...detectRouteCollisions(pages),
  ]

  const errors = diagnostics.filter(
    (diagnostic) => diagnostic.severity === 'error',
  )
  if (errors.length > 0) {
    throw new SynctrolDiagnosticError(errors)
  }

  return { pages, diagnostics }
}
