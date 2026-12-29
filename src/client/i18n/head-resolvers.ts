import { resolvers } from 'vuepress/client'
import type { HeadConfig } from 'vuepress/shared'
import {
  buildSynctrolHeadConfig,
  type HeadConfigEntry,
} from '../../shared/document-head.js'
import type { SynctrolPageData } from '../../shared/page-data.js'
import { getStaticThemeOptions } from '../composables/useThemeOptions.js'
import { resolveActiveLocale } from './active-locale.js'

function readPageData(frontmatter: unknown): SynctrolPageData | undefined {
  if (typeof frontmatter !== 'object' || frontmatter === null) return undefined
  const candidate = (frontmatter as { synctrol?: unknown }).synctrol
  if (typeof candidate !== 'object' || candidate === null) return undefined
  const data = candidate as Partial<SynctrolPageData>
  if (
    typeof data.mainLocale !== 'string' ||
    typeof data.locales !== 'object' ||
    data.locales === null
  ) {
    return undefined
  }
  return candidate as SynctrolPageData
}

let installed = false

export function installSynctrolHeadResolvers(): void {
  if (installed) return
  installed = true

  resolvers.resolvePageHead = (
    _pageHeadTitle,
    pageFrontmatter,
    siteLocaleData,
  ) => {
    const data = readPageData(pageFrontmatter)
    const theme = getStaticThemeOptions()
    const locale = resolveActiveLocale(theme, data)
    return buildSynctrolHeadConfig({
      data,
      locale,
      theme,
      siteHead: siteLocaleData.head as HeadConfigEntry[] | undefined,
      pageHead: (pageFrontmatter as { head?: unknown }).head,
    }) as HeadConfig[]
  }

  resolvers.resolvePageHeadTitle = (pageData, siteLocaleData) => {
    const data = readPageData(pageData.frontmatter)
    const theme = getStaticThemeOptions()
    const locale = resolveActiveLocale(theme, data)
    const title =
      data?.locales[locale]?.title ??
      data?.meta.locales[locale]?.title ??
      pageData.title ??
      ''
    return [title, siteLocaleData.title].filter((item) => !!item).join(' | ')
  }

  resolvers.resolvePageLang = (pageData, siteLocaleData) => {
    const data = readPageData(pageData.frontmatter)
    const theme = getStaticThemeOptions()
    const locale = resolveActiveLocale(theme, data)
    if (data !== undefined) {
      return (
        data.locales[locale]?.lang ??
        data.meta.locales[locale]?.lang ??
        data.locales[data.mainLocale]?.lang ??
        pageData.lang ??
        siteLocaleData.lang ??
        'en-US'
      )
    }
    return (
      theme?.locales[locale]?.lang ??
      pageData.lang ??
      siteLocaleData.lang ??
      'en-US'
    )
  }
}
