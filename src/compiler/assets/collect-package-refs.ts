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
    for (const detail of item.giftDetails ?? []) {
      if (isRelativeAssetRef(detail)) pushUnique(target, detail)
    }
  }
}

export function collectPackageDeclaredPaths(
  pkg: CompiledContentPackage,
): string[] {
  const paths: string[] = []
  const { manifest } = pkg
  if (manifest.type !== 'home') {
    if (isRelativeAssetRef(manifest.artwork)) {
      pushUnique(paths, manifest.artwork)
    }
    if (isRelativeAssetRef(manifest.sharingImage)) {
      pushUnique(paths, manifest.sharingImage)
    }
  }
  if (manifest.type === 'release') {
    if (isRelativeAssetRef(manifest.logo)) {
      pushUnique(paths, manifest.logo)
    }
    if (isRelativeAssetRef(manifest.backdrop)) {
      pushUnique(paths, manifest.backdrop)
    }
  }
  if (manifest.type === 'news' && isRelativeAssetRef(manifest.backdrop)) {
    pushUnique(paths, manifest.backdrop)
  }
  if (pkg.book) collectFromBook(pkg.book, paths)
  return paths
}
