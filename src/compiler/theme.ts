import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPage } from 'vuepress/core'
import type { App, Page, ThemeObject } from 'vuepress/core'
import { buildPageDataForPage } from './content/build-page-data.js'
import { scanOnlinePlayers } from '../platforms/online-player.js'
import {
  collectCspFromOnlinePlayers,
  type OnlinePlayerUsage,
} from '../platforms/online-player.js'
import { toClientThemeOptions } from '../shared/client-options.js'
import type { SynctrolThemeOptions } from '../shared/options.js'
import { resolveThemeOptions } from '../shared/options.js'
import type { CompiledPage } from '../shared/route-types.js'
import type { RouteContentPackage } from '../shared/types.js'
import { compileAssets } from './assets/compile-assets.js'
import {
  processImageAssets,
  writeSynctrolAssetsJson,
} from './assets/image-processing.js'
import { generateLqipManifest } from './assets/lqip.js'
import type { LqipManifest } from '../shared/lqip.js'
import { createDevAssetPlugin } from './assets/dev-assets.js'
import {
  inspectLegacyPublicMirror,
  pruneLegacyMirrorOutput,
  type LegacyPublicMirrorInspection,
} from './assets/legacy-public-mirror.js'
import type {
  AssetClassificationManifest,
  AssetManifest,
} from '../shared/asset-types.js'
import { selectAssetPackageSources } from './assets/select-asset-package-sources.js'
import { buildSite, SYNCTROL_CONTENT_DIR, type BuiltSite } from './build-site.js'
import { writeSynctrolCspJson } from './platforms/write-csp-artifact.js'
import { toForwardSlashPath } from './path.js'
import {
  buildSeoContentContext,
  emitSeoAndFeeds,
  type EmitSeoAndFeedsResult,
} from './seo/index.js'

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
  if (data.footer !== undefined) {
    for (const units of Object.values(data.footer)) {
      for (const usage of scanOnlinePlayers(
        units,
        `${page.packagePath ?? page.url.routePath}:footer`,
      )) {
        usageMap.set(`${usage.type}\u0000${usage.link}`, usage)
      }
    }
  }
}

export function synctrolTheme(options: SynctrolThemeOptions) {
  const resolved = resolveThemeOptions(options)
  const clientOptions = toClientThemeOptions(resolved)
  let built: BuiltSite | undefined
  let assetManifest: AssetManifest | undefined
  let assetClassification: AssetClassificationManifest | undefined
  let lqipManifest: LqipManifest | undefined
  let legacyMirror: LegacyPublicMirrorInspection | undefined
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
          getManifest: () => assetManifest,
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
        ...(built.footer === undefined ? {} : { footer: built.footer }),
      })

      assetManifest = compileAssets({
        packages: assetSources,
        themeOptions: resolved,
        configDir: app.dir.source('.vuepress'),
        themeAssetsRoot: app.dir.source('.vuepress'),
        themeAssetPaths: [],
        base: app.options.base,
        destDir: app.dir.dest(),
      })
      const processedAssets = await processImageAssets({
        assetManifest,
        packages: built.packages,
        compiledPackages: built.compiledPackages,
        ...(built.footer === undefined ? {} : { footer: built.footer }),
        options: resolved,
        base: app.options.base,
        destDir: app.dir.dest(),
      })
      assetManifest = processedAssets.assetManifest
      assetClassification = processedAssets.classification
      lqipManifest = await generateLqipManifest({
        assetManifest,
        packages: built.packages,
        options: resolved,
      })
      Object.assign(
        clientOptions,
        toClientThemeOptions(
          resolved,
          assetManifest.globalPublicPaths,
          app.options.base,
          lqipManifest,
        ),
      )
      legacyMirror = inspectLegacyPublicMirror(
        app.dir.public(),
        assetManifest.assets.map((asset) => asset.assetPath),
      )
      if (legacyMirror.unsafeLinks.length > 0) {
        throw new Error(
          `[vuepress-theme-synctrolling] cannot safely inspect legacy public mirror because symlinks were found at: ${legacyMirror.unsafeLinks.join(', ')}. Replace these symlinks with real files or remove the legacy .vuepress/public/assets/content mirror before building.`,
        )
      }
      if (legacyMirror.stale.length > 0) {
        console.warn(
          `[vuepress-theme-synctrolling] legacy .vuepress/public mirror candidates detected; these verified stale files will be excluded from output: ${legacyMirror.stale.join(', ')}. Review and remove only these files from .vuepress/public/assets/content after upgrading.`,
        )
      }
      if (legacyMirror.unverified.length > 0) {
        console.warn(
          `[vuepress-theme-synctrolling] unverified files under .vuepress/public/assets/content were left untouched: ${legacyMirror.unverified.join(', ')}`,
        )
      }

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
        base: app.options.base,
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

      for (const compiled of allPages) {
        const data = buildPageDataForPage({
          compiled,
          allPages,
          packages,
          compiledPackages,
          assetManifest,
          lqipManifest,
          options: resolved,
          definitions: built.definitions,
          ...(built.footer === undefined ? {} : { footer: built.footer }),
          base: app.options.base,
        })
        collectPageOnlinePlayers(data, usageMap, compiled)
        const seoForPage = emittedSeo.pageSeo.get(compiled.url.routePath)

        const page = await createPage(app, {
          path: decodeURI(compiled.url.routePath),
          content: '',
          frontmatter: {
            lang:
              seoForPage?.lang ??
              resolved.locales[resolved.mainLocale]!.lang,
            title: seoForPage?.title ?? compiled.title,
            description: seoForPage?.description ?? compiled.description ?? '',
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

      if (assetManifest !== undefined) {
        pruneLegacyMirrorOutput(
          app.dir.dest(),
          assetManifest.assets.map((asset) => asset.assetPath),
          legacyMirror?.staleCandidates ?? [],
        )
      }

      const usages =
        (built as BuiltSite & { onlinePlayers?: OnlinePlayerUsage[] })
          .onlinePlayers ?? []
      const csp = collectCspFromOnlinePlayers(usages)
      writeSynctrolCspJson(app.dir.dest(), csp)
      if (assetClassification !== undefined) {
        writeSynctrolAssetsJson(app.dir.dest(), assetClassification)
      }
      console.log(
        `[vuepress-theme-synctrolling] synctrol-csp.json: ${csp['frame-src'].length} frame-src, ${csp['media-src'].length} media-src, ${csp['connect-src'].length} connect-src`,
      )
    },
  } satisfies ThemeObject
}
