import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..', '..')
const srcRoot = resolve(root, 'src')

const FORBIDDEN_PACKAGES = new Set([
  'markdown-it',
  'markdown-it-container',
  'yaml',
  'linkify-it',
  'sharp',
])
const NODE_BUILTINS = /^(?:node:)?(?:fs|path|os|url|crypto|http|https|stream|zlib|util|events|child_process|worker_threads)(?:\/|$)/

function walk(dir: string): string[] {
  const files: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) files.push(...walk(full))
    else if (/\.(?:ts|vue)$/.test(name)) files.push(full)
  }
  return files
}

function collectSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const specifier = match[1]
      if (specifier !== undefined) specifiers.push(specifier)
    }
  }
  return specifiers
}

function relativeImportTarget(file: string, specifier: string): string | undefined {
  if (!specifier.startsWith('.')) return undefined
  const withoutQuery = specifier.split(/[?#]/, 1)[0]!
  const base = resolve(dirname(file), withoutQuery)
  const candidates = [
    base,
    base.replace(/\.js$/, '.ts'),
    `${base}.ts`,
    join(base, 'index.ts'),
    base.replace(/\.js$/, '.vue'),
  ]
  for (const candidate of candidates) {
    try {
      if (statSync(candidate).isFile()) return candidate
    } catch {
      // try next candidate
    }
  }
  return base
}

function assertIsolation(workspace: 'client' | 'shared'): void {
  const violations: string[] = []
  for (const file of walk(resolve(srcRoot, workspace))) {
    const source = readFileSync(file, 'utf8')
    for (const specifier of collectSpecifiers(source)) {
      if (
        specifier.startsWith('node:') ||
        NODE_BUILTINS.test(specifier) ||
        FORBIDDEN_PACKAGES.has(specifier)
      ) {
        violations.push(
          `${relative(root, file)} imports forbidden dependency "${specifier}"`,
        )
        continue
      }
      const target = relativeImportTarget(file, specifier)
      if (
        target !== undefined &&
        (target.startsWith(resolve(srcRoot, 'compiler')) ||
          target.startsWith(resolve(srcRoot, 'platforms')))
      ) {
        violations.push(
          `${relative(root, file)} imports server module "${specifier}"`,
        )
      }
    }
  }
  expect(violations).toEqual([])
}

describe('client dependency boundaries', () => {
  it('keeps src/client free of compiler, markdown-it, yaml and Node builtins', () => {
    assertIsolation('client')
  })

  it('keeps src/shared free of compiler, markdown-it, yaml and Node builtins', () => {
    assertIsolation('shared')
  })
})
