import {
  existsSync,
  readdirSync,
  rmdirSync,
  statSync,
  unlinkSync,
} from 'node:fs'
import { join, relative, sep } from 'node:path'

const LEGACY_MIRROR_PATH_RE =
  /^assets\/content\/(home|release|news|page)\/(?:.+\/)?[^/]+\.[0-9a-f]{8}\.[^/]+$/

function toPosix(path: string): string {
  return path.split(sep).join('/')
}

function walkFiles(directory: string): string[] {
  if (!existsSync(directory)) return []
  const files: string[] = []
  for (const name of readdirSync(directory)) {
    const full = join(directory, name)
    if (statSync(full).isDirectory()) {
      files.push(...walkFiles(full))
    } else if (statSync(full).isFile()) {
      files.push(full)
    }
  }
  return files
}

export function isLegacyMirrorContentPath(relativePath: string): boolean {
  return LEGACY_MIRROR_PATH_RE.test(relativePath.replace(/^\/+/, ''))
}

export function detectStaleLegacyPublicMirrorFiles(
  publicDir: string,
  currentAssetPaths: Iterable<string>,
): string[] {
  const current = new Set(
    [...currentAssetPaths].map((path) => path.replace(/^\/+/, '')),
  )
  const contentDir = join(publicDir, 'assets', 'content')
  const stale: string[] = []
  for (const file of walkFiles(contentDir)) {
    const rel = toPosix(relative(publicDir, file))
    if (!isLegacyMirrorContentPath(rel)) continue
    if (current.has(rel)) continue
    stale.push(`/${rel}`)
  }
  return stale.sort()
}

function pruneEmptyDirectories(directory: string, stopAt: string): void {
  if (!existsSync(directory)) return
  if (statSync(directory).isDirectory()) {
    for (const name of readdirSync(directory)) {
      pruneEmptyDirectories(join(directory, name), stopAt)
    }
    if (directory !== stopAt && readdirSync(directory).length === 0) {
      rmdirSync(directory)
    }
  }
}

export function pruneLegacyMirrorOutput(
  destDir: string,
  currentAssetPaths: Iterable<string>,
): string[] {
  const current = new Set(
    [...currentAssetPaths].map((path) => path.replace(/^\/+/, '')),
  )
  const contentDir = join(destDir, 'assets', 'content')
  const removed: string[] = []
  for (const file of walkFiles(contentDir)) {
    const rel = toPosix(relative(destDir, file))
    if (!isLegacyMirrorContentPath(rel)) continue
    if (current.has(rel)) continue
    unlinkSync(file)
    removed.push(`/${rel}`)
  }
  pruneEmptyDirectories(contentDir, contentDir)
  if (existsSync(contentDir) && readdirSync(contentDir).length === 0) {
    pruneEmptyDirectories(contentDir, contentDir)
  }
  return removed.sort()
}
