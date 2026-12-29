/**
 * Asset refs can arrive as raw filesystem paths (YAML, component props) or as
 * markdown-it normalized URL paths (percent encoded). Canonicalize them to a
 * decoded POSIX-style package-relative path for lookup and file access.
 */
export function canonicalAssetRef(ref: string): string {
  const normalized = ref.trim().replace(/\\/g, '/')
  try {
    return decodeURIComponent(normalized)
  } catch {
    return normalized
  }
}
