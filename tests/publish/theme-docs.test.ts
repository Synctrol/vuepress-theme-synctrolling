import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const instruction = readFileSync(resolve('INSTRUCTION.md'), 'utf8')

function stripFences(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, '')
}

describe('INSTRUCTION theme documentation', () => {
  it('covers the complete author and operator guide', () => {
    for (const title of [
      '快速开始',
      '部署',
      '主题配置模型',
      '内容模型',
      'Markdown 与内容组件',
      '视觉、交互与输出契约',
      '常用指令',
      '常见错误与排查',
    ]) {
      expect(instruction).toContain(`## `)
      expect(instruction).toContain(title)
    }
  })

  it('is a Chinese guide and does not mention agent files', () => {
    const prose = stripFences(instruction)
    expect(prose).not.toMatch(/AGENTS/i)
    expect(prose).not.toMatch(/权威/)
  })

  it('documents install, deployment and single-URL locales', () => {
    expect(instruction).toContain('npm install vuepress vuepress-theme-synctrolling')
    expect(instruction).toContain('^2.0.0-rc.24')
    expect(instruction).toContain('^20.9.0 || >=22.0.0')
    expect(instruction).toContain('synctrolTheme(')
    expect(instruction).toContain('viteBundler')
    expect(instruction).toContain('zhMessages')
    expect(instruction).toContain('enMessages')
    expect(instruction).toContain('vuepress build')
    expect(instruction).toContain('base')
    expect(instruction).toContain('siteUrl')
    expect(instruction).toContain('CNAME')
    expect(instruction).toContain('404.html')
    expect(instruction).toContain('synctrol-csp.json')
    expect(instruction).toContain('synctrol-assets.json')
    expect(instruction).toContain('单一 URL')
    expect(instruction).toContain('sitemap.{locale}.xml')
    expect(instruction).toContain('rss.{locale}.xml')
  })

  it('documents all theme option groups and content models', () => {
    for (const term of [
      'definitionsPath',
      'mainLocale',
      'showDrafts',
      'palette',
      'brand',
      'mobileLogo',
      'textBrand',
      'background',
      'feeds',
      'navigation',
      'socialLinks',
      'release',
      'news',
      'seo',
      'artworkPlaceholder',
      'imageSizes',
      'thumbnail',
      'avatar',
      'embedded',
      'unmanaged',
      '100×100',
      '1400×1400',
      'decode()',
      'sharingImage',
      'releaseArtwork',
      'newsArtwork',
      'giftDetails',
      'artworkThumbnail',
      'pagination',
      'externalTarget',
      'dateFormat',
      'content.yml',
      'book.yml',
      'definitions.yml',
      'Multilanguage',
      'catalogNumber',
      'specialThanks',
      'logoEffect',
      'backdrop',
      'backdropCenter',
      'album.discs',
      'gift.items',
    ]) {
      expect(instruction, term).toContain(term)
    }
  })

  it('documents Markdown component contracts and OnlinePlayer types', () => {
    for (const term of [
      '<OnlinePlayer',
      '<AlbumTracklist',
      '<GiftItem',
      '<TabView',
      '<ButtonGroup',
      '<Member',
      '<Social',
      'showArtist',
      'showDesc',
      'netease',
      'spotify',
      'soundcloud',
      'youtube',
      'bilibili',
      'apple_music',
      'audio',
    ]) {
      expect(instruction, term).toContain(term)
    }
  })

  it('documents fixed typography roles and fonts', () => {
    expect(instruction).toContain('`3rem` / 48px')
    expect(instruction).toContain('`1.5rem` / 24px')
    expect(instruction).toContain('`1rem` / 16px')
    expect(instruction).toContain('`0.75rem` / 12px')
    expect(instruction).toContain('--syn-font-size-display')
    expect(instruction).toContain('--syn-font-size-meta')
    expect(instruction).toMatch(/\|\s*200\s*\(/)
    expect(instruction).toMatch(/\|\s*300\s*\(/)
    expect(instruction).toMatch(/\|\s*400\s*\(/)
    expect(instruction).toMatch(/\|\s*600\s*\(/)
    expect(instruction).toContain('Plus Jakarta Sans')
    expect(instruction).toContain('Noto Sans SC')
  })

  it('documents configurable navigation footer Markdown', () => {
    for (const term of [
      'content/footer/<locale>.md',
      'content/footer/assets/...',
      '<SocialLinks />',
      '<Divider />',
      '<LanguageSwitcher />',
      '/assets/content/footer/',
    ]) {
      expect(instruction, term).toContain(term)
    }
  })

  it('documents maintainer and showcase commands', () => {
    for (const term of [
      'npm test',
      'npm run build',
      'npm run verify:release',
      'npm run build:showcase',
      'npm run test:showcase',
      'scripts/scrape-cdcat.mjs',
      'examples/showcase/',
    ]) {
      expect(instruction, term).toContain(term)
    }
  })
})
