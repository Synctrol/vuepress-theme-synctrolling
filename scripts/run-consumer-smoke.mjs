import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = process.cwd()
const fixture = resolve(root, 'tests/fixtures/sites/consumer-smoke')

assert.ok(
  existsSync(resolve(root, 'dist/index.js')),
  'dist/index.js missing; run npm run build before npm run test:consumer-smoke',
)

const packOut = execFileSync('npm', ['pack', '--json'], {
  cwd: root,
  encoding: 'utf8',
})
const tarballName = JSON.parse(packOut)[0].filename
const tarballPath = resolve(root, tarballName)
const work = mkdtempSync(join(tmpdir(), 'synctrol-consumer-'))

try {
  cpSync(fixture, work, {
    recursive: true,
    filter: (src) =>
      !/node_modules|\.vuepress\/(\.temp|dist)|package-lock\.json$/.test(src),
  })
  const pkgPath = join(work, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  pkg.devDependencies['vuepress-theme-synctrolling'] = `file:${tarballPath}`
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

  execFileSync('npm', ['install', '--no-audit', '--no-fund'], {
    cwd: work,
    stdio: 'inherit',
  })
  execFileSync('npx', ['vuepress', 'build', '.'], {
    cwd: work,
    stdio: 'inherit',
  })

  const dest = join(work, '.vuepress', 'dist')
  for (const path of [
    'index.html',
    '404.html',
    'releases/index.html',
    'releases/demo/index.html',
    'news/index.html',
    'article/hello/index.html',
    'article/formats/index.html',
    'about/index.html',
    'news/tags/index.html',
    'news/tags/release/index.html',
    'sitemap.xml',
    'sitemap.zh.xml',
    'sitemap.en.xml',
    'rss.zh.xml',
    'rss.en.xml',
    'synctrol-csp.json',
    'synctrol-assets.json',
  ]) {
    assert.ok(existsSync(join(dest, path)), `missing built output ${path}`)
  }
  assert.ok(!existsSync(join(dest, 'zh/index.html')), 'legacy locale route emitted')
  assert.ok(!existsSync(join(dest, 'en/index.html')), 'legacy locale route emitted')

  const homeHtml = readFileSync(join(dest, 'index.html'), 'utf8')
  assert.match(homeHtml, /<html[^>]+lang="zh-CN"/)
  assert.match(homeHtml, /冒烟首页/)
  assert.match(homeHtml, /data-testid="home-hero"/)
  assert.match(homeHtml, /data-testid="home-releases"/)
  assert.match(homeHtml, /data-testid="latest-release"/)
  assert.match(homeHtml, /data-synctrol-palette="true"/)
  assert.match(homeHtml, /--palette-base:#001F42/)
  assert.doesNotMatch(homeHtml, /href="\/zh\//)
  assert.doesNotMatch(homeHtml, /href="\/en\//)
  assert.doesNotMatch(homeHtml, /location\.replace/)

  const releaseHtml = readFileSync(
    join(dest, 'releases/demo/index.html'),
    'utf8',
  )
  assert.match(releaseHtml, /data-testid="release-detail-root"/)
  assert.match(releaseHtml, /data-testid="album-tracklist"/)
  assert.match(releaseHtml, /data-testid="tabview"/)
  assert.match(releaseHtml, /role="tab"/)
  assert.match(releaseHtml, /演示专辑/)
  assert.match(releaseHtml, /--palette-base:#102030/)
  assert.match(releaseHtml, /syn-online-player/)
  assert.match(releaseHtml, /canonical/)
  assert.match(releaseHtml, /<iframe[^>]+src="https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ"/)

  const formatsHtml = readFileSync(
    join(dest, 'article/formats/index.html'),
    'utf8',
  )
  assert.match(formatsHtml, /格式展示/)
  assert.match(formatsHtml, /assets\/content\/news\/formats\/sample\./)
  assert.doesNotMatch(formatsHtml, /src="\.\/assets\/sample\.svg"/)

  const sitemapIndex = readFileSync(join(dest, 'sitemap.xml'), 'utf8')
  assert.match(sitemapIndex, /<sitemapindex/)
  assert.match(sitemapIndex, /https:\/\/example\.com\/sitemap\.zh\.xml/)
  assert.match(sitemapIndex, /https:\/\/example\.com\/sitemap\.en\.xml/)
  const zhSitemap = readFileSync(join(dest, 'sitemap.zh.xml'), 'utf8')
  const enSitemap = readFileSync(join(dest, 'sitemap.en.xml'), 'utf8')
  assert.doesNotMatch(zhSitemap, /\/zh\//)
  assert.equal(zhSitemap, enSitemap)
  assert.match(zhSitemap, /<loc>https:\/\/example\.com\/releases\/demo\/<\/loc>/)

  const rssZh = readFileSync(join(dest, 'rss.zh.xml'), 'utf8')
  assert.match(rssZh, /<language>zh-CN<\/language>/)
  assert.match(rssZh, /你好/)
  const rssEn = readFileSync(join(dest, 'rss.en.xml'), 'utf8')
  assert.match(rssEn, /<language>en-US<\/language>/)
  assert.match(rssEn, /Hello/)

  const csp = JSON.parse(readFileSync(join(dest, 'synctrol-csp.json'), 'utf8'))
  assert.deepEqual(Object.keys(csp).sort(), [
    'connect-src',
    'frame-src',
    'media-src',
  ])
  assert.ok(csp['frame-src'].includes('https://www.youtube.com'))
  assert.ok(csp['frame-src'].includes('https://music.163.com'))

  const assetClassification = JSON.parse(
    readFileSync(join(dest, 'synctrol-assets.json'), 'utf8'),
  )
  assert.equal(assetClassification.version, 1)
  assert.equal(assetClassification.imageSizes.textBrand.width, 800)
  assert.equal(assetClassification.imageSizes.thumbnail.width, 400)
  assert.equal(assetClassification.imageSizes.avatar.width, 100)
  assert.equal(assetClassification.imageSizes.embedded.width, 1400)
  assert.equal(assetClassification.imageSizes.releaseArtwork.width, 800)
  assert.equal(assetClassification.imageSizes.newsArtwork.width, 1400)
  assert.equal(assetClassification.imageSizes.giftDetails.width, 800)
  assert.equal(assetClassification.imageSizes.sharingImage.width, 500)
  assert.ok(Array.isArray(assetClassification.assets))
  assert.ok(
    assetClassification.assets.every((entry) => typeof entry.role === 'string'),
  )
  assert.ok(
    assetClassification.assets.some(
      (entry) => entry.role === 'releaseArtwork' && entry.format === 'svg',
    ),
  )
  assert.ok(
    assetClassification.assets.some(
      (entry) => entry.role === 'newsArtwork' && entry.format === 'svg',
    ),
  )
  assert.ok(
    assetClassification.assets.some(
      (entry) => entry.role === 'sharingImage' && entry.format === 'svg',
    ),
  )
  assert.ok(
    assetClassification.assets.some(
      (entry) => entry.role === 'embedded' && entry.format === 'svg',
    ),
  )
  assert.ok(
    assetClassification.assets.some(
      (entry) => entry.role === 'unmanaged' && entry.format === 'svg',
    ),
  )

  console.log('run-consumer-smoke: ok')
} finally {
  rmSync(work, { recursive: true, force: true })
  rmSync(tarballPath, { force: true })
}
