import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import type { AssetManifest, ResolvedAsset } from '../../shared/asset-types.js'
import { detectMediaKind, type MediaKind } from '../../shared/media.js'
import type { ResolvedSynctrolThemeOptions } from '../../shared/options.js'
import type { RouteContentPackage } from '../../shared/types.js'
import {
  LQIP_ALPHA_QUALITY,
  LQIP_DATA_URI_PREFIX,
  LQIP_EFFORT,
  LQIP_MAX_EDGE,
  LQIP_QUALITY,
  lqipAssetKey,
  type LqipManifest,
} from '../../shared/lqip.js'
import { lookupContentPublicPath, lookupGlobalPublicPath } from './asset-lookup.js'

const MAX_CONCURRENCY = 4
const DEFAULT_VIDEO_TIMEOUT_MS = 20_000
const DEFAULT_MAX_VIDEO_FRAME_BYTES = 16 * 1024 * 1024

function positiveEnvNumber(name: string, fallback: number): number {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export interface GenerateLqipInput {
  assetManifest: AssetManifest
  packages: readonly RouteContentPackage[]
  options: ResolvedSynctrolThemeOptions
}

type LqipSource = {
  publicPath: string
  asset: ResolvedAsset
}

export function mediaKindOfAsset(asset: ResolvedAsset): MediaKind | null {
  return detectMediaKind(asset.publicPath) ?? detectMediaKind(asset.sourcePath)
}

interface PngChunk {
  type: string
  data: Buffer
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
let crcTable: Uint32Array | undefined

function crc32(buffer: Buffer): number {
  if (crcTable === undefined) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n += 1) {
      let value = n
      for (let k = 0; k < 8; k += 1) {
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
      }
      crcTable[n] = value >>> 0
    }
  }
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function buildPngChunk(type: string, data: Buffer): Buffer {
  const typeBuffer = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0)
  return Buffer.concat([length, typeBuffer, data, checksum])
}

function parsePngChunks(buffer: Buffer): PngChunk[] | null {
  if (
    buffer.length < PNG_SIGNATURE.length ||
    !buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
  ) {
    return null
  }
  const chunks: PngChunk[] = []
  let offset = PNG_SIGNATURE.length
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > buffer.length) return null
    chunks.push({ type, data: buffer.subarray(dataStart, dataEnd) })
    offset = dataEnd + 4
    if (type === 'IEND') break
  }
  return chunks
}

/**
 * APNG with an independent default image: Sharp/libvips decodes the default
 * PNG instead of the first animation frame. Rebuild a PNG from fcTL/fdAT.
 */
async function extractApngAnimationFirstFrame(
  buffer: Buffer,
): Promise<Buffer | null> {
  const chunks = parsePngChunks(buffer)
  if (chunks === null || !chunks.some((chunk) => chunk.type === 'acTL')) {
    return null
  }
  const firstFctlIndex = chunks.findIndex((chunk) => chunk.type === 'fcTL')
  const firstIdatIndex = chunks.findIndex((chunk) => chunk.type === 'IDAT')
  if (
    firstFctlIndex === -1 ||
    firstIdatIndex === -1 ||
    firstFctlIndex < firstIdatIndex
  ) {
    // The default image is the first animation frame; normal decoding is right.
    return null
  }
  const ihdr = chunks.find((chunk) => chunk.type === 'IHDR')?.data
  const fctl = chunks[firstFctlIndex]?.data
  if (ihdr === undefined || ihdr.length < 13 || fctl === undefined || fctl.length < 26) {
    return null
  }
  const canvasWidth = ihdr.readUInt32BE(0)
  const canvasHeight = ihdr.readUInt32BE(4)
  const frameWidth = fctl.readUInt32BE(4)
  const frameHeight = fctl.readUInt32BE(8)
  const offsetX = fctl.readUInt32BE(12)
  const offsetY = fctl.readUInt32BE(16)
  if (frameWidth === 0 || frameHeight === 0) return null
  const frameParts: Buffer[] = []
  for (let index = firstFctlIndex + 1; index < chunks.length; index += 1) {
    const chunk = chunks[index]!
    if (chunk.type === 'fcTL' || chunk.type === 'IEND') break
    if (chunk.type === 'fdAT' && chunk.data.length > 4) {
      frameParts.push(chunk.data.subarray(4))
    }
  }
  if (frameParts.length === 0) return null
  const frameIhdr = Buffer.from(ihdr)
  frameIhdr.writeUInt32BE(frameWidth, 0)
  frameIhdr.writeUInt32BE(frameHeight, 4)
  // Preserve chunks required to decode the frame (e.g. PLTE/tRNS for indexed
  // or transparent APNGs) in their original order before the frame IDAT.
  const metadataChunks = chunks
    .slice(0, firstIdatIndex)
    .filter(
      (chunk) => chunk.type !== 'IHDR' && chunk.type !== 'acTL',
    )
    .map((chunk) => buildPngChunk(chunk.type, chunk.data))
  const framePng = Buffer.concat([
    PNG_SIGNATURE,
    buildPngChunk('IHDR', frameIhdr),
    ...metadataChunks,
    buildPngChunk('IDAT', Buffer.concat(frameParts)),
    buildPngChunk('IEND', Buffer.alloc(0)),
  ])
  if (
    frameWidth === canvasWidth &&
    frameHeight === canvasHeight &&
    offsetX === 0 &&
    offsetY === 0
  ) {
    return framePng
  }
  const { default: sharp } = await import('sharp')
  return sharp({
    create: {
      width: canvasWidth,
      height: canvasHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: framePng, left: offsetX, top: offsetY }])
    .png()
    .toBuffer()
}

