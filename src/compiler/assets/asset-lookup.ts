import type { AssetManifest } from '../../shared/asset-types.js'
import { lookupAssetPublicPath } from '../../shared/asset-ref.js'

export function lookupContentPublicPath(
  manifest: AssetManifest,
  identity: string,
  rawRef: string,
): string | undefined {
  return lookupAssetPublicPath(
    manifest.contentPublicPaths[identity],
    rawRef,
  )
}

export function lookupGlobalPublicPath(
  manifest: AssetManifest,
  rawRef: string,
): string | undefined {
  return lookupAssetPublicPath(manifest.globalPublicPaths, rawRef)
}
