import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileMarkdownToRenderUnits } from '../../../src/compiler/content/markdown-to-render-units'
import { extractMarkdownAssetRefs } from '../../../src/compiler/assets/markdown-assets'
import {
  collectCspFromOnlinePlayers,
  scanOnlinePlayers,
} from '../../../src/platforms/online-player'

describe('INSTRUCTION TabView example', () => {
  it('compiles the natural-indentation INSTRUCTION example into playable OnlinePlayer components', () => {
    const instruction = readFileSync(resolve('INSTRUCTION.md'), 'utf8')
    const blocks = [...instruction.matchAll(/```md\n([\s\S]*?)```/g)].map(
      (match) => match[1]!,
    )
    const example = blocks.find((block) => block.includes('<TabView>'))
    expect(example).toBeDefined()
    const units = compileMarkdownToRenderUnits(example!, {
      path: '/INSTRUCTION-example.md',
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

  it('keeps INSTRUCTION players and nested package Buttons after unpaired backtick prefixes', () => {
    const instruction = readFileSync(resolve('INSTRUCTION.md'), 'utf8')
    const blocks = [...instruction.matchAll(/```md\n([\s\S]*?)```/g)].map(
      (match) => match[1]!,
    )
    const example = blocks.find((block) => block.includes('<TabView>'))!
    const prefixes = [
      '    const tick = "`";',
      'A lone ` backtick in a normal paragraph.',
      '<!-- comment with ` backtick -->',
      '<!-- multiline comment\nwith ` backtick\n-->',
      '<Notice title="Title with ` backtick">Prefix notice</Notice>',
      'Escaped \\` backtick stays literal.',
      '```ts\nconst tick = "`";\n```',
    ]
    const suffix = `<Box>
  <Notice>
    <Button href="./assets/only.pdf">Download</Button>
  </Notice>
</Box>

<TabView>
  <TabPanel label="MySample">
    <OnlinePlayer type="audio" link="./assets/take.mp3" />
  </TabPanel>
</TabView>`
    for (const prefix of prefixes) {
      const body = `${prefix}\n\n${example}\n\n${suffix}`
      const units = compileMarkdownToRenderUnits(body, {
        path: '/E01-example.md',
      })
      const usages = scanOnlinePlayers(units)
      expect(usages.map((usage) => usage.type)).toEqual([
        'netease',
        'youtube',
        'audio',
      ])
      const csp = collectCspFromOnlinePlayers(usages)
      expect(csp['frame-src']).toEqual(
        expect.arrayContaining([
          'https://music.163.com',
          'https://www.youtube.com',
        ]),
      )
      expect(csp['media-src']).toEqual(["'self'"])
      expect(JSON.stringify(units)).toContain('"name":"Button"')
      expect(extractMarkdownAssetRefs(body)).toEqual([
        './assets/only.pdf',
        './assets/take.mp3',
      ])
    }
  })

})
