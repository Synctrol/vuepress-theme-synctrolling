import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const readme = readFileSync(resolve('README.md'), 'utf8')

describe('consumer README', () => {
  it('documents install and compatibility contract in Chinese', () => {
    expect(readme).toContain('# vuepress-theme-synctrolling')
    expect(readme).toContain('npm install vuepress vuepress-theme-synctrolling')
    expect(readme).toContain('^2.0.0-rc.24')
    expect(readme).toContain('^20.9.0 || >=22.0.0')
  })

  it('documents the redesigned config, content and component contract', () => {
    expect(readme).toContain('synctrolTheme(')
    expect(readme).toContain('zhMessages')
    expect(readme).toContain('enMessages')
    expect(readme).toContain('palette:')
    expect(readme).toContain('brand:')
    expect(readme).toContain('mobileLogo')
    expect(readme).toContain('background:')
    expect(readme).toContain('content/')
    expect(readme).toContain('content.yml')
    expect(readme).toContain('book.yml')
    expect(readme).toContain('<OnlinePlayer')
    expect(readme).toContain('<AlbumTracklist />')
    expect(readme).toContain('<GiftItem id="poster" />')
    expect(readme).toContain('<Member name="..."')
    expect(readme).toContain('<Social icon="')
    expect(readme).toContain('sitemap.{locale}.xml')
    expect(readme).toContain('rss.{locale}.xml')
    expect(readme).toContain('docs/prototypes/index.html')
    expect(readme).toContain('examples/showcase')
    expect(readme).toContain('scrape-cdcat.mjs')
    expect(readme).toContain('Plus Jakarta Sans')
    expect(readme).toContain('Noto Sans SC')
  })

  it('covers the four theme documentation sections', () => {
    expect(readme).toContain('## 主题功能')
    expect(readme).toContain('## 主题重要概念')
    expect(readme).toContain('## 主题配置方法')
    expect(readme).toContain('## 主题使用要求')
  })

  it('documents hosting notes without retired options or agent references', () => {
    expect(readme).toContain('siteUrl')
    expect(readme).toContain('base')
    expect(readme).toMatch(/自行 fork/)
    expect(readme).not.toMatch(/Deploy this repository to GitHub Pages/i)
    expect(readme).not.toMatch(/AGENTS/i)
    expect(readme).not.toContain('topbarText')
    expect(readme).not.toContain('footbarText')
    expect(readme).not.toContain('featureFont')
    expect(readme).not.toContain('linkCloud')
    expect(readme).not.toContain('defaultColorMode')
    expect(readme).not.toContain('home-logo')
    expect(readme).not.toContain('platforms')
  })
})
