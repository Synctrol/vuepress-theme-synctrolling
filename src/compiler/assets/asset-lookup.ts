import type { AssetManifest } from '../../shared/asset-types.js'
import { parseAssetReference } from './asset-ref.js'

function lookupInMap(
  map: Record<string, string> | undefined,
  reference: ReturnType<typeof parseAssetReference>,
): string | undefined {
  if (map === undefined) return undefined
  const withoutDot = reference.path.startsWith('./')
    ? reference.path.slice(2)
    : reference.path
  const withDot = `./${withoutDot}`
  return (
    map[reference.path] ??
    map[withoutDot] ??
    map[withDot] ??
    map[reference.raw]
  )
}

export function lookupContentPublicPath(
  manifest: AssetManifest,
  identity: string,
  rawRef: string,
): string | undefined {
  const reference = parseAssetReference(rawRef)
  const found = lookupInMap(
    manifest.contentPublicPaths[identity],
    reference,
  )
  return found === undefined
    ? undefined
    : `${found}${reference.search}${reference.hash}`
}

export function lookupGlobalPublicPath(
  manifest: AssetManifest,
  rawRef: string,
): string | undefined {
  const reference = parseAssetReference(rawRef)
  const found = lookupInMap(manifest.globalPublicPaths, reference)
  return found === undefined
    ? undefined
    : `${found}${reference.search}${reference.hash}`
}
