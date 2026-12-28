import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('permanent design reference pages', () => {
  it('ships the index, prototype, component library and relative assets', () => {
    for (const path of [
      'docs/prototypes/index.html',
      'docs/prototypes/prototype.html',
      'docs/prototypes/component-library.html',
      'docs/prototypes/assets/yoku-bg.mp4',
      'docs/prototypes/assets/yoku-loop.gif',
      'docs/prototypes/assets/logo-emblem.png',
      'docs/prototypes/assets/logo-wordmark.png',
      'docs/prototypes/assets/text-brand.png',
    ]) {
      expect(existsSync(resolve(path)), path).toBe(true)
    }
  })

  it('links the prototype pages with relative URLs and no local absolute paths', () => {
    const index = readFileSync(resolve('docs/prototypes/index.html'), 'utf8')
    expect(index).toContain('href="prototype.html"')
    expect(index).toContain('href="component-library.html"')
    for (const file of ['prototype.html', 'component-library.html', 'index.html']) {
      const html = readFileSync(resolve('docs/prototypes', file), 'utf8')
      expect(html).not.toContain('/Users/cardidi')
      expect(html).not.toContain('file:///')
    }
    const prototype = readFileSync(resolve('docs/prototypes/prototype.html'), 'utf8')
    expect(prototype).toContain('assets/yoku-bg.mp4')
    expect(prototype).toContain('assets/yoku-loop.gif')
  })
})
