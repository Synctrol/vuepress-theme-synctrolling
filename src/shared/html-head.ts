export type HeadAttrsLike = Record<string, string | boolean>

export type HeadEntryLike =
  | [tag: string, attrs: HeadAttrsLike]
  | [tag: string, attrs: HeadAttrsLike, text: string]

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Escape JSON while keeping it valid inside a raw-text HTML `<script>` element. */
export function serializeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function escapeSsrHeadText(tag: string, attrs: HeadAttrsLike, text: string): string {
  if (tag === 'script' || tag === 'style') {
    if (tag === 'script' && attrs.type === 'application/ld+json') {
      return text
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')
    }
    return text
  }
  return escapeHtml(text)
}

/**
 * VuePress renders head entries directly into the SSR HTML template without
 * escaping attributes or text. Escape only the SSR copy so client DOM updates
 * keep using the raw values stored in frontmatter.head.
 */
export function escapeSsrHead(
  head: readonly (readonly [string, HeadAttrsLike] | readonly [string, HeadAttrsLike, string])[],
): Array<[string, HeadAttrsLike] | [string, HeadAttrsLike, string]> {
  return head.map((entry) => {
    const tag = entry[0]
    const rawAttrs = entry[1] ?? {}
    const attrs: HeadAttrsLike = {}
    for (const [key, value] of Object.entries(rawAttrs)) {
      attrs[key] = typeof value === 'string' ? escapeHtml(value) : value
    }
    if (entry.length >= 3) {
      const text = entry[2] ?? ''
      const escapedText = escapeSsrHeadText(tag, rawAttrs, text)
      return [tag, attrs, escapedText]
    }
    return [tag, attrs]
  })
}
