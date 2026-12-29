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
  // Unpaired backticks in earlier blocks must not hide later components or
  // package assets during a real Vite build.
  const e01Site = createSite()
  const e01AboutDir = join(e01Site, 'content/pages/about')
  mkdirSync(join(e01AboutDir, 'assets'), { recursive: true })
  writeFileSync(join(e01AboutDir, 'assets/only.pdf'), 'e01-pdf')
  writeFileSync(join(e01AboutDir, 'assets/take.mp3'), 'e01-mp3')
  const instructionSource = readFileSync(join(root, 'INSTRUCTION.md'), 'utf8')
  const readmeExample = [...instructionSource.matchAll(/```md\n([\s\S]*?)```/g)]
    .map((match) => match[1])
    .find((block) => block.includes('<TabView>'))
  assert.ok(readmeExample, 'INSTRUCTION TabView example must exist')
  const e01Prefixes = [
    '    const tick = "`";',
    'A lone ` backtick in a normal paragraph.',
    '<!-- comment with ` backtick -->',
    '<!-- multiline comment\nwith ` backtick\n-->',
    '<Notice title="Title with ` backtick">Prefix notice</Notice>',
    'Escaped \\` backtick stays literal.',
    '```ts\nconst tick = "`";\n```',
  ]
  const e01Suffix = `${readmeExample}

<Box>
  <Notice>
    <Button href="./assets/only.pdf">Download</Button>
  </Notice>
</Box>

<TabView>
  <TabPanel label="MySample">
    <OnlinePlayer type="audio" link="./assets/take.mp3" />
  </TabPanel>
</TabView>`
  const e01AboutPath = join(e01AboutDir, 'zh.md')
  const e01Body = e01Prefixes
    .map((prefix) => `${prefix}\n\n${e01Suffix}`)
    .join('\n\n')
  writeFileSync(
    e01AboutPath,
    `${readFileSync(e01AboutPath, 'utf8').trim()}\n\n${e01Body}\n`,
  )
  buildSite(e01Site)
  const e01Dist = join(e01Site, '.vuepress/dist')
  const e01Html = readFileSync(join(e01Dist, 'about/index.html'), 'utf8')
  assert.equal(
    (e01Html.match(/class="syn-online-player"/g) ?? []).length,
    e01Prefixes.length * 3,
    'every prefix must keep INSTRUCTION players and the package audio player',
  )
  assert.equal(
    (e01Html.match(/class="syn-button"/g) ?? []).length,
    e01Prefixes.length,
    'every prefix must keep the nested package PDF Button',
  )
  assert.doesNotMatch(
    e01Html,
    /&lt;(?:TabView|TabPanel|OnlinePlayer|Button|Box|Notice)/,
  )
  const e01PdfPath = /\/assets\/content\/page\/about\/(only\.[0-9a-f]{8}\.pdf)/.exec(
    e01Html,
  )?.[1]
  const e01Mp3Path = /\/assets\/content\/page\/about\/(take\.[0-9a-f]{8}\.mp3)/.exec(
    e01Html,
  )?.[1]
  assert.ok(e01PdfPath, 'hashed PDF URL must appear in HTML')
  assert.ok(e01Mp3Path, 'hashed MP3 URL must appear in HTML')
  assert.equal(
    existsSync(join(e01Dist, 'assets/content/page/about', e01PdfPath)),
    true,
  )
  assert.equal(
    existsSync(join(e01Dist, 'assets/content/page/about', e01Mp3Path)),
    true,
  )
  const e01Csp = JSON.parse(
    readFileSync(join(e01Dist, 'synctrol-csp.json'), 'utf8'),
  )
  assert.ok(e01Csp['frame-src'].includes('https://music.163.com'))
  assert.ok(e01Csp['frame-src'].includes('https://www.youtube.com'))
  assert.ok(e01Csp['media-src'].includes("'self'"))

  // Valid multiline inline code must not publish package audio or add media CSP,
  // even when the referenced file exists; S13 heading backticks must also stay
  // inside the heading block.
  for (const provideExample of [false, true]) {
    const f01Site = createSite()
    const f01AboutDir = join(f01Site, 'content/pages/about')
    mkdirSync(join(f01AboutDir, 'assets'), { recursive: true })
    writeFileSync(join(f01AboutDir, 'assets/only.pdf'), 'f01-pdf')
    if (provideExample) {
      writeFileSync(join(f01AboutDir, 'assets/example.mp3'), 'f01-mp3')
    }
    const f01Body = [
      'if a<b, see `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'Example:\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '`start\n2. next\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '`start\n-*-\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n*\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n1.\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '<b and `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> if a<b, see `start\n> middle\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '--\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '===\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- item `start\n===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> quote `start\n===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> > quote `start\n> x\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- - item `start\n  ===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- > quote `start\n  --\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - > quote `start\n>   --\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\nend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- > text `start\n> quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - > text `start\n> > quote `end\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '-     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- 1.     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n    end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n    `z\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - 1.     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - >     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- - -     item `start\n      end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '# One `\n<Box>\n  <Notice title="Tip">S13</Notice>\n  <Button href="/releases/">`tick`</Button>\n</Box>',
      'One `\n=====\n<Box>\n  <Notice>\n    <Button href="./assets/only.pdf">`Download`</Button>\n  </Notice>\n</Box>',
    ].join('\n\n')
    const f01AboutPath = join(f01AboutDir, 'zh.md')
    writeFileSync(
      f01AboutPath,
      `${readFileSync(f01AboutPath, 'utf8').trim()}\n\n${f01Body}\n`,
    )
    buildSite(f01Site)
    const f01Dist = join(f01Site, '.vuepress/dist')
    const f01Html = readFileSync(join(f01Dist, 'about/index.html'), 'utf8')
    assert.equal(
      (f01Html.match(/class="syn-online-player"/g) ?? []).length,
      0,
      'inline code examples must not render OnlinePlayer',
    )
    assert.match(f01Html, /&lt;OnlinePlayer type=/)
    assert.equal((f01Html.match(/class="syn-button"/g) ?? []).length, 2)
    assert.doesNotMatch(f01Html, /&lt;Box/)
    assert.match(f01Html, /\/assets\/content\/page\/about\/only\.[0-9a-f]{8}\.pdf/)
    const f01Csp = JSON.parse(
      readFileSync(join(f01Dist, 'synctrol-csp.json'), 'utf8'),
    )
    assert.deepEqual(f01Csp['media-src'], [])
    const f01PdfPath = /\/assets\/content\/page\/about\/(only\.[0-9a-f]{8}\.pdf)/.exec(
      f01Html,
    )?.[1]
    assert.ok(f01PdfPath)
    assert.equal(
      existsSync(join(f01Dist, 'assets/content/page/about', f01PdfPath)),
      true,
    )
    const exampleHash = createHash('sha256')
      .update('f01-mp3')
      .digest('hex')
      .slice(0, 8)
    assert.equal(
      existsSync(
        join(
          f01Dist,
          'assets/content/page/about',
          `example.${exampleHash}.mp3`,
        ),
      ),
      false,
      'inline code example asset must not be published',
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