async function resolveImageLqipInput(input: Buffer | string): Promise<Buffer | string> {
  if (typeof input !== 'string') return input
  const lower = input.toLowerCase()
  if (!lower.endsWith('.png') && !lower.endsWith('.apng')) return input
  const buffer = await readFile(input)
  return (await extractApngAnimationFirstFrame(buffer)) ?? input
}

async function encodeImageLqip(input: Buffer | string): Promise<string> {
  const { default: sharp } = await import('sharp')
  const source = await resolveImageLqipInput(input)
  const webp = await sharp(source, { animated: false, page: 0, pages: 1 })
    .rotate()
    .resize({
      width: LQIP_MAX_EDGE,
      height: LQIP_MAX_EDGE,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({
      quality: LQIP_QUALITY,
      alphaQuality: LQIP_ALPHA_QUALITY,
      effort: LQIP_EFFORT,
    })
    .toBuffer()
  return `${LQIP_DATA_URI_PREFIX}${webp.toString('base64')}`
}

function extractVideoFrame(sourcePath: string): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const ffmpeg = process.env.SYNCTROL_FFMPEG_PATH?.trim() || 'ffmpeg'
    const timeoutMs = positiveEnvNumber(
      'SYNCTROL_FFMPEG_TIMEOUT_MS',
      DEFAULT_VIDEO_TIMEOUT_MS,
    )
    const maxFrameBytes = positiveEnvNumber(
      'SYNCTROL_FFMPEG_MAX_FRAME_BYTES',
      DEFAULT_MAX_VIDEO_FRAME_BYTES,
    )
    const child = spawn(
      ffmpeg,
      [
        '-v',
        'error',
        '-nostdin',
        '-ss',
        '0',
        '-i',
        sourcePath,
        '-vf',
        'scale=64:64:force_original_aspect_ratio=decrease:flags=lanczos',
        '-frames:v',
        '1',
        '-f',
        'image2pipe',
        '-vcodec',
        'png',
        'pipe:1',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    const chunks: Buffer[] = []
    let stdoutBytes = 0
    let stderr = ''
    let settled = false
    let killReason: Error | undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    const finish = (error: Error | undefined, frame?: Buffer): void => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      if (error) reject(error)
      else resolve(frame ?? Buffer.alloc(0))
    }

    timer = setTimeout(() => {
      if (settled) return
      killReason = new Error(`ffmpeg timed out after ${timeoutMs}ms`)
      child.kill('SIGKILL')
    }, timeoutMs)

    child.on('error', (error) => {
      finish(
        new Error(
          `ffmpeg unavailable (${ffmpeg}): ${error.message}. Install ffmpeg or set SYNCTROL_FFMPEG_PATH to extract video LQIP frames.`,
        ),
      )
    })
    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length
      if (stdoutBytes > maxFrameBytes) {
        if (killReason === undefined) {
          killReason = new Error('ffmpeg first frame exceeded size limit')
          child.kill('SIGKILL')
        }
        return
      }
      chunks.push(chunk)
    })
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 2000) stderr += chunk.toString('utf8')
    })
    child.on('close', (code) => {
      if (settled) return
      if (killReason !== undefined) {
        finish(killReason)
        return
      }
      if (code !== 0) {
        finish(
          new Error(
            `ffmpeg exited with code ${String(code)}${stderr.trim() ? `: ${stderr.trim()}` : ''}`,
          ),
        )
        return
      }
      const frame = Buffer.concat(chunks)
      if (frame.length === 0) {
        finish(new Error('ffmpeg produced no first frame'))
        return
      }
      finish(undefined, frame)
    })
  })
}

