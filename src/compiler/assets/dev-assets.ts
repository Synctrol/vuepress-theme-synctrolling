import { createReadStream, existsSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join } from 'node:path'
import type { AssetManifest } from '../../shared/asset-types.js'

const MIME_TYPES: Record<string, string> = {
  '.apng': 'image/apng',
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

export interface DevAssetFile {
  filePath: string
  size: number
}

export type DevAssetRequestMatch =
  | { blocked: false; file: DevAssetFile }
  | { blocked: true; file?: undefined }

function isHashedAssetNamespace(pathname: string): boolean {
  return /(?:^|\/)assets\/(?:content|global|theme)\//.test(pathname)
}

export function buildDevAssetMap(
  destDir: string,
  manifest: AssetManifest | undefined,
): Map<string, DevAssetFile> {
  const map = new Map<string, DevAssetFile>()
  if (manifest === undefined) return map
  for (const asset of manifest.assets) {
    const filePath = join(destDir, asset.assetPath.replace(/^\//, ''))
    if (!existsSync(filePath)) continue
    const stat = statSync(filePath)
    if (!stat.isFile()) continue
    map.set(asset.publicPath, { filePath, size: stat.size })
    if (asset.thumbnail !== undefined) {
      const thumbPath = join(
        destDir,
        asset.thumbnail.assetPath.replace(/^\//, ''),
      )
      if (!existsSync(thumbPath)) continue
      const thumbStat = statSync(thumbPath)
      if (!thumbStat.isFile()) continue
      map.set(asset.thumbnail.publicPath, {
        filePath: thumbPath,
        size: thumbStat.size,
      })
    }
  }
  return map
}

export function resolveDevAssetRequest(input: {
  url: string | undefined
  assets: ReadonlyMap<string, DevAssetFile>
}): DevAssetRequestMatch | undefined {
  if (!input.url) return undefined
  let pathname: string
  try {
    pathname = new URL(input.url, 'http://synctrol.local').pathname
  } catch {
    return undefined
  }
  const file = input.assets.get(pathname)
  if (file !== undefined) return { file, blocked: false }
  if (isHashedAssetNamespace(pathname)) return { blocked: true }
  return undefined
}

interface ByteRange {
  start: number
  end: number
}

function parseRange(
  header: string | string[] | undefined,
  total: number,
): ByteRange | 'invalid' | undefined {
  if (header === undefined) return undefined
  if (Array.isArray(header)) return 'invalid'
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (match === null || total === 0) return 'invalid'
  const rawStart = match[1] ?? ''
  const rawEnd = match[2] ?? ''
  if (rawStart === '' && rawEnd === '') return 'invalid'
  if (rawStart === '') {
    const suffix = Number(rawEnd)
    if (!Number.isInteger(suffix) || suffix <= 0) return 'invalid'
    const start = Math.max(0, total - suffix)
    return { start, end: total - 1 }
  }
  const start = Number(rawStart)
  const end = rawEnd === '' ? total - 1 : Number(rawEnd)
  if (!Number.isInteger(start) || !Number.isInteger(end)) return 'invalid'
  if (start < 0 || start >= total || end < start) return 'invalid'
  return { start, end: Math.min(end, total - 1) }
}

export function createDevAssetMiddleware(input: {
  destDir: string
  base: string
  getManifest: () => AssetManifest | undefined
}) {
  void input.base
  let cachedManifest: AssetManifest | undefined
  let cachedMap = new Map<string, DevAssetFile>()
  const assetsNow = (): Map<string, DevAssetFile> => {
    const manifest = input.getManifest()
    if (manifest !== cachedManifest) {
      cachedManifest = manifest
      cachedMap = buildDevAssetMap(input.destDir, manifest)
    }
    return cachedMap
  }

  return function devAssetMiddleware(
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    const match = resolveDevAssetRequest({
      url: req.url,
      assets: assetsNow(),
    })
    if (match === undefined) {
      next()
      return
    }
    if (match.blocked) {
      res.statusCode = 404
      res.end('Not found')
      return
    }
    const method = req.method ?? 'GET'
    if (method !== 'GET' && method !== 'HEAD') {
      next()
      return
    }
    const { filePath, size } = match.file
    const range = parseRange(req.headers.range, size)
    if (range === 'invalid') {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${size}`)
      res.setHeader('Accept-Ranges', 'bytes')
      res.end()
      return
    }
    const start = range?.start ?? 0
    const end = range?.end ?? Math.max(0, size - 1)
    const status = range === undefined ? 200 : 206
    res.statusCode = status
    res.setHeader(
      'Content-Type',
      MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    )
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Content-Length', String(size === 0 ? 0 : end - start + 1))
    if (range !== undefined) {
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
    }
    if (method === 'HEAD' || size === 0) {
      res.end()
      return
    }
    createReadStream(filePath, { start, end })
      .on('error', () => {
        if (!res.headersSent) next()
        else res.destroy()
      })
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
  getManifest: () => AssetManifest | undefined
}): { name: string; configureServer: (server: ViteDevServerLike) => void } {
  return {
    name: 'synctrol:dev-hashed-assets',
    configureServer(server) {
      server.middlewares.use(createDevAssetMiddleware(input))
    },
  }
}
