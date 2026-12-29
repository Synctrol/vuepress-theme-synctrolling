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

    const publicDir = mkdtempSync(join(tmpdir(), 'synctrol-public-source-'))
    const publicStale = mirrorPath(
      publicDir,
      'release',
      'removed',
      'cover.webp',
      'removed-cover-content',
    )
    const publicNoExt = mirrorPath(
      publicDir,
      'home',
      'LICENSE',
      'LICENSE',
      'license-content',
    )
    writeFile(publicStale.path, 'removed-cover-content')
    writeFile(publicNoExt.path, 'license-content')
    const inspection = inspectLegacyPublicMirror(publicDir, [current.assetPath])
    const removed = pruneLegacyMirrorOutput(
      destDir,
      [current.assetPath],
      inspection.staleCandidates,
    )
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

  it('keeps plugin-emitted files and changed-content candidates while pruning verified stale candidates', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-dest-plugin-'))
    const publicDir = mkdtempSync(join(tmpdir(), 'synctrol-public-plugin-'))
    const stale = mirrorPath(
      publicDir,
      'release',
      'removed',
      'cover.webp',
      'removed-cover-content',
    )
    const staleNoExt = mirrorPath(
      publicDir,
      'home',
      'LICENSE',
      'LICENSE',
      'license-content',
    )
    const changed = mirrorPath(
      publicDir,
      'home',
      'changed.png',
      'image.png',
      'original-content',
    )
    writeFile(stale.path, 'removed-cover-content')
    writeFile(staleNoExt.path, 'license-content')
    writeFile(changed.path, 'original-content')
    const inspection = inspectLegacyPublicMirror(publicDir, [])

    // copy candidate files into output
    const destStale = join(destDir, stale.assetPath.slice(1))
    const destNoExt = join(destDir, staleNoExt.assetPath.slice(1))
    const destChanged = join(destDir, changed.assetPath.slice(1))
    writeFile(destStale, 'removed-cover-content')
    writeFile(destNoExt, 'license-content')
    writeFile(destChanged, 'different-plugin-content')

    // A Vite plugin emitFile asset with a valid content hash but never in public
    const pluginContent = 'plugin-generated-file'
    const pluginAsset = mirrorPath(
      destDir,
      'home',
      'plugin',
      'from-plugin.pdf',
      pluginContent,
    ).assetPath
    writeFile(join(destDir, pluginAsset.slice(1)), pluginContent)

    const removed = pruneLegacyMirrorOutput(
      destDir,
      [],
      inspection.staleCandidates,
    )
    expect(removed).toEqual(
      [
        stale.assetPath,
        staleNoExt.assetPath,
      ].sort(),
    )
    expect(existsSync(destStale)).toBe(false)
    expect(existsSync(destNoExt)).toBe(false)
    expect(existsSync(destChanged)).toBe(true)
    expect(existsSync(join(destDir, pluginAsset.slice(1)))).toBe(true)
  })

  it('does not traverse output when assets or content ancestors are symlinks', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-dest-symlink-'))
    const outsideDir = mkdtempSync(join(tmpdir(), 'synctrol-outside-dest-'))
    const outsideCandidate = mirrorPath(
      outsideDir,
      'release',
      'removed',
      'cover.webp',
      'outside-cover',
    )
    writeFile(outsideCandidate.path, 'outside-cover')
    mkdirSync(join(destDir, 'assets'), { recursive: true })
    symlinkSync(outsideDir, join(destDir, 'assets', 'content'))

    const publicDir = mkdtempSync(join(tmpdir(), 'synctrol-public-symlink-'))
    const publicCandidate = mirrorPath(
      publicDir,
      'release',
      'removed',
      'cover.webp',
      'outside-cover',
    )
    writeFile(publicCandidate.path, 'outside-cover')
    const inspection = inspectLegacyPublicMirror(publicDir, [])
    const removed = pruneLegacyMirrorOutput(
      destDir,
      [],
      inspection.staleCandidates,
    )
    expect(removed).toEqual([])
    expect(existsSync(outsideCandidate.path)).toBe(true)
  })


  it('reports public mirror symlinks at every ancestor and inside the migrated tree', () => {
    const cases = [
      { level: 'assets', expected: '/assets' },
      { level: 'content', expected: '/assets/content' },
      { level: 'release', expected: '/assets/content/release' },
      { level: 'removed', expected: '/assets/content/release/removed' },
    ] as const
    for (const item of cases) {
      const publicDir = mkdtempSync(join(tmpdir(), 'synctrol-public-link-'))
      const externalDir = mkdtempSync(join(tmpdir(), 'synctrol-external-link-'))
      const content = `legacy-${item.level}`
      const hash = hashFileContents(Buffer.from(content))
      const coverName = `cover.${hash}.webp`
      const externalCover = join(
        externalDir,
        item.level === 'removed' ? '' : item.level === 'release' ? 'release' : item.level === 'content' ? 'content' : 'assets',
        ...(item.level === 'removed'
          ? []
          : item.level === 'release'
            ? ['removed']
            : item.level === 'content'
              ? ['release', 'removed']
              : ['content', 'release', 'removed']),
        coverName,
      )
      writeFile(externalCover, content)

      if (item.level === 'assets') {
        symlinkSync(join(externalDir, 'assets'), join(publicDir, 'assets'))
      } else if (item.level === 'content') {
        mkdirSync(join(publicDir, 'assets'), { recursive: true })
        symlinkSync(
          join(externalDir, 'content'),
          join(publicDir, 'assets', 'content'),
        )
      } else if (item.level === 'release') {
        mkdirSync(join(publicDir, 'assets', 'content'), { recursive: true })
        symlinkSync(
          join(externalDir, 'release'),
          join(publicDir, 'assets', 'content', 'release'),
        )
      } else {
        mkdirSync(join(publicDir, 'assets', 'content', 'release'), {
          recursive: true,
        })
        symlinkSync(
          join(externalDir, 'removed'),
          join(publicDir, 'assets', 'content', 'release', 'removed'),
        )
      }

      const inspection = inspectLegacyPublicMirror(publicDir, [])
      expect(inspection.unsafeLinks).toContain(item.expected)
      expect(inspection.stale).toEqual([])
      expect(inspection.staleCandidates).toEqual([])
      expect(existsSync(externalCover)).toBe(true)
    }
  })

})
