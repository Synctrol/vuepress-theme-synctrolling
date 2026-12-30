import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const dist = resolve(root, 'examples/showcase/.vuepress/dist')

for (const path of [
  'index.html',
  '404.html',
  'releases/index.html',
  'releases/masterpiece/index.html',
  'releases/synctrol-gift-archive/index.html',
  'article/masterpiece-added/index.html',
  'article/winter-gift-notes/index.html',
  'news/index.html',
  'news/tags/index.html',
  'news/tags/release/index.html',
  'about/index.html',
  'sitemap.xml',
  'sitemap.zh.xml',
  'sitemap.en.xml',
  'rss.zh.xml',
  'rss.en.xml',
  'synctrol-csp.json',
  'synctrol-assets.json',
]) {
  assert.ok(existsSync(resolve(dist, path)), `missing showcase output ${path}`)
}
assert.ok(
  readdirSync(resolve(dist, 'assets/global')).some((name) => name.startsWith('yoku.')),
  'missing hashed background video',
)
assert.ok(!existsSync(resolve(dist, 'zh/index.html')), 'legacy locale route present')
assert.ok(!existsSync(resolve(dist, 'en/index.html')), 'legacy locale route present')

const home = readFileSync(resolve(dist, 'index.html'), 'utf8')
assert.match(home, /<html[^>]+lang="zh-CN"/)
for (const id of ['home-hero', 'home-releases', 'home-news', 'home-about', 'latest-release']) {
  assert.match(home, new RegExp(`data-testid="${id}"`))
}
assert.equal((home.match(/data-testid="home-release-tile"/g) ?? []).length, 8)
assert.equal((home.match(/data-testid="home-news-row"/g) ?? []).length, 4)
assert.match(home, /--palette-base:#001F42/)
assert.match(home, /syn-hero__text-brand/)
assert.doesNotMatch(home, /href="\/(zh|en)\//)
assert.match(home, /data:image\/webp;base64,/)
assert.match(home, /syn-image__lqip/)
assert.doesNotMatch(home, /fonts\.googleapis\.com|fonts\.gstatic\.com/)
assert.doesNotMatch(home, /<link[^>]+rel="prefetch"/)
assert.doesNotMatch(home, /<video[^>]+autoplay/)
assert.match(home, /<video[^>]+preload="none"/)
assert.match(
  home,
  /<img(?=[^>]*\bsrc="\/assets\/content\/release\/)(?=[^>]*\bloading="lazy")(?=[^>]*\bfetchpriority="low")(?=[^>]*\bdecoding="async")[^>]*\bclass="[^"]*\bsyn-img\b/,
)
assert.match(
  home,
  /<img(?=[^>]*\bsrc="\/assets\/content\/release\/[^"]+\.thumb\.[0-9a-f]{8}\.webp")[^>]*\bsyn-img\b/,
)
const assetClassification = JSON.parse(
  readFileSync(resolve(dist, 'synctrol-assets.json'), 'utf8'),
)
assert.equal(assetClassification.version, 1)
assert.deepEqual(assetClassification.imageSizes.textBrand, {
  width: 800,
  height: 800,
})
assert.deepEqual(assetClassification.imageSizes.thumbnail, {
  width: 400,
  height: 400,
})
assert.deepEqual(assetClassification.imageSizes.releaseArtwork, {
  width: 800,
  height: 800,
})
assert.deepEqual(assetClassification.imageSizes.newsArtwork, {
  width: 1400,
  height: 1400,
})
assert.deepEqual(assetClassification.imageSizes.giftDetails, {
  width: 800,
  height: 800,
})
assert.deepEqual(assetClassification.imageSizes.sharingImage, {
  width: 500,
  height: 500,
})
assert.deepEqual(assetClassification.imageSizes.avatar, {
  width: 100,
  height: 100,
})
assert.deepEqual(assetClassification.imageSizes.embedded, {
  width: 1400,
  height: 1400,
})
assert.ok(
  assetClassification.assets.every((entry) => typeof entry.role === 'string'),
)
const avatarEntries = assetClassification.assets.filter(
  (entry) => entry.role === 'avatar',
)
assert.ok(avatarEntries.length > 0)
for (const entry of avatarEntries) {
  assert.ok(entry.width <= 100 && entry.height <= 100)
  assert.equal(entry.resized, true)
  assert.equal(entry.thumbnail, undefined)
}
assert.ok(
  assetClassification.assets.some(
    (entry) =>
      entry.role === 'unmanaged' && entry.path.includes('social-default'),
  ),
)
const thumbnailEntries = assetClassification.assets.filter(
  (entry) => entry.role === 'thumbnail',
)
assert.ok(thumbnailEntries.length > 0)
for (const entry of thumbnailEntries) {
  assert.equal(entry.format, 'webp')
  assert.ok(entry.width <= 400 && entry.height <= 400)
  assert.ok(entry.source)
  assert.ok(existsSync(resolve(dist, entry.path)))
}
const artworkEntry = assetClassification.assets.find(
  (entry) => entry.role === 'releaseArtwork' && entry.thumbnail,
)
assert.ok(artworkEntry)
assert.ok(artworkEntry.width <= 800 && artworkEntry.height <= 800)
assert.ok(
  thumbnailEntries.some(
    (entry) =>
      entry.source === artworkEntry.publicPath &&
      entry.publicPath === artworkEntry.thumbnail &&
      entry.sourceRole === 'releaseArtwork',
  ),
)
const newsArtworkEntries = assetClassification.assets.filter(
  (entry) => entry.role === 'newsArtwork',
)
assert.ok(newsArtworkEntries.length > 0)
for (const entry of newsArtworkEntries) {
  assert.ok(entry.width <= 1400 && entry.height <= 1400)
  assert.equal(entry.thumbnail, undefined)
}
const sharingImageEntries = assetClassification.assets.filter(
  (entry) => entry.role === 'sharingImage',
)
assert.ok(sharingImageEntries.length > 0)
for (const entry of sharingImageEntries) {
  assert.ok(entry.width <= 500 && entry.height <= 500)
  assert.equal(entry.thumbnail, undefined)
}
const giftDetailEntries = assetClassification.assets.filter(
  (entry) => entry.role === 'giftDetails',
)
assert.equal(giftDetailEntries.length, 6)
for (const entry of giftDetailEntries) {
  assert.ok(entry.width <= 800 && entry.height <= 800)
  assert.equal(entry.thumbnail, undefined)
}
assert.match(home, /class="syn-nav-footer"/)
assert.match(home, /class="syn-nav-footer__content"/)
assert.match(home, /class="syn-nav-footer"[\s\S]*?class="syn-socials"/)
assert.match(home, /class="syn-nav-footer"[\s\S]*?class="syn-divider"/)
assert.match(home, /class="syn-nav-footer"[\s\S]*?class="syn-language-switcher"/)
assert.doesNotMatch(home, /syn-rail__sep/)

const alato = readFileSync(
  resolve(dist, 'releases/alato-ef-ost/index.html'),
  'utf8',
)
assert.match(
  alato,
  /<meta name="description" content="Alato &quot;ef - a fairy tale of the two\.&quot; ORIGINAL SOUNDTRACK — minori">/,
)
assert.match(
  alato,
  /<meta property="og:title" content="Alato &quot;ef - a fairy tale of the two\.&quot; ORIGINAL SOUNDTRACK">/,
)
assert.doesNotMatch(alato, /content="Alato "ef/)
const alatoJsonLd = [
  ...alato.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  ),
].map((match) => JSON.parse(match[1]))
assert.ok(
  alatoJsonLd.some(
    (node) =>
      node['@type'] === 'MusicAlbum' &&
      node.name === 'Alato "ef - a fairy tale of the two." ORIGINAL SOUNDTRACK',
  ),
  'JSON-LD album name should parse with quotes intact',
)

const notFound = readFileSync(resolve(dist, '404.html'), 'utf8')
assert.doesNotMatch(notFound, /src="\.\/media\/yoku\.mp4"/)
assert.doesNotMatch(notFound, /url\(&quot;\.\/assets\/logo\.png/)
assert.match(notFound, /\/assets\/global\/yoku\.[0-9a-f]{8}\.mp4/)
assert.match(notFound, /\/assets\/global\/logo\.[0-9a-f]{8}\.png/)

const clientJs = readdirSync(resolve(dist, 'assets'))
  .filter((name) => name.endsWith('.js'))
  .map((name) => readFileSync(resolve(dist, 'assets', name), 'utf8'))
  .join('\n')
assert.doesNotMatch(clientJs, /markdown-it|linkify-it/)
assert.doesNotMatch(clientJs, /reference_definition/)

const gemini = readFileSync(
  resolve(dist, 'releases/gemini-fables/index.html'),
  'utf8',
)
assert.match(
  gemini,
  /<iframe(?=[^>]*music\.163\.com)[^>]*sandbox="[^"]*allow-scripts[^"]*"[^>]*>/,
)
assert.doesNotMatch(gemini, /sandbox="[^"]*allow-modals/)

const album = readFileSync(resolve(dist, 'releases/masterpiece/index.html'), 'utf8')
assert.match(album, /class="syn-app is-initial-album"/)
assert.match(album, /data-testid="release-detail-root"/)
assert.match(album, /data-testid="album-tracklist"/)
assert.match(album, /data-testid="album-credit"/)
assert.match(album, /data-testid="tabview"/)
assert.match(album, /Masterpiece/)
assert.match(album, /--palette-base:#291424/)
assert.match(album, /syn-album-brand/)

const about = readFileSync(resolve(dist, 'about/index.html'), 'utf8')
assert.match(about, /class="syn-member"/)
assert.match(about, /class="syn-member__socials"/)
assert.match(about, /class="syn-social"/)
assert.match(about, /\/assets\/content\/page\/about\/avatar-alice\.[0-9a-f]{8}\.jpg/)
assert.match(about, /--syn-social-icon:url\(&quot;\/assets\/icons\/github\.svg&quot;\)/)

const index = readFileSync(resolve(dist, 'releases/index.html'), 'utf8')
assert.equal((index.match(/data-testid="release-index-tile"/g) ?? []).length, 9)

const sitemapIndex = readFileSync(resolve(dist, 'sitemap.xml'), 'utf8')
assert.match(sitemapIndex, /<sitemapindex/)
assert.match(sitemapIndex, /sitemap\.zh\.xml/)
assert.match(sitemapIndex, /sitemap\.en\.xml/)
const zhSitemap = readFileSync(resolve(dist, 'sitemap.zh.xml'), 'utf8')
assert.equal(zhSitemap, readFileSync(resolve(dist, 'sitemap.en.xml'), 'utf8'))
assert.doesNotMatch(zhSitemap, /\/(zh|en)\//)

const csp = JSON.parse(readFileSync(resolve(dist, 'synctrol-csp.json'), 'utf8'))
assert.ok(Array.isArray(csp['frame-src']))
assert.ok(csp['frame-src'].includes('https://www.youtube.com'))

const gift = readFileSync(
  resolve(dist, 'releases/synctrol-gift-archive/index.html'),
  'utf8',
)
assert.equal((gift.match(/data-testid="gift-item"/g) ?? []).length, 2)
assert.equal((gift.match(/data-testid="gift-item-detail"/g) ?? []).length, 6)

const winterNews = readFileSync(
  resolve(dist, 'article/winter-gift-notes/index.html'),
  'utf8',
)
assert.match(winterNews, /class="[^"]*\bsyn-article__cover\b[^"]*"/)
assert.match(winterNews, /class="syn-image__lqip"/)
assert.match(
  winterNews,
  /class="syn-news-artwork" style="[^"]*--syn-news-artwork-width:min\(700px, 100%, [0-9.]+px\)[^"]*--syn-news-artwork-aspect:1400 \/ 788/,
)
assert.match(
  winterNews,
  /<img(?=[^>]*src="\/assets\/content\/news\/winter-gift-notes\/artwork\.[0-9a-f]{8}\.webp")(?=[^>]*width="1400")(?=[^>]*height="788")[^>]*class="[^"]*\bsyn-img\b/,
)
assert.match(
  winterNews,
  /<meta property="og:image" content="https:\/\/showcase\.example\.com\/assets\/content\/news\/winter-gift-notes\/sharing-image\.[0-9a-f]{8}\.webp"/,
)
assert.match(
  winterNews,
  /\/assets\/content\/news\/winter-gift-notes\/backdrop\.[0-9a-f]{8}\.webp/,
)

console.log('assert-showcase-build: ok')
