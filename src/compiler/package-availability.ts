import type { LocaleKey, RouteContentPackage } from '../shared/types.js'
import type { SynctrolDiagnostic } from './diagnostics.js'

export interface LocaleAvailability {
  title: string
  description?: string
  isFallback: boolean
  isDraft: boolean
  noindex: boolean
  bodyLocale: LocaleKey
}

export interface PackageAvailabilityResult {
  packageDecision: 'publish' | 'skip-package'
  locales: Partial<Record<LocaleKey, LocaleAvailability>>
  diagnostics: SynctrolDiagnostic[]
}

export interface AvailabilityContext {
  mainLocale: LocaleKey
  showDrafts: boolean
  localeKeys: readonly LocaleKey[]
}

export function publishedAvailability(
  locale: LocaleKey,
  markdown: { title: string; description?: string; draft: boolean },
  manifestDraft: boolean,
): LocaleAvailability {
  const isDraft = markdown.draft || manifestDraft
  return {
    title: markdown.title,
    ...(markdown.description === undefined
      ? {}
      : { description: markdown.description }),
    isFallback: false,
    isDraft,
    noindex: isDraft,
    bodyLocale: locale,
  }
}

export function fallbackAvailability(
  mainLocale: LocaleKey,
  main: { title: string; description?: string },
  isDraft: boolean,
): LocaleAvailability {
  return {
    title: main.title,
    ...(main.description === undefined ? {} : { description: main.description }),
    isFallback: true,
    isDraft,
    noindex: true,
    bodyLocale: mainLocale,
  }
}

export function isLocaleUsable(
  pkg: RouteContentPackage,
  locale: LocaleKey,
  showDrafts: boolean,
): boolean {
  const markdown = pkg.locales[locale]
  if (markdown === undefined) return false
  return !markdown.draft || showDrafts
}

export function decidePackageAvailability(
  pkg: RouteContentPackage,
  ctx: AvailabilityContext,
): PackageAvailabilityResult {
  if (pkg.type === 'home') {
    throw new Error('Use decideHomeAvailability for home packages')
  }

  if (pkg.draft && !ctx.showDrafts) {
    return { packageDecision: 'skip-package', locales: {}, diagnostics: [] }
  }

  const mainMarkdown = pkg.locales[ctx.mainLocale]
  if (
    mainMarkdown === undefined ||
    !isLocaleUsable(pkg, ctx.mainLocale, ctx.showDrafts)
  ) {
    return {
      packageDecision: 'skip-package',
      locales: {},
      diagnostics: [
        {
          severity: 'warning',
          code: 'MAIN_LOCALE_UNAVAILABLE',
          message: `Skipping package: main locale "${ctx.mainLocale}" Markdown is absent or draft`,
          path: pkg.dir,
        },
      ],
    }
  }

  const diagnostics: SynctrolDiagnostic[] = []
  const locales: Partial<Record<LocaleKey, LocaleAvailability>> = {}
  const manifestDraft = pkg.draft && ctx.showDrafts

  for (const locale of ctx.localeKeys) {
    const markdown = pkg.locales[locale]

    if (locale === ctx.mainLocale) {
      locales[locale] = publishedAvailability(locale, mainMarkdown, manifestDraft)
      continue
    }

    if (markdown !== undefined && isLocaleUsable(pkg, locale, ctx.showDrafts)) {
      locales[locale] = publishedAvailability(locale, markdown, manifestDraft)
      continue
    }

    diagnostics.push({
      severity: 'warning',
      code: 'LOCALE_FALLBACK',
      message: `Using fallback content for locale "${locale}" from "${ctx.mainLocale}"`,
      path: pkg.dir,
    })
    locales[locale] = fallbackAvailability(
      ctx.mainLocale,
      mainMarkdown,
      manifestDraft || mainMarkdown.draft,
    )
  }

  return { packageDecision: 'publish', locales, diagnostics }
}
