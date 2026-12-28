import type { Book, CompiledContentPackage } from '../../shared/types.js'

function isRelativeAssetRef(value: unknown): value is string {
  return typeof value === 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(value)
}

function pushUnique(target: string[], value: string): void {
  if (!target.includes(value)) target.push(value)
}

function collectFromBook(book: Book, target: string[]): void {
  if (book.type !== 'gift') return
  for (const item of book.gift.items) {
    for (const cover of item.covers ?? []) {
      if (isRelativeAssetRef(cover)) pushUnique(target, cover)
    }
  }
}

export function collectPackageDeclaredPaths(
  pkg: CompiledContentPackage,
): string[] {
  const paths: string[] = []
  const { manifest } = pkg
  if ('cover' in manifest && isRelativeAssetRef(manifest.cover)) {
    pushUnique(paths, manifest.cover)
  }
  if (manifest.type === 'release') {
    if (isRelativeAssetRef(manifest.artwork)) {
      pushUnique(paths, manifest.artwork)
    }
    if (isRelativeAssetRef(manifest.logo)) {
      pushUnique(paths, manifest.logo)
    }
    if (isRelativeAssetRef(manifest.backdrop)) {
      pushUnique(paths, manifest.backdrop)
    }
  }
  if (pkg.book) collectFromBook(pkg.book, paths)
  return paths
}
