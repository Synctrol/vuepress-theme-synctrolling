import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const fixture = resolve(root, 'tests/fixtures/sites/consumer-smoke')
const vuepressCli = resolve(root, 'node_modules/vuepress/bin/vuepress.js')
const distTheme = resolve(root, 'dist/index.js')
const workDirs = []

function createSite({ base = '/', addBrochure = false } = {}) {
  const work = mkdtempSync(join(tmpdir(), 'synctrol-edge-'))
  workDirs.push(work)
  cpSync(fixture, work, {
    recursive: true,
    filter: (src) =>
      !/node_modules|\.vuepress\/(\.temp|dist)|package-lock\.json$/.test(src),
  })
  symlinkSync(resolve(root, 'node_modules'), join(work, 'node_modules'), 'dir')
  const configPath = join(work, '.vuepress/config.ts')
  let config = readFileSync(configPath, 'utf8')
  config = config.replace(
    "from 'vuepress-theme-synctrolling'",
    `from '${pathToFileURL(distTheme).href}'`,
  )
  config = config.replace("base: '/',", `base: '${base}',`)
  writeFileSync(configPath, config)
  if (addBrochure) {
    const homeDir = join(work, 'content/home')
    mkdirSync(join(homeDir, 'assets'), { recursive: true })
    writeFileSync(join(homeDir, 'assets', 'brochure.pdf'), 'pdf-content')
    const zhPath = join(homeDir, 'zh.md')
    const zh = readFileSync(zhPath, 'utf8')
    writeFileSync(
      zhPath,
      `${zh}\n\n[About](/about/)\n\n[Brochure](./assets/brochure.pdf)\n\n![Icon](/assets/icons/github.svg)\n\n<Button href="/releases/">Go</Button>\n`,
    )
  }
  return work
}

function buildSite(work) {
  const result = spawnSync(process.execPath, [vuepressCli, 'build', work], {
    cwd: root,
    encoding: 'utf8',
  })
  if (result.status !== 0) {
    throw new Error(`vuepress build failed:\n${result.stdout}\n${result.stderr}`)
  }
  return { stdout: result.stdout, stderr: result.stderr }
}

try {
  // Subpath base build: every route/asset public URL contains /docs/ once.
  const baseSite = createSite({ base: '/docs/', addBrochure: true })
  buildSite(baseSite)
  const baseDist = join(baseSite, '.vuepress/dist')
  const index = readFileSync(join(baseDist, 'index.html'), 'utf8')
  assert.doesNotMatch(index, /\/docs\/docs\//)
  assert.match(index, /href="\/docs\/releases\/"/)
  assert.match(index, /href="\/docs\/about\/"/)
  assert.match(index, /url\(&quot;\/docs\/assets\/icons\/github\.svg&quot;\)/)
  assert.match(
    index,
    /href="\/docs\/assets\/content\/home\/brochure\.[0-9a-f]{8}\.pdf"[^>]*download/,
  )
  assert.match(index, /src="\/docs\/assets\/icons\/github\.svg"/)
  assert.match(index, /\/docs\/assets\/global\/logo\.[0-9a-f]{8}\.svg/)
  const formats = readFileSync(
    join(baseDist, 'article/formats/index.html'),
    'utf8',
  )
  assert.doesNotMatch(formats, /\/docs\/docs\//)
  assert.match(
    formats,
    /\/docs\/assets\/content\/news\/formats\/sample\.[0-9a-f]{8}\.svg/,
  )
  const notFound = readFileSync(join(baseDist, '404.html'), 'utf8')
  assert.doesNotMatch(notFound, /src="\.\/media\//)
  assert.match(notFound, /\/docs\/assets\/global\/bg\.[0-9a-f]{8}\.mp4/)
  assert.match(notFound, /\/docs\/assets\/global\/logo\.[0-9a-f]{8}\.svg/)

  // Legacy public mirror: stale removed album assets must not be published on
  // consecutive builds, while consumer public files are preserved.
  const legacySite = createSite()
  const legacyMirror = join(
    legacySite,
    '.vuepress/public/assets/content/release/removed/cover.deadbeef.webp',
  )
  mkdirSync(join(legacyMirror, '..'), { recursive: true })
  writeFileSync(legacyMirror, 'old-mirror')
  let warning = ''
  for (let run = 0; run < 2; run += 1) {
    const build = buildSite(legacySite)
    warning += build.stderr
    assert.match(build.stderr, /legacy \.vuepress\/public content mirror/i)
    const dest = join(legacySite, '.vuepress/dist')
    assert.equal(
      existsSync(
        join(dest, 'assets/content/release/removed/cover.deadbeef.webp'),
      ),
      false,
      'stale public mirror must not be republished',
    )
    assert.equal(existsSync(legacyMirror), true, 'public file must be preserved')
    assert.match(
      readFileSync(join(dest, 'article/formats/index.html'), 'utf8'),
      /\/assets\/content\/news\/formats\/sample\.[0-9a-f]{8}\.svg/,
    )
  }
  console.log('test-edge-builds: ok')
} finally {
  for (const dir of workDirs) rmSync(dir, { recursive: true, force: true })
}
