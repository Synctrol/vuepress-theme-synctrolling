import { describe, expect, it } from 'vitest'
import { isDiagnosticError } from '../../../src/compiler/diagnostics'
import {
  assertNoRawHtmlRelativeAssets,
  extractMarkdownAssetRefs,
  extractMarkdownMediaReferences,
} from '../../../src/compiler/assets/markdown-assets'

describe('extractMarkdownAssetRefs', () => {
  it('extracts Markdown image refs under ./assets/', () => {
    const body = 'Hello ![Alt](./assets/image.webp) and text'
    expect(extractMarkdownAssetRefs(body)).toEqual(['./assets/image.webp'])
  })

  it('extracts Markdown download/link refs under assets/', () => {
    const body = 'Get the [sheet](assets/notes.pdf) please'
    expect(extractMarkdownAssetRefs(body)).toEqual(['assets/notes.pdf'])
  })

  it('ignores absolute http(s) links, in-page anchors, and ordinary route links', () => {
    const body = [
      '[site](https://synctrol.com)',
      '[top](#section)',
      '![remote](https://cdn.example.com/a.webp)',
      '[News](../news/)',
      '[Home](/zh/)',
      '[Detail](./other-page/)',
    ].join('\n')
    expect(extractMarkdownAssetRefs(body)).toEqual([])
  })

  it('deduplicates repeated refs', () => {
    const body = '![A](./assets/a.webp) ![B](./assets/a.webp)'
    expect(extractMarkdownAssetRefs(body)).toEqual(['./assets/a.webp'])
  })

  it('extracts single-quoted component props and reference-style images', () => {
    expect(
      extractMarkdownAssetRefs(
        "<Figure src='./assets/single.png' caption=\"Single\" />",
      ),
    ).toEqual(['./assets/single.png'])
    expect(
      extractMarkdownAssetRefs(
        '![Reference image][cover]\n\n[cover]: ./assets/referenced.webp',
      ),
    ).toEqual(['./assets/referenced.webp'])
  })

  it('ignores Markdown image examples inside code blocks and inline code', () => {
    const body = [
      '```md',
      '![Example](./assets/example.webp)',
      '```',
      '',
      'Inline `![Example](./assets/inline.webp)` is not an image.',
    ].join('\n')
    expect(extractMarkdownAssetRefs(body)).toEqual([])
    expect(() =>
      assertNoRawHtmlRelativeAssets(
        `${body}\n\n\`\`\`html\n<img src="./assets/example.webp">\n\`\`\`\n`,
        '/content/home/zh.md',
      ),
    ).not.toThrow()
  })

  it('normalizes percent-encoded and Unicode asset refs to one canonical path', () => {
    expect(
      extractMarkdownAssetRefs(
        '![封面](./assets/%E5%B0%81%E9%9D%A2%20%E5%9B%BE.webp)\n\n<Figure src="./assets/封面 图.webp" />',
      ),
    ).toEqual(['./assets/封面 图.webp'])
  })

  it('collects Member avatar and nested Social icon assets', () => {
    expect(
      extractMarkdownAssetRefs(
        `<Member name="Alice Chen" avatar="./assets/alice.webp">
<Social icon="./assets/github.svg" href="https://github.com/alice" label="GitHub" />
<Social icon="/assets/icons/x.svg" href="https://x.com/alice" label="X" />
</Member>`,
      ),
    ).toEqual(['./assets/alice.webp', './assets/github.svg'])
  })

  it('only collects asset-typed component props', () => {
    expect(
      extractMarkdownAssetRefs(
        `<Notice title="assets/missing">Text</Notice>

<Figure src="./assets/ok.png" alt="assets/missing" caption="assets/also-missing" />

<Accordion label="assets/missing">Text</Accordion>`,
      ),
    ).toEqual(['./assets/ok.png'])
  })


  it('collects package assets referenced by link-typed component props', () => {
    expect(
      extractMarkdownAssetRefs(
        `<Button href="./assets/button-only.pdf">PDF</Button>

<OnlinePlayer type="audio" link="./assets/sample.mp3" />

<Notice title="./assets/not-an-asset.pdf">Text</Notice>`,
      ),
    ).toEqual(['./assets/button-only.pdf', './assets/sample.mp3'])
  })

  it('ignores component-like examples inside code fences within components', () => {
    expect(
      extractMarkdownAssetRefs(
        '<Box>\n```md\n<Figure src="./assets/no.png" />\n```\n</Box>',
      ),
    ).toEqual([])
  })


  it('never collects component tags inside root or container code blocks', () => {
    expect(
      extractMarkdownAssetRefs(
        `    <Figure src="./assets/no.png"/>

  <Divider/>

<Box>
  text

    <Figure src="./assets/code.png" />

  <Divider/>
</Box>`,
      ),
    ).toEqual([])
  })


  it('collects package assets from multiline Button tags with inline text', () => {
    expect(
      extractMarkdownAssetRefs(`<Button
  href="./assets/only.pdf">MyDownload</Button>

<Notice
  title="Tip">MyNotice</Notice>`),
    ).toEqual(['./assets/only.pdf'])
  })

  it('never collects fenced Figure examples inside nested components', () => {
    expect(
      extractMarkdownAssetRefs(`<Box>
  <Notice>
    \`\`\`md
  <Figure src="./assets/no.png"/>
    \`\`\`
  </Notice>
</Box>`),
    ).toEqual([])
  })


  it('collects assets after unpaired backticks in separate Markdown blocks', () => {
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
      expect(
        extractMarkdownAssetRefs(`${prefix}\n\n${suffix}`),
      ).toEqual(['./assets/only.pdf', './assets/take.mp3'])
    }
  })


  it('does not collect component assets inside valid multiline inline code', () => {
    const variants = [
      'if a<b, see `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'Example:\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '`start\n2. next\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '`start\n-*-\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n*\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      'if a<b, see `start\n1.\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '<b and `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> if a<b, see `start\n> middle\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '--\n    `start\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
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
      '- 1.     item `start\n\tend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- >     item `start\n\tend`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - 1.     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '> - >     item `start\n>     end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      '- - -     item `start\n      end`\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
    ]
    for (const body of variants) {
      expect(extractMarkdownAssetRefs(body)).toEqual([])
    }
    expect(
      extractMarkdownAssetRefs(
        '- - item `start\n    ===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      ),
    ).toEqual(['./assets/example.mp3'])
    expect(
      extractMarkdownAssetRefs(
        'One `\n=====\n<Box>\n  <Notice>\n    <Button href="./assets/only.pdf">`Download`</Button>\n  </Notice>\n</Box>',
      ),
    ).toEqual(['./assets/only.pdf'])
    expect(
      extractMarkdownAssetRefs(
        '- item `start\n  ===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      ),
    ).toEqual(['./assets/example.mp3'])
    expect(
      extractMarkdownAssetRefs(
        '> quote `start\n> ===\n<OnlinePlayer type="audio" link="./assets/example.mp3" />\nend`',
      ),
    ).toEqual(['./assets/example.mp3'])
  })

})

describe('assertNoRawHtmlRelativeAssets', () => {
  it('allows Markdown-only relative assets', () => {
    expect(() =>
      assertNoRawHtmlRelativeAssets(
        '![Ok](./assets/ok.webp)',
        '/content/home/zh.md',
      ),
    ).not.toThrow()
  })

  it('allows root-absolute hrefs inside Vue component tags', () => {
    expect(() =>
      assertNoRawHtmlRelativeAssets(
        '<ButtonGroup align="center"><Button href="/releases/">作品</Button></ButtonGroup>',
        '/content/news/formats/zh.md',
      ),
    ).not.toThrow()
  })

  it('extracts package asset refs passed as component props', () => {
    expect(
      extractMarkdownAssetRefs(
        "<Figure src='./assets/new-album.svg' caption=\"X\" />",
      ),
    ).toEqual(['./assets/new-album.svg'])
  })

  it('rejects raw HTML img src relative attributes', () => {
    try {
      assertNoRawHtmlRelativeAssets(
        '<img src="./assets/bad.webp" alt="x">',
        '/content/home/zh.md',
      )
      expect.unreachable('expected raw html rejection')
    } catch (error) {
      expect(isDiagnosticError(error)).toBe(true)
      if (isDiagnosticError(error)) {
        expect(error.diagnostics[0]?.code).toBe('ASSET_RAW_HTML_RELATIVE')
        expect(error.diagnostics[0]?.path).toBe('/content/home/zh.md')
      }
    }
  })

  it('rejects unquoted raw HTML relative attributes', () => {
    const samples = [
      '<img src=./assets/bad.webp>',
      '<img src=../assets/bad.webp alt=x>',
      '<a href=/assets/file.pdf>x</a>',
      '<video poster=./assets/still.webp></video>',
    ]
    for (const html of samples) {
      expect(() =>
        assertNoRawHtmlRelativeAssets(html, '/content/home/zh.md'),
      ).toThrow(/ASSET_RAW_HTML_RELATIVE|raw HTML/i)
    }
  })

  it('rejects bare package asset refs in raw HTML (quoted and unquoted)', () => {
    const samples = [
      '<img src=assets/bad.webp>',
      '<img src="assets/bad.webp">',
    ]
    for (const html of samples) {
      expect(() =>
        assertNoRawHtmlRelativeAssets(html, '/content/home/zh.md'),
      ).toThrow(/ASSET_RAW_HTML_RELATIVE|raw HTML/i)
    }
  })

  it('rejects raw HTML source/href/poster relative attributes', () => {
    const samples = [
      '<audio src="./assets/a.mp3"></audio>',
      '<a href="./assets/file.pdf">x</a>',
      '<video poster="./assets/still.webp"></video>',
      '<source src="./assets/clip.mp4">',
    ]
    for (const html of samples) {
      expect(() =>
        assertNoRawHtmlRelativeAssets(html, '/content/news/x/en.md'),
      ).toThrow(/ASSET_RAW_HTML_RELATIVE|raw HTML/i)
    }
  })

  it('allows absolute https attributes in raw HTML', () => {
    expect(() =>
      assertNoRawHtmlRelativeAssets(
        '<img src="https://cdn.example.com/a.webp" alt="x">',
        '/content/home/zh.md',
      ),
    ).not.toThrow()
  })
})


describe('extractMarkdownMediaReferences', () => {
  it('classifies rendered media separately from link attachments', () => {
    const body = [
      '![Body](./assets/body.png)',
      '',
      '<Figure src="./assets/figure.png" caption="Figure" />',
      '',
      '<Member name="Alice" avatar="./assets/alice.png">',
      '<Social icon="./assets/github.svg" href="https://github.com/alice" label="GitHub" />',
      '</Member>',
      '',
      '[Download](./assets/notes.pdf)',
    ].join('\n')
    expect(
      extractMarkdownMediaReferences(body).map(({ path, role }) => ({
        path,
        role,
      })),
    ).toEqual([
      { path: './assets/body.png', role: 'embedded' },
      { path: './assets/figure.png', role: 'embedded' },
      { path: './assets/alice.png', role: 'avatar' },
      { path: './assets/github.svg', role: 'embedded' },
    ])
  })
})