async function generateForSource(source: LqipSource): Promise<string> {
  const kind = mediaKindOfAsset(source.asset)
  if (kind === 'video') {
    const frame = await extractVideoFrame(source.asset.sourcePath)
    return encodeImageLqip(frame)
  }
  return encodeImageLqip(source.asset.sourcePath)
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const runners = Array.from(
    { length: Math.min(Math.max(1, limit), items.length) },
    async () => {
      while (next < items.length) {
        const index = next
        next += 1
        results[index] = await worker(items[index]!)
      }
    },
  )
  await Promise.all(runners)
  return results
}

export function collectLqipTargets(input: GenerateLqipInput): LqipSource[] {
  const { assetManifest, packages, options } = input
  const assetsByPublicPath = new Map<string, ResolvedAsset>()
  for (const asset of assetManifest.assets) {
    assetsByPublicPath.set(lqipAssetKey(asset.publicPath), asset)
  }

  const targets = new Map<string, LqipSource>()
  const add = (publicPath: string | undefined): void => {
    if (publicPath === undefined) return
    const key = lqipAssetKey(publicPath)
    if (targets.has(key)) return
    const asset = assetsByPublicPath.get(key)
    if (asset !== undefined) targets.set(key, { publicPath: key, asset })
  }

  for (const pkg of packages) {
    if (pkg.type === 'release') {
      if (pkg.artwork !== undefined) {
        add(lookupContentPublicPath(assetManifest, pkg.identity, pkg.artwork))
      }
      if (pkg.backdrop !== undefined) {
        add(lookupContentPublicPath(assetManifest, pkg.identity, pkg.backdrop))
      }
    } else if (pkg.type === 'news') {
      if (pkg.artwork !== undefined) {
        add(lookupContentPublicPath(assetManifest, pkg.identity, pkg.artwork))
      }
      if (pkg.backdrop !== undefined) {
        add(lookupContentPublicPath(assetManifest, pkg.identity, pkg.backdrop))
      }
    }
  }
  add(lookupGlobalPublicPath(assetManifest, options.background.src))
  if (options.release.artworkPlaceholder !== undefined) {
    add(
      lookupGlobalPublicPath(
        assetManifest,
        options.release.artworkPlaceholder,
      ),
    )
  }

  return [...targets.values()]
}

export async function generateLqipManifest(
  input: GenerateLqipInput,
): Promise<LqipManifest> {
  const targets = collectLqipTargets(input)
  if (targets.length === 0) return {}

  const manifest: Record<string, string> = {}
  let generated = 0
  let skipped = 0
  let missingFfmpegWarned = false
  const results = await mapWithConcurrency(
    targets,
    MAX_CONCURRENCY,
    async (target) => {
      try {
        return await generateForSource(target)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (message.includes('ffmpeg unavailable')) {
          if (!missingFfmpegWarned) {
            missingFfmpegWarned = true
            console.warn(
              `[vuepress-theme-synctrolling] ${message} Video LQIP frames will be skipped.`,
            )
          }
        } else {
          console.warn(
            `[vuepress-theme-synctrolling] failed to generate LQIP for ${target.publicPath}: ${message}`,
          )
        }
        return undefined
      }
    },
  )
  for (let index = 0; index < targets.length; index += 1) {
    const target = targets[index]!
    const lqip = results[index]
    if (lqip === undefined) {
      skipped += 1
      continue
    }
    manifest[target.publicPath] = lqip
    generated += 1
  }
  if (generated > 0 || skipped > 0) {
    console.log(
      `[vuepress-theme-synctrolling] LQIP generated for ${generated} asset(s)${skipped > 0 ? `, skipped ${skipped}` : ''}`,
    )
  }
  return manifest
}
