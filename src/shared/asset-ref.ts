import { encodePathSegment } from './encode-path-segment.js'

export interface AssetReference {
  raw: string
  /** Decoded-once POSIX source path without query or fragment. */
  sourcePath: string
  /** Backwards-compatible alias of sourcePath. */
  path: string
  /** Browser-safe pathname with every segment encoded exactly once. */
  encodedPathname: string
  /** Query suffix including the leading `?`, or an empty string. */
  search: string
  /** Fragment suffix including the leading `#`, or an empty string. */
  hash: string
}

/**
 * Split an asset URL into sourcePath / search / hash and decode the path
 * exactly once. Backslash-separated Windows-style refs are normalized after
 * percent-decoding so `%5C` and `\\` behave like `/`.
 */
export function parseAssetReference(raw: string): AssetReference {
  const trimmed = raw.trim()
  const hashIndex = trimmed.indexOf('#')
  const beforeHash = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex)
  const hash = hashIndex === -1 ? '' : trimmed.slice(hashIndex)
  const queryIndex = beforeHash.indexOf('?')
  const beforeQuery =
    queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex)
  const search = queryIndex === -1 ? '' : beforeHash.slice(queryIndex)

  let decoded = beforeQuery
  try {
    decoded = decodeURIComponent(beforeQuery)
  } catch {
    decoded = beforeQuery
  }
  const sourcePath = decoded.replace(/\\/g, '/')
  const encodedPathname = sourcePath
    .split('/')
    .map((segment) => encodePathSegment(segment))
    .join('/')
  return {
    raw: trimmed,
    sourcePath,
    path: sourcePath,
    encodedPathname,
    search,
    hash,
  }
}

export function lookupAssetPublicPath(
  map: Readonly<Record<string, string>> | undefined,
  rawRef: string,
): string | undefined {
  if (map === undefined) return undefined
  const reference = parseAssetReference(rawRef)
  const withoutDot = reference.sourcePath.startsWith('./')
    ? reference.sourcePath.slice(2)
    : reference.sourcePath
  const withDot = `./${withoutDot}`
  const found =
    map[reference.sourcePath] ??
    map[withoutDot] ??
    map[withDot] ??
    map[reference.raw] ??
    map[rawRef]
  return found === undefined
    ? undefined
    : `${found}${reference.search}${reference.hash}`
}

/** Decoded-once package/source path without query or fragment. */
export function canonicalAssetRef(raw: string): string {
  return parseAssetReference(raw).path
}

export function isPackageAssetPath(path: string): boolean {
  return path.startsWith('./assets/') || path.startsWith('assets/')
}
