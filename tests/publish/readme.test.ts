import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const readme = readFileSync(resolve('README.md'), 'utf8')

describe('consumer README', () => {
  it('is a minimal internal-use notice with the Synctrol logo', () => {
    expect(readme).toContain('# vuepress-theme-synctrolling')
    expect(readme).toMatch(/<img[^>]+src="docs\/synctrol-logo\.png"[^>]+alt="Synctrol"/)
    expect(existsSync(resolve('docs/synctrol-logo.png'))).toBe(true)
    expect(readme).toContain('内部使用')
    expect(readme).toContain('技术支持')
    expect(readme).toContain('Issue')
    expect(readme).toContain('Pull Request')
    expect(readme).not.toMatch(/AGENTS/i)
  })

  it('points readers to INSTRUCTION.md without duplicating its content', () => {
    expect(readme).toContain('[INSTRUCTION.md](./INSTRUCTION.md)')
    expect(existsSync(resolve('INSTRUCTION.md'))).toBe(true)
    expect(readme).not.toContain('npm install')
    expect(readme).not.toContain('synctrolTheme(')
    expect(readme).not.toContain('content.yml')
    expect(readme).not.toContain('book.yml')
  })
})
