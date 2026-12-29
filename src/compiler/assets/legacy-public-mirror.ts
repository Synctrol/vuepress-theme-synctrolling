import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
} from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'
import { hashFileContents } from './hash.js'

const LEGACY_MIRROR_PATH_RE =
  /^assets\/content\/(home|release|news|page)\/(?:.+\/)?[^/]+$/

function toPosix(path: string): string {
  return path.split(sep).join('/')
}

function isRealPathInside(rootReal: string, candidate: string): boolean {
  let real: string
  try {
    real = realpathSync(candidate)
  } catch {
    return false
  }
  const rel = relative(rootReal, real)
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

function walkRegularFiles(directory: string): string[] {
  if (!existsSync(directory)) return []
  let rootStat
  try {
    rootStat = lstatSync(directory)
  } catch {
    return []
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return []
  const files: string[] = []
  for (const name of readdirSync(directory)) {
    const full = join(directory, name)
    let stat
    try {
      stat = lstatSync(full)
    } catch {
      continue
    }
    if (stat.isSymbolicLink()) continue
    if (stat.isDirectory()) {
      files.push(...walkRegularFiles(full))
    } else if (stat.isFile()) {
      files.push(full)
    }
  }
  return files
}

function filenameHashCandidates(filename: string): string[] {
  const parts = filename.split('.')
  if (parts.length < 2) return []
  const candidates: string[] = []
  const last = parts[parts.length - 1]!
  if (/^[0-9a-f]{8}$/.test(last) && parts.slice(0, -1).join('.').length > 0) {
    candidates.push(last)
  }
  if (parts.length >= 3) {
    const beforeExt = parts[parts.length - 2]!
    if (/^[0-9a-f]{8}$/.test(beforeExt) && last.length > 0) {
      candidates.push(beforeExt)
    }
  }
  return candidates
}

function verifyLegacyMirrorHash(filePath: string, filename: string): boolean {
  const candidates = filenameHashCandidates(filename)
  if (candidates.length === 0) return false
  let hash: string
  try {
    hash = hashFileContents(readFileSync(filePath))
  } catch {
    return false
  }
  return candidates.includes(hash)
}

export function isLegacyMirrorContentPath(relativePath: string): boolean {
  return LEGACY_MIRROR_PATH_RE.test(relativePath.replace(/^\/+/, ''))
}

function classifyMirrorFile(
  rootDir: string,
  filePath: string,
  current: ReadonlySet<string>,
): 'stale' | 'unverified' | 'ignored' {
  const rel = toPosix(relative(rootDir, filePath))
  if (!isLegacyMirrorContentPath(rel)) return 'ignored'
  const filename = rel.slice(rel.lastIndexOf('/') + 1)
  if (!verifyLegacyMirrorHash(filePath, filename)) return 'unverified'
  if (current.has(rel)) return 'ignored'
  return 'stale'
}

export interface LegacyPublicMirrorInspection {
  stale: string[]
  unverified: string[]
}

export function inspectLegacyPublicMirror(
  publicDir: string,
  currentAssetPaths: Iterable<string>,
): LegacyPublicMirrorInspection {
  const current = new Set(
    [...currentAssetPaths].map((path) => path.replace(/^\/+/, '')),
  )
  const contentDir = join(publicDir, 'assets', 'content')
  const stale: string[] = []
  const unverified: string[] = []
  for (const file of walkRegularFiles(contentDir)) {
    const status = classifyMirrorFile(publicDir, file, current)
    if (status === 'stale') stale.push(`/${toPosix(relative(publicDir, file))}`)
    else if (status === 'unverified') {
      unverified.push(`/${toPosix(relative(publicDir, file))}`)
    }
  }
  return { stale: stale.sort(), unverified: unverified.sort() }
}

export function detectStaleLegacyPublicMirrorFiles(
  publicDir: string,
  currentAssetPaths: Iterable<string>,
): string[] {
  return inspectLegacyPublicMirror(publicDir, currentAssetPaths).stale
}

function pruneEmptyDirectories(directory: string, rootReal: string): void {
  if (!existsSync(directory)) return
  let stat
  try {
    stat = lstatSync(directory)
  } catch {
    return
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) return
  if (!isRealPathInside(rootReal, directory)) return
  for (const name of readdirSync(directory)) {
    pruneEmptyDirectories(join(directory, name), rootReal)
  }
  if (readdirSync(directory).length === 0) {
    rmdirSync(directory)
  }
}

export function pruneLegacyMirrorOutput(
  destDir: string,
  currentAssetPaths: Iterable<string>,
): string[] {
  if (!existsSync(destDir)) return []
  const rootReal = realpathSync(destDir)
  const current = new Set(
    [...currentAssetPaths].map((path) => path.replace(/^\/+/, '')),
  )
  const contentDir = join(destDir, 'assets', 'content')
  const removed: string[] = []
  for (const file of walkRegularFiles(contentDir)) {
    const status = classifyMirrorFile(destDir, file, current)
    if (status !== 'stale') continue
    if (!isRealPathInside(rootReal, file)) continue
    unlinkSync(file)
    removed.push(`/${toPosix(relative(destDir, file))}`)
  }
  pruneEmptyDirectories(contentDir, rootReal)
  return removed.sort()
}
