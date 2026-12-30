import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Window } from 'happy-dom'

const root = process.cwd()
const dist = resolve(root, 'examples/showcase/.vuepress/dist')
const appName = readdirSync(resolve(dist, 'assets')).find((name) =>
  /^app-.*\.js$/.test(name),
)
assert.ok(appName, 'missing built showcase app JS')

const startPath = '/article/masterpiece-added/'
const warnings = []
const originalWarn = console.warn
console.warn = (...args) => {
  warnings.push(args.map((value) => String(value)).join(' '))
  originalWarn(...args)
}
const window = new Window({ url: `http://localhost${startPath}` })
window.localStorage.setItem('synctrol:locale', 'en')
window.document.write(
  readFileSync(resolve(dist, 'article/masterpiece-added/index.html'), 'utf8'),
)
window.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
})

const globalValues = {
  document: window.document,
  navigator: window.navigator,
  location: window.location,
  history: window.history,
  localStorage: window.localStorage,
  sessionStorage: window.sessionStorage,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  MouseEvent: window.MouseEvent,
  PopStateEvent: window.PopStateEvent,
  CustomEvent: window.CustomEvent,
  SVGElement: window.SVGElement,
  Text: window.Text,
  Comment: window.Comment,
  DocumentFragment: window.DocumentFragment,
  DOMParser: window.DOMParser,
  Image: window.Image,
  HTMLMediaElement: window.HTMLMediaElement,
  HTMLVideoElement: window.HTMLVideoElement,
  HTMLImageElement: window.HTMLImageElement,
  HTMLAnchorElement: window.HTMLAnchorElement,
  HTMLInputElement: window.HTMLInputElement,
  KeyboardEvent: window.KeyboardEvent,
  FocusEvent: window.FocusEvent,
  ResizeObserver: window.ResizeObserver,
  MutationObserver: window.MutationObserver,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  matchMedia: window.matchMedia,
}
globalValues.window = window
globalValues.self = window

for (const [key, value] of Object.entries(globalValues)) {
  Object.defineProperty(globalThis, key, {
    value,
    writable: true,
    configurable: true,
  })
}

await import(pathToFileURL(resolve(dist, 'assets', appName)).href)

function waitFor(predicate, label, timeout = 3000) {
  const started = Date.now()
  return new Promise((resolvePromise, reject) => {
    const check = () => {
      if (predicate()) {
        resolvePromise()
        return
      }
      if (Date.now() - started > timeout) {
        reject(new Error(`Timed out waiting for ${label}`))
        return
      }
      setTimeout(check, 20)
    }
    check()
  })
}

function one(selector) {
  const nodes = [...window.document.querySelectorAll(selector)]
  assert.equal(nodes.length, 1, `expected exactly one ${selector}`)
  return nodes[0]
}

function parseJsonLd() {
  return [...window.document.querySelectorAll('script[type="application/ld+json"]')].map(
    (script) => JSON.parse(script.textContent),
  )
}

function assertHead(label, expected) {
  const title = one('title')
  assert.equal(title.textContent, expected.title, `${label}: title`)
  const description = one('meta[name="description"]')
  assert.equal(
    description.getAttribute('content'),
    expected.description,
    `${label}: description`,
  )
  if (expected.openGraph !== false) {
    const ogTitle = one('meta[property="og:title"]')
    assert.equal(ogTitle.getAttribute('content'), expected.title, `${label}: og:title`)
    const ogDescription = one('meta[property="og:description"]')
    assert.equal(
      ogDescription.getAttribute('content'),
      expected.description,
      `${label}: og:description`,
    )
    const ogLocale = one('meta[property="og:locale"]')
    assert.equal(ogLocale.getAttribute('content'), expected.lang, `${label}: og:locale`)
    const ogAlternate = one('meta[property="og:locale:alternate"]')
    assert.equal(
      ogAlternate.getAttribute('content'),
      expected.lang === 'en-US' ? 'zh-CN' : 'en-US',
      `${label}: og:locale:alternate`,
    )
  }
  const robots = one('meta[name="robots"]')
  assert.equal(robots.getAttribute('content'), expected.robots, `${label}: robots`)
  assert.equal(
    window.document.documentElement.lang,
    expected.lang,
    `${label}: html lang`,
  )
  if (expected.canonical === undefined) {
    assert.equal(
      window.document.querySelectorAll('link[rel="canonical"]').length,
      0,
      `${label}: canonical should be removed`,
    )
  } else {
    const canonical = one('link[rel="canonical"]')
    assert.equal(canonical.getAttribute('href'), expected.canonical, `${label}: canonical`)
  }
  const selectors = ['meta[name="description"]', 'meta[name="robots"]']
  if (expected.openGraph !== false) {
    selectors.push(
      'meta[property="og:title"]',
      'meta[property="og:description"]',
      'meta[property="og:locale"]',
      'meta[property="og:locale:alternate"]',
    )
  }
  for (const selector of selectors) {
    assert.ok(window.document.querySelectorAll(selector).length <= 1, `${label}: duplicate ${selector}`)
  }
}

