export type MediaKind = 'video' | 'gif' | 'image'

const VIDEO_EXTENSIONS = new Set(['mp4', 'webm'])
const IMAGE_EXTENSIONS = new Set([
  'png',
  'apng',
  'jpg',
  'jpeg',
  'webp',
  'avif',
  'svg',
])

function extensionOf(src: string): string | null {
  const withoutQuery = src.split(/[?#]/, 1)[0] ?? ''
  const fileName = withoutQuery.slice(withoutQuery.lastIndexOf('/') + 1)
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0 || dot === fileName.length - 1) return null
  return fileName.slice(dot + 1).toLowerCase()
}

/** Resolve the built-in media kind from a file path's extension. */
export function detectMediaKind(src: string): MediaKind | null {
  const extension = extensionOf(src)
  if (extension === null) return null
  if (VIDEO_EXTENSIONS.has(extension)) return 'video'
  if (extension === 'gif') return 'gif'
  if (IMAGE_EXTENSIONS.has(extension)) return 'image'
  return null
}
