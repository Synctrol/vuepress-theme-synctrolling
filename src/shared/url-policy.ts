const SAFE_LINK_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:'])

/**
 * Shared URL policy for compiled Markdown and client components.
 * Relative, root-absolute, query, fragment and protocol-relative URLs are
 * allowed; explicit URL schemes must be in the safe allow-list.
 */
export function isSafeLinkHref(href: string): boolean {
  const value = href.trim()
  if (value.length === 0) return false
  if (/[\u0000-\u001f\u007f]/.test(value)) return false
  if (value.startsWith('//')) return true
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(value)
  if (scheme === null) return true
  return SAFE_LINK_SCHEMES.has(`${scheme[1]!.toLowerCase()}:`)
}

export function safeLinkHref(href: string): string | undefined {
  return isSafeLinkHref(href) ? href : undefined
}
