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

export function lookupAssetThumbnail(
  manifest: AssetManifest,
  publicPath: string | undefined,
): string | undefined {
  if (publicPath === undefined || manifest.thumbnailPublicPaths === undefined) {
    return undefined
  }
  const suffixIndex = publicPath.search(/[?#]/)
  const base = suffixIndex === -1 ? publicPath : publicPath.slice(0, suffixIndex)
  const suffix = suffixIndex === -1 ? '' : publicPath.slice(suffixIndex)
  const thumbnail = manifest.thumbnailPublicPaths[base]
  return thumbnail === undefined ? undefined : `${thumbnail}${suffix}`
}

export function lookupAssetImageSize(
  manifest: AssetManifest,
  publicPath: string | undefined,
): { width: number; height: number } | undefined {
  if (publicPath === undefined) return undefined
  const suffixIndex = publicPath.search(/[?#]/)
  const base = suffixIndex === -1 ? publicPath : publicPath.slice(0, suffixIndex)
  const image = manifest.assets.find(
    (asset) => asset.publicPath === base,
  )?.image
  if (image === undefined) return undefined
  return { width: image.width, height: image.height }
}
