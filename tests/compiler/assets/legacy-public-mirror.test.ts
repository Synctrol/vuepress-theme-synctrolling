import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  detectStaleLegacyPublicMirrorFiles,
  isLegacyMirrorContentPath,
  pruneLegacyMirrorOutput,
} from '../../../src/compiler/assets/legacy-public-mirror'

describe('legacy public content mirror migration', () => {
  it('detects only stale hashed content mirror files', () => {
    const publicDir = mkdtempSync(join(tmpdir(), 'synctrol-public-mirror-'))
    const oldMirror = join(
      publicDir,
      'assets/content/release/removed/cover.deadbeef.webp',
    )
    const currentMirror = join(
      publicDir,
      'assets/content/release/current/cover.12345678.webp',
    )
    const userFile = join(publicDir, 'assets/icons/github.svg')
    for (const file of [oldMirror, currentMirror, userFile]) {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, 'x')
    }
    expect(
      isLegacyMirrorContentPath(
        'assets/content/release/removed/cover.deadbeef.webp',
      ),
    ).toBe(true)
    expect(isLegacyMirrorContentPath('assets/icons/github.svg')).toBe(false)
    expect(
      detectStaleLegacyPublicMirrorFiles(publicDir, [
        '/assets/content/release/current/cover.12345678.webp',
      ]),
    ).toEqual(['/assets/content/release/removed/cover.deadbeef.webp'])
  })

  it('prunes stale mirror files from consecutive build output without deleting user public files', () => {
    const destDir = mkdtempSync(join(tmpdir(), 'synctrol-dest-mirror-'))
    const stale = join(
      destDir,
      'assets/content/release/removed/cover.deadbeef.webp',
    )
    const current = join(
      destDir,
      'assets/content/release/current/cover.12345678.webp',
    )
    const userFile = join(destDir, 'assets/icons/github.svg')
    for (const file of [stale, current, userFile]) {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, 'x')
    }
    const removed = pruneLegacyMirrorOutput(destDir, [
      '/assets/content/release/current/cover.12345678.webp',
    ])
    expect(removed).toEqual([
      '/assets/content/release/removed/cover.deadbeef.webp',
    ])
    expect(existsSync(stale)).toBe(false)
    expect(existsSync(join(destDir, 'assets/content/release/removed'))).toBe(
      false,
    )
    expect(existsSync(current)).toBe(true)
    expect(existsSync(userFile)).toBe(true)
  })
})
