import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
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

function verifyLegacyMirrorHash(
  filePath: string,
  filename: string,
): string | null {
  const candidates = filenameHashCandidates(filename)
  if (candidates.length === 0) return null
  let hash: string
  try {
    hash = hashFileContents(readFileSync(filePath))
  } catch {
    return null
  }
  return candidates.includes(hash) ? hash : null
}

export function isLegacyMirrorContentPath(relativePath: string): boolean {
  return LEGACY_MIRROR_PATH_RE.test(relativePath.replace(/^\/+/, ''))
}

function classifyMirrorFile(
  rootDir: string,
  filePath: string,
  current: ReadonlySet<string>,
):
  | { status: 'stale'; contentHash: string }
  | { status: 'unverified' | 'ignored' } {
  const rel = toPosix(relative(rootDir, filePath))
  if (!isLegacyMirrorContentPath(rel)) return { status: 'ignored' }
  const filename = rel.slice(rel.lastIndexOf('/') + 1)
  const contentHash = verifyLegacyMirrorHash(filePath, filename)
  if (contentHash === null) return { status: 'unverified' }
  if (current.has(rel)) return { status: 'ignored' }
  return { status: 'stale', contentHash }
}

export interface LegacyMirrorCandidate {
  path: string
  contentHash: string
}

export interface LegacyPublicMirrorInspection {
  stale: string[]
  unverified: string[]
  staleCandidates: LegacyMirrorCandidate[]
  unsafeLinks: string[]
}

function walkMirrorDirectory(
  directory: string,
  publicDir: string,
  files: string[],
  unsafeLinks: string[],
): void {
  let stat
  try {
    stat = lstatSync(directory)
  } catch {
    return
  }
  if (stat.isSymbolicLink()) {
    unsafeLinks.push(`/${toPosix(relative(publicDir, directory))}`)
    return
  }
  if (!stat.isDirectory()) return
  for (const name of readdirSync(directory)) {
    const full = join(directory, name)
    let childStat
    try {
      childStat = lstatSync(full)
    } catch {
      continue
    }
    if (childStat.isSymbolicLink()) {
      unsafeLinks.push(`/${toPosix(relative(publicDir, full))}`)
      continue
    }
    if (childStat.isDirectory()) {
      walkMirrorDirectory(full, publicDir, files, unsafeLinks)
    } else if (childStat.isFile()) {
      files.push(full)
    }
  }
}

export function inspectLegacyPublicMirror(
  publicDir: string,
  currentAssetPaths: Iterable<string>,
): LegacyPublicMirrorInspection {
  const current = new Set(
    [...currentAssetPaths].map((path) => path.replace(/^\/+/, '')),
  )
  const unsafeLinks: string[] = []
  let contentDir: string | null = publicDir
  for (const segment of ['', 'assets', 'content']) {
    if (segment !== '') contentDir = join(contentDir!, segment)
    if (!existsSync(contentDir!)) {
      contentDir = null
      break
    }
    let stat
    try {
      stat = lstatSync(contentDir!)
    } catch {
      contentDir = null
      break
    }
    if (stat.isSymbolicLink()) {
      unsafeLinks.push(
        segment === ''
          ? '/'
          : `/${toPosix(relative(publicDir, contentDir!))}`,
      )
      contentDir = null
      break
    }
    if (!stat.isDirectory()) {
      contentDir = null
      break
    }
  }
  if (contentDir === null) {
    return {
      stale: [],
      unverified: [],
      staleCandidates: [],
      unsafeLinks: unsafeLinks.sort(),
    }
  }
  const files: string[] = []
  walkMirrorDirectory(contentDir, publicDir, files, unsafeLinks)
  const stale: string[] = []
  const unverified: string[] = []
  const staleCandidates: LegacyMirrorCandidate[] = []
  for (const file of files) {
    const classification = classifyMirrorFile(publicDir, file, current)
    const rel = `/${toPosix(relative(publicDir, file))}`
    if (classification.status === 'stale') {
      stale.push(rel)
      staleCandidates.push({
        path: rel,
        contentHash: classification.contentHash,
      })
    } else if (classification.status === 'unverified') {
      unverified.push(rel)
    }
  }
  stale.sort()
  unverified.sort()
  staleCandidates.sort((left, right) => left.path.localeCompare(right.path))
  unsafeLinks.sort()
  return { stale, unverified, staleCandidates, unsafeLinks }
}

