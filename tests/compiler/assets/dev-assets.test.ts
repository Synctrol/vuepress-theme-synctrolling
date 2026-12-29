import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AssetManifest, ResolvedAsset } from '../../../src/shared/asset-types'
import {
  createDevAssetMiddleware,
} from '../../../src/compiler/assets/dev-assets'

function makeManifest(publicPath: string, filePath: string): AssetManifest {
  const asset: ResolvedAsset = {
    kind: 'content',
    sourcePath: filePath,
    assetPath: '/assets/content/home/cover.12345678.webp',
    publicPath,
    absoluteUrl: `https://synctrol.com${publicPath}`,
    contentHash: '12345678',
  }
  return {
    assets: [asset],
    bySourcePath: { [filePath]: asset },
    contentPublicPaths: { home: { './assets/cover.webp': publicPath } },
    globalPublicPaths: {},
  }
}

function startServer(
  middleware: ReturnType<typeof createDevAssetMiddleware>,
): Promise<{ origin: string; close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    middleware(req, res, () => {
      res.statusCode = 404
      res.end('next')
    })
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (address === null || typeof address === 'string') {
        throw new Error('unexpected server address')
      }
      resolve({
        origin: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise((resolveClose) => server.close(() => resolveClose())),
      })
    })
  })
}

describe('dev asset middleware', () => {
  it('serves manifest assets with HEAD and byte ranges and blocks stale/base-out paths', async () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-dev-assets-'))
    const filePath = join(
      destDir,
      'assets',
      'content',
      'home',
      'cover.12345678.webp',
    )
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, '0123456789')
    const legacyPath = join(
      destDir,
      'assets',
      'content',
      'release',
      'removed',
      'cover.deadbeef.webp',
    )
    mkdirSync(dirname(legacyPath), { recursive: true })
    writeFileSync(legacyPath, 'old')

    const manifest = makeManifest(
      '/docs/assets/content/home/cover.12345678.webp',
      filePath,
    )
    const middleware = createDevAssetMiddleware({
      destDir,
      base: '/docs/',
      getManifest: () => manifest,
    })
    const server = await startServer(middleware)
    try {
      const url = `${server.origin}/docs/assets/content/home/cover.12345678.webp`
      const full = await fetch(url)
      expect(full.status).toBe(200)
      expect(await full.text()).toBe('0123456789')
      expect(full.headers.get('accept-ranges')).toBe('bytes')

      const head = await fetch(url, { method: 'HEAD' })
      expect(head.status).toBe(200)
      expect(head.headers.get('content-length')).toBe('10')
      expect(await head.text()).toBe('')

      const range = await fetch(url, {
        headers: { Range: 'bytes=2-5' },
      })
      expect(range.status).toBe(206)
      expect(range.headers.get('content-range')).toBe('bytes 2-5/10')
      expect(range.headers.get('content-length')).toBe('4')
      expect(await range.text()).toBe('2345')

      const suffix = await fetch(url, {
        headers: { Range: 'bytes=-3' },
      })
      expect(suffix.status).toBe(206)
      expect(await suffix.text()).toBe('789')

      const invalidRange = await fetch(url, {
        headers: { Range: 'bytes=20-30' },
      })
      expect(invalidRange.status).toBe(416)
      expect(invalidRange.headers.get('content-range')).toBe('bytes */10')

      const baseOut = await fetch(
        `${server.origin}/assets/content/home/cover.12345678.webp`,
      )
      expect(baseOut.status).toBe(404)
      expect(await baseOut.text()).toBe('Not found')

      const legacy = await fetch(
        `${server.origin}/docs/assets/content/release/removed/cover.deadbeef.webp`,
      )
      expect(legacy.status).toBe(404)
      expect(await legacy.text()).toBe('Not found')
    } finally {
      await server.close()
    }
  })

  it('falls through for non-hashed public assets', async () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-dev-assets-pass-'))
    const middleware = createDevAssetMiddleware({
      destDir,
      base: '/',
      getManifest: () => undefined,
    })
    const server = await startServer(middleware)
    try {
      const res = await fetch(`${server.origin}/assets/icons/github.svg`)
      expect(res.status).toBe(404)
      expect(await res.text()).toBe('next')
    } finally {
      await server.close()
    }
  })
})
