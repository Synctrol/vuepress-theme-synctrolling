import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPage } from 'vuepress/core'
import type { App, Page, ThemeObject } from 'vuepress/core'
import type { HeadConfig } from 'vuepress/shared'
import { buildPageDataForPage } from './content/build-page-data.js'
import { scanOnlinePlayers } from '../platforms/online-player.js'
import {
  collectCspFromOnlinePlayers,
  type OnlinePlayerUsage,
} from '../platforms/online-player.js'
import { toClientThemeOptions } from '../shared/client-options.js'
import { paletteInlineCss } from '../shared/palette.js'
import type { SynctrolThemeOptions } from '../shared/options.js'
import { resolveThemeOptions } from '../shared/options.js'
import type { CompiledPage } from '../shared/route-types.js'
import type { HeadTag } from '../shared/seo/types.js'
import type { RouteContentPackage } from '../shared/types.js'
import { compileAssets } from './assets/compile-assets.js'
import { createDevAssetPlugin } from './assets/dev-assets.js'
import { selectAssetPackageSources } from './assets/select-asset-package-sources.js'
import { buildSite, SYNCTROL_CONTENT_DIR, type BuiltSite } from './build-site.js'
import { writeSynctrolCspJson } from './platforms/write-csp-artifact.js'
import { toForwardSlashPath } from './path.js'
import {
  buildSeoContentContext,
  emitSeoAndFeeds,
  type EmitSeoAndFeedsResult,
} from './seo/index.js'

type VuePressHeadTag = HeadConfig

function toVuePressHead(tags: readonly HeadTag[]): VuePressHeadTag[] {
  return tags.map((tag) =>
    tag.text === undefined
      ? ([tag.tag, tag.attrs ?? {}] as HeadConfig)
      : ([tag.tag, tag.attrs ?? {}, tag.text] as HeadConfig),
  )
}

const __dirname = dirname(fileURLToPath(import.meta.url))

function isContentSourcePage(page: Page): boolean {
  const relative = page.filePathRelative
  if (relative === null) return false
  return (
    relative === SYNCTROL_CONTENT_DIR ||
    relative.startsWith(`${SYNCTROL_CONTENT_DIR}/`)
  )
}

function collectPageOnlinePlayers(
  data: ReturnType<typeof buildPageDataForPage>,
  usageMap: Map<string, OnlinePlayerUsage>,
  page: CompiledPage,
): void {
  for (const variant of Object.values(data.locales)) {
    for (const usage of scanOnlinePlayers(
      variant.body,
      page.packagePath ?? page.url.routePath,
    )) {
      usageMap.set(`${usage.type}\u0000${usage.link}`, usage)
    }
  }
}

