import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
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
const pluginContent = 'plugin-generated-file'
const pluginAssetPath = `assets/content/home/from-plugin.${createHash('sha256')
  .update(pluginContent)
  .digest('hex')
  .slice(0, 8)}.pdf`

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
  config = config.replace(
    'bundler: viteBundler(),',
    `bundler: viteBundler({ viteOptions: { plugins: [{ name: 'emit-legit-asset', buildStart() { this.emitFile({ type: 'asset', fileName: '${pluginAssetPath}', source: '${pluginContent}' }) } }] } }),`,
  )
  config = config.replace("logo: './assets/logo.svg',", "logo: './assets/logo.svg?v=2#logo',")
  config = config.replace("src: './media/bg.mp4',", "src: './media/bg.mp4?v=2#bg',")
  config = config.replace("icon: '/assets/icons/github.svg',", "icon: '/assets/icons/github.svg?x=1',")
  config = config.replace(
    '  theme: synctrolTheme({',
    `  head: [
    ['meta', { name: 'robots', content: 'index,follow' }],
    ['meta', { name: 'description', content: 'global description' }],
    ['meta', { property: 'og:title', content: 'Global title' }],
    ['link', { rel: 'canonical', href: 'https://global.example/' }],
    ['meta', { name: 'custom-global', content: 'keep' }],
    ['link', { rel: 'stylesheet', href: '/docs/custom.css' }],
  ],
  theme: synctrolTheme({`,
  )
  writeFileSync(configPath, config)
  if (addBrochure) {
    const homeDir = join(work, 'content/home')
    mkdirSync(join(homeDir, 'assets'), { recursive: true })
    writeFileSync(join(homeDir, 'assets', 'brochure.pdf'), 'pdf-content')
    const zhPath = join(homeDir, 'zh.md')
    const zh = readFileSync(zhPath, 'utf8')
    writeFileSync(
      zhPath,
      `${zh}\n\n[About](/about/)\n\n[Brochure](./assets/brochure.pdf)\n\n![Icon](/assets/icons/github.svg)\n\n![Reserved](/assets/a%23b.png?x=1)\n\n<Button href="/releases/">Go</Button>\n`,
    )
  }
  return work
}

function spawnBuildSite(work) {
  return spawnSync(process.execPath, [vuepressCli, 'build', work], {
    cwd: root,
    encoding: 'utf8',
  })
}

