import type { ResolvedAsset } from '../../shared/asset-types.js'
import { parseAssetReference } from './asset-ref.js'

function normalizeCanonicalPath(ref: string): string {
  return ref.replace(/\\/g, '/').replace(/^\.\//, '')
}

function aliasesForCanonicalPath(ref: string): string[] {
  const normalized = normalizeCanonicalPath(ref)
  return [normalized, `./${normalized}`]
}

function aliasesForLookup(rawRef: string): string[] {
  return aliasesForCanonicalPath(parseAssetReference(rawRef).path)
}

export class AssetRegistry {
  private readonly bySource = new Map<string, ResolvedAsset>()
  private readonly contentMaps = new Map<string, Map<string, string>>()
  private readonly globalMap = new Map<string, string>()

  register(asset: ResolvedAsset): void {
    this.bySource.set(asset.sourcePath, asset)
  }

  registerContent(
    packageIdentity: string,
    relativeRef: string,
    asset: ResolvedAsset,
  ): void {
    this.register(asset)
    let map = this.contentMaps.get(packageIdentity)
    if (!map) {
      map = new Map()
      this.contentMaps.set(packageIdentity, map)
    }
    for (const key of aliasesForCanonicalPath(relativeRef)) {
      map.set(key, asset.publicPath)
    }
  }

  registerGlobal(relativeRef: string, asset: ResolvedAsset): void {
    this.register(asset)
    for (const key of aliasesForCanonicalPath(relativeRef)) {
      this.globalMap.set(key, asset.publicPath)
    }
  }

  getBySource(sourcePath: string): ResolvedAsset | undefined {
    return this.bySource.get(sourcePath)
  }

  getContentPublicPath(
    packageIdentity: string,
    relativeRef: string,
  ): string | undefined {
    const map = this.contentMaps.get(packageIdentity)
    if (!map) return undefined
    for (const key of aliasesForLookup(relativeRef)) {
      const found = map.get(key)
      if (found !== undefined) return found
    }
    return undefined
  }

  toManifest(): {
    assets: ResolvedAsset[]
    bySourcePath: Record<string, ResolvedAsset>
    contentPublicPaths: Record<string, Record<string, string>>
    globalPublicPaths: Record<string, string>
  } {
    const bySourcePath: Record<string, ResolvedAsset> = {}
    for (const [key, value] of this.bySource) {
      bySourcePath[key] = value
    }
    const contentPublicPaths: Record<string, Record<string, string>> = {}
    for (const [identity, map] of this.contentMaps) {
      contentPublicPaths[identity] = Object.fromEntries(map.entries())
    }
    return {
      assets: [...this.bySource.values()],
      bySourcePath,
      contentPublicPaths,
      globalPublicPaths: Object.fromEntries(this.globalMap.entries()),
    }
  }
}
