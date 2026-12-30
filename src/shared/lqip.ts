/** Low-quality image placeholder generated at build time. */
export const LQIP_DATA_URI_PREFIX = 'data:image/webp;base64,'
export const LQIP_MAX_EDGE = 32
export const LQIP_QUALITY = 45
export const LQIP_ALPHA_QUALITY = 60
export const LQIP_EFFORT = 4

export type LqipManifest = Readonly<Record<string, string>>

/** Remove query/hash before looking up a built asset path. */
export function lqipAssetKey(publicPath: string): string {
  return publicPath.split(/[?#]/, 1)[0] ?? publicPath
}

export function lookupLqip(
  manifest: LqipManifest | undefined,
  publicPath: string | undefined,
): string | undefined {
  if (manifest === undefined || publicPath === undefined) return undefined
  return manifest[lqipAssetKey(publicPath)]
}