export function synctrolTheme(options: SynctrolThemeOptions) {
  const resolved = resolveThemeOptions(options)
  const clientOptions = toClientThemeOptions(resolved)
  let built: BuiltSite | undefined
  let seoAndFeeds: EmitSeoAndFeedsResult | undefined

  return {
    name: 'vuepress-theme-synctrolling',
    clientConfigFile: toForwardSlashPath(
      resolve(__dirname, '../client/config.js'),
    ),
    define: {
      __SYNCTROL_THEME_OPTIONS__: clientOptions,
    },
    extendsBundlerOptions: (bundlerOptions, app): void => {
      if (!app.env.isDev) return
      const options = bundlerOptions as {
        viteOptions?: { plugins?: unknown[] }
      }
      options.viteOptions ??= {}
      options.viteOptions.plugins ??= []
      options.viteOptions.plugins.push(
        createDevAssetPlugin({
          destDir: app.dir.dest(),
          base: app.options.base,
        }),
      )
    },
    onInitialized: async (app: App): Promise<void> => {
      built = buildSite({
        sourceDir: app.dir.source(),
        configDir: app.dir.source('.vuepress'),
        options: resolved,
        base: app.options.base,
        ...(resolved.definitionsPath === undefined
          ? {}
          : { definitionsPath: resolved.definitionsPath }),
      })

      const assetSources = selectAssetPackageSources({
        compiledPackages: built.compiledPackages,
        packages: built.packages,
        pages: built.site.pages,
      })

      const assetManifest = compileAssets({
        packages: assetSources,
        themeOptions: resolved,
        configDir: app.dir.source('.vuepress'),
        themeAssetsRoot: app.dir.source('.vuepress'),
        themeAssetPaths: [],
        base: app.options.base,
        destDir: app.dir.dest(),
      })
      Object.assign(
        clientOptions,
        toClientThemeOptions(resolved, assetManifest.globalPublicPaths),
      )

      const seoPackageDirs = new Set(
        built.site.pages.flatMap((page) =>
          page.packagePath === undefined ? [] : [page.packagePath],
        ),
      )
      const seoContent = buildSeoContentContext({
        assetManifest,
        packages: built.packages.filter((pkg) => seoPackageDirs.has(pkg.dir)),
        compiledPackages: built.compiledPackages.filter((pkg) =>
          seoPackageDirs.has(pkg.dir),
        ),
        definitions: built.definitions,
        options: resolved,
      })
      seoAndFeeds = emitSeoAndFeeds({
        site: built.site,
        options: resolved,
        content: seoContent,
        base: app.options.base,
      })

      app.pages = app.pages.filter((page) => !isContentSourcePage(page))

      const allPages = built.site.pages
      const packages = built.packages
      const compiledPackages = built.compiledPackages
      const emittedSeo = seoAndFeeds
      const usageMap = new Map<string, OnlinePlayerUsage>()

      const fixedDarkBoot =
        "document.documentElement.dataset.theme='dark';"
      const fixedDarkHead: HeadConfig[] = [
        ['meta', { name: 'color-scheme', content: 'light dark' }],
        ['script', {}, fixedDarkBoot],
      ]

      for (const compiled of allPages) {
        const data = buildPageDataForPage({
          compiled,
          allPages,
          packages,
          compiledPackages,
          assetManifest,
          options: resolved,
          definitions: built.definitions,
        })
        collectPageOnlinePlayers(data, usageMap, compiled)
        const seoForPage = emittedSeo.pageSeo.get(compiled.url.routePath)
        const headForPage =
          emittedSeo.headTagsByRoute.get(compiled.url.routePath) ?? []
        const paletteHead: HeadConfig = [
          'style',
          { 'data-synctrol-palette': 'true' },
          `:root{${paletteInlineCss(data.palette)}}`,
        ]

        const page = await createPage(app, {
          path: decodeURI(compiled.url.routePath),
          content: '',
          frontmatter: {
            lang:
              seoForPage?.lang ??
              resolved.locales[resolved.mainLocale]!.lang,
            title: seoForPage?.title ?? compiled.title,
            description: seoForPage?.description ?? compiled.description ?? '',
            head: [...fixedDarkHead, ...toVuePressHead(headForPage), paletteHead],
            synctrol: data,
          },
        })
        app.pages.push(page)
      }

      ;(built as BuiltSite & { onlinePlayers?: OnlinePlayerUsage[] }).onlinePlayers =
        [...usageMap.values()]
    },
    onGenerated: (app: App): void => {
      if (built === undefined) return

      for (const file of seoAndFeeds?.filesToWrite ?? []) {
        const feedTarget = app.dir.dest(file.outputPath)
        mkdirSync(dirname(feedTarget), { recursive: true })
        writeFileSync(feedTarget, file.contents, 'utf8')
      }

      const usages =
        (built as BuiltSite & { onlinePlayers?: OnlinePlayerUsage[] })
          .onlinePlayers ?? []
      const csp = collectCspFromOnlinePlayers(usages)
      writeSynctrolCspJson(app.dir.dest(), csp)
      console.log(
        `[vuepress-theme-synctrolling] synctrol-csp.json: ${csp['frame-src'].length} frame-src, ${csp['media-src'].length} media-src, ${csp['connect-src'].length} connect-src`,
      )
    },
  } satisfies ThemeObject
}
