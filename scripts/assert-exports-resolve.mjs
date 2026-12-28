import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve as resolvePath } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const pkg = JSON.parse(readFileSync(resolvePath(root, 'package.json'), 'utf8'))

function exportTarget(value) {
  if (typeof value === 'string') return value
  if (value && typeof value.default === 'string') return value.default
  throw new Error(`Unsupported export value: ${JSON.stringify(value)}`)
}

for (const [key, value] of Object.entries(pkg.exports)) {
  const jsTarget = exportTarget(value)
  assert.ok(
    existsSync(resolvePath(root, jsTarget)),
    `missing export target ${key} -> ${jsTarget}`,
  )
  if (value && typeof value === 'object' && typeof value.types === 'string') {
    assert.ok(
      existsSync(resolvePath(root, value.types)),
      `missing types for ${key} -> ${value.types}`,
    )
  }
}

assert.equal(pkg.exports['./styles.css'], './dist/client/styles/tokens.css')

const rootMod = await import(pathToFileURL(resolvePath(root, 'dist/index.js')).href)
assert.equal(typeof rootMod.synctrolTheme, 'function')
assert.equal(typeof rootMod.resolveOnlinePlayer, 'function')
assert.ok(rootMod.zhMessages)
assert.ok(rootMod.enMessages)

const clientMod = await import(pathToFileURL(resolvePath(root, 'dist/client/index.js')).href)
assert.equal(typeof clientMod.resolveContentAsset, 'function')
assert.equal(typeof clientMod.createResolveContentAsset, 'function')
assert.equal(typeof clientMod.computeVeilOpacity, 'function')
assert.equal(Object.hasOwn(clientMod, 'Layout'), false)
assert.equal(Object.hasOwn(clientMod, 'PlatformEmbed'), false)
assert.equal(Object.hasOwn(clientMod, 'PlatformLinks'), false)

console.log('assert-exports-resolve: ok')
