import type {
  BrandOptions,
  MediaBackgroundConfig,
  NavigationOptions,
  NewsOptions,
  ReleaseOptions,
  ResolvedLocaleOptions,
  ResolvedSynctrolThemeOptions,
  SocialLinksOptions,
} from './options.js'
import type { Palette4 } from './palette.js'
import { lookupAssetPublicPath, parseAssetReference } from './asset-ref.js'
import { joinPublicPath } from './route-path.js'
import type { LocaleKey, Multilanguage } from './types.js'
import { lookupLqip, type LqipManifest } from './lqip.js'

export interface ClientMediaBackgroundConfig extends MediaBackgroundConfig {
  /** Build-time LQIP for the fallback background (e.g. 404 pages). */
  lqip?: string
}

export interface ClientSynctrolThemeOptions {
  siteUrl: string
  mainLocale: LocaleKey
  locales: Record<LocaleKey, ResolvedLocaleOptions>
  showDrafts: boolean
  showLatestRelease: boolean
  palette: Palette4
  brand: BrandOptions
  background: ClientMediaBackgroundConfig
  navigation: NavigationOptions
  socialLinks: SocialLinksOptions
  release: ReleaseOptions
  news: NewsOptions
}

function copyMultilanguage(value: Multilanguage): Multilanguage {
  return typeof value === 'string' ? value : { ...value }
}

function copyLocales(
  locales: ResolvedSynctrolThemeOptions['locales'],
): ClientSynctrolThemeOptions['locales'] {
  const clientLocales = Object.create(null) as Record<
    LocaleKey,
    ResolvedLocaleOptions
  >

  for (const [localeKey, locale] of Object.entries(locales)) {
    clientLocales[localeKey] = {
      lang: locale.lang,
      label: locale.label,
      dateFormat: { ...locale.dateFormat },
      messages: { ...locale.messages },
    }
  }

  return clientLocales
}

function copyNavigation(
  navigation: NavigationOptions,
): NavigationOptions {
  return {
    externalTarget: navigation.externalTarget,
    items: navigation.items.map((item) => ({
      label: copyMultilanguage(item.label),
      href: copyMultilanguage(item.href),
      ...(item.icon === undefined ? {} : { icon: item.icon }),
    })),
  }
}

type ResolveGlobalAssetRef = (ref: string) => string

function copySocialLinks(
  socialLinks: SocialLinksOptions,
  resolveGlobalAssetRef: ResolveGlobalAssetRef,
): SocialLinksOptions {
  return {
    items: socialLinks.items.map((item) => ({
      label: copyMultilanguage(item.label),
      icon: resolveGlobalAssetRef(item.icon),
      url: item.url,
    })),
  }
}

function copyRelease(
  release: ReleaseOptions,
  resolveGlobalAssetRef: ResolveGlobalAssetRef,
): ReleaseOptions {
  return {
    urlSegment: release.urlSegment,
    index: { ...release.index },
    ...(release.artworkPlaceholder === undefined
      ? {}
      : {
          artworkPlaceholder: resolveGlobalAssetRef(
            release.artworkPlaceholder,
          ),
        }),
  }
}

function copyNews(news: NewsOptions): NewsOptions {
  return {
    urlSegment: news.urlSegment,
    articleUrlSegment: news.articleUrlSegment,
    index: { ...news.index },
    tags: {
      urlSegment: news.tags.urlSegment,
      index: { ...news.tags.index },
    },
  }
}

function copyBackground(
  background: MediaBackgroundConfig,
  resolveGlobalAssetRef: ResolveGlobalAssetRef,
  lqipManifest?: LqipManifest,
): ClientMediaBackgroundConfig {
  const src = resolveGlobalAssetRef(background.src)
  const lqip = lookupLqip(lqipManifest, src)
  return {
    src,
    ...(lqip === undefined ? {} : { lqip }),
    ...(background.credits === undefined
      ? {}
      : { credits: copyMultilanguage(background.credits) }),
  }
}

function assertJsonSafe(
  value: unknown,
  path: string,
  ancestors: Set<object>,
): void {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid ${path}: expected a finite JSON number`)
    }
    return
  }

  if (typeof value !== 'object') {
    throw new Error(`Invalid ${path}: value is not JSON-safe`)
  }

  if (ancestors.has(value)) {
    throw new Error(`Invalid ${path}: circular value is not JSON-safe`)
  }

  const prototype = Object.getPrototypeOf(value)
  if (
    !Array.isArray(value) &&
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    throw new Error(`Invalid ${path}: expected a JSON object`)
  }

  ancestors.add(value)
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const itemPath = `${path}[${index}]`
      if (!Object.hasOwn(value, index)) {
        throw new Error(
          `Invalid ${itemPath}: sparse array entry is not JSON-safe`,
        )
      }
      assertJsonSafe(value[index], itemPath, ancestors)
    }
  } else {
    for (const [key, item] of Object.entries(value)) {
      assertJsonSafe(item, `${path}.${key}`, ancestors)
    }
  }
  ancestors.delete(value)
}

export function toClientThemeOptions(
  resolved: ResolvedSynctrolThemeOptions,
  globalPublicPaths: Record<string, string> = {},
  base = '/',
  lqipManifest?: LqipManifest,
): ClientSynctrolThemeOptions {
  const resolveGlobalAssetRef: ResolveGlobalAssetRef = (ref) => {
    const mapped = lookupAssetPublicPath(globalPublicPaths, ref)
    if (mapped !== undefined) return mapped
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref)) return ref
    const reference = parseAssetReference(ref)
    if (reference.encodedPathname.startsWith('/')) {
      return (
        joinPublicPath(base, reference.encodedPathname) +
        reference.search +
        reference.hash
      )
    }
    return ref
  }
  const clientOptions: ClientSynctrolThemeOptions = {
    siteUrl: resolved.siteUrl,
    mainLocale: resolved.mainLocale,
    locales: copyLocales(resolved.locales),
    showDrafts: resolved.showDrafts,
    showLatestRelease: resolved.showLatestRelease,
    palette: {
      base: resolved.palette.base,
      surface: resolved.palette.surface,
      accent: resolved.palette.accent,
      highlight: resolved.palette.highlight,
    },
    brand: {
      logo: resolveGlobalAssetRef(resolved.brand.logo),
      mobileLogo: resolveGlobalAssetRef(resolved.brand.mobileLogo),
      textBrand: resolveGlobalAssetRef(resolved.brand.textBrand),
    },
    background: copyBackground(
      resolved.background,
      resolveGlobalAssetRef,
      lqipManifest,
    ),
    navigation: copyNavigation(resolved.navigation),
    socialLinks: copySocialLinks(resolved.socialLinks, resolveGlobalAssetRef),
    release: copyRelease(resolved.release, resolveGlobalAssetRef),
    news: copyNews(resolved.news),
  }

  assertJsonSafe(clientOptions, 'clientOptions', new Set())
  return clientOptions
}
