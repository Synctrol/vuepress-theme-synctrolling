import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileMarkdownToRenderUnits } from '../../../src/compiler/content/markdown-to-render-units'
import {
  collectCspFromOnlinePlayers,
  scanOnlinePlayers,
} from '../../../src/platforms/online-player'

describe('README TabView example', () => {
  it('compiles the natural-indentation README example into playable OnlinePlayer components', () => {
    const readme = readFileSync(resolve('README.md'), 'utf8')
    const blocks = [...readme.matchAll(/```md\n([\s\S]*?)```/g)].map(
      (match) => match[1]!,
    )
    const example = blocks.find((block) => block.includes('<TabView>'))
    expect(example).toBeDefined()
    const units = compileMarkdownToRenderUnits(example!, {
      path: '/README-example.md',
    })
    expect(JSON.stringify(units)).not.toContain('"type":"code"')
    const usages = scanOnlinePlayers(units)
    expect(usages.map((usage) => usage.type)).toEqual(['netease', 'youtube'])
    const csp = collectCspFromOnlinePlayers(usages)
    expect(csp['frame-src']).toEqual(
      expect.arrayContaining([
        'https://music.163.com',
        'https://www.youtube.com',
      ]),
    )
  })
})