export function detectStaleLegacyPublicMirrorFiles(
  publicDir: string,
  currentAssetPaths: Iterable<string>,
): string[] {
  return inspectLegacyPublicMirror(publicDir, currentAssetPaths).stale
}

function safeAncestorDirectory(
  rootDir: string,
  rootReal: string,
  segments: readonly string[],
): string | null {
  let current = rootDir
  if (!existsSync(current)) return null
  try {
    const rootStat = lstatSync(current)
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return null
  } catch {
    return null
  }
  if (!isRealPathInside(rootReal, current)) return null
  for (const segment of segments) {
    current = join(current, segment)
    if (!existsSync(current)) return null
    let stat
    try {
      stat = lstatSync(current)
    } catch {
      return null
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) return null
    if (!isRealPathInside(rootReal, current)) return null
  }
  return current
}

function safeCandidateFile(
  destDir: string,
  rootReal: string,
  relativePath: string,
): string | null {
  const parts = relativePath.split('/').filter(Boolean)
  if (parts.length === 0) return null
  const directoryParts = parts.slice(0, -1)
  const fileName = parts[parts.length - 1]!
  const safeDirectory = safeAncestorDirectory(destDir, rootReal, directoryParts)
  if (safeDirectory === null) return null
  const filePath = join(safeDirectory, fileName)
  if (!existsSync(filePath)) return null
  let stat
  try {
    stat = lstatSync(filePath)
  } catch {
    return null
  }
  if (stat.isSymbolicLink() || !stat.isFile()) return null
  if (!isRealPathInside(rootReal, filePath)) return null
  return filePath
}

function pruneEmptyParentDirectories(
  directory: string,
  stopAt: string,
  rootReal: string,
): void {
  let current = directory
  while (current !== stopAt && current.startsWith(`${stopAt}${sep}`)) {
    if (!existsSync(current)) break
    let stat
    try {
      stat = lstatSync(current)
    } catch {
      break
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) break
    if (!isRealPathInside(rootReal, current)) break
    if (readdirSync(current).length > 0) break
    rmdirSync(current)
    current = dirname(current)
  }
}

export function pruneLegacyMirrorOutput(
  destDir: string,
  currentAssetPaths: Iterable<string>,
  candidates: readonly LegacyMirrorCandidate[] = [],
): string[] {
  if (!existsSync(destDir) || candidates.length === 0) return []
  const rootReal = realpathSync(destDir)
  const contentDir = safeAncestorDirectory(destDir, rootReal, [
    'assets',
    'content',
  ])
  if (contentDir === null) return []
  const current = new Set(
    [...currentAssetPaths].map((path) => path.replace(/^\/+/, '')),
  )
  const removed: string[] = []
  for (const candidate of candidates) {
    const relativePath = candidate.path.replace(/^\/+/, '')
    if (!isLegacyMirrorContentPath(relativePath)) continue
    if (current.has(relativePath)) continue
    const filePath = safeCandidateFile(destDir, rootReal, relativePath)
    if (filePath === null) continue
    const fileName = relativePath.slice(relativePath.lastIndexOf('/') + 1)
    const actualHash = verifyLegacyMirrorHash(filePath, fileName)
    if (actualHash === null || actualHash !== candidate.contentHash) continue
    unlinkSync(filePath)
    removed.push(`/${relativePath}`)
    const parent = join(filePath, '..')
    if (parent.startsWith(contentDir)) {
      pruneEmptyParentDirectories(parent, contentDir, rootReal)
    }
  }
  return removed.sort()
}
