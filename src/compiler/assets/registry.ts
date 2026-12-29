import type { ResolvedAsset } from '../../shared/asset-types.js'
import { canonicalAssetRef } from './asset-ref.js'

function normalizeRef(ref: string): string {
  return canonicalAssetRef(ref).replace(/^\.\//, '')
}

function aliasesForRef(ref: string): string[] {
  const canonical = canonicalAssetRef(ref)
  const aliases = new Set<string>()
  for (const value of [ref, canonical]) {
    const normalized = normalizeRef(value)
    aliases.add(normalized)
    aliases.add(`./${normalized}`)
  }
  return [...aliases]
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
    for (const key of aliasesForRef(relativeRef)) {
      map.set(key, asset.publicPath)
    }
  }

  registerGlobal(relativeRef: string, asset: ResolvedAsset): void {
    this.register(asset)
    for (const key of aliasesForRef(relativeRef)) {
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
    for (const key of aliasesForRef(relativeRef)) {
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