function buildSite(work) {
  const result = spawnBuildSite(work)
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
  assert.match(
    index,
    /url\(&quot;\/docs\/assets\/icons\/github\.svg\?x=1&quot;\)/,
  )
  assert.match(
    index,
    /href="\/docs\/assets\/content\/home\/brochure\.[0-9a-f]{8}\.pdf"[^>]*download/,
  )
  assert.match(index, /src="\/docs\/assets\/icons\/github\.svg"/)
  assert.match(index, /src="\/docs\/assets\/a%23b\.png\?x=1"/)
  assert.match(index, /\/docs\/assets\/global\/logo\.[0-9a-f]{8}\.svg/)
  const headDescriptions = [...index.matchAll(/<meta name="description" content="([^"]*)"/g)]
  assert.equal(headDescriptions.length, 1)
  assert.notEqual(headDescriptions[0][1], 'global description')
  assert.equal(
    [...index.matchAll(/<meta property="og:title"/g)].length,
    1,
  )
  assert.doesNotMatch(index, /property="og:title" content="Global title"/)
  assert.equal([...index.matchAll(/rel="canonical"/g)].length, 1)
  assert.doesNotMatch(index, /href="https:\/\/global\.example\//)
  assert.match(index, /name="custom-global" content="keep"/)
  assert.match(index, /href="\/docs\/custom\.css"/)
  assert.equal(
    readFileSync(join(baseDist, pluginAssetPath), 'utf8'),
    pluginContent,
  )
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
  assert.match(
    notFound,
    /\/docs\/assets\/global\/bg\.[0-9a-f]{8}\.mp4\?v=2#bg/,
  )
  assert.match(
    notFound,
    /\/docs\/assets\/global\/logo\.[0-9a-f]{8}\.svg\?v=2#logo/,
  )
  assert.match(notFound, /name="robots" content="noindex,follow"/)
  assert.match(notFound, /name="description" content=""/)
  assert.doesNotMatch(notFound, /property="og:/)
  assert.doesNotMatch(notFound, /rel="canonical"/)
  assert.doesNotMatch(notFound, /application\/ld\+json/)
  assert.match(notFound, /name="custom-global" content="keep"/)

  // Legacy public mirror: stale removed album assets must not be published on
  // consecutive builds, while consumer public files are preserved.
  const legacySite = createSite()
  const legacyHash = createHash('sha256')
    .update('old-mirror')
    .digest('hex')
    .slice(0, 8)
  const legacyMirror = join(
    legacySite,
    `.vuepress/public/assets/content/release/removed/cover.${legacyHash}.webp`,
  )
  mkdirSync(join(legacyMirror, '..'), { recursive: true })
  writeFileSync(legacyMirror, 'old-mirror')
  let warning = ''
  for (let run = 0; run < 2; run += 1) {
    const build = buildSite(legacySite)
    warning += build.stderr
    assert.match(build.stderr, /legacy \.vuepress\/public.*mirror candidates/i)
    const dest = join(legacySite, '.vuepress/dist')
    assert.equal(
      existsSync(
        join(dest, `assets/content/release/removed/cover.${legacyHash}.webp`),
      ),
      false,
      'stale public mirror must not be republished',
    )
    assert.equal(existsSync(legacyMirror), true, 'public file must be preserved')
    assert.match(
      readFileSync(join(dest, 'article/formats/index.html'), 'utf8'),
      /\/assets\/content\/news\/formats\/sample\.[0-9a-f]{8}\.svg/,
    )
    assert.equal(
      readFileSync(join(dest, pluginAssetPath), 'utf8'),
      pluginContent,
    )
  }
  // Public mirror symlinks at any ancestor must fail with a clear diagnostic
  // instead of silently republishing an external stale cover.
  for (const [level, expectedLink] of [
    ['assets', '/assets'],
    ['content', '/assets/content'],
    ['release', '/assets/content/release'],
    ['removed', '/assets/content/release/removed'],
  ]) {
    const symlinkSite = createSite()
    const publicRoot = join(symlinkSite, '.vuepress/public')
    const externalRoot = mkdtempSync(join(tmpdir(), 'synctrol-public-link-'))
    workDirs.push(externalRoot)
    const hash = createHash('sha256').update('symlink-mirror').digest('hex').slice(0, 8)
    const coverName = `cover.${hash}.webp`
    const relativeCover =
      level === 'removed'
        ? coverName
        : level === 'release'
          ? `release/removed/${coverName}`
          : level === 'content'
            ? `content/release/removed/${coverName}`
            : `assets/content/release/removed/${coverName}`
    const externalSource = join(externalRoot, relativeCover)
    mkdirSync(join(externalSource, '..'), { recursive: true })
    writeFileSync(externalSource, 'symlink-mirror')

    if (level === 'assets') {
      rmSync(join(publicRoot, 'assets'), { recursive: true, force: true })
      symlinkSync(join(externalRoot, 'assets'), join(publicRoot, 'assets'), 'dir')
    } else if (level === 'content') {
      symlinkSync(
        join(externalRoot, 'content'),
        join(publicRoot, 'assets/content'),
        'dir',
      )
    } else if (level === 'release') {
      mkdirSync(join(publicRoot, 'assets/content'), { recursive: true })
      symlinkSync(
        join(externalRoot, 'release'),
        join(publicRoot, 'assets/content/release'),
        'dir',
      )
    } else {
      mkdirSync(join(publicRoot, 'assets/content/release'), { recursive: true })
      symlinkSync(
        join(externalRoot, 'removed'),
        join(publicRoot, 'assets/content/release/removed'),
        'dir',
      )
    }

    const result = spawnBuildSite(symlinkSite)
    assert.notEqual(result.status, 0, `symlink at ${level} must fail the build`)
    const output = `${result.stdout}\n${result.stderr}`
    assert.ok(
      output.includes(`symlinks were found at: ${expectedLink}.`),
      `expected clear symlink diagnostic for ${level}, got:\n${output}`,
    )
    assert.equal(
      existsSync(
        join(
          symlinkSite,
          '.vuepress/dist/assets/content/release/removed',
          coverName,
        ),
      ),
      false,
      'stale cover from symlinked public mirror must not be published',
    )
    assert.equal(existsSync(externalSource), true, 'public source must be preserved')
  }

  console.log('test-edge-builds: ok')
} finally {
  for (const dir of workDirs) rmSync(dir, { recursive: true, force: true })
}
