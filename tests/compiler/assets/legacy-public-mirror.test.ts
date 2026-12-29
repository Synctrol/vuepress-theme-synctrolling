import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hashFileContents, insertContentHash } from '../../../src/compiler/assets/hash'
import {
  detectStaleLegacyPublicMirrorFiles,
  inspectLegacyPublicMirror,
  isLegacyMirrorContentPath,
  pruneLegacyMirrorOutput,
} from '../../../src/compiler/assets/legacy-public-mirror'

function mirrorPath(
  prefix: string,
  type: string,
  slug: string,
  filename: string,
  content: string,
): { path: string; assetPath: string; hash: string } {
  const hash = hashFileContents(Buffer.from(content))
  const hashed = insertContentHash(filename, hash)
  const assetPath = `/assets/content/${type}/${slug}/${hashed}`
  return {
    path: `${prefix}/${assetPath.slice(1)}`,
    assetPath,
    hash,
  }
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

describe('legacy public content mirror migration', () => {
  it('detects only stale hashed content mirror files with matching content hash', () => {
    const publicDir = mkdtempSync(join(tmpdir(), 'synctrol-public-mirror-'))
    const stale = mirrorPath(
      publicDir,
      'release',
      'removed',
      'cover.webp',
      'removed-cover-content',
    )
    const current = mirrorPath(
      publicDir,
      'release',
      'current',
      'cover.webp',
      'current-cover-content',
    )
    const noExtension = mirrorPath(
      publicDir,
      'home',
      'LICENSE',
      'LICENSE',
      'license-content',
    )
    const manual = join(publicDir, 'assets/content/home/manual.20260101.pdf')
    const userFile = join(publicDir, 'assets/icons/github.svg')
    writeFile(stale.path, 'removed-cover-content')
    writeFile(current.path, 'current-cover-content')
    writeFile(noExtension.path, 'license-content')
    writeFile(manual, 'user-manual-content')
    writeFile(userFile, 'icon')

    expect(isLegacyMirrorContentPath('assets/content/release/removed/cover.deadbeef.webp')).toBe(true)
    expect(isLegacyMirrorContentPath('assets/icons/github.svg')).toBe(false)
    expect(
      detectStaleLegacyPublicMirrorFiles(publicDir, [current.assetPath]),
    ).toEqual([`/assets/content/release/removed/${stale.path.split('/').pop()}`, noExtension.assetPath].sort())
    const inspected = inspectLegacyPublicMirror(publicDir, [current.assetPath])
    expect(inspected.unverified).toContain(
      '/assets/content/home/manual.20260101.pdf',
    )
    expect(inspected.stale).not.toContain(
      '/assets/content/home/manual.20260101.pdf',
    )
    expect(existsSync(manual)).toBe(true)
    expect(existsSync(userFile)).toBe(true)
  })

  it('removes no-extension mirror files, skips unverified files and does not follow symlinks', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-dest-mirror-'))
    const outsideDir = mkdtempSync(join(tmpdir(), 'synctrol-outside-'))
    const outsideFile = join(outsideDir, 'outside.webp')
    writeFile(outsideFile, 'outside-content')

    const stale = mirrorPath(
      destDir,
      'release',
      'removed',
      'cover.webp',
      'removed-cover-content',
    )
    const current = mirrorPath(
      destDir,
      'release',
      'current',
      'cover.webp',
      'current-cover-content',
    )
    const noExtension = mirrorPath(
      destDir,
      'home',
      'LICENSE',
      'LICENSE',
      'license-content',
    )
    const manual = join(destDir, 'assets/content/home/manual.20260101.pdf')
    const userFile = join(destDir, 'assets/icons/github.svg')
    writeFile(stale.path, 'removed-cover-content')
    writeFile(current.path, 'current-cover-content')
    writeFile(noExtension.path, 'license-content')
    writeFile(manual, 'user-manual-content')
    writeFile(userFile, 'icon')
    symlinkSync(outsideDir, join(destDir, 'assets/content/release/link-dir'))
    const linkFile = join(destDir, 'assets/content/home/link-file.webp')
    symlinkSync(outsideFile, linkFile)

    const removed = pruneLegacyMirrorOutput(destDir, [current.assetPath])
    expect(removed).toEqual(
      [
        `/assets/content/release/removed/${stale.path.split('/').pop()}`,
        noExtension.assetPath,
      ].sort(),
    )
    expect(existsSync(stale.path)).toBe(false)
    expect(existsSync(noExtension.path)).toBe(false)
    expect(existsSync(current.path)).toBe(true)
    expect(existsSync(manual)).toBe(true)
    expect(existsSync(userFile)).toBe(true)
    expect(existsSync(outsideFile)).toBe(true)
    expect(lstatSync(linkFile).isSymbolicLink()).toBe(true)
    expect(readFileSync(outsideFile, 'utf8')).toBe('outside-content')
  })
})
