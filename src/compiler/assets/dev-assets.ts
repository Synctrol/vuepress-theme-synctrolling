import { createReadStream, existsSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, isAbsolute, relative, resolve } from 'node:path'
import { normalizeBase } from '../../shared/route-path.js'

const MIME_TYPES: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

export function resolveDevAssetFile(input: {
  url: string | undefined
  destDir: string
  base: string
}): string | undefined {
  if (!input.url) return undefined
  let pathname: string
  try {
    pathname = decodeURIComponent(
      new URL(input.url, 'http://synctrol.local').pathname,
    )
  } catch {
    return undefined
  }
  const base = normalizeBase(input.base)
  if (base !== '/' && pathname.startsWith(base)) {
    pathname = `/${pathname.slice(base.length)}`
  }
  if (!/^\/(?:assets\/)?(?:content|global|theme)\//.test(pathname)) {
    return undefined
  }
  const candidate = resolve(input.destDir, pathname.replace(/^\//, ''))
  const rel = relative(input.destDir, candidate)
  if (rel.startsWith('..') || isAbsolute(rel)) return undefined
  if (!existsSync(candidate) || !statSync(candidate).isFile()) return undefined
  return candidate
}

export function createDevAssetMiddleware(input: {
  destDir: string
  base: string
}) {
  return function devAssetMiddleware(
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    const filePath = resolveDevAssetFile({
      url: req.url,
      destDir: input.destDir,
      base: input.base,
    })
    if (filePath === undefined) {
      next()
      return
    }
    res.statusCode = 200
    res.setHeader(
      'Content-Type',
      MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    )
    res.setHeader('Cache-Control', 'no-cache')
    createReadStream(filePath)
      .on('error', () => next())
      .pipe(res)
  }
}

export interface ViteDevServerLike {
  middlewares: {
    use: (
      handler: (
        req: IncomingMessage,
        res: ServerResponse,
        next: () => void,
      ) => void,
    ) => void
  }
}

export function createDevAssetPlugin(input: {
  destDir: string
  base: string
}): { name: string; configureServer: (server: ViteDevServerLike) => void } {
  return {
    name: 'synctrol:dev-hashed-assets',
    configureServer(server) {
      server.middlewares.use(createDevAssetMiddleware(input))
    },
  }
}