function navigateByClick(href) {
  const anchor = window.document.createElement('a')
  anchor.setAttribute('href', href)
  anchor.textContent = href
  window.document.body.appendChild(anchor)
  anchor.dispatchEvent(
    new window.MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    }),
  )
  anchor.remove()
}

function navigateByHistory(path) {
  window.history.pushState({}, '', path)
  window.dispatchEvent(new window.PopStateEvent('popstate', { state: {} }))
}

// 1. Saved English preference on first open of a news detail page.
await waitFor(
  () => window.document.querySelector('h1')?.textContent === '“Masterpiece” added',
  'initial English news detail',
)
assert.equal(
  window.document.querySelectorAll('.syn-page').length,
  1,
  'SPA page content should render inside a single transition root',
)
assertHead('news detail', {
  title: '“Masterpiece” added',
  description: 'La prière’s Masterpiece is now part of the releases index.',
  lang: 'en-US',
  robots: 'index,follow',
  canonical: 'https://showcase.example.com/article/masterpiece-added/',
})
const initialJsonLd = parseJsonLd()
assert.equal(initialJsonLd.length, 1)
assert.equal(initialJsonLd[0]['@type'], 'Article')
assert.equal(initialJsonLd[0].headline, '“Masterpiece” added')
assert.equal(initialJsonLd[0].description, 'La prière’s Masterpiece is now part of the releases index.')

// 2. News index.
assert.equal(
  window.document.querySelector('.syn-route-loader'),
  null,
  'route loader should be idle on first paint',
)
navigateByClick('/news/')
await waitFor(
  () => window.document.querySelector('.syn-route-loader'),
  'route loader shown during navigation',
)
await waitFor(
  () => window.document.querySelector('h1')?.textContent === 'News',
  'news index',
)
await waitFor(
  () => window.document.querySelector('.syn-route-loader') === null,
  'route loader fade out after navigation',
)
assertHead('news index', {
  title: 'News',
  description: 'Announcements, events and site updates.',
  lang: 'en-US',
  robots: 'index,follow',
  canonical: 'https://showcase.example.com/news/',
})
assert.equal(parseJsonLd().length, 0)

// 3. About page.
navigateByClick('/about/')
await waitFor(
  () => window.document.querySelector('h1')?.textContent === 'About',
  'about page',
)
assertHead('about', {
  title: 'About',
  description: 'About Synctrol and this site.',
  lang: 'en-US',
  robots: 'index,follow',
  canonical: 'https://showcase.example.com/about/',
})
assert.equal(parseJsonLd().length, 0)

// 4. Album detail page.
navigateByClick('/releases/masterpiece/')
await waitFor(
  () => window.document.querySelector('h1')?.textContent === 'Masterpiece',
  'album detail',
)
assertHead('album detail', {
  title: 'Masterpiece',
  description: 'Masterpiece — La prière',
  lang: 'en-US',
  robots: 'index,follow',
  canonical: 'https://showcase.example.com/releases/masterpiece/',
})
const albumJsonLd = parseJsonLd()
assert.ok(albumJsonLd.some((node) => node['@type'] === 'MusicAlbum'))
assert.ok(!albumJsonLd.some((node) => node['@type'] === 'Article'))

// 5. Home page (localized JSON-LD).
navigateByClick('/')
await waitFor(
  () => window.document.querySelector('h1') === null && window.location.pathname === '/',
  'home page',
)
assertHead('home', {
  title: 'SYNCTROL Showcase',
  description: 'Synctrol theme test site with CDCat albums and sample news.',
  lang: 'en-US',
  robots: 'index,follow',
  canonical: 'https://showcase.example.com/',
})
const homeJsonLd = parseJsonLd()
assert.ok(
  homeJsonLd.some(
    (node) => node['@type'] === 'WebSite' && node.name === 'Synctrol Showcase',
  ),
)
assert.ok(!homeJsonLd.some((node) => node['@type'] === 'MusicAlbum'))

// 6. 404 fallback has no residual page metadata.
navigateByHistory('/missing-page/')
await waitFor(
  () => window.document.querySelector('h1')?.textContent === 'PAGE NOT FOUND',
  '404 page',
)
assertHead('404', {
  title: 'PAGE NOT FOUND',
  description: '',
  lang: 'en-US',
  robots: 'noindex,follow',
  openGraph: false,
})
assert.equal(parseJsonLd().length, 0)
assert.equal(window.document.querySelectorAll('meta[property="og:title"]').length, 0)
assert.equal(
  warnings.some((message) =>
    /non-element root node|Component inside <Transition>/.test(message),
  ),
  false,
  `unexpected Vue transition warning: ${warnings.join('\n')}`,
)

console.log('test-showcase-client: ok')
